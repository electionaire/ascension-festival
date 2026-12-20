<?php
// lib.php — shared by the go.ascensionfestival.nl endpoints (e.php, stock.php, pretix.php).
// Not reachable from the web (.htaccess denies it).
//
// Config lives OUTSIDE the web root: /home/ascemrde/ascension-data/go-config.php
// (copy config.example.php there and fill it in). On the PHP dev server, go/config.local.php
// is used instead, and data goes to the system temp dir.

declare(strict_types=1);

namespace Go;

const SITE_HOST = 'go.ascensionfestival.nl';

function is_dev(): bool
{
    return PHP_SAPI === 'cli-server';
}

/** /home/<user>/ascension-data: next to the site folders, outside every web root. */
function data_dir(): string
{
    static $dir = null;
    if ($dir !== null) {
        return $dir;
    }
    if (is_dev()) {
        $dir = sys_get_temp_dir() . '/ascension-go-data';
    } else {
        $dir = dirname(__DIR__, 3) . '/ascension-data'; // public_html/go/api → /home/ascemrde
        foreach ([2, 3, 4] as $up) {                     // or wherever the subdomain's root ended up
            $try = dirname(__DIR__, $up) . '/ascension-data';
            if (is_dir($try)) {
                $dir = $try;
                break;
            }
        }
    }
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    return $dir;
}

function config(?string $path = null): mixed
{
    static $cfg = null;
    if ($cfg === null) {
        $defaults = [
            'meta' => [
                'pixel_ids' => [],          // same IDs as metaPixelIds in js/track.js
                'access_token' => '',       // Events Manager → dataset → Settings → Conversions API → Generate access token
                'graph_version' => 'v27.0',
                'test_event_code' => '',    // set while testing, e.g. TEST12345; empty in production
                'send_in_dev' => false,     // php -S: false = dry run (log only)
                'custom_events' => ['EngagedVisit', 'ScrollDepth', 'TimeOnPage', 'SectionView', 'FaqOpen', 'CheckoutClosed'],
            ],
            'pretix' => [
                'url' => 'https://pretix.eu',
                'organizer' => 'starjungle',
                'event' => 'valentines',
                'token' => '',              // API token of a team that can view orders and event settings
                'currency' => 'EUR',
            ],
            'stock' => [
                'cache_seconds' => 60,
                'show_left_below' => 100,   // show "Only N left" when fewer than this remain in the round (0 = never)
                'show_percent_from' => 60,  // show "X% gone" from this percentage (101 = never)
            ],
            'platform' => [
                'url' => 'https://platform.ascensionfestival.nl',
                'link_secret' => '',        // promoters' links (/p/<code>): the same as promoters.link_secret in the platform's config
            ],
            'purchase' => [
                'enabled' => false,         // pretix webhook → Meta Purchase
                'webhook_key' => '',        // long random string; the webhook URL is /api/pretix?key=<this>
                'event_name' => 'Purchase', // Meta standard event; same event ID as the go page's browser Purchase
                'action_source' => 'other', // used when the order didn't come through go (no browser data); otherwise 'website'
                'consent_question' => '',   // pretix question identifier: only send orders that answered yes ('' = all)
                'events' => ['valentines'], // pretix event short names to report ('*' = all of the organizer's events)
            ],
        ];
        $file = is_dev() ? dirname(__DIR__) . '/config.local.php' : data_dir() . '/go-config.php';
        $local = is_file($file) ? (require $file) : [];
        $cfg = array_replace_recursive($defaults, is_array($local) ? $local : []);
        // Lists replace, not merge
        foreach ([['meta', 'pixel_ids'], ['meta', 'custom_events'], ['purchase', 'events']] as [$a, $b]) {
            if (isset($local[$a][$b])) {
                $cfg[$a][$b] = array_values((array) $local[$a][$b]);
            }
        }
    }
    if ($path === null) {
        return $cfg;
    }
    $v = $cfg;
    foreach (explode('.', $path) as $k) {
        if (!is_array($v) || !array_key_exists($k, $v)) {
            return null;
        }
        $v = $v[$k];
    }
    return $v;
}

// ── HTTP helpers ─────────────────────────────────────────────────────────

function json_out(int $status, array $body, int $maxAge = 0): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: ' . ($maxAge > 0 ? "public, max-age=$maxAge" : 'no-store'));
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/** Visitor IP. Cloudflare's header when the request came through Cloudflare. */
function client_ip(): string
{
    foreach (['HTTP_CF_CONNECTING_IP', 'REMOTE_ADDR'] as $h) {
        $ip = trim((string) ($_SERVER[$h] ?? ''));
        if ($ip !== '' && filter_var($ip, FILTER_VALIDATE_IP)) {
            return $ip;
        }
    }
    return '';
}

function is_bot(string $ua): bool
{
    return $ua === '' || (bool) preg_match('/bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|headless|lighthouse|pingdom|uptime|curl|wget|python|go-http|java\//i', $ua);
}

/** Simple fixed-window limit per key, stored in the data dir. */
function rate_limited(string $key, int $max, int $window): bool
{
    $dir = data_dir() . '/go-tmp';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    $file = $dir . '/rl-' . substr(hash('sha256', $key), 0, 24);
    $now = time();
    $fh = @fopen($file, 'c+');
    if (!$fh) {
        return false;
    }
    flock($fh, LOCK_EX);
    [$start, $count] = array_map('intval', explode(' ', trim((string) stream_get_contents($fh)) ?: '0 0') + [0, 0]);
    if ($now - $start >= $window) {
        $start = $now;
        $count = 0;
    }
    $count++;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, "$start $count");
    flock($fh, LOCK_UN);
    fclose($fh);
    // Occasionally clear out old counters
    if (random_int(1, 200) === 1) {
        foreach (glob($dir . '/rl-*') ?: [] as $f) {
            if (@filemtime($f) < $now - 86400) {
                @unlink($f);
            }
        }
    }
    return $count > $max;
}

/** Append one JSON line to go-logs/<name>-YYYY-MM.log. Never put personal data in here. */
function log_line(string $name, array $row): void
{
    $dir = data_dir() . '/go-logs';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    $row = ['t' => gmdate('c')] + $row;
    @file_put_contents($dir . "/$name-" . gmdate('Y-m') . '.log', json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
}

/** @return array{status:int, body:string, error:string} */
function http(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 6): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_USERAGENT => 'ascension-go/1.0',
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    $res = curl_exec($ch);
    $out = ['status' => (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'body' => is_string($res) ? $res : '', 'error' => curl_error($ch)];
    return $out;
}

// ── Meta Conversions API ─────────────────────────────────────────────────

/** SHA-256 of a normalised value, as Meta wants customer data. '' stays ''. */
function meta_hash(string $v): string
{
    $v = trim(mb_strtolower($v));
    return $v === '' ? '' : hash('sha256', $v);
}

/**
 * Send events to every configured pixel / dataset.
 * @param list<array> $events  server events in Meta's format
 * @return list<array{pixel:string, status:int, received:?int, fbtrace:?string, error:?string}>
 */
function meta_send(array $events, string $source, ?string $testCode = null): array
{
    $pixels = (array) config('meta.pixel_ids');
    $token = (string) config('meta.access_token');
    $results = [];
    if (!$events) {
        return $results;
    }
    $names = array_map(static fn ($e) => $e['event_name'] . ':' . $e['event_id'], $events);
    if (!$pixels || $token === '') {
        log_line('capi', ['source' => $source, 'events' => $names, 'skipped' => 'meta.pixel_ids or meta.access_token not set']);
        return $results;
    }
    $testCode = $testCode ?: ((string) config('meta.test_event_code') ?: null);
    $payload = ['data' => $events];
    if ($testCode) {
        $payload['test_event_code'] = $testCode;
    }
    if (is_dev() && !config('meta.send_in_dev')) {
        log_line('capi', ['source' => $source, 'events' => $names, 'dry_run' => true]);
        @file_put_contents(data_dir() . '/go-logs/last-capi-payload.json', json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        return $results;
    }
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    foreach ($pixels as $pixel) {
        $pixel = preg_replace('/\D/', '', (string) $pixel);
        $url = 'https://graph.facebook.com/' . config('meta.graph_version') . '/' . $pixel . '/events?access_token=' . rawurlencode($token);
        $r = http('POST', $url, ['Content-Type: application/json'], $json, 5);
        $data = json_decode($r['body'], true) ?: [];
        $row = [
            'pixel' => $pixel,
            'status' => $r['status'],
            'received' => isset($data['events_received']) ? (int) $data['events_received'] : null,
            'fbtrace' => $data['fbtrace_id'] ?? ($data['error']['fbtrace_id'] ?? null),
            'error' => $r['error'] ?: ($data['error']['message'] ?? null),
        ];
        $results[] = $row;
        log_line('capi', ['source' => $source, 'events' => $names, 'test' => $testCode ?: null] + $row);
    }
    return $results;
}

// ── pretix API ───────────────────────────────────────────────────────────

function pretix_get(string $path, array $query = []): array
{
    $token = (string) config('pretix.token');
    if ($token === '') {
        throw new \RuntimeException('pretix.token not set');
    }
    $url = rtrim((string) config('pretix.url'), '/') . '/api/v1' . $path . ($query ? '?' . http_build_query($query) : '');
    $r = http('GET', $url, ['Authorization: Token ' . $token, 'Accept: application/json'], null, 8);
    if ($r['status'] !== 200) {
        throw new \RuntimeException('pretix answered ' . $r['status'] . ($r['error'] ? ' (' . $r['error'] . ')' : '') . ' for ' . $path);
    }
    $data = json_decode($r['body'], true);
    if (!is_array($data)) {
        throw new \RuntimeException('pretix sent invalid JSON for ' . $path);
    }
    return $data;
}

/** All pages of a pretix list endpoint. */
function pretix_all(string $path, array $query = []): array
{
    $out = [];
    $page = 1;
    do {
        $data = pretix_get($path, $query + ['page' => $page]);
        array_push($out, ...($data['results'] ?? []));
        $page++;
    } while (!empty($data['next']) && $page < 50);
    return $out;
}

/** pretix names are {"en": "...", "nl": "..."} or a plain string. */
function pretix_text(mixed $v): string
{
    if (is_array($v)) {
        return (string) ($v['en'] ?? reset($v) ?: '');
    }
    return (string) $v;
}
