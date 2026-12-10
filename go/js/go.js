// go.js — Ascension ad landing page (go.ascensionfestival.nl)
// The page itself: ad-matched copy (?v=), live ticket round from pretix, countdown,
// sticky ticket bar, consent banner and the funnel events (see track.js for where they go).

// ── Event config ─────────────────────────────────────────────────────────
const EVENT = {
  slug: 'valentines',                                   // pretix event short name = Meta content_id
  name: 'Ascension: Valentines ft. Miguelito',
  ticketsUrl: 'https://tickets.ascensionfestival.nl/valentines/',
  doors: new Date('2027-02-19T23:30:00+01:00'),
  close: new Date('2027-02-20T04:00:00+01:00'),
  // Shown until /api/stock answers (and if it can't). Keep in step with pretix.
  fallback: { round: 'Presale 1', price: 8.99, currency: 'EUR', first: true },
};

// ── Ad-matched copy: ?v=<key> picks the headline that matches the ad ─────
// Only these fixed texts are ever shown: nothing from the URL is put on the page.
// {price} and {round} are filled in from the live ticket round.
const VARIANTS = {
  default: {
    hook: 'The smallest DJ in Europe. <em>Live in Eindhoven.</em>',
    sub: 'Miguelito headlines the biggest party in Eindhoven. 23:30 to 04:00.',
  },
  miguelito: {
    hook: 'The smallest DJ in Europe. <em>Live in Eindhoven.</em>',
    sub: 'Miguelito the Cupid headlines Ascension: Valentines. Fri 19 Feb, Vibes Eindhoven.',
  },
  season2: {
    hook: 'You asked. <em>We listened.</em>',
    sub: 'The biggest party in Eindhoven is back for Season 2, with Miguelito, the smallest DJ in Europe.',
  },
  valentines: {
    hook: 'Bring your Valentine. <em>Or find one.</em>',
    sub: 'Ascension: Valentines ft. Miguelito. Fri 19 Feb, 23:30 to 04:00 at Vibes Eindhoven.',
  },
  price: {
    // Only true while the first round is on sale; otherwise the "later" line is used.
    hook: '{price}. <em>The cheapest we\'ll ever be.</em>',
    hookLater: '{round}: {price}. <em>Before it goes up again.</em>',
    sub: 'Ascension: Valentines ft. Miguelito. Fri 19 Feb, Vibes Eindhoven. Every ticket round costs more.',
  },
};
VARIANTS.presale = VARIANTS.price;
VARIANTS.date = VARIANTS.valentines;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const AT = window.AT || { track() {}, flush() {}, consent: { get: () => 'denied', set() {}, onChange() {} }, attribution: {} };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = !!(navigator.connection && navigator.connection.saveData);

const variantKey = (() => {
  const v = (new URLSearchParams(location.search).get('v') || '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(VARIANTS, v) ? v : 'default';
})();
document.body.dataset.variant = variantKey;
$('#yr').textContent = new Date().getFullYear();

// Current offer: the fallback until pretix answers
let offer = { ...EVENT.fallback, left: null, percent: null, next: null, soldOut: false };

const money = (n, cur = 'EUR') => new Intl.NumberFormat('en-NL', { style: 'currency', currency: cur, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const fill = (s) => s.replace('{price}', money(offer.price, offer.currency)).replace('{round}', offer.round);

function renderCopy() {
  const v = VARIANTS[variantKey];
  const hook = v.hookLater && !offer.first ? v.hookLater : v.hook;
  $('[data-copy="hook"]').innerHTML = fill(hook);
  $('[data-copy="sub"]').textContent = fill(v.sub);
}

function renderOffer() {
  const live = !offer.soldOut && offer.price != null;
  $$('[data-offer="round"]').forEach(el => { el.textContent = offer.soldOut ? 'Sold out' : offer.between ? `Next: ${offer.round}` : offer.round; });
  $$('[data-offer="price"]').forEach(el => { el.textContent = live ? money(offer.price, offer.currency) : ''; el.hidden = !live; });
  $$('[data-offer="line"]').forEach(el => { el.textContent = live ? `${offer.round} · ${money(offer.price, offer.currency)}` : 'Fri 19 Feb · Vibes Eindhoven'; });
  $$('[data-cta-label]').forEach(el => { el.textContent = offer.soldOut ? 'Join the waiting list' : 'Get tickets'; });

  const note = $('[data-offer="note"]');
  const when = (d) => d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  if (offer.between) note.textContent = offer.opensAt ? `The last round sold out. ${offer.round} goes on sale ${when(offer.opensAt)}.` : `The last round sold out. ${offer.round} is next.`;
  else if (offer.soldOut) note.textContent = 'All tickets are gone. Join the waiting list and you\'re first in line if any come back.';
  else if (offer.first) note.textContent = 'The cheapest we\'ll ever be. Prices go up every round.';
  else if (offer.next) note.textContent = `Next round: ${money(offer.next.price, offer.currency)}. Prices go up every round.`;
  else note.textContent = 'Prices go up every round.';

  // Scarcity: the server only sends these when they're worth showing (see go-config.php → stock)
  const meter = $('#meter');
  if (!offer.soldOut && !offer.between && (offer.left != null || offer.percent != null)) {
    meter.hidden = false;
    $('#meterFill').style.width = `${Math.max(6, offer.percent ?? 80)}%`;
    $('#meterTxt').textContent = offer.left != null
      ? `Only ${offer.left} left at this price`
      : `${offer.percent}% of ${offer.round} gone`;
  } else meter.hidden = true;
  renderCopy();
}

function renderLadder(rounds) {
  const box = $('#ladder'), list = $('#rounds');
  if (!rounds || rounds.length < 2) { box.hidden = true; return; }
  const label = { sold_out: 'Sold out', on_sale: 'On sale now', upcoming: 'Next', ended: 'Ended' };
  list.replaceChildren(...rounds.map((r) => {
    const li = document.createElement('li');
    li.className = `r r-${r.state}`;
    const name = document.createElement('span'); name.className = 'r-name'; name.textContent = r.name;
    const state = document.createElement('span'); state.className = 'r-state mono'; state.textContent = label[r.state] || '';
    const price = document.createElement('span'); price.className = 'r-price'; price.textContent = r.price != null ? money(r.price, offer.currency) : '';
    li.append(name, state, price);
    return li;
  }));
  box.hidden = false;
}

// ── Live ticket round from pretix (cached on the server for a minute) ───
// pretix product names are often ALL CAPS ("PRESALE 1"): show them as "Presale 1"
const nice = (n) => (n && n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : n);

async function loadStock() {
  try {
    const res = await fetch('/api/stock', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status);
    const s = await res.json();
    if (!s.ok) throw new Error(s.error || 'no data');
    if (s.current) s.current.name = nice(s.current.name);
    if (s.next) s.next.name = nice(s.next.name);
    (s.rounds || []).forEach(r => { r.name = nice(r.name); });
    const cur = s.current;
    // Between rounds: the last one sold out and the next has a start date
    const between = !cur && !!s.next && !s.sold_out;
    offer = {
      round: cur ? cur.name : between ? s.next.name : offer.round,
      price: cur ? cur.price : between ? s.next.price : null,
      currency: s.currency || 'EUR',
      first: !!(cur && cur.first),
      left: cur ? cur.left ?? null : null,
      percent: cur ? cur.percent ?? null : null,
      next: s.next || null,
      soldOut: !!s.sold_out,
      between,
      opensAt: between && s.next.from ? new Date(s.next.from) : null,
    };
    renderOffer();
    renderLadder(s.rounds);
  } catch (e) {
    if (AT.debug) console.log('[go] stock unavailable, showing fallback', e);
  }
}

renderOffer();
loadStock().finally(() => {
  // ViewContent: the visitor has seen the offer (Meta retargeting + optimisation)
  AT.track('view_content', {
    content_ids: [EVENT.slug], content_type: 'product', content_name: EVENT.name,
    value: offer.price ?? undefined, currency: offer.currency, ticket_round: offer.round,
  });
});
AT.track('page_view');

// ── Background: Miguelito live (poster only on Save-Data / reduced motion) ──
(function heroVideo() {
  const v = $('#bgVideo');
  if (!v || reduceMotion || saveData) return;
  v.muted = true; v.defaultMuted = true;
  const start = () => {
    v.src = v.dataset.src;
    const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    // iOS Low Power Mode blocks autoplay: start on the first touch instead
    const evs = ['touchstart', 'pointerdown', 'click', 'keydown'];
    const kick = () => { if (v.paused) play(); };
    evs.forEach(e => addEventListener(e, kick, { passive: true }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
    v.addEventListener('playing', () => { v.classList.add('is-playing'); evs.forEach(e => removeEventListener(e, kick)); }, { once: true });
    play();
  };
  // After first paint, so the headline and ticket button never wait for the video
  if (document.readyState === 'complete') setTimeout(start, 50);
  else addEventListener('load', () => setTimeout(start, 50), { once: true });
})();

// Dim the background as the visitor scrolls past the hero
(function scrollDim() {
  const bg = $('.bg');
  let raf = 0;
  const set = () => { raf = 0; bg.style.setProperty('--dim', Math.min(1, scrollY / (innerHeight * 0.7)).toFixed(3)); };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(set); }, { passive: true });
  set();
})();

// ── Sticky ticket bar: shown whenever no ticket button is on screen ──────
(function ticketBar() {
  const bar = $('#ticketBar');
  const targets = [$('#mainCta'), $('#finalCta')];
  const visible = new Set();
  const set = (on) => {
    bar.classList.toggle('show', on);
    bar.inert = !on;
    if (on) bar.removeAttribute('aria-hidden'); else bar.setAttribute('aria-hidden', 'true');
    document.body.classList.toggle('bar-on', on);
  };
  if (!('IntersectionObserver' in window)) { set(true); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    set(visible.size === 0);
  });
  targets.forEach(t => t && io.observe(t));
})();

// ── Crowd marquee: duplicate the strip so it loops without a seam ───────
(function marquee() {
  const track = $('#crowd');
  if (!track || reduceMotion) return;
  [...track.children].forEach(img => track.appendChild(img.cloneNode(true)));
  track.classList.add('run');
})();

// ── Countdown to doors ───────────────────────────────────────────────────
(function countdown() {
  const box = $('#countdown'), note = $('#countdownNote');
  const cells = {};
  box.querySelectorAll('b').forEach(b => { cells[b.dataset.k] = b; });
  const pad = n => String(n).padStart(2, '0');
  function tick() {
    const now = Date.now();
    if (now >= EVENT.close) { box.hidden = true; note.hidden = false; note.textContent = 'That\'s a wrap. Thank you for an unforgettable night.'; return false; }
    if (now >= EVENT.doors) { box.hidden = true; note.hidden = false; note.textContent = 'Happening right now at Vibes Eindhoven'; return true; }
    const d = EVENT.doors - now;
    cells.d.textContent = Math.floor(d / 864e5);
    cells.h.textContent = pad(Math.floor(d / 36e5) % 24);
    cells.m.textContent = pad(Math.floor(d / 6e4) % 60);
    cells.s.textContent = pad(Math.floor(d / 1e3) % 60);
    return true;
  }
  if (tick()) { const t = setInterval(() => { if (!tick()) clearInterval(t); }, 1000); }
})();

// ── Ticket clicks: InitiateCheckout (browser + server, deduplicated) ─────
const startedAt = performance.now();
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-cta]');
  if (!a) return;
  a.href = EVENT.ticketsUrl;
  AT.track('initiate_checkout', {
    content_ids: [EVENT.slug], content_type: 'product', content_name: EVENT.name,
    value: offer.price ?? undefined, currency: offer.currency, num_items: 1,
    ticket_round: offer.round, cta: a.dataset.cta,
    seconds_on_page: Math.round((performance.now() - startedAt) / 1000),
    sold_out: offer.soldOut || undefined,
  });
  AT.flush(); // sendBeacon: survives the navigation to the shop
});

// Other links (GA only)
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-link]');
  if (a) AT.track('link_click', { link_id: a.dataset.link, link_url: a.href });
});

// ── Engagement signals for Meta optimisation and retargeting audiences ───
(function engagement() {
  // Active time: only counts while the tab is visible
  let active = 0, last = performance.now(), interacted = false, maxScroll = 0;
  const marks = { scroll: new Set(), time: new Set() };
  const tickActive = () => { const now = performance.now(); if (document.visibilityState === 'visible') active += now - last; last = now; };
  document.addEventListener('visibilitychange', tickActive);
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { interacted = true; }, { passive: true, once: true }));

  const scrollPct = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    return h > 0 ? Math.round(scrollY / h * 100) : 100;
  };
  addEventListener('scroll', () => {
    maxScroll = Math.max(maxScroll, scrollPct());
    for (const p of [50, 90]) {
      if (maxScroll >= p && !marks.scroll.has(p)) { marks.scroll.add(p); AT.track('scroll', { percent: p }); }
    }
  }, { passive: true });

  setInterval(() => {
    tickActive();
    const s = active / 1000;
    for (const t of [30, 60]) {
      if (s >= t && !marks.time.has(t)) { marks.time.add(t); AT.track('time_on_page', { seconds: t }); }
    }
    // "Engaged visit": 10 s of attention plus a scroll or a tap. A good early optimisation event.
    if (s >= 10 && (interacted || maxScroll >= 25)) AT.track('engaged', { seconds: Math.round(s), scroll: maxScroll }, { once: true });
  }, 1000);

  if ('IntersectionObserver' in window) {
    const seen = new Set();
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      const id = e.target.dataset.section;
      if (e.isIntersecting && !seen.has(id)) { seen.add(id); AT.track('section_view', { section: id }); io.unobserve(e.target); }
    }), { threshold: 0.4 });
    $$('[data-section]').forEach(el => io.observe(el));
  }

  $$('details[data-faq]').forEach(d => d.addEventListener('toggle', () => {
    if (d.open) AT.track('faq_open', { question: d.dataset.faq });
  }));
})();

// ── Cookie consent banner ────────────────────────────────────────────────
(function consentBanner() {
  const box = $('#consent');
  const show = (on) => { box.hidden = !on; document.body.classList.toggle('consent-on', on); };
  if (!AT.consent.get()) setTimeout(() => show(true), 600);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-consent]');
    if (!b) return;
    AT.consent.set(b.dataset.consent === 'granted');
    show(false);
  });
  $('#cookieSettings').addEventListener('click', () => show(true));
})();
