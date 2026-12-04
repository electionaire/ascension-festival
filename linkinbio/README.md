# linkinbio.ascensionfestival.nl

Link-in-bio page that replaces linktr.ee/thisisascension. It's plain HTML, CSS and JS with no build step.

## What's live now: "Season 2 coming soon"

This is the pre-announcement teaser. It gives nothing away, only subtle hints:
- a heavily blurred pink moonlight loop (`media/glow.mp4`, made from the Valentines hero)
- a tiny glinting disco-tile heart
- "02 · 2027"
- the line "Don't come alone."

| File | What |
|---|---|
| `index.html`, `js/soon.js` | The coming-soon page |
| `js/ga.js` | GA4 (`G-8E1937HWYZ`, the same property as the main site) and `?s=` source shortcuts. Campaign: `season2-teaser`. |
| `css/linkinbio.css` | Styles, shared with the Valentines version |

## Announcement day: switch to the Valentines page

The full Valentines version is saved on the git branch **`linkinbio-valentines`**: the lockup, hero loop, countdown, tickets and gallery, plus the "Send a digital rose" feature, which is switched off. Nothing from it is on the server until you restore it:

```sh
git checkout linkinbio-valentines -- linkinbio   # brings the Valentines files back
git rm -r --cached linkinbio/js/soon.js linkinbio/media/glow.mp4 linkinbio/media/glow-poster.jpg linkinbio/media/og-soon.jpg  # optional cleanup
git add -f linkinbio/media/hero.mp4               # .gitignore skips *.mp4
```

That branch's README covers the ticket link (`TICKETS_URL`), the rose switch and email testing.

## Run locally

```sh
php -S 127.0.0.1:8080 -t linkinbio
```

On localhost nothing goes to GA: events print as `[ga] …` in the browser console.

## Go live (one-time)

1. **cPanel → Domains → Create a new domain**: `linkinbio.ascensionfestival.nl`, uncheck "share document root", and set the document root to `ascensionfestival.nl/linkinbio`. The existing `.cpanel.yml` already copies this folder there on deploy.
2. **Cloudflare DNS**: add `CNAME linkinbio → ascensionfestival.nl`, proxied (orange cloud). Universal SSL covers it.
3. **Videos**: `.gitignore` excludes `*.mp4`, so force-add: `git add -f linkinbio/media/glow.mp4`
4. Point the Instagram bio link at `https://linkinbio.ascensionfestival.nl/?s=bio`.

## Source shortcuts (`?s=`)

`ga.js` turns these into `utm_source/medium/content`.

| Where | Link |
|---|---|
| Instagram bio | `/?s=bio` |
| Instagram story link sticker | `/?s=story` |
| Instagram DM | `/?s=dm` |
| TikTok bio | `/?s=tiktok` |
| WhatsApp | `/?s=whatsapp` |
| QR code / flyer / poster | `/?s=qr`, `/?s=flyer`, `/?s=poster` |

## GA4 events

| Event | When | Params |
|---|---|---|
| `page_view` | auto | `content_group=linkinbio` |
| `link_click` | any link | `link_id`, `link_text`, `link_url`, `link_position`, `outbound` |
| `share` | share button | `method` = `web_share` / `copy_link` |

**Setup in GA4 (Admin):**
- *Custom definitions → create event-scoped dimensions*: `link_id`, `link_position`, `method`, `page_type`.
- *Data streams → Configure tag settings → Configure your domains*: add `ascensionfestival.nl` and `linkinbio.ascensionfestival.nl`.
- To see events live, open `linkinbio.ascensionfestival.nl/?ga_debug=1` and go to *Admin → DebugView*.
