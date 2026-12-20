<?php
// p.php — a promoter's own link (served as /p/<code>): straight to the ticket shop with the promoter's code filled in.
//
// The platform knows which code each link is for, and counts the click for that promoter (link previews and bots
// are not counted). This page asks it server to server (platform.url + /api/promoter-links/<code>, with
// platform.link_secret), so the people a promoter shares the link with never see the platform. Nothing else runs
// here: no landing page, no GA, no Meta Pixel or Conversions API, so promoter visits never mix with the Meta ads.

declare(strict_types=1);

require __DIR__ . '/lib.php';

use function Go\{config, http, log_line};

$token = strtolower((string) ($_GET['t'] ?? ''));
$base = rtrim((string) config('platform.url'), '/');
$key = (string) config('platform.link_secret');

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');

$to = null;
$status = 0;
if (preg_match('/^[a-z0-9]{4,32}$/', $token) && $base !== '' && $key !== '') {
    $res = http('GET', $base . '/api/promoter-links/' . $token, [
        'Accept: application/json',
        'X-Link-Key: ' . $key,
        'X-Visitor-User-Agent: ' . substr(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) ($_SERVER['HTTP_USER_AGENT'] ?? '')) ?? '', 0, 512),
    ], null, 5);
    $status = $res['status'];
    $json = json_decode($res['body'], true);
    $url = is_array($json) ? (string) ($json['to'] ?? '') : '';
    // Only ever to a web address (the pretix shop), never anything else the answer might hold.
    if ($status === 200 && preg_match('#^https://[^\s<>"]+$#', $url)) {
        $to = $url;
    } elseif ($status !== 404) {
        log_line('promoter-links', ['status' => $status, 'error' => $res['error']]);
    }
}

if ($to !== null) {
    header('Location: ' . $to, true, 302);
    exit;
}

http_response_code($status === 404 || $status === 0 && !preg_match('/^[a-z0-9]{4,32}$/', $token) ? 404 : 503);
header('Content-Type: text/html; charset=utf-8');
$msg = http_response_code() === 404 ? 'This link does not work (anymore).' : 'This link does not open right now. Try again in a minute.';
echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    . '<title>Ascension</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#0b0b0b;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}a{color:#fff}</style></head>'
    . '<body><main><p>' . htmlspecialchars($msg) . '</p><p><a href="https://ascensionfestival.nl/">ascensionfestival.nl</a></p></main></body></html>';
