<?php
// go.ascensionfestival.nl — server config (secrets).
//
// Live:  copy this file to /home/ascemrde/ascension-data/go-config.php (outside the web root)
//        and fill it in. It is never deployed from git.
// Local: copy it to go/config.local.php (git-ignored) for `php -S`.
//
// Only include what you change: everything else falls back to the defaults in api/lib.php.

return [
    'meta' => [
        // Events Manager → Data sources → your dataset (pixel) → its ID. Same IDs as metaPixelIds in js/track.js.
        'pixel_ids' => ['1163673416533126'],
        // Events Manager → dataset → Settings → Conversions API → "Generate access token".
        'access_token' => '',
        // While testing: Events Manager → Test events → copy the code (TEST12345). Empty in production.
        'test_event_code' => '',
    ],

    'pretix' => [
        'organizer' => 'starjungle',
        'event' => 'valentines',
        // pretix → Organizer → Teams → a team with "Can view orders" and "Can view event settings"
        // for this event → API tokens. (The platform's read-only token works.)
        'token' => '',
    ],

    'stock' => [
        'show_left_below' => 100,  // "Only N left at this price" below this many (0 = never)
        'show_percent_from' => 60, // "X% of Presale 1 gone" from this percentage (101 = never)
    ],

    'platform' => [
        // Promoters' own links (go.ascensionfestival.nl/p/<code>). The same string as promoters.link_secret in the
        // platform's config.local.php, e.g. `openssl rand -hex 24`. Empty: /p/ links answer "does not open right now".
        'link_secret' => '',
    ],

    'purchase' => [
        'enabled' => false,
        // A long random string, e.g. `openssl rand -hex 24`. Webhook URL: https://go.ascensionfestival.nl/api/pretix?key=<this>
        'webhook_key' => '',
        // Keep 'Purchase': it uses the same event ID as the go page's browser Purchase
        // (purchase.<event>.<ORDER CODE>), so Meta merges them into one.
        'event_name' => 'Purchase',
        // Identifier of a pretix yes/no question like "Ascension may use my order to measure its ads".
        // Set it to only report buyers who said yes. '' = report every paid order.
        'consent_question' => '',
        'events' => ['valentines'],
    ],
];
