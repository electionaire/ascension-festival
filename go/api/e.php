<?php
// e.php — Meta Conversions API relay for go.ascensionfestival.nl (served as /api/e)
//
// js/track.js posts the same events it gives the Meta Pixel, with the same event_id:
//   { events: [{ event_name, event_id, event_time, event_source_url, referrer_url,
//                custom_data, user_data: { fbp, fbc, external_id } }], test_event_code? }
// This adds what only the server knows (IP address, user agent), checks everything,
// and forwards it to graph.facebook.com. Meta keeps one of each browser/server pair.
//
// Only consented visitors reach this: track.js sends nothing before "Accept".
// Short, neutral name so ad blockers that block the pixel don't also block this.

declare(strict_types=1);

require __DIR__ . '/lib.php';

use function Go\{config, is_dev, json_out, client_ip, is_bot, rate_limited, meta_send};

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    json_out(405, ['ok' => false]);
}

// Same site only
$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
$referer = (string) ($_SERVER['HTTP_REFERER'] ?? '');
$from = parse_url($origin ?: $referer, PHP_URL_HOST) ?: '';
$allowedHosts = is_dev() ? ['127.0.0.1', 'localhost'] : [Go\SITE_HOST];
if ($from !== '' && !in_array($from, $allowedHosts, true)) {
    json_out(403, ['ok' => false]);
}

$ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 512);
$ip = client_ip();
if (is_bot($ua)) {
    json_out(202, ['ok' => true]);
}
if (rate_limited('e:' . $ip, 150, 600)) {
    json_out(429, ['ok' => false]);
}

$raw = file_get_contents('php://input', false, null, 0, 32768) ?: '';
$in = json_decode($raw, true);
if (!is_array($in) || !is_array($in['events'] ?? null)) {
    json_out(400, ['ok' => false]);
}

$standard = ['PageView', 'ViewContent', 'InitiateCheckout', 'AddToCart', 'Lead', 'Contact', 'Search', 'CompleteRegistration'];
$allowed = array_merge($standard, (array) config('meta.custom_events'));
$now = time();
$events = [];

foreach (array_slice($in['events'], 0, 10) as $e) {
    if (!is_array($e)) {
        continue;
    }
    $name = (string) ($e['event_name'] ?? '');
    $id = (string) ($e['event_id'] ?? '');
    $time = (int) ($e['event_time'] ?? 0);
    $url = (string) ($e['event_source_url'] ?? '');
    if (!in_array($name, $allowed, true) || !preg_match('/^[a-z_]{2,30}\.[a-f0-9]{8,32}$/', $id)) {
        continue;
    }
    if ($time < $now - 7 * 86400 || $time > $now + 60) {
        continue;
    }
    $urlHost = parse_url($url, PHP_URL_HOST) ?: '';
    if (!in_array($urlHost, $allowedHosts, true)) {
        continue;
    }

    $user = ['client_ip_address' => $ip ?: null, 'client_user_agent' => $ua];
    $u = is_array($e['user_data'] ?? null) ? $e['user_data'] : [];
    if (preg_match('/^fb\.\d\.\d{10,13}\.\d{1,20}$/', (string) ($u['fbp'] ?? ''))) {
        $user['fbp'] = $u['fbp'];
    }
    if (preg_match('/^fb\.\d\.\d{10,13}\.[\w-]{10,500}$/', (string) ($u['fbc'] ?? ''))) {
        $user['fbc'] = $u['fbc'];
    }
    if (preg_match('/^[a-f0-9]{64}$/', (string) ($u['external_id'] ?? ''))) {
        $user['external_id'] = [$u['external_id']];
    }

    $event = [
        'event_name' => $name,
        'event_time' => $time,
        'event_id' => $id,
        'action_source' => 'website',
        'event_source_url' => substr($url, 0, 1000),
        'user_data' => array_filter($user, static fn ($v) => $v !== null && $v !== ''),
    ];
    $ref = (string) ($e['referrer_url'] ?? '');
    if ($ref !== '' && filter_var($ref, FILTER_VALIDATE_URL)) {
        $event['referrer_url'] = substr($ref, 0, 1000);
    }
    $custom = custom_data(is_array($e['custom_data'] ?? null) ? $e['custom_data'] : []);
    if ($custom) {
        $event['custom_data'] = $custom;
    }
    $events[] = $event;
}

if (!$events) {
    json_out(202, ['ok' => true, 'sent' => 0]);
}

$test = strtoupper((string) ($in['test_event_code'] ?? ''));
$test = preg_match('/^TEST\d{3,12}$/', $test) ? $test : null;

// Answer the browser first, then talk to Meta (it doesn't need to wait)
if (function_exists('fastcgi_finish_request') || function_exists('litespeed_finish_request')) {
    http_response_code(202);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => true, 'sent' => count($events)]);
    function_exists('fastcgi_finish_request') ? fastcgi_finish_request() : litespeed_finish_request();
    meta_send($events, 'web', $test);
    exit;
}
$res = meta_send($events, 'web', $test);
json_out(202, ['ok' => true, 'sent' => count($events)] + (is_dev() ? ['dev' => 'dry run: see go-logs/last-capi-payload.json in ' . Go\data_dir()] : []));

/**
 * Meta's standard fields keep their types; everything else becomes a short string.
 * At most 30 keys, names a-z0-9_.
 */
function custom_data(array $in): array
{
    $out = [];
    foreach ($in as $k => $v) {
        if (count($out) >= 30 || !is_string($k) || !preg_match('/^[a-z][a-z0-9_]{0,39}$/', $k)) {
            continue;
        }
        switch ($k) {
            case 'value':
            case 'predicted_ltv':
                if (is_numeric($v)) {
                    $out[$k] = round((float) $v, 2);
                }
                break;
            case 'num_items':
            case 'seconds':
            case 'percent':
            case 'scroll':
            case 'seconds_on_page':
            case 'step_number':
            case 'quantity':
                if (is_numeric($v)) {
                    $out[$k] = (int) $v;
                }
                break;
            case 'currency':
                if (is_string($v) && preg_match('/^[A-Z]{3}$/', $v)) {
                    $out[$k] = $v;
                }
                break;
            case 'content_ids':
                if (is_array($v)) {
                    $out[$k] = array_values(array_map(static fn ($x) => substr((string) $x, 0, 60), array_slice(array_filter($v, 'is_scalar'), 0, 20)));
                }
                break;
            default:
                if (is_bool($v)) {
                    $out[$k] = $v ? 'true' : 'false';
                } elseif (is_scalar($v)) {
                    $s = trim(preg_replace('/[\x00-\x1F\x7F]/u', '', (string) $v) ?? '');
                    if ($s !== '') {
                        $out[$k] = mb_substr($s, 0, 120);
                    }
                }
        }
    }
    return $out;
}
