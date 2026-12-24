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
| `api/p.php` → `/p/<code>` | A promoter's own link: straight to the ticket shop with their code (see "Promoter links"). |
| `api/lib.php` | Shared code. Blocked from the web. |
| `config.example.php` | Template for the server secrets (see "Go live"). |
| `media/` | Hero loop, made from `assets/hero-miguelito.mp4` and reordered so it opens on Miguelito's face. Poster, crowd photos (`crowd-N.webp` 480×640 crops for the strip, `crowd-N-full.webp` full frame for the photo viewer, from `assets/gallery/` cf4, cf12, cf16, cf38, cf46, cf49, cf52, cf81) and logos. |

## Go live (one-time)

1. **Cloudflare DNS**: add `CNAME go → ascensionfestival.nl`, proxied (orange cloud).
2. **cPanel → Domains → Create a new domain**: `go.ascensionfestival.nl`. Untick "share document root" and set the document root to `public_html/go`. The existing `.cpanel.yml` already copies this folder there on deploy.
3. **Video**: `.gitignore` excludes `*.mp4`, so force-add them once: `git add -f go/media/hero*.mp4`. There are three encodes of the same full-resolution 1080×1536 clip, lightly sharpened; the page picks the smallest one the device plays: `hero-av1.mp4` (2.3 MB), `hero-hevc.mp4` (2.8 MB, every iPhone), `hero.mp4` (H.264, 3.8 MB, fallback). If you swap the clip, update the codec strings in `heroVideo()` in `js/go.js` to the new files' levels. After replacing a video or poster, bump its `?v=` in `index.html` (and `css/go.css` for the poster).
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

## Promoter links

Promoters share `go.ascensionfestival.nl/p/<code>` (their page on the platform shows it). `api/p.php` asks the platform server to server which promoter code the link is for (`GET <platform.url>/api/promoter-links/<code>` with the header `X-Link-Key: <platform.link_secret>`), and sends the visitor straight to the pretix shop with the code filled in. The platform counts the click for that promoter (not link previews or bots). The landing page, GA, the Meta Pixel and the Conversions API never run for these visits, so promoter traffic stays out of the Meta ads numbers. Promoter sales are counted by their code in pretix.

Setup: put the same random string (`openssl rand -hex 24`) in `go-config.php` as `platform.link_secret` and in the platform's `config.local.php` as `promoters.link_secret`. Until the platform has it, promoters keep their old platform links, which keep working.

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
| `group` / `friends` | Bring the crew. *€16 each.* (the group ticket's price), with 4 picked. Without a group ticket on sale, the default headline. |

Add or edit them in `VARIANTS` in `js/go.js`. Only these fixed texts can appear: nothing from the URL is put on the page.

## Group tickets

A pretix product with a minimum of 2 or more per order, or "group" in its name, is a group ticket. It is never the main offer. The single ticket on sale stays the headline price and the ticket button. The group deal comes second:

- **In the offer box**, under the price: "Group 4+ · €16 each · save 20% · Add friends +". Tapping it picks 4. At 3 tickets it says "Add 1 more: €16 each for all 4".
- **From 4 tickets on**, the order is the group ticket by itself. The box shows the old price struck through, "Group price · You save €16", and the button total drops. Going back under 4 returns to the single ticket.
- **Under the ticket rounds**, a "Coming with friends?" block with its own button for 4 group tickets, plus a FAQ entry. Both only show while a group ticket is on sale and costs less than the single ticket.
- `/api/stock` leaves group tickets out of the rounds, so "Every round costs more" stays true.
- Events: `group_price` (switched to the group price, `via` stepper or offer), and `group: true/false` on `quantity` and `ticket_tap`. Meta's events carry the group price as `item_price`.

The percentage and prices come from pretix (the single ticket on sale now against the group ticket), so they follow the rounds by themselves: €16 against Regular at €28 shows "save 42%".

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
- **Before pretix answers**: grey placeholders, never a price. The page only ever shows the price of the round pretix has on sale; sold-out rounds show no price (also in the ladder).
- **No token**: pretix's public product list still gives the round on sale, whether it is the first round (no cheaper round sold out) and the next round (the cheapest one that opens later).
- **pretix down**: no price and no offer box; the button opens the shop.

## Meta: what gets sent

Standard events use Meta's own names and parameters, so they can be used for optimisation as they are. Every product field is the same in every event and in the pretix webhook: `content_ids: ['valentines']`, `content_type: 'product'`, `contents: [{ id: 'valentines', quantity, item_price }]`, `currency: 'EUR'`, `value` as a number.

| Event | Type | When | Parameters besides the product fields |
|---|---|---|---|
| `PageView` | standard | page load | ad attribution (below) |
| `ViewContent` | standard | offer shown | `value` (one ticket), `ticket_round` |
| `AddToCart` | standard | tickets reserved on pretix after a ticket button | `value` (total), `cta` (hero/sticky/final) |
| `InitiateCheckout` | standard | pretix checkout open (pretix's own `begin_checkout`) | `value`, `num_items` |
| `AddPaymentInfo` | standard | payment method chosen in pretix | `value`, `payment_type` |
| `Purchase` | standard | order placed: pretix's confirmation inside the checkout window | `value` (order total), `num_items`, `order_id`; event ID `purchase.valentines.<ORDER CODE>` |
| `EngagedVisit` | custom | 10 s of attention + scroll or tap (once) | `seconds`, `scroll` |
| `ScrollDepth` | custom | 50% and 90% | `percent` |
| `TimeOnPage` | custom | 30 s and 60 s visible | `seconds` |
| `SectionView` | custom | proof / facts / ladder / faq / final seen | `section` |
| `FaqOpen` | custom | a question opened | `question` |
| `PhotoView` | custom | a crowd photo opened full screen | `photo` (1–8) |
| `CheckoutClosed` | custom | checkout window closed before an order | `last_step`, `seconds` |

GA4 gets the same funnel as ecommerce events (`view_item`, `add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase` with `transaction_id`), plus `ticket_tap`, `checkout_progress` (each pretix step) and `checkout_closed`.

Every browser event also carries the ad attribution: `utm_*`, `campaign_id`, `adset_id`, `ad_id`, `placement`, `site`, `variant` and `click` (meta/google/tiktok).

**How it works:**
- **Pixel + Conversions API with deduplication.** Every event goes out from the browser (`fbq`) and from the server (`/api/e`) with the same `event_id`, so Meta counts it once. Ad blockers and Safari stop the pixel but not `/api/e`.
- **Match quality.** Server events carry IP, user agent, `fbp`, `fbc` and a hashed first-party `external_id`. `fbc` is built from `fbclid` straight away, so the ad click is kept even if the pixel never loads.
- **Shared cookies.** `_fbp` and `_fbc` are set on `.ascensionfestival.nl`, so a Meta pixel on `tickets.ascensionfestival.nl` sees the same browser.
- **Automatic events off.** `autoConfig` is disabled, so Meta doesn't scrape buttons or invent events.
- **Logging.** Every Conversions API call is logged without personal data in `/home/ascemrde/ascension-data/go-logs/capi-YYYY-MM.log`: events, HTTP status, `events_received`, `fbtrace_id` and any error.

### Purchase (pretix → Meta)

pretix has the same pixel (1163673416533126) set up in its tracking settings. On its own shop it sends `PageView`, `InitiateCheckout` (without value) and `Purchase`. Its events show up in Events Manager with event IDs starting `ob3_plugin-set`.

**Inside the go checkout window, this page sends those events instead.** pretix passes its checkout events to the page (`begin_checkout`, `add_payment_info`, `purchase` with the order code and total). The page turns them into Meta standard events and sends each one from the browser and from the server under one event ID. pretix is given the visitor's cookie choice without Meta, so its copy of the pixel stays quiet in the window and nothing is counted twice. People who buy on tickets.ascensionfestival.nl directly are still tracked by pretix's pixel.

Keep the pixel in pretix's tracking settings: that is what makes pretix pass its checkout events to the page. Visitors who haven't answered the cookie banner on this page get pretix's own banner in the checkout; if they accept there, pretix's pixel sends their events.

**Checks on Purchase** (`/api/e`): the event ID must be `purchase.<event>.<ORDER CODE>`, with value and currency. With a pretix API token the order is looked up first: the real total and ticket count are sent, and unknown, cancelled and test-mode orders are dropped.

**The webhook** (`/api/pretix`, optional, the most complete Purchase): when pretix marks an order paid, the server sends `Purchase` with the **same event ID**, so Meta merges it with the browser's. It adds the buyer's email, phone, name, postcode, city and country, SHA-256 hashed. If the order came through go, `/api/e` kept the buyer's browser identifiers (fbp, fbc, IP, user agent) for 7 days, and the webhook adds them and sends as `website`. Otherwise it sends as `other`. Set it up like this:
   - Set `purchase.enabled = true` and a long random `purchase.webhook_key` (`openssl rand -hex 24`).
   - pretix → Organizer *starjungle* → Webhooks → Create:
     - URL: `https://go.ascensionfestival.nl/api/pretix?key=<webhook_key>`
     - Events: Valentines, or all events
     - Action types: **Order marked as paid**

**Consent for purchases:** sharing hashed buyer data with Meta for ad measurement is personal data processing, so mention it in the privacy policy. The cleanest setup is a yes/no question in the pretix checkout, for example "Ascension may use my order to measure its ads". Put its identifier in `purchase.consent_question`, and only buyers who said yes are reported.

### Ad labels for the platform (which ad sold which ticket)

When pretix confirms an order inside the checkout window, the page posts `{order_code, event_slug, attribution}` (the `utm_*`, `ad_id`, `adset_id`, `campaign_id`, `placement` and `variant` of this visit's URL) to `https://platform.ascensionfestival.nl/api/attribution`, with `fetch` keepalive, as text/plain, without cookies. This happens whatever the cookie choice and nothing is set on or read from the device for it; the platform keeps no IP, name or email and only counts labels for orders pretix really has. The results are on the platform under *Meta ads → Results*. **Not covered:** visits without labels in the URL, purchases after the fallback that opens the shop itself (`location.href`, Ctrl/Cmd-click), and people who buy on tickets.ascensionfestival.nl directly. Whether this needs consent under the Dutch Telecommunicatiewet / GDPR is to be checked; mention it in the privacy policy.

### Suggested setup in Ads Manager

- **Optimise for** `Purchase` once it has around 50 a week. Until then, use `InitiateCheckout` or `AddToCart`.
- **Custom conversions** (Events Manager → Custom conversions):
  - "Tickets reserved from Stories": `AddToCart` where `placement` contains `stories`.
  - Per copy variant: `Purchase` where `variant` = `price`.
- **Retargeting audiences** (Audiences → Custom audience → Website):
  - Hot: `InitiateCheckout` in the last 7 days, excluding `Purchase`. Message: "Still thinking? Presale ends soon."
  - Warm: `EngagedVisit` or `ScrollDepth` ≥ 50 in the last 14 days, excluding `InitiateCheckout`.
  - Exclude `Purchase` (last 60 days) from all prospecting.
- **Lookalike**: from `Purchase`, or from `InitiateCheckout` while purchases are few.

## Consent

Under the Dutch Telecommunicatiewet / GDPR, marketing cookies need consent first. Until the visitor taps **Accept**:
- nothing is sent to Meta or Google, Google's script is not loaded, and no marketing or analytics cookies are set;
- events are held in memory, and if the visitor accepts, they're sent then (Meta gets their original time).

If the visitor declines, the queue is dropped.

The banner is not shown on arrival. It opens when the visitor taps a ticket button and hasn't chosen yet: a sheet over the page (bottom sheet on phones, a centred card on computers). **Accept** and **No thanks** have the same size and the same look, and **both go on to the checkout**: accepting is never needed to buy. Keep it that way: the Dutch AP treats a hidden, smaller, fainter or less prominent refuse option as a misleading cookie banner. "Cookie settings" in the footer reopens it; Esc only closes it once a choice has been made. The choice is stored in `asc_consent` on `.ascensionfestival.nl` for 180 days.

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
