// linkinbio.js — Ascension: Valentines link-in-bio
// GA4 events sent from here (see README.md in this folder for the full list):
//   link_click, ticket_click, share,
//   rose_open, rose_send, rose_sent, rose_error

// ── Event config ─────────────────────────────────────────────────────────
// The ticket page, not the shop: it keeps the labels, so the platform counts these sales as organic
const TICKETS_URL = 'https://go.ascensionfestival.nl/?utm_source=instagram&utm_medium=organic';
const DOORS = new Date('2027-02-19T23:30:00+01:00');
const CLOSE = new Date('2027-02-20T04:00:00+01:00');
const EVENT_TITLE = 'Ascension: Valentines ft. Miguelito';
const SITE_URL = 'https://linkinbio.ascensionfestival.nl/';

const $ = (sel, root = document) => root.querySelector(sel);
const track = (name, p) => window.track && window.track(name, p);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = !!(navigator.connection && navigator.connection.saveData);

document.querySelectorAll('[data-track^="tickets"]').forEach(a => { a.href = TICKETS_URL; });
$('#yr').textContent = new Date().getFullYear();

// ── Background: Valentines hero loop (poster only on Save-Data / reduced motion) ──
(function heroVideo() {
  const v = $('#bgVideo');
  if (!v || reduceMotion || saveData) return;
  v.muted = true; v.defaultMuted = true;
  v.src = v.dataset.src;
  const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  // iOS Low Power Mode blocks autoplay: start on the first touch instead
  const evs = ['touchstart', 'pointerdown', 'click', 'keydown'];
  let stopped = false; // the visitor pressed pause: nothing but the button starts it again
  const kick = () => { if (v.paused && !stopped) play(); };
  evs.forEach(e => addEventListener(e, kick, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
  v.addEventListener('playing', () => {
    v.classList.add('is-playing');
    evs.forEach(e => removeEventListener(e, kick));
    btn.hidden = false;
  }, { once: true });
  const btn = $('#videoBtn');
  btn.addEventListener('click', () => {
    stopped = !stopped;
    if (stopped) v.pause(); else play();
    btn.setAttribute('aria-label', stopped ? 'Play background video' : 'Pause background video');
    btn.querySelector('path').setAttribute('d', stopped ? 'M8 5v14l11-7z' : 'M7 5h3v14H7zM14 5h3v14h-3z');
  });
  play(); // autoplay blocked → poster stays until the first touch
})();

// Dim the background as the visitor scrolls into the links
(function scrollDim() {
  const bg = document.querySelector('.bg');
  let raf = 0;
  const set = () => { raf = 0; bg.style.setProperty('--dim', Math.min(1, scrollY / (innerHeight * 0.75)).toFixed(3)); };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(set); }, { passive: true });
  set();
})();

// ── Sticky ticket bar: shown whenever the main ticket button is off screen ──
(function ticketBar() {
  const bar = $('#ticketBar'), main = $('#mainCta');
  if (!bar) return;
  const set = (on) => {
    bar.classList.toggle('show', on);
    bar.inert = !on;
    if (on) bar.removeAttribute('aria-hidden'); else bar.setAttribute('aria-hidden', 'true');
  };
  if (!main || !('IntersectionObserver' in window)) { set(true); return; }
  new IntersectionObserver(([e]) => set(!e.isIntersecting)).observe(main);
})();

// ── Countdown to doors ───────────────────────────────────────────────────
(function countdown() {
  const box = $('#countdown'), note = $('#countdownNote');
  const cells = {};
  box.querySelectorAll('b').forEach(b => { cells[b.dataset.k] = b; });
  const pad = n => String(n).padStart(2, '0');
  function tick() {
    const now = Date.now();
    if (now >= CLOSE) {
      box.hidden = true; note.hidden = false;
      note.textContent = "That's a wrap — thank you for an unforgettable Valentines 💗";
      return false;
    }
    if (now >= DOORS) {
      box.hidden = true; note.hidden = false;
      note.textContent = 'Happening right now at Vibes Eindhoven 💗';
      return true;
    }
    const d = DOORS - now;
    cells.d.textContent = Math.floor(d / 864e5);
    cells.h.textContent = pad(Math.floor(d / 36e5) % 24);
    cells.m.textContent = pad(Math.floor(d / 6e4) % 60);
    cells.s.textContent = pad(Math.floor(d / 1e3) % 60);
    return true;
  }
  if (tick()) { const t = setInterval(() => { if (!tick()) clearInterval(t); }, 1000); }
})();

// ── Click tracking for every [data-track] link ───────────────────────────
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-track]');
  if (!a) return;
  const id = a.dataset.track;
  const href = a.getAttribute('href') || '';
  let outbound = false;
  try { outbound = new URL(href, location.href).hostname !== location.hostname; } catch (_) {}
  const params = {
    link_id: id,
    link_text: (a.querySelector('.tt, .t') || a).textContent.trim().slice(0, 60),
    link_url: href.startsWith('http') ? href : new URL(href, location.href).pathname,
    link_position: a.dataset.pos || '',
    outbound,
  };
  track('link_click', params);
  if (id.startsWith('tickets')) track('ticket_click', { ...params, event_name_label: EVENT_TITLE });
});

// ── Toast ────────────────────────────────────────────────────────────────
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ── Share ────────────────────────────────────────────────────────────────
$('#shareBtn').addEventListener('click', async () => {
  const data = { title: EVENT_TITLE, text: 'Ascension: Valentines ft. Miguelito — Fri 19 Feb, Vibes Eindhoven 💗', url: SITE_URL + '?s=share' };
  if (navigator.share) {
    try { await navigator.share(data); track('share', { method: 'web_share', content_type: 'linkinbio' }); }
    catch (_) { /* cancelled */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(data.url);
    toast('Link copied 💗');
    track('share', { method: 'copy_link', content_type: 'linkinbio' });
  } catch (_) { toast(data.url); }
});

// ── Dialog helpers ───────────────────────────────────────────────────────
function wireDialog(dlg, onClose) {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  dlg.addEventListener('close', () => onClose && onClose());
}

// ── Send a digital rose ──────────────────────────────────────────────────
// Switched by <body data-rose="on|off"> in index.html. When off, none of this runs
// and three.js is never downloaded.
const ROSE_ON = document.body.dataset.rose !== 'off';
if (ROSE_ON) {
  const rose = { fab: null, card: null, sheet: null, mod: null };
  function loadRoseModule() {
    return (rose.mod ||= import('./rose3d.js').catch((err) => { console.warn('3D rose unavailable', err); return null; }));
  }
  function fallbackRose(canvas) {
    const f = document.createElement('span');
    f.className = 'fallback'; f.textContent = '🌹';
    canvas.replaceWith(f);
  }

  // The corner button's and the panel's roses spin as soon as three.js is in (after first paint)
  (function mountSmallRoses() {
    const start = () => loadRoseModule().then(m => {
      const fc = $('#fabCanvas'), cc = $('#cardCanvas');
      rose.fab = m && m.mountRose(fc, { framing: 'badge', speed: 1.1, sparkles: false });
      rose.card = m && m.mountRose(cc, { framing: 'head', speed: 0.9 });
      if (!rose.fab) fallbackRose(fc);
      if (!rose.card) fallbackRose(cc);
    });
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
    else setTimeout(start, 600);
  })();

  // Collapse the corner button to just the rose while the page is scrolling
  (function fabCompact() {
    const fab = $('#roseFab');
    let t;
    addEventListener('scroll', () => {
      fab.classList.add('compact');
      clearTimeout(t);
      t = setTimeout(() => fab.classList.remove('compact'), 900);
    }, { passive: true });
  })();

  (function roseSheet() {
    const dlg = $('#roseDlg'), form = $('#roseForm'), err = $('#formError');
    const formView = $('#roseFormView'), sentView = $('#roseSentView'), sendBtn = $('#sendBtn'), lbl = $('#sendLbl');
    let openedAt = 0;

    function open(source) {
      formView.hidden = false; sentView.hidden = true; err.textContent = '';
      dlg.showModal();
      openedAt = Date.now();
      track('rose_open', { source });
      rose.fab && rose.fab.pause();
      rose.card && rose.card.pause();
      if (rose.sheet) rose.sheet.resume();
      else loadRoseModule().then(m => {
        const c = $('#sheetCanvas');
        rose.sheet = m && m.mountRose(c, { framing: 'bloom', speed: 0.85 });
        if (!rose.sheet) fallbackRose(c);
      });
    }
    wireDialog(dlg, () => { rose.sheet && rose.sheet.pause(); rose.fab && rose.fab.resume(); rose.card && rose.card.resume(); });

    $('#roseFab').addEventListener('click', () => open('fab'));
    $('#roseCard').addEventListener('click', () => open('card'));
    if (new URLSearchParams(location.search).get('rose') === '1') {
      open(window.__lib && window.__lib.source === 'rose_back' ? 'send_back' : 'link');
    }

    const note = form.elements.note, count = $('#noteCount');
    note.addEventListener('input', () => { count.textContent = note.value.length + ' / 140'; });

    $('#sendAnother').addEventListener('click', () => {
      formView.hidden = false; sentView.hidden = true; openedAt = Date.now();
      form.elements.to.focus();
    });

    const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const to = form.elements.to.value.trim();
      const sender = form.elements.sender.value.trim();
      if (!isEmail(to)) { err.textContent = 'Their email address doesn’t look right.'; form.elements.to.focus(); return; }
      if (!isEmail(sender)) { err.textContent = 'Add your own email address too.'; form.elements.sender.focus(); return; }
      if (to.toLowerCase() === sender.toLowerCase()) { err.textContent = 'Send it to someone else 💗'; form.elements.to.focus(); return; }

      const from = form.elements.from.value.trim();
      const noteText = note.value.trim();
      const optin = form.elements.optin.checked;
      const meta = { anonymous: !from, has_note: !!noteText, optin };
      track('rose_send', meta);

      sendBtn.disabled = true; lbl.textContent = 'Sending…';
      try {
        const res = await fetch('rose.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            to, from, sender, optin, note: noteText,
            source: (window.__lib && window.__lib.source) || '',
            website: form.elements.website.value, t: Date.now() - openedAt,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || 'Something went wrong — try again.'), { code: data.code || res.status });

        track('rose_sent', meta);
        formView.hidden = true; sentView.hidden = false;
        // Clear the recipient and note; keep the sender's own details for "send another"
        form.elements.to.value = ''; note.value = ''; count.textContent = '0 / 140';
        const dev = $('#devNote');
        if (data.preview) {
          const a = Object.assign(document.createElement('a'), { href: data.preview, target: '_blank', textContent: 'Open the rose card →' });
          dev.replaceChildren('Local dev: email not sent, saved to ' + data.saved + ' ', document.createElement('br'), a);
          dev.hidden = false;
        }
      } catch (ex) {
        err.textContent = ex.message || 'Something went wrong — try again.';
        track('rose_error', { reason: String(ex.code || 'network') });
      } finally {
        sendBtn.disabled = false; lbl.textContent = 'Send rose';
      }
    });
  })();
}
