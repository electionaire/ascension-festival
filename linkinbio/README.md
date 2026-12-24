# linkinbio.ascensionfestival.nl

Link-in-bio page for **Ascension: Valentines ft. Miguelito**, which replaces linktr.ee/thisisascension.
It's plain HTML, CSS and JS with no build step. The 3D rose uses three.js from jsDelivr, and sending a rose uses `rose.php` (PHP `mail()` on cPanel).

| File | What |
|---|---|
| `index.html`, `js/linkinbio.js` | The link-in-bio page. `TICKETS_URL` (the Valentines Pretix shop) is at the top of `linkinbio.js`. |
| `rose.html` | The card the recipient opens from the email. It also has a `TICKETS_URL` constant. |
| `rose.php` | Sends the rose email and saves it to `roses.csv`. Config is at the top: `FROM_EMAIL`, `DATA_DIR`, limits, `TICKETS_URL`. |
| `js/rose3d.js` | Procedural 3D rose (no model files). |
| `js/ga.js` | GA4 (`G-8E1937HWYZ`, the same property as the main site) and `?s=` source shortcuts. |
| `js/consent.js` | Cookie bar; Google Analytics loads only after Accept. An exact copy of the main site's `consent.js`: change both. |
| `media/` | Hero loop (re-encoded from `assets/hero-valentines.mp4`), logos, gallery thumbs, story poster, rose image. |

## Digital rose: currently OFF

"Send a digital rose" is switched off for the initial release. While it's off, the button and panel are hidden, three.js isn't downloaded, `rose.php` answers 404, and `/rose` redirects home. To turn it back on, change these three places, each marked `ROSE SWITCH`:

1. `index.html`: `<body … data-rose="off">` → `data-rose="on"`
2. `rose.php`: `const ROSE_ENABLED = false;` → `true`
3. `.htaccess`: delete the two `RewriteRule` lines under the `ROSE SWITCH` comment

Then follow "Rose email sender" under *Go live* and test the emailing before announcing it.

## Run locally

```sh
php -S 127.0.0.1:8080 -t linkinbio
```

On localhost nothing goes to GA: events print as `[ga] …` in the console. Roses are not mailed. The email is saved to `$TMPDIR/ascension-rose-outbox/`, the CSV to `$TMPDIR/ascension-rose-data/roses.csv`, and the success screen links to the card.

## Go live (one-time)

1. **cPanel → Domains → Create a new domain**: `linkinbio.ascensionfestival.nl`, uncheck "share document root", and set the document root to `ascensionfestival.nl/linkinbio`. The existing `.cpanel.yml` already copies this folder there on deploy.
2. **Cloudflare DNS**: add `CNAME linkinbio → ascensionfestival.nl`, proxied (orange cloud). Universal SSL covers it.
3. **Videos**: `.gitignore` excludes `*.mp4`, so force-add them:
   `git add -f linkinbio/media/hero.mp4`
4. **Rose email sender**: create the mailbox or forwarder `rose@ascensionfestival.nl` in cPanel. Then check that the domain's SPF record (Cloudflare DNS TXT) includes the cPanel server, and turn on DKIM in cPanel → Email Deliverability. Without these, roses land in spam.
5. Point the Instagram bio link at `https://linkinbio.ascensionfestival.nl/?s=bio`.

## Collected emails

Every rose sent adds a row to `/home/ascemrde/ascension-data/roses.csv`. That's outside every web root, so it can't be downloaded from the site. Get it via cPanel → File Manager.

Columns: `sent_at, sender_name, sender_email, sender_optin, recipient_email, note, source, env`

- `sender_optin = yes` means the sender ticked "Keep me posted on Ascension events and ticket drops". Only those senders have agreed to marketing emails.
- Recipients didn't sign up themselves. Under GDPR, use their address for the rose and the campaign stats, not for newsletters, unless they opt in themselves (for example by buying a ticket).
- Add a line about the rose campaign to the privacy policy at /legal: what's stored, why, and for how long.

## Source shortcuts (`?s=`)

Use these instead of long UTM strings. `ga.js` turns them into `utm_source/medium/content` with `utm_campaign=valentines-2027`.

| Where | Link |
|---|---|
| Instagram bio | `/?s=bio` |
| Instagram story link sticker | `/?s=story` |
| Instagram DM | `/?s=dm` |
| TikTok bio | `/?s=tiktok` |
| WhatsApp | `/?s=whatsapp` |
| QR code / flyer / poster | `/?s=qr`, `/?s=flyer`, `/?s=poster` |

Any other value works too (it becomes `utm_source`). Real `utm_*` parameters always win.

## GA4 events

| Event | When | Params |
|---|---|---|
| `page_view` | auto | `content_group=linkinbio` |
| `link_click` | any link | `link_id`, `link_text`, `link_url`, `link_position`, `outbound` |
| `ticket_click` | any ticket button | same as above |
| `share` | share button | `method` = `web_share` / `copy_link` |
| `rose_open` | rose sheet opened | `source` = `fab` (corner) / `card` (panel) / `link` / `send_back` |
| `rose_send` / `rose_sent` / `rose_error` | rose form | `anonymous`, `has_note`, `optin`, `reason` |
| `rose_view` | recipient opens their card | `anonymous`, `has_note` |

No email addresses, names or notes are ever sent to GA (they only go to `roses.csv`). The card's name and note live in the URL `#fragment`, which never reaches the server or GA.

**Setup in GA4 (Admin):**
- *Events → mark as key event*: `ticket_click`, `rose_sent`.
- *Custom definitions → create event-scoped dimensions*: `link_id`, `link_position`, `source`, `method`, `page_type`.
- *Data streams → Configure tag settings → Configure your domains*: add `ascensionfestival.nl` and `linkinbio.ascensionfestival.nl`, so clicks from the bio page to the website don't show up as self-referrals.
- To see events live, open `linkinbio.ascensionfestival.nl/?ga_debug=1` and go to *Admin → DebugView*.
