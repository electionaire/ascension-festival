<?php
// pretix.php — pretix webhook → Meta Purchase (served as /api/pretix?key=<purchase.webhook_key>)
//
// pretix → Organizer → Webhooks → Create: URL https://go.ascensionfestival.nl/api/pretix?key=…,
// event types "Order marked as paid". pretix posts { notification_id, organizer, event, code, action }.
// The order itself is then read from the pretix API, so a forged call can't invent a purchase:
// only real, paid orders are reported, each once.
//
// What goes to Meta: order value, currency, products and number of tickets, plus the buyer's
// email, phone, name, postcode, city and country, SHA-256 hashed (Meta matches them to
// accounts; it never sees them in plain text). Nothing is stored here except the order code.
//
// pretix doesn't share the buyer's browser (IP, user agent, _fbp cookie), so Meta doesn't accept
// this as a 'website' event: it's sent with action_source 'other' (purchase.action_source).

declare(strict_types=1);

require __DIR__ . '/lib.php';

use function Go\{config, data_dir, json_out, log_line, meta_hash, meta_send, pretix_get, pretix_text};

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    json_out(405, ['ok' => false]);
}
$key = (string) config('purchase.webhook_key');
if ($key === '' || strlen($key) < 24 || !hash_equals($key, (string) ($_GET['key'] ?? ''))) {
    json_out(403, ['ok' => false]);
}
if (!config('purchase.enabled')) {
    json_out(200, ['ok' => true, 'skipped' => 'disabled']); // 2xx so pretix doesn't retry for 3 days
}

$in = json_decode(file_get_contents('php://input', false, null, 0, 8192) ?: '', true);
$org = (string) ($in['organizer'] ?? '');
$event = (string) ($in['event'] ?? '');
$code = strtoupper((string) ($in['code'] ?? ''));
$action = (string) ($in['action'] ?? '');

if ($action !== 'pretix.event.order.paid') {
    json_out(200, ['ok' => true, 'skipped' => 'action']);
}
$events = (array) config('purchase.events');
if ($org !== config('pretix.organizer') || !preg_match('/^[\w-]{1,50}$/', $event) || !preg_match('/^[A-Z0-9]{3,16}$/', $code)
    || (!in_array('*', $events, true) && !in_array($event, $events, true))) {
    json_out(200, ['ok' => true, 'skipped' => 'not ours']);
}

// Each order once (Meta would also de-duplicate on event_id within 48 h)
$sentFile = data_dir() . '/go-purchases-sent.txt';
$tag = "$event:$code";
$sent = is_file($sentFile) ? file($sentFile, FILE_IGNORE_NEW_LINES) : [];
if (in_array($tag, $sent, true)) {
    json_out(200, ['ok' => true, 'skipped' => 'already sent']);
}

try {
    $base = '/organizers/' . rawurlencode($org) . '/events/' . rawurlencode($event);
    $o = pretix_get($base . '/orders/' . rawurlencode($code) . '/');
} catch (\Throwable $e) {
    log_line('purchase', ['order' => $tag, 'error' => $e->getMessage()]);
    json_out(502, ['ok' => false]); // pretix retries
}

if (($o['status'] ?? '') !== 'p') {
    json_out(200, ['ok' => true, 'skipped' => 'not paid']);
}
if (!empty($o['testmode'])) {
    log_line('purchase', ['order' => $tag, 'skipped' => 'test mode order']);
    json_out(200, ['ok' => true, 'skipped' => 'test mode']);
}

$positions = array_values(array_filter((array) ($o['positions'] ?? []), static fn ($p) => empty($p['canceled'])));

// Optional consent: a pretix question (identifier in purchase.consent_question) that must be answered yes
$q = (string) config('purchase.consent_question');
if ($q !== '') {
    $yes = false;
    foreach ($positions as $p) {
        foreach ((array) ($p['answers'] ?? []) as $a) {
            if (($a['question_identifier'] ?? '') === $q && in_array(strtolower(trim((string) ($a['answer'] ?? ''))), ['true', 'yes', 'ja', '1'], true)) {
                $yes = true;
            }
        }
    }
    if (!$yes) {
        log_line('purchase', ['order' => $tag, 'skipped' => 'no consent']);
        remember($sentFile, $tag);
        json_out(200, ['ok' => true, 'skipped' => 'no consent']);
    }
}

// ── Customer data (hashed) ───────────────────────────────────────────────
$inv = is_array($o['invoice_address'] ?? null) ? $o['invoice_address'] : [];
$first = $positions[0] ?? [];
$parts = (array) ($inv['name_parts'] ?? []);
if (!array_filter($parts)) {
    $parts = (array) ($first['attendee_name_parts'] ?? []);
}
$given = (string) ($parts['given_name'] ?? '');
$family = (string) ($parts['family_name'] ?? '');
if ($given === '' && $family === '') {
    $full = trim((string) ($inv['name'] ?? ($first['attendee_name'] ?? '')));
    if ($full !== '') {
        $bits = preg_split('/\s+/', $full);
        $given = (string) array_shift($bits);
        $family = (string) array_pop($bits);
    }
}
$phone = preg_replace('/\D/', '', (string) ($o['phone'] ?? ''));
$country = strtolower((string) ($inv['country'] ?? ''));
$user = array_filter([
    'em' => [meta_hash((string) ($o['email'] ?? ''))],
    'ph' => $phone !== '' ? [hash('sha256', $phone)] : null, // pretix stores +31…: digits incl. country code
    'fn' => [meta_hash(normalize_name($given))],
    'ln' => [meta_hash(normalize_name($family))],
    'zp' => [meta_hash(preg_replace('/\s+/', '', (string) ($inv['zipcode'] ?? '')))],
    'ct' => [meta_hash(preg_replace('/[^a-z]/', '', strtolower((string) ($inv['city'] ?? ''))))],
    'country' => preg_match('/^[a-z]{2}$/', $country) ? [hash('sha256', $country)] : null,
    'external_id' => [hash('sha256', 'pretix:' . strtolower(trim((string) ($o['email'] ?? ''))))],
], static fn ($v) => is_array($v) && $v[0] !== '');

// ── Order data ───────────────────────────────────────────────────────────
// One product per event (the pretix event short name), as on the go page: content_ids,
// contents and num_items match the browser's AddToCart / InitiateCheckout / Purchase.
$tickets = count(array_filter($positions, static fn ($p) => empty($p['addon_to']))) ?: count($positions);
$orderTotal = round((float) ($o['total'] ?? 0), 2);
$contents = [['id' => $event, 'quantity' => $tickets, 'item_price' => $tickets ? round($orderTotal / $tickets, 2) : 0]];

// Bought through go.ascensionfestival.nl? Then /api/e kept the buyer's browser identifiers
// (fbp, fbc, IP, user agent): with those Meta can match the ad click, and 'website' is allowed.
$browser = null;
$bf = data_dir() . '/go-orders/' . preg_replace('/[^\w-]/', '', $event) . '-' . $code . '.json';
if (is_file($bf)) {
    $b = json_decode((string) file_get_contents($bf), true);
    if (is_array($b) && ($b['time'] ?? 0) > time() - 7 * 86400 && !empty($b['ua'])) {
        $browser = $b;
    }
}
if ($browser) {
    foreach (['fbp' => 'fbp', 'fbc' => 'fbc', 'ip' => 'client_ip_address', 'ua' => 'client_user_agent'] as $from => $to) {
        if (!empty($browser[$from])) {
            $user[$to] = $browser[$from];
        }
    }
    if (!empty($browser['external_id'])) {
        $user['external_id'][] = $browser['external_id'];
    }
}
$paidAt = null;
foreach ((array) ($o['payments'] ?? []) as $pay) {
    if (($pay['state'] ?? '') === 'confirmed' && !empty($pay['payment_date'])) {
        $paidAt = strtotime((string) $pay['payment_date']);
    }
}
$time = $paidAt ?: (strtotime((string) ($o['datetime'] ?? '')) ?: time());
if ($time < time() - 7 * 86400) {
    log_line('purchase', ['order' => $tag, 'skipped' => 'older than 7 days']);
    remember($sentFile, $tag);
    json_out(200, ['ok' => true, 'skipped' => 'too old']);
}

$eventUrl = 'https://tickets.ascensionfestival.nl/' . $event . '/';
$metaEvent = [
    'event_name' => (string) config('purchase.event_name') ?: 'Purchase',
    'event_time' => min($time, time()),
    'event_id' => 'purchase.' . $event . '.' . $code,
    'action_source' => $browser ? 'website' : ((string) config('purchase.action_source') ?: 'other'),
    'event_source_url' => $browser['url'] ?? $eventUrl,
    'user_data' => $user,
    'custom_data' => [
        'value' => $orderTotal,
        'currency' => (string) config('pretix.currency'),
        'content_type' => 'product',
        'content_ids' => [$event],
        'contents' => array_values($contents),
        'num_items' => $tickets,
        'order_id' => $code,
        'event' => $event,
        'sales_channel' => (string) ($o['sales_channel'] ?? ''),
    ],
];

$results = meta_send([$metaEvent], 'pretix');
$ok = $results && !array_filter($results, static fn ($r) => $r['status'] !== 200);
log_line('purchase', ['order' => $tag, 'value' => $metaEvent['custom_data']['value'], 'tickets' => count($positions), 'sent' => $ok,
    'matched_fields' => array_keys($user)]);

if ($ok) {
    remember($sentFile, $tag);
    json_out(200, ['ok' => true]);
}
if (!$results) {
    json_out(200, ['ok' => true, 'skipped' => 'meta not configured or dry run']); // see go-logs/capi-*.log
}
json_out(502, ['ok' => false]); // Meta refused: let pretix retry later

function remember(string $file, string $tag): void
{
    file_put_contents($file, $tag . "\n", FILE_APPEND | LOCK_EX);
}

function normalize_name(string $s): string
{
    $s = mb_strtolower(trim($s));
    // Meta: lowercase, no punctuation; keep letters incl. accents (UTF-8)
    return preg_replace('/[^\p{L}]/u', '', $s) ?? '';
}
