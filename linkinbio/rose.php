<?php
// rose.php — "Send a digital rose" endpoint for linkinbio.ascensionfestival.nl
//
// POST JSON { to, from, note, website (honeypot), t (ms the form was open) }
// Emails the recipient a rose with a link to their rose card (rose.html).
//
// Every rose sent is saved as a row in DATA_DIR/roses.csv (outside the web root):
// time, sender name/email, newsletter opt-in, recipient email, note, traffic source.
// Download it from cPanel → File Manager.
//
// Abuse protection: honeypot, minimum fill time, per-IP / per-recipient / global
// rate limits, text-only note with links stripped, fixed template and sender.
//
// On the PHP dev server (php -S) nothing is mailed: the email and the CSV are
// written to the system temp dir and the response links to the card.

declare(strict_types=1);

// ── Config ────────────────────────────────────────────────────────────────
// ROSE SWITCH: false = endpoint disabled (404). Set to true to bring the rose back.
const ROSE_ENABLED = false;

const SITE        = 'https://linkinbio.ascensionfestival.nl';
const FROM_EMAIL  = 'rose@ascensionfestival.nl';   // must be a mailbox/forwarder on this cPanel account
const FROM_NAME   = 'Ascension Valentines';
const TICKETS_URL = 'https://tickets.ascensionfestival.nl/valentines/';
const LIMIT_IP_HOUR  = 5;    // roses per sender IP per hour
const LIMIT_IP_DAY   = 15;   // roses per sender IP per day
const LIMIT_TO_DAY   = 3;    // roses per recipient per day
const LIMIT_ALL_DAY  = 400;  // roses in total per day
const MIN_FILL_MS    = 2500; // faster than this = bot
// Where roses.csv lives. Default: next to the site folders, outside every web root
// (/home/election/ascension-data on the cPanel account).
define('DATA_DIR', PHP_SAPI === 'cli-server'
    ? sys_get_temp_dir() . '/ascension-rose-data'
    : dirname(__DIR__, 2) . '/ascension-data');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(int $status, string $code, string $msg): void {
    reply($status, ['ok' => false, 'code' => $code, 'error' => $msg]);
}

$isDev = PHP_SAPI === 'cli-server';

if (!ROSE_ENABLED) fail(404, 'disabled', 'Not found.');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail(405, 'method', 'Method not allowed.');
}

// Same-origin only
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $oh = parse_url($origin, PHP_URL_HOST) ?: '';
    $allowed = $isDev ? ['127.0.0.1', 'localhost'] : ['linkinbio.ascensionfestival.nl'];
    if (!in_array($oh, $allowed, true)) fail(403, 'origin', 'Not allowed.');
}

$raw = file_get_contents('php://input', false, null, 0, 4096) ?: '';
$in = json_decode($raw, true);
if (!is_array($in)) fail(400, 'bad_request', 'Something went wrong — try again.');

// Bots: honeypot filled or form submitted inhumanly fast → pretend success
if (!empty($in['website']) || (int)($in['t'] ?? 0) < MIN_FILL_MS) {
    reply(200, ['ok' => true]);
}

// ── Input ─────────────────────────────────────────────────────────────────
function clean_text($s, int $max): string {
    $s = is_string($s) ? $s : '';
    $s = strip_tags($s);
    // no links: strip URLs and bare domains so the form can't be used for phishing
    $s = preg_replace('~(https?://|www\.)\S+~iu', '', $s) ?? '';
    $s = preg_replace('~\b[\p{L}\d-]+(\.[\p{L}\d-]+)*\.(com|nl|net|org|io|ru|xyz|ly|me|co|info|biz|link|click|top|app|site|online|shop|be|de|eu|uk)\b\S*~iu', '', $s) ?? '';
    $s = preg_replace('/[\x00-\x1F\x7F\x{200B}-\x{200F}\x{202A}-\x{202E}]+/u', ' ', $s) ?? '';
    $s = preg_replace('/\s+/u', ' ', $s) ?? '';
    return mb_substr(trim($s), 0, $max);
}

$to = trim((string)($in['to'] ?? ''));
if (strlen($to) > 254 || !filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n,;]/', $to)) {
    fail(422, 'email', 'That email address doesn’t look right.');
}
$sender = trim((string)($in['sender'] ?? ''));
if (strlen($sender) > 254 || !filter_var($sender, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n,;]/', $sender)) {
    fail(422, 'sender', 'Add your own email address too.');
}
if (strcasecmp($sender, $to) === 0) fail(422, 'self', 'Send it to someone else 💗');
$optin = !empty($in['optin']);
$source = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($in['source'] ?? ''))) ?? '';
$source = substr($source, 0, 30);
$from = clean_text($in['from'] ?? '', 40);
$note = clean_text($in['note'] ?? '', 140);

// ── Rate limits (salted hashes only, pruned after 24h) ────────────────────
$ip = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$dir = sys_get_temp_dir() . '/ascension-rose';
if (!is_dir($dir)) @mkdir($dir, 0700, true);
$saltFile = $dir . '/salt';
if (!is_file($saltFile)) @file_put_contents($saltFile, bin2hex(random_bytes(16)));
$salt = (string)@file_get_contents($saltFile);
$h = fn(string $v): string => substr(hash_hmac('sha256', strtolower($v), $salt), 0, 24);

$fp = fopen($dir . '/limits.json', 'c+');
if (!$fp || !flock($fp, LOCK_EX)) fail(503, 'busy', 'Our rose garden is busy — try again in a minute.');
$data = json_decode(stream_get_contents($fp) ?: '', true);
if (!is_array($data)) $data = ['ip' => [], 'to' => [], 'all' => []];

$now = time();
$prune = fn(array $ts, int $win) => array_values(array_filter($ts, fn($t) => $t > $now - $win));
foreach (['ip', 'to'] as $k) {
    foreach ($data[$k] as $key => $ts) {
        $data[$k][$key] = $prune($ts, 86400);
        if (!$data[$k][$key]) unset($data[$k][$key]);
    }
}
$data['all'] = $prune($data['all'] ?? [], 86400);

$ipKey = $h('ip:' . $ip);
$toKey = $h('to:' . $to);
$ipTs = $data['ip'][$ipKey] ?? [];
$toTs = $data['to'][$toKey] ?? [];

$deny = null;
if (count($data['all']) >= LIMIT_ALL_DAY)                     $deny = ['limit_global', 'We’ve hit today’s rose limit — try again tomorrow.'];
elseif (count($prune($ipTs, 3600)) >= LIMIT_IP_HOUR)          $deny = ['limit_ip', 'That’s a lot of roses! Try again in a bit.'];
elseif (count($ipTs) >= LIMIT_IP_DAY)                         $deny = ['limit_ip', 'That’s a lot of roses! Try again tomorrow.'];
elseif (count($toTs) >= LIMIT_TO_DAY)                         $deny = ['limit_to', 'They’ve already had a few roses today — try again tomorrow.'];

if ($deny) {
    flock($fp, LOCK_UN); fclose($fp);
    fail(429, $deny[0], $deny[1]);
}

// ── Storage ───────────────────────────────────────────────────────────────
function save_rose(array $row): void {
    if (!is_dir(DATA_DIR)) {
        @mkdir(DATA_DIR, 0700, true);
        @file_put_contents(DATA_DIR . '/.htaccess', "Require all denied\n");
    }
    $file = DATA_DIR . '/roses.csv';
    $new = !is_file($file);
    $fh = @fopen($file, 'a');
    if (!$fh) { error_log('rose.php: cannot write ' . $file); return; }
    flock($fh, LOCK_EX);
    if ($new) fputcsv($fh, ['sent_at', 'sender_name', 'sender_email', 'sender_optin', 'recipient_email', 'note', 'source', 'env'], ',', '"', '');
    // neutralise spreadsheet formulas (=, +, -, @) in free text
    $row = array_map(fn($v) => preg_match('/^[=+\-@\t\r]/', (string)$v) ? "'" . $v : (string)$v, $row);
    fputcsv($fh, $row, ',', '"', '');
    flock($fh, LOCK_UN);
    fclose($fh);
}

// ── Build the email ───────────────────────────────────────────────────────
function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

if ($isDev) {
    $host = $_SERVER['HTTP_HOST'] ?? '127.0.0.1:8080';
    $site = 'http://' . $host;
    $cardPath = '/rose.html';
} else {
    $site = SITE;
    $cardPath = '/rose';
}
$payload = b64url(json_encode(['f' => $from, 'm' => $note], JSON_UNESCAPED_UNICODE));
$cardUrl = $site . $cardPath . '?s=rose#r=' . $payload;

$e = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
$who = $from !== '' ? $from : 'Someone';
$subject = '🌹 ' . $who . ' sent you a rose';

$noteHtml = $note !== ''
    ? '<tr><td style="padding:0 36px 8px"><div style="border:1px solid #5a2150;border-radius:14px;background:#1c0626;padding:16px 18px;font:italic 17px/1.5 Georgia,serif;color:#ffe6f4;text-align:center">“' . $e($note) . '”</div></td></tr>'
    : '';
$img = SITE . '/media/rose-email.jpg';
$logo = SITE . '/media/logo-valentines.png';

$html = <<<HTML
<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><title>{$e($subject)}</title></head>
<body style="margin:0;padding:0;background:#0b0013">
<div style="display:none;max-height:0;overflow:hidden">Open it to see your rose spin 💗</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0013"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#14031d;border:1px solid #3d1240;border-radius:22px;overflow:hidden">
  <tr><td align="center" style="padding:32px 36px 4px"><img src="{$logo}" width="220" alt="ASCENSION VALENTINES" style="display:block;width:220px;height:auto;border:0"></td></tr>
  <tr><td align="center" style="padding:14px 0 0"><a href="{$e($cardUrl)}"><img src="{$img}" width="360" alt="A pink rose" style="display:block;width:360px;max-width:100%;height:auto;border:0"></a></td></tr>
  <tr><td align="center" style="padding:6px 36px 14px;font:300 28px/1.2 Arial,sans-serif;color:#fff4fb"><b style="font-weight:700">{$e($who)}</b> sent you a rose</td></tr>
  {$noteHtml}
  <tr><td align="center" style="padding:16px 36px 8px">
    <a href="{$e($cardUrl)}" style="display:inline-block;padding:15px 30px;border-radius:12px;background:#e81c9f;background-image:linear-gradient(120deg,#ff3d9a,#e81cff 60%,#9b4dff);font:800 13px/1 Arial,sans-serif;letter-spacing:3px;color:#ffffff;text-decoration:none">OPEN YOUR ROSE</a>
  </td></tr>
  <tr><td style="padding:22px 36px 0"><div style="height:1px;background:#3d1240"></div></td></tr>
  <tr><td align="center" style="padding:18px 36px 4px;font:600 12px/1.7 Arial,sans-serif;letter-spacing:2px;color:#ffd6ee">
    ASCENSION: VALENTINES FT. MIGUELITO<br><span style="font-weight:400;color:#c9a5bd">FRI 19 FEB · 23:30 TO 04:00 · VIBES EINDHOVEN</span>
  </td></tr>
  <tr><td align="center" style="padding:6px 36px 26px;font:600 12px/1 Arial,sans-serif;letter-spacing:2px"><a href="{$e(TICKETS_URL)}" style="color:#ff79c6;text-decoration:underline">GET TICKETS →</a></td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0;font:12px/1.5 Arial,sans-serif;color:#7d6476;text-align:center">Someone sent you this rose via linkinbio.ascensionfestival.nl. · <a href="https://ascensionfestival.nl/legal" style="color:#7d6476">Privacy</a></p>
</td></tr></table></body></html>
HTML;

$text = "{$who} sent you a rose 🌹\n\n"
      . ($note !== '' ? "“{$note}”\n\n" : '')
      . "Open your rose: {$cardUrl}\n\n"
      . "Ascension: Valentines ft. Miguelito\nFri 19 Feb · 23:30 to 04:00 · Vibes Eindhoven\nTickets: " . TICKETS_URL . "\n\n"
      . "Someone sent you this rose via linkinbio.ascensionfestival.nl. Privacy: https://ascensionfestival.nl/legal\n";

$boundary = 'rose_' . bin2hex(random_bytes(10));
$encSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
$headers = implode("\r\n", [
    'From: =?UTF-8?B?' . base64_encode(FROM_NAME) . '?= <' . FROM_EMAIL . '>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
    'X-Mailer: Ascension Rose',
    'Auto-Submitted: auto-generated',
]);
$body = "--{$boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
      . chunk_split(base64_encode($text))
      . "--{$boundary}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
      . chunk_split(base64_encode($html))
      . "--{$boundary}--\r\n";

// ── Send ──────────────────────────────────────────────────────────────────
if ($isDev) {
    $outbox = sys_get_temp_dir() . '/ascension-rose-outbox';
    if (!is_dir($outbox)) @mkdir($outbox, 0700, true);
    $file = $outbox . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(3));
    file_put_contents($file . '.eml', "To: {$to}\r\nSubject: {$encSubject}\r\n{$headers}\r\n\r\n{$body}");
    file_put_contents($file . '.html', $html);
    $sent = true;
} else {
    $sent = mail($to, $encSubject, $body, $headers, '-f' . FROM_EMAIL);
}

if ($sent) {
    save_rose([
        date('c', $now), $from, $sender, $optin ? 'yes' : 'no', $to, $note, $source, $isDev ? 'dev' : 'live',
    ]);
    $data['ip'][$ipKey][] = $now;
    $data['to'][$toKey][] = $now;
    $data['all'][] = $now;
    ftruncate($fp, 0); rewind($fp);
    fwrite($fp, json_encode($data));
}
flock($fp, LOCK_UN); fclose($fp);

if (!$sent) fail(502, 'mail', 'We couldn’t send your rose right now — try again later.');

reply(200, $isDev
    ? ['ok' => true, 'dev' => true, 'preview' => $cardUrl, 'saved' => $file . '.html', 'csv' => DATA_DIR . '/roses.csv']
    : ['ok' => true]);
