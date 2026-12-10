# go.ascensionfestival.nl

The landing page for paid ads (Meta, TikTok and others). It has one job: someone has just watched an ad, and the page gets them to tickets in one tap.

It's plain HTML, CSS and JS with no build step, plus three small PHP endpoints. Tickets are sold on pretix (`tickets.ascensionfestival.nl/valentines/`).

| File | What |
|---|---|
| `index.html` | The page. The first screen holds the hook, the live price and the ticket button. Below it: crowd photos, three facts, the ticket rounds, FAQ and a last call. |
| `js/track.js` | Consent, GA4, the Meta Pixel and the Conversions API relay. **`metaPixelIds` is at the top.** |
| `js/go.js` | Page logic: ad-matched copy (`?v=`), the live ticket round, countdown, sticky ticket bar and funnel events. **`EVENT` and `VARIANTS` are at the top.** |
| `api/e.php` → `/api/e` | Conversions API relay. Adds IP and user agent, validates, and forwards to Meta. |
| `api/stock.php` → `/api/stock` | The live ticket round, price and scarcity from pretix, cached for 60 s. |
| `api/pretix.php` → `/api/pretix` | pretix webhook. Each paid order becomes a Meta `Purchase`. |
| `api/lib.php` | Shared code. Blocked from the web. |
| `config.example.php` | Template for the server secrets (see "Go live"). |
| `media/` | Hero loop, made from `assets/hero-miguelito.mp4` and reordered so it opens on Miguelito's face. Poster, crowd photos and logos. |

## Go live (one-time)

1. **Cloudflare DNS**: add `CNAME go → ascensionfestival.nl`, proxied (orange cloud).
2. **cPanel → Domains → Create a new domain**: `go.ascensionfestival.nl`. Untick "share document root" and set the document root to `public_html/go`. The existing `.cpanel.yml` already copies this folder there on deploy.
3. **Video**: `.gitignore` excludes `*.mp4`, so force-add them once: `git add -f go/media/hero*.mp4`. There are three encodes of the same 720×1024 clip; the page picks the smallest one the device plays: `hero-av1.mp4` (1.2 MB), `hero-hevc.mp4` (1.4 MB, every iPhone), `hero.mp4` (H.264, 1.6 MB, fallback). After replacing a video or poster, bump its `?v=` in `index.html` (and `css/go.css` for the poster).
4. **Meta**: in Events Manager, create a dataset (pixel) or use the existing one. Then:
   - Put its ID in `js/track.js` → `metaPixelIds: ['…']`.
   - Generate a Conversions API access token: dataset → Settings → Conversions API → *Generate access token*.
   - Domain verification: Business settings → Brand safety → Domains → verify `ascensionfestival.nl`. This covers every subdomain.
5. **Server secrets**: copy `config.example.php` to `/home/ascemrde/ascension-data/go-config.php` via cPanel → File Manager, and fill in:
   - `meta.pixel_ids` and `meta.access_token`
   - `pretix.token`: a token of a team that can view orders and event settings. The platform's read-only token works.
   - `purchase.*`: see the Purchase section below.

   This file is outside the web root and never in git.
6. **Test**: open `https://go.ascensionfestival.nl/?debug=1&meta_test=TEST12345`, using the code from Events Manager → *Test events*. Accept cookies, tap the ticket button, and check that each event arrives twice, once from the browser and once from the server, and is shown as deduplicated.

## Ad URLs

Use this as the ad's **website URL**, and set **URL parameters** in Ads Manager (ad level → Tracking → URL parameters → *Build a URL parameter*):

```
https://go.ascensionfestival.nl/?v=miguelito
```
```
utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{adset.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}&placement={{placement}}&site={{site_source_name}}
```

Meta adds `fbclid` itself. Every event then carries the campaign, ad set, ad, placement and copy variant, so you can build custom conversions and audiences per ad.

### Copy variants (`?v=`)

Match the headline to the ad, so the page continues what the viewer just saw:

| `?v=` | Headline |
|---|---|
| *(none)* or `miguelito` | The smallest DJ in Europe. *Live in Eindhoven.* |
| `valentines` / `date` | Bring your Valentine. *Or find one.* |
| `price` / `presale` | €8.99. *The cheapest we'll ever be.* While the first round is on sale; after that, "{Round}: {price}. *Before it goes up again.*" |

Add or edit them in `VARIANTS` in `js/go.js`. Only these fixed texts can appear: nothing from the URL is put on the page.

## Checkout on the page

The ticket buttons don't leave the page. The visitor picks a quantity (1–10) in the offer box, taps the button, and the page:

1. reserves the cart straight on pretix (the same call pretix's own widget uses, without loading its 250 KB script);
2. opens pretix's checkout in a sheet over the page (full screen on phones, a centred window on desktop), already on the contact-details step.

Payment, the order and the ticket email all stay with pretix. Our cookie choice is passed along, so pretix only shows its own cookie banner when the visitor hasn't chosen on this page. If the reservation fails (sold out, network), the sheet shows pretix's message and a link to the shop. A Ctrl/Cmd-click on a button still opens the normal shop.

## Live ticket round

`/api/stock` reads pretix, so the page always shows the round that's actually on sale. It updates every minute.

- **Price and round**: shown in the offer box, the sticky bar and the headline when `?v=price` is used.
- **Scarcity**: "Only N left at this price" shows when fewer than `stock.show_left_below` remain (default 100). The bar shows the percentage sold from `stock.show_percent_from` (default 60%). A slow round never shows a large number left.
- **Between rounds**: if a round sells out and the next has a start date, the box says when it goes on sale.
- **Sold out**: the button becomes "Join the waiting list" (pretix's waiting list).
- **No token or pretix down**: the page shows `EVENT.fallback` from `js/go.js` (Presale 1 · €8.99). Update that when a round changes, until the token is in.

## Meta: what gets sent

| Event | Type | When | Notable parameters |
|---|---|---|---|
| `PageView` | standard | page load | ad attribution (below) |
| `ViewContent` | standard | offer shown | `content_ids: ['valentines']`, `value`, `currency`, `ticket_round` |
| `EngagedVisit` | custom | 10 s of attention + scroll or tap (once) | `seconds`, `scroll` |
| `ScrollDepth` | custom | 50% and 90% | `percent` |
| `TimeOnPage` | custom | 30 s and 60 s visible | `seconds` |
| `SectionView` | custom | proof / facts / ladder / faq / final seen | `section` |
| `FaqOpen` | custom | a question opened | `question` |
| `InitiateCheckout` | standard | any ticket button | `value`, `currency`, `num_items`, `ticket_round`, `cta` (hero/sticky/final), `seconds_on_page` |
| `CheckoutStep` | custom | each pretix step inside the checkout | `step`, `step_number` |
| `CheckoutComplete` | custom | pretix shows the order / thank-you page | `value`, `num_items` |
| `CheckoutClosed` | custom | checkout closed before finishing | `last_step`, `seconds` |
| `Purchase` | standard | pretix order paid (server only) | `value` (order total), `num_items`, `contents`, `order_id` |

Every browser event also carries the ad attribution: `utm_*`, `campaign_id`, `adset_id`, `ad_id`, `placement`, `site`, `variant` and `click` (meta/google/tiktok).

**How it works:**
- **Pixel + Conversions API with deduplication.** Every event goes out from the browser (`fbq`) and from the server (`/api/e`) with the same `event_id`, so Meta counts it once. Ad blockers and Safari stop the pixel but not `/api/e`.
- **Match quality.** Server events carry IP, user agent, `fbp`, `fbc` and a hashed first-party `external_id`. `fbc` is built from `fbclid` straight away, so the ad click is kept even if the pixel never loads.
- **Shared cookies.** `_fbp` and `_fbc` are set on `.ascensionfestival.nl`, so a Meta pixel on `tickets.ascensionfestival.nl` sees the same browser.
- **Automatic events off.** `autoConfig` is disabled, so Meta doesn't scrape buttons or invent events.
- **Logging.** Every Conversions API call is logged without personal data in `/home/ascemrde/ascension-data/go-logs/capi-YYYY-MM.log`: events, HTTP status, `events_received`, `fbtrace_id` and any error.

### Purchase (pretix → Meta)

The purchase happens on pretix, not on this page, so there are two ways to give Meta the `Purchase`. Use one of them, or both with different names.

1. **pretix's own Meta integration**, recommended if your pretix plan has it. It fires `Purchase` in the browser on the thank-you page. Because this page already set `_fbp` and `_fbc` on `.ascensionfestival.nl`, Meta links it to the same visitor and the same ad click. pretix shows its own cookie banner for it.
2. **The webhook here** (`/api/pretix`), server-side. Set it up like this:
   - Set `purchase.enabled = true` and a long random `purchase.webhook_key` (`openssl rand -hex 24`).
   - pretix → Organizer *starjungle* → Webhooks → Create:
     - URL: `https://go.ascensionfestival.nl/api/pretix?key=<webhook_key>`
     - Events: Valentines, or all events
     - Action types: **Order marked as paid**

   **What it sends:** each paid order once, with the order total, tickets, and the buyer's email, phone, name, postcode, city and country, SHA-256 hashed. Test-mode and cancelled orders are skipped.

   **Limits:** pretix doesn't share the buyer's browser, so Meta requires `action_source: other` instead of `website`. Meta matches it by the hashed customer data only.

**If you use both**, rename the webhook's event so purchases aren't counted twice: `purchase.event_name = 'TicketPurchaseServer'`.

**Consent for purchases:** sharing hashed buyer data with Meta for ad measurement is personal data processing, so mention it in the privacy policy. The cleanest setup is a yes/no question in the pretix checkout, for example "Ascension may use my order to measure its ads". Put its identifier in `purchase.consent_question`, and only buyers who said yes are reported.

### Suggested setup in Ads Manager

- **Optimise for** `Purchase` once it has around 50 a week. Until then, use `InitiateCheckout`.
- **Custom conversions** (Events Manager → Custom conversions):
  - "Ticket click from Stories": `InitiateCheckout` where `placement` contains `stories`.
  - Per copy variant: `InitiateCheckout` where `variant` = `price`.
- **Retargeting audiences** (Audiences → Custom audience → Website):
  - Hot: `InitiateCheckout` in the last 7 days, excluding `Purchase`. Message: "Still thinking? Presale ends soon."
  - Warm: `EngagedVisit` or `ScrollDepth` ≥ 50 in the last 14 days, excluding `InitiateCheckout`.
  - Exclude `Purchase` (last 60 days) from all prospecting.
- **Lookalike**: from `Purchase`, or from `InitiateCheckout` while purchases are few.

## Consent

Under the Dutch Telecommunicatiewet / GDPR, marketing cookies need consent first. Until the visitor taps **Accept**:
- nothing is sent to Meta and no marketing cookies are set;
- GA4 runs in Consent Mode v2 (cookieless pings);
- events are held in memory, and if the visitor accepts, they're sent with their original time.

If the visitor declines, the queue is dropped. The banner is small and sits at the bottom, and the ticket button moves up so it's never covered. "Cookie settings" in the footer reopens it. The choice is stored in `asc_consent` on `.ascensionfestival.nl` for 180 days.

Add a section to the privacy policy at /legal covering the Meta Pixel, the Conversions API, GA4, and the pretix purchase reporting if you use it.

## GA4

Same property as the main site (`G-8E1937HWYZ`), with `content_group=go`. Funnel events: `view_item`, `begin_checkout`, `engaged_visit`, `scroll_depth`, `time_on_page`, `section_view`, `faq_open`, `link_click`, `consent_choice`.

To set up in GA4: mark `begin_checkout` as a key event, and create event-scoped dimensions for `variant`, `cta`, `ticket_round`, `placement` and `ad_id`.

## URL switches

| | |
|---|---|
| `?debug=1` | Logs every event to the browser console. |
| `?meta_test=TEST12345` | Sends Conversions API events to Events Manager → *Test events*. |
| `?v=<variant>` | Copy variant (see above). |

## Run locally

```sh
cp go/config.example.php go/config.local.php   # git-ignored; fill in what you want to test
php -S 127.0.0.1:8088 -t go go/dev-router.php
```

On localhost nothing loads from Google or Meta. Events print as `[track] …` in the console, and `/api/e` runs as a dry run: the payload it would send is written to `$TMPDIR/ascension-go-data/go-logs/last-capi-payload.json`.
