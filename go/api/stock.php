<?php
// stock.php — the live ticket round for the landing page (served as /api/stock)
//
// Reads products and quotas from pretix and answers:
//   { ok, currency, sold_out,
//     current: { name, price, first, left?, percent? },   ← the round on sale now
//     next:    { name, price } | null,
//     rounds:  [{ name, price, state: sold_out|on_sale|upcoming|ended }] }
// "left" and "percent" are only included when they help (see go-config.php → stock),
// so a slow round never shows "only 912 left".
// Cached for stock.cache_seconds; if pretix is down, the last good answer is served.

declare(strict_types=1);

require __DIR__ . '/lib.php';

use function Go\{config, data_dir, json_out, log_line, pretix_all, pretix_get, pretix_text};

$ttl = max(15, (int) config('stock.cache_seconds'));
$cacheFile = data_dir() . '/go-tmp/stock-' . preg_replace('/\W/', '', (string) config('pretix.event')) . '.json';
@mkdir(dirname($cacheFile), 0750, true);

$cached = is_file($cacheFile) ? json_decode((string) file_get_contents($cacheFile), true) : null;
if (is_array($cached) && (time() - (int) ($cached['_at'] ?? 0)) < $ttl) {
    unset($cached['_at']);
    json_out(200, $cached, 30);
}

try {
    $out = build();
    file_put_contents($cacheFile, json_encode($out + ['_at' => time()]), LOCK_EX);
    json_out(200, $out, 30);
} catch (\Throwable $e) {
    log_line('stock', ['error' => $e->getMessage()]);
    if (is_array($cached)) {
        unset($cached['_at']);
        json_out(200, $cached + ['stale' => true], 15);
    }
    json_out(503, ['ok' => false, 'error' => 'unavailable']);
}

function build(): array
{
    $base = '/organizers/' . rawurlencode((string) config('pretix.organizer')) . '/events/' . rawurlencode((string) config('pretix.event'));
    $now = time();

    // Admission products a normal visitor can buy (no add-ons, hidden or voucher-only products, group tickets)
    $items = [];
    foreach (pretix_all($base . '/items/') as $it) {
        if (empty($it['active']) || (isset($it['admission']) && !$it['admission'])
            || !empty($it['require_voucher']) || !empty($it['hide_without_voucher'])
            || (isset($it['sales_channels']) && is_array($it['sales_channels']) && !in_array('web', $it['sales_channels'], true))) {
            continue;
        }
        // Group tickets (a minimum of 2 or more per order, or "group" in the name) are not a round: the page shows
        // them as their own deal, from pretix's public product list
        if ((int) ($it['min_per_order'] ?? 0) >= 2 || stripos(pretix_text($it['name'] ?? ''), 'group') !== false) {
            continue;
        }
        $items[(int) $it['id']] = [
            'name' => trim(pretix_text($it['name'] ?? '')),
            'price' => isset($it['default_price']) ? (float) $it['default_price'] : null,
            'from' => !empty($it['available_from']) ? strtotime((string) $it['available_from']) : null,
            'until' => !empty($it['available_until']) ? strtotime((string) $it['available_until']) : null,
            'position' => (int) ($it['position'] ?? 0),
            'quotas' => [],
        ];
    }
    if (!$items) {
        throw new \RuntimeException('no public admission products');
    }

    // Availability per product = its tightest quota
    foreach (pretix_all($base . '/quotas/') as $q) {
        $mine = array_intersect(array_map('intval', (array) ($q['items'] ?? [])), array_keys($items));
        if (!$mine) {
            continue;
        }
        $a = pretix_get($base . '/quotas/' . (int) $q['id'] . '/availability/');
        $size = $a['total_size'] ?? ($q['size'] ?? null);
        $left = isset($a['available_number']) ? (int) $a['available_number'] : null;
        $row = [
            'available' => (bool) ($a['available'] ?? false),
            'left' => $left,
            'size' => $size === null ? null : (int) $size,
        ];
        foreach ($mine as $id) {
            $items[$id]['quotas'][] = $row;
        }
    }

    $rounds = [];
    foreach ($items as $id => $it) {
        if ($it['until'] && $it['until'] < $now) {
            $state = 'ended';
        } elseif ($it['from'] && $it['from'] > $now) {
            $state = 'upcoming';
        } elseif (!$it['quotas'] || in_array(false, array_column($it['quotas'], 'available'), true)) {
            $state = 'sold_out';
        } else {
            $state = 'on_sale';
        }
        // Tightest quota decides how many are left
        $left = null;
        $size = null;
        foreach ($it['quotas'] as $q) {
            if ($q['left'] !== null && ($left === null || $q['left'] < $left)) {
                $left = $q['left'];
                $size = $q['size'];
            }
        }
        $rounds[] = ['id' => $id, 'name' => $it['name'], 'price' => $it['price'], 'state' => $state, 'left' => $left, 'size' => $size,
            'sort' => [stage($it['name']), $it['from'] ?? 0, $it['position'], $id]];
    }
    usort($rounds, static fn ($a, $b) => $a['sort'] <=> $b['sort']);
    // Current = first round on sale; next = the first dated round after it
    $current = null;
    $next = null;
    foreach ($rounds as $i => $r) {
        if ($current === null && $r['state'] === 'on_sale') {
            $current = $i;
        } elseif ($current !== null && $next === null && $r['state'] === 'upcoming') {
            $next = $i;
        }
    }
    if ($current === null) {
        // Between rounds: the first one that hasn't started yet
        foreach ($rounds as $i => $r) {
            if ($r['state'] === 'upcoming') {
                $next = $i;
                break;
            }
        }
    }
    if ($current !== null && $next === null) {
        // No dated next round: the next product after the current one that isn't sold out
        foreach (array_slice($rounds, $current + 1, null, true) as $i => $r) {
            if ($r['state'] !== 'sold_out' && $r['state'] !== 'ended') {
                $next = $i;
                break;
            }
        }
    }

    $out = [
        'ok' => true,
        'currency' => (string) config('pretix.currency'),
        'sold_out' => $current === null && !array_filter($rounds, static fn ($r) => $r['state'] === 'upcoming'),
        'current' => null,
        'next' => null,
        'rounds' => array_map(static fn ($r) => ['name' => $r['name'], 'price' => $r['price'], 'state' => $r['state']], $rounds),
    ];
    if ($current !== null) {
        $r = $rounds[$current];
        $c = ['name' => $r['name'], 'price' => $r['price'], 'first' => $current === 0];
        $showLeft = (int) config('stock.show_left_below');
        $showPct = (int) config('stock.show_percent_from');
        if ($r['left'] !== null && $showLeft > 0 && $r['left'] < $showLeft) {
            $c['left'] = $r['left'];
        }
        if ($r['left'] !== null && $r['size']) {
            $pct = (int) floor(($r['size'] - $r['left']) / $r['size'] * 100);
            if ($pct >= $showPct) {
                $c['percent'] = min(99, $pct);
            }
        }
        $out['current'] = $c;
    }
    if ($next !== null) {
        $from = $items[$rounds[$next]['id']]['from'] ?? null;
        $out['next'] = ['name' => $rounds[$next]['name'], 'price' => $rounds[$next]['price'], 'from' => $from ? date(DATE_ATOM, $from) : null];
    }
    return $out;
}

/** Presale → early → regular → late → door, like the platform's stats page. */
function stage(string $name): int
{
    $n = strtolower($name);
    foreach (['presale' => 0, 'pre-sale' => 0, 'pre sale' => 0, 'early' => 1, 'normal' => 2, 'regular' => 2, 'late' => 3, 'door' => 4] as $word => $stage) {
        if (str_contains($n, $word)) {
            return $stage;
        }
    }
    return 5;
}
