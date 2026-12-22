// go.js — Ascension ad landing page (go.ascensionfestival.nl)
// The page itself: ad-matched copy (?v=), the ticket picker and the embedded pretix
// checkout, countdown, sticky ticket bar, consent banner and the funnel events
// (see track.js for where events go).

// ── Event config ─────────────────────────────────────────────────────────
const EVENT = {
  slug: 'valentines',                                   // pretix event short name = Meta content_id
  name: 'Ascension: Valentines ft. Miguelito',
  ticketsUrl: 'https://tickets.ascensionfestival.nl/valentines/', // pretix shop (trailing slash)
  doors: new Date('2027-02-19T23:30:00+01:00'),
  close: new Date('2027-02-20T04:00:00+01:00'),
  // No price is ever written into the page: until pretix says what's on sale, the offer box
  // shows a placeholder, and if pretix can't be reached no price is shown at all.
};

// ── Ad-matched copy: ?v=<key> picks the headline that matches the ad ─────
// Only these fixed texts are ever shown: nothing from the URL is put on the page.
// {price} and {round} are filled in from the live ticket round.
const VARIANTS = {
  default: {
    hook: 'The smallest DJ in Europe. <em>Live in Eindhoven.</em>',
    sub: "Miguelito headlines the biggest Valentine's party in Eindhoven. EDM anthems and tech house, 23:30 to 04:00.",
  },
  miguelito: {
    hook: 'The smallest DJ in Europe. <em>Live in Eindhoven.</em>',
    sub: 'Miguelito the Cupid headlines Ascension: Valentines. Fri 19 Feb, Vibes Eindhoven.',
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
// Ads for groups of friends: {gprice} is the group ticket's price per person, {save} how much less than a single
// ticket. Starts with the group's minimum picked. Without a group ticket on sale, the default copy shows.
VARIANTS.group = {
  hook: 'Bring the crew. <em>{gprice} each.</em>',
  sub: 'Group tickets for Ascension: Valentines ft. Miguelito: 4 or more in one order, {save} off. Fri 19 Feb, Vibes Eindhoven.',
  group: true,
};
VARIANTS.presale = VARIANTS.price;
VARIANTS.friends = VARIANTS.group;
VARIANTS.date = VARIANTS.valentines;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const AT = window.AT || { track() {}, flush() {}, consent: { get: () => 'denied', set() {}, onChange() {} }, attribution: {} };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = !!(navigator.connection && navigator.connection.saveData);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const timeout = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

const variantKey = (() => {
  const v = (new URLSearchParams(location.search).get('v') || '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(VARIANTS, v) ? v : 'default';
})();
document.body.dataset.variant = variantKey;
$('#yr').textContent = new Date().getFullYear();

// ── State: the ticket on sale + how many the visitor wants ──────────────
// loaded: pretix has answered. unknown: it couldn't be reached, so no price is shown.
// group: the group ticket on sale ({ id, name, price, min, max, left }) or null. The single ticket stays the
// main offer; picking group.min or more tickets switches the order to the group ticket by itself.
let offer = { id: null, round: '', price: null, currency: 'EUR', first: false, max: 10, left: null, percent: null, next: null, soldOut: false, between: false, opensAt: null, loaded: false, unknown: false, group: null };
let qty = 1;
let qtyTouched = false;

const money = (n, cur = 'EUR') => new Intl.NumberFormat('en-NL', { style: 'currency', currency: cur, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const savePct = () => (offer.group && offer.price ? Math.floor((1 - offer.group.price / offer.price) * 100 + 1e-9) : 0); // 1e-9: 16/20 is 19.99999…
const fill = (s) => s.replace('{price}', money(offer.price, offer.currency)).replace('{round}', offer.round)
  .replace('{gprice}', offer.group ? money(offer.group.price, offer.currency) : '').replace('{save}', `${savePct()}%`);
// pretix product names are often ALL CAPS ("PRESALE 1"): show them as "Presale 1"
const nice = (n) => (n && n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : n);
const buyable = () => !offer.soldOut && !offer.between && offer.price != null;
// The group ticket is worth showing when it's on sale and cheaper than the single ticket on sale now
const groupDeal = () => !!(offer.group && buyable() && offer.id && offer.group.price < offer.price);
const groupOn = () => groupDeal() && qty >= offer.group.min;
const unit = () => (groupOn() ? offer.group.price : offer.price);
const itemNow = () => (groupOn() ? offer.group.id : offer.id);
const roundNow = () => (groupOn() ? offer.group.name : offer.round);
const total = () => Math.round((unit() || 0) * qty * 100) / 100;
const maxQty = () => (groupDeal() ? Math.max(offer.max, offer.group.max) : offer.max);
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
// Meta's product fields, the same in every event and in the pretix webhook's Purchase:
// one product per event (the pretix event short name), quantity = tickets.
const product = (n, unitPrice) => ({
  content_ids: [EVENT.slug], content_type: 'product', content_name: EVENT.name,
  contents: [{ id: EVENT.slug, quantity: n, item_price: unitPrice ?? unit() ?? 0 }],
  currency: offer.currency, ticket_round: roundNow(),
});

function renderCopy() {
  const v = VARIANTS[variantKey];
  const usesPrice = /\{price\}|\{round\}|\{gprice\}/.test(v.hook + (v.hookLater || ''));
  // A price headline waits for the live price; with no price to show, the default headline is used
  const hookEl = $('[data-copy="hook"]');
  if (usesPrice && !offer.loaded) { hookEl.style.visibility = 'hidden'; return; }
  hookEl.style.visibility = '';
  const live = usesPrice && (!buyable() || (v.group && !groupDeal())) ? VARIANTS.default : v;
  const hook = live.hookLater && !offer.first ? live.hookLater : live.hook;
  hookEl.innerHTML = fill(hook);
  $('[data-copy="sub"]').textContent = fill(live.sub);
}

function renderOffer() {
  const ok = buyable();
  const box = $('#offer');
  box.classList.toggle('is-loading', !offer.loaded);
  box.setAttribute('aria-busy', String(!offer.loaded));
  // pretix unreachable: no price to show, so no offer box; the button still opens the shop
  box.hidden = offer.unknown;
  const grp = groupOn();
  $$('[data-offer="round"]').forEach(el => { el.textContent = !offer.loaded ? '' : offer.soldOut ? 'Sold out' : offer.between ? `Next: ${offer.round}` : roundNow(); });
  $$('[data-offer="price"]').forEach(el => { el.textContent = offer.price != null && !offer.soldOut ? money(unit(), offer.currency) : ''; });
  $$('[data-offer="was"]').forEach(el => { el.textContent = grp ? money(offer.price, offer.currency) : ''; el.hidden = !grp; });

  // Quantity stepper: only when a ticket can be put in the cart right here (kept in place while
  // loading, so the box doesn't change size when the price arrives)
  $('#qtyBox').hidden = offer.loaded ? (!ok || !offer.id) : false;
  $('#qty').textContent = qty;
  $('[data-qty="-1"]').disabled = qty <= 1;
  $('[data-qty="1"]').disabled = qty >= maxQty();
  renderGroup();

  const label = offer.soldOut ? 'Join the waiting list' : offer.between ? 'See ticket info' : qty > 1 ? `Get ${qty} tickets` : 'Get tickets';
  $$('[data-cta-label]').forEach(el => { el.textContent = label; });
  $$('[data-total]').forEach(el => { el.textContent = ok ? money(total(), offer.currency) : ''; el.hidden = !ok; });
  $$('[data-offer="line"]').forEach(el => {
    el.textContent = ok ? `${roundNow()} · ${money(unit(), offer.currency)} each` : 'Fri 19 Feb · Vibes Eindhoven';
  });

  const note = $('[data-offer="note"]');
  const when = (d) => d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  if (!offer.loaded || offer.unknown || grp) note.textContent = ''; // the group line says it all
  else if (offer.between) note.textContent = offer.opensAt ? `The last round sold out. ${offer.round} goes on sale ${when(offer.opensAt)}.` : `The last round sold out. ${offer.round} is next.`;
  else if (offer.soldOut) note.textContent = 'All tickets are gone. Join the waiting list and you\'re first in line if any come back.';
  else if (offer.first) note.textContent = 'The cheapest we\'ll ever be. Prices go up every round.';
  else if (offer.next) note.textContent = `Next round: ${money(offer.next.price, offer.currency)}. Prices go up every round.`;
  else note.textContent = 'Prices go up every round.';

  // Scarcity: only when it's worth showing (go-config.php → stock, or pretix's own "tickets left")
  const meter = $('#meter');
  if (grp && offer.group.left != null) {
    meter.hidden = false;
    $('#meterFill').style.width = '80%';
    $('#meterTxt').textContent = `Only ${offer.group.left} group tickets left`;
  } else if (ok && !grp && (offer.left != null || offer.percent != null)) {
    meter.hidden = false;
    $('#meterFill').style.width = `${Math.max(6, offer.percent ?? 80)}%`;
    $('#meterTxt').textContent = offer.left != null ? `Only ${offer.left} left at this price` : `${offer.percent}% of ${offer.round} gone`;
  } else meter.hidden = true;
  renderCopy();
}

// The group deal, second to the single ticket: one line under the price in the offer box (tap: pick the group's
// minimum), "Group price · you save €X" once it applies, and a block under the ticket rounds with its own button.
function renderGroup() {
  const row = $('#groupRow'), block = $('#ladderGroup'), faq = $('[data-faq="group"]');
  const deal = offer.loaded && groupDeal();
  row.hidden = !deal;
  block.hidden = !deal;
  if (faq) faq.hidden = !(offer.loaded && offer.group);
  if (!deal) return;
  const g = offer.group, each = money(g.price, offer.currency);
  const on = groupOn();
  row.classList.toggle('on', on);
  row.setAttribute('aria-pressed', String(on));
  $('[data-group="tag"]').textContent = on ? 'Group price' : `Group ${g.min}+`;
  $('[data-group="msg"]').textContent = on
    ? `You save ${money(Math.round((offer.price - g.price) * qty * 100) / 100, offer.currency)}`
    : qty === g.min - 1 ? `Add 1 more: ${each} each for all ${g.min}` : `${each} each · save ${savePct()}%`;
  $('[data-group="act"]').textContent = on ? '✓' : qty === g.min - 1 ? '+1' : 'Add friends +';
  $('[data-group="price"]').textContent = each;
  $('[data-group="save"]').textContent = `${savePct()}%`;
  $('[data-group="min"]').textContent = g.min;
  $('[data-group="cta"]').textContent = `Get ${Math.max(qty, g.min)} group tickets`;
  $('[data-group="total"]').textContent = money(Math.round(g.price * Math.max(qty, g.min) * 100) / 100, offer.currency);
}

function renderLadder(rounds) {
  const box = $('#ladder'), list = $('#rounds');
  if (!rounds || rounds.length < 2) { box.hidden = true; return; }
  const label = { sold_out: 'Sold out', on_sale: 'On sale now', upcoming: 'Next', ended: 'Ended' };
  list.replaceChildren(...rounds.map((r) => {
    const li = document.createElement('li');
    li.className = `r r-${r.state}`;
    const name = document.createElement('span'); name.className = 'r-name'; name.textContent = nice(r.name);
    const state = document.createElement('span'); state.className = 'r-state mono'; state.textContent = label[r.state] || '';
    // Only rounds on sale or still to come show a price; a sold-out round shows none
    const gone = r.state === 'sold_out' || r.state === 'ended';
    const price = document.createElement('span'); price.className = 'r-price'; price.textContent = r.price != null && !gone ? money(r.price, offer.currency) : '';
    li.append(name, state, price);
    return li;
  }));
  box.hidden = false;
}

// ── Live data ────────────────────────────────────────────────────────────
// 1. pretix's public product list (the same 2 KB the pretix widget reads, no token needed):
//    what's on sale right now, its price, max per order, and "tickets left" if pretix shows it.
async function loadProducts() {
  const res = await fetch(`${EVENT.ticketsUrl}widget/product_list?lang=en`, { headers: { Accept: 'application/json' }, signal: timeout(8000) });
  if (!res.ok) throw new Error(`product_list ${res.status}`);
  const d = await res.json();
  const all = (d.items_by_category || []).flatMap(c => c.items || [])
    .filter(i => !i.has_variations && !i.free_price && i.price && Number.isFinite(parseFloat(i.price.gross)));
  const gross = (i) => parseFloat(i.price.gross);
  const live = (i) => i.avail && i.avail[0] === 100 && !i.current_unavailability_reason;
  // Group tickets (a minimum of 2 or more per order, or "group" in the name) are never the main offer
  const isGroup = (i) => (i.order_min || 0) >= 2 || /group/i.test(i.name || '');
  const items = all.filter(i => !isGroup(i));
  const g = all.filter(i => isGroup(i) && live(i)).sort((a, b) => gross(a) - gross(b))[0];
  offer.group = g ? {
    id: g.id, name: nice(g.name), price: gross(g),
    min: Math.max(2, g.order_min || 4), max: Math.max(2, Math.min(g.order_max || 10, 10)),
    left: g.avail[1] != null && g.avail[1] < 100 ? g.avail[1] : null,
  } : null;
  const onSale = items.filter(live);
  onSale.sort((a, b) => gross(a) - gross(b)); // the page sells the cheapest
  const it = onSale[0];
  if (it) {
    // Without /api/stock, pretix's list still tells: a cheaper round that's gone means this isn't
    // the first (cheapest ever) round, and a dearer one not on sale yet is the next round.
    const soldOutBelow = items.some(i => i !== it && gross(i) < gross(it) && i.avail && i.avail[0] < 100);
    const later = items.filter(i => gross(i) > gross(it) && i.current_unavailability_reason === 'available_from').sort((a, b) => gross(a) - gross(b))[0];
    offer.first = !soldOutBelow;
    offer.next = later ? { name: later.name, price: gross(later) } : null;
    Object.assign(offer, {
      id: it.id,
      round: nice(it.name),
      price: parseFloat(it.price.gross),
      currency: d.currency || 'EUR',
      max: Math.max(1, Math.min(it.order_max || 10, 10)),
      soldOut: false,
    });
    if (it.avail[1] != null && it.avail[1] < 100) offer.left = it.avail[1];
  } else {
    // Nothing on sale: between rounds if pretix lists a round that opens later, otherwise sold out
    const nextUp = items.filter(i => i.current_unavailability_reason === 'available_from').sort((a, b) => gross(a) - gross(b))[0];
    offer.id = null;
    if (nextUp) Object.assign(offer, { between: true, soldOut: false, round: nice(nextUp.name), price: gross(nextUp), currency: d.currency || 'EUR' });
    else offer.soldOut = true;
  }
  // A group ad starts at the group's minimum, unless the visitor already picked a number
  if (VARIANTS[variantKey].group && !qtyTouched && groupDeal()) qty = offer.group.min;
  qty = Math.min(qty, maxQty());
}
// 2. Our server (/api/stock, needs a pretix token in go-config.php): round ladder,
//    between-rounds dates and scarcity. Optional: the page works without it.
async function loadStock() {
  const res = await fetch('/api/stock', { headers: { Accept: 'application/json' }, signal: timeout(8000) });
  if (!res.ok) throw new Error(`stock ${res.status}`);
  const s = await res.json();
  if (!s.ok) throw new Error(s.error || 'no data');
  const cur = s.current;
  if (cur) offer.first = !!cur.first;
  if (s.next) offer.next = s.next;
  if (cur) { offer.left = cur.left ?? offer.left; offer.percent = cur.percent ?? null; }
  if (!cur && s.next && !s.sold_out) {
    Object.assign(offer, { between: true, id: null, round: nice(s.next.name), price: s.next.price, opensAt: s.next.from ? new Date(s.next.from) : null });
  }
  renderLadder(s.rounds);
}

renderOffer();
AT.track('page_view');
const products = loadProducts();
// Show the price the moment pretix names a ticket on sale; anything else (sold out, between
// rounds) waits for /api/stock too, so "Sold out" never flashes before "Next round".
products.then(() => { if (offer.id) { offer.loaded = true; renderOffer(); } }, () => {});
Promise.allSettled([products, loadStock()]).then((r) => {
  if (AT.debug) r.forEach(x => x.status === 'rejected' && console.log('[go] live data unavailable:', x.reason && x.reason.message));
  if (r[0].status === 'rejected' && !offer.between) {
    // pretix unreachable: show no price at all; the button opens the shop
    Object.assign(offer, { id: null, price: null, round: '', soldOut: false, unknown: true });
  }
  offer.loaded = true;
  renderOffer();
  // ViewContent: the visitor has seen the offer (Meta retargeting + optimisation)
  AT.track('view_content', { ...product(1), value: offer.price ?? undefined });
});

// ── Quantity stepper ─────────────────────────────────────────────────────
$('#qtyBox').addEventListener('click', (e) => {
  const b = e.target.closest('[data-qty]');
  if (!b) return;
  const was = groupOn();
  qtyTouched = true;
  qty = Math.max(1, Math.min(maxQty(), qty + Number(b.dataset.qty)));
  renderOffer();
  AT.track('quantity', { quantity: qty, group: groupOn() });
  if (!was && groupOn()) AT.track('group_price', { quantity: qty, via: 'stepper' });
});

// The group line in the offer box: picks the group's minimum (or one more, when one short)
$('#groupRow').addEventListener('click', () => {
  if (!groupDeal() || groupOn()) return;
  qtyTouched = true;
  qty = Math.max(qty, offer.group.min);
  renderOffer();
  AT.track('group_price', { quantity: qty, via: 'offer' });
});

// ── Embedded checkout ────────────────────────────────────────────────────
// Same protocol as pretix's own widget, without its 250 KB script: the cart is created with
// one POST, then pretix's checkout runs in an iframe on this page. tickets.ascensionfestival.nl
// is the same site as go.ascensionfestival.nl, so the iframe keeps its cookies even in Safari.
// Anything unexpected → the normal shop page instead: a sale is never lost.
const PLATFORM = 'https://platform.ascensionfestival.nl/api/';
const LABELS_URL = PLATFORM + 'attribution';
const checkout = (() => {
  const dlg = $('#checkout'), frame = $('#coFrame'), loading = $('#coLoading'), err = $('#coError');
  const shopOrigin = new URL(EVENT.ticketsUrl).origin;
  const widgetId = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
  let session = null; // { started, steps, last, ic, api, done }

  // Our cookie choice goes to pretix so it doesn't ask again. Meta ('facebook') is left out on
  // purpose: this page sends the checkout's Meta events itself (pixel + Conversions API, one
  // event ID each), so pretix's copy of the same pixel stays quiet inside this window and
  // nothing is counted twice. Visitors who haven't chosen yet get pretix's own banner.
  const consentValue = () => ({ granted: 'google_analytics,google_ads', denied: 'none' }[AT.consent.get()] || '');
  const passParams = () => {
    const p = new URLSearchParams(location.search);
    [...p.keys()].forEach(k => { if (!k.startsWith('utm_') && k !== 'gclid' && k !== '_gl') p.delete(k); });
    const c = consentValue();
    if (c) p.set('consent', c);
    return p.toString();
  };
  const abs = (u) => (u.startsWith('/') ? shopOrigin + u : u);

  function show(state, msg) {
    loading.hidden = state !== 'loading';
    err.hidden = state !== 'error';
    frame.classList.toggle('ready', state === 'frame');
    if (msg) $('#coErrorMsg').textContent = msg;
  }

  async function createCart(itemId, count) {
    const path = new URL(EVENT.ticketsUrl).pathname;
    const extra = passParams();
    const next = `${path}w/${widgetId}/checkout/start${extra ? `?${extra}` : ''}`;
    const c = consentValue();
    const url = `${EVENT.ticketsUrl}w/${widgetId}/cart/add?iframe=1&next=${encodeURIComponent(next)}${c ? `&consent=${encodeURIComponent(c)}` : ''}&locale=en&ajax=1`;
    const body = new URLSearchParams({ [`item_${itemId}`]: String(count), subevent: '', widget_data: '{}' });
    if (c) body.set('consent', c);
    let res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (res.status === 429) throw Object.assign(new Error('busy'), { userMsg: 'It\'s very busy right now. Give it a few seconds and try again.' });
    if (!res.ok) throw new Error(`cart ${res.status}`);
    let data = await res.json();
    // Big drops: pretix may queue the request; poll until it's done
    for (let i = 0; !data.redirect && data.check_url && i < 80; i++) {
      await sleep(i ? 250 : 100);
      res = await fetch(abs(data.check_url));
      if (!res.ok) throw new Error(`cart check ${res.status}`);
      data = await res.json();
    }
    if (!data.redirect) throw new Error('no redirect');
    let u = abs(data.redirect);
    u += `${u.includes('?') ? '&' : '?'}iframe=1&locale=en&take_cart_id=${encodeURIComponent(data.cart_id || '')}`;
    if (extra) u += `&${extra}`;
    if (data.success === false) throw Object.assign(new Error('rejected'), { userMsg: data.message || 'Those tickets couldn\'t be reserved.', url: u.replace(/checkout\/start/g, '') });
    return u;
  }

  async function start(source) {
    const itemId = itemNow();
    session = { started: Date.now(), steps: 0, last: '', done: false, source };
    dlg.showModal();
    document.documentElement.classList.add('co-open');
    show('loading');
    $('#coLoadingTxt').textContent = itemId ? (qty > 1 ? `Reserving your ${qty} tickets…` : 'Reserving your ticket…') : 'Opening the ticket shop…';
    frame.removeAttribute('src');
    try {
      // No live product (pretix unreachable, between rounds, sold out): the shop page itself, in the sheet
      const extra = passParams();
      if (itemId) {
        const src = await createCart(itemId, qty);
        AT.track('add_to_cart', { ...product(qty), value: total(), cta: source });
        frame.src = src;
      } else {
        frame.src = `${EVENT.ticketsUrl}?iframe=1&locale=en${extra ? `&${extra}` : ''}`;
      }
    } catch (e) {
      if (AT.debug) console.log('[go] checkout fallback', e);
      AT.track('checkout_error', { reason: String(e.message || 'error').slice(0, 60) });
      if (e.userMsg) {
        $('#coErrorLink').href = e.url || EVENT.ticketsUrl;
        show('error', e.userMsg);
      } else {
        location.href = EVENT.ticketsUrl; // network / unknown: don't make them wait, go to the shop
      }
    }
  }

  // InitiateCheckout normally comes from pretix (below). If pretix's tracking says nothing
  // within a few seconds of the checkout showing, send it from what we know.
  const initiate = (data) => {
    if (!session || session.ic) return;
    session.ic = true;
    AT.track('initiate_checkout', data || { ...product(qty), value: total(), num_items: qty });
  };
  frame.addEventListener('load', () => {
    if (!frame.getAttribute('src')) return;
    show('frame');
    if (session && offer.id) setTimeout(() => initiate(), 4000);
  });

  // pretix's tracking inside the checkout ('pretix:tracking' messages, GA4 ecommerce format)
  // → Meta standard events with Meta's parameters
  function onPretix(d) {
    if (!Array.isArray(d) || d[0] !== 'event' || !d[2] || typeof d[2] !== 'object') return;
    const ev = d[1], p = d[2];
    const items = Array.isArray(p.items) ? p.items : [];
    const n = items.reduce((t, i) => t + (parseInt(i && i.quantity, 10) || 0), 0) || qty;
    const value = num(p.value) ?? total();
    const base = { ...product(n, Math.round((value / n) * 100) / 100), value, num_items: n };
    if (/^[A-Z]{3}$/.test(p.currency)) base.currency = p.currency;
    if (ev === 'begin_checkout') {
      initiate(base);
    } else if (ev === 'add_payment_info' && !session.api) {
      session.api = true;
      AT.track('add_payment_info', { ...base, payment_type: String(p.payment_type || '').trim().slice(0, 40) });
    } else if (ev === 'purchase') {
      const code = String(p.transaction_id || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{3,16}$/.test(code)) return;
      session.done = true;
      sendLabels(code); // before the once-per-order check below, which uses the device's storage
      // Once per order, even if the confirmation page is shown again
      const key = `asc_purchase_${EVENT.slug}_${code}`;
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (_) { /* private mode: Meta dedupes on the event ID anyway */ }
      AT.track('purchase', { ...base, order_id: code }, { eventId: `purchase.${EVENT.slug}.${code}` });
      AT.flush();
    }
  }

  // Which ad sold this order: the order code and this visit's ad labels (utm_*, ad_id … from the URL) go to the
  // platform, whatever the cookie choice, so pretix stays the source of truth. No cookie, id, name or email is sent
  // or stored on the device; the platform keeps no IP. Separate from Meta: nothing here reaches Meta.
  function sendLabels(code) {
    const a = AT.attribution || {};
    if (!Object.keys(a).length) return; // a visit without labels has nothing to tell
    const body = JSON.stringify({ order_code: code, event_slug: EVENT.slug, attribution: a, consent: AT.consent.get() || '' });
    try {
      fetch(LABELS_URL, { method: 'POST', body, keepalive: true, mode: 'cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    } catch (_) {
      try { navigator.sendBeacon && navigator.sendBeacon(LABELS_URL, new Blob([body], { type: 'text/plain' })); } catch (_) { /* nothing to do */ }
    }
  }

  addEventListener('message', (e) => {
    if (e.origin !== shopOrigin || !e.data || !session) return;
    if (e.data.type === 'pretix:tracking') { onPretix(e.data.data); return; }
    if (e.data.type !== 'pretix:widget:title') return;
    // pretix tells the parent page each step's title: the funnel inside checkout (GA)
    frame.title = e.data.title || 'Ticket checkout';
    const title = String(e.data.title || '').split('::')[0].trim().slice(0, 60);
    if (!title || title === session.last) return;
    session.last = title;
    session.steps++;
    AT.track('checkout_step', { step: title, step_number: session.steps });
  });

  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('co-open');
    if (session && !session.done) AT.track('checkout_closed', { last_step: session.last || 'loading', seconds: Math.round((Date.now() - session.started) / 1000) });
    frame.removeAttribute('src');
    show('loading');
    session = null;
  });
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) dlg.close(); });

  return { start };
})();

// ── Ticket buttons → embedded checkout ───────────────────────────────────
// Meta funnel from here: AddToCart (tickets reserved) → InitiateCheckout (pretix checkout
// open) → AddPaymentInfo → Purchase, each sent by browser + server with one event ID.
const startedAt = performance.now();
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-cta]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return; // new-tab clicks keep the plain link
  e.preventDefault();
  // A group button: at least the group's minimum
  if ('groupCta' in a.dataset && groupDeal() && qty < offer.group.min) { qty = offer.group.min; qtyTouched = true; renderOffer(); }
  AT.track('ticket_tap', {
    cta: a.dataset.cta, value: offer.price != null ? total() : undefined, currency: offer.currency, quantity: qty,
    ticket_round: roundNow(), group: groupOn(), seconds_on_page: Math.round((performance.now() - startedAt) / 1000),
  });
  // Without a choice yet (the bar on arrival was ignored), the cookie choice is asked here. Both answers go on to
  // the checkout: Accept is never needed to buy.
  consent.ask().then(() => checkout.start(a.dataset.cta));
});

// Other links (GA only)
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-link]');
  if (a) AT.track('link_click', { link_id: a.dataset.link, link_url: a.href });
});

// ── Background: Miguelito live (poster only on Save-Data / reduced motion) ──
(function heroVideo() {
  const v = $('#bgVideo');
  if (!v || reduceMotion || saveData) return;
  v.muted = true; v.defaultMuted = true;
  const start = () => {
    // Smallest file the device decodes in hardware: AV1 (newest phones, Chrome) → HEVC (every iPhone, Safari) → H.264
    const can = (c) => v.canPlayType('video/mp4; codecs="' + c + '"') === 'probably';
    v.src = (v.dataset.av1 && can('av01.0.08M.08')) ? v.dataset.av1
          : (v.dataset.hevc && can('hvc1.1.6.L120.B0')) ? v.dataset.hevc
          : v.dataset.src;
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
  };
  if (!('IntersectionObserver' in window)) { set(true); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    set(visible.size === 0);
  });
  targets.forEach(t => t && io.observe(t));
})();

// ── Crowd photos: a strip that drifts on its own, scrolls under a finger, opens full screen ──
(function crowd() {
  const scroller = $('#crowdScroller'), track = $('#crowd');
  if (!scroller || !track) return;
  const shots = $$('.shot', track);
  const photos = shots.map(b => b.dataset.full);
  const SPEED = 28;       // drift, px per second
  const RESUME_MS = 2500; // drift starts again this long after the last touch, drag or wheel

  // Three copies of the strip; it starts in the middle one and jumps by one copy's width near
  // either end, so it loops both ways without a seam. Reduced motion: one copy, no drift.
  const drift = !reduceMotion;
  if (drift) {
    for (let k = 0; k < 2; k++) shots.forEach(b => {
      const c = b.cloneNode(true);
      c.tabIndex = -1; c.setAttribute('aria-hidden', 'true');
      track.appendChild(c);
    });
    track.classList.add('run');
  }

  let setW = 0, pos = 0, last = -1, holdUntil = 0, hover = false, raf = 0, prevT = 0;
  let dragging = false, downX = 0, downLeft = 0, pid = null, suppress = false;
  const measure = () => { setW = drift ? track.children[shots.length].offsetLeft - track.children[0].offsetLeft : 0; };
  const put = (x) => { scroller.scrollLeft = x; last = scroller.scrollLeft; };
  const wrap = () => { if (pos >= setW * 2) pos -= setW; else if (pos < setW * 0.5) pos += setW; };
  const hold = () => { holdUntil = performance.now() + RESUME_MS; };

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = prevT ? Math.min(t - prevT, 64) : 16; prevT = t;
    if (hover || dragging || performance.now() < holdUntil || !setW) return;
    pos += SPEED * dt / 1000;
    wrap();
    put(pos);
  }
  if (drift) {
    measure(); pos = setW; put(pos);
    addEventListener('resize', () => { const f = setW ? (pos % setW) / setW : 0; measure(); pos = setW + f * setW; put(pos); });
    // Only animate while the strip is on screen
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !raf) { prevT = 0; raf = requestAnimationFrame(frame); }
      else if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
    }).observe(scroller);
  }

  // The visitor takes over: any scroll we didn't make, a touch, the wheel, or the mouse on it
  scroller.addEventListener('scroll', () => {
    if (Math.abs(scroller.scrollLeft - last) > 1) { pos = last = scroller.scrollLeft; hold(); }
  }, { passive: true });
  ['touchstart', 'wheel'].forEach(t => scroller.addEventListener(t, hold, { passive: true }));
  if (matchMedia('(hover: hover)').matches) {
    scroller.addEventListener('mouseenter', () => { hover = true; });
    scroller.addEventListener('mouseleave', () => { hover = false; hold(); });
  }

  // Mouse: drag to scroll. A drag never counts as a click on a photo.
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    pid = e.pointerId; downX = e.clientX; downLeft = scroller.scrollLeft; suppress = false;
  });
  scroller.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - downX;
    if (!dragging && Math.abs(dx) > 6) {
      dragging = true; suppress = true;
      scroller.classList.add('dragging');
      try { scroller.setPointerCapture(pid); } catch (_) {}
    }
    if (dragging) { put(downLeft - dx); pos = last; }
  });
  const endDrag = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (dragging) { dragging = false; scroller.classList.remove('dragging'); hold(); }
  };
  scroller.addEventListener('pointerup', endDrag);
  scroller.addEventListener('pointercancel', endDrag);
  scroller.addEventListener('click', (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); suppress = false; } }, true);

  // ── Full-screen viewer: swipe (or arrows / keys) between the photos ──
  const lb = $('#lightbox'), lbTrack = $('#lbTrack'), lbCount = $('#lbCount');
  const prevBtn = $('.lb-prev', lb), nextBtn = $('.lb-next', lb);
  let idx = 0;
  const imgs = photos.map((src, i) => {
    const fig = document.createElement('figure');
    fig.className = 'lb-slide';
    const img = document.createElement('img');
    img.alt = `Photo ${i + 1} of ${photos.length} from a past Ascension night`;
    img.decoding = 'async'; img.draggable = false;
    img.dataset.src = src;
    fig.appendChild(img); lbTrack.appendChild(fig);
    return img;
  });
  const load = (i) => { const img = imgs[i]; if (img && !img.src) img.src = img.dataset.src; };
  function update() {
    lbCount.textContent = `${idx + 1} / ${photos.length}`;
    prevBtn.disabled = idx === 0; nextBtn.disabled = idx === photos.length - 1;
    load(idx); load(idx + 1); load(idx - 1);
  }
  function go(i, smooth) {
    idx = Math.max(0, Math.min(photos.length - 1, i));
    const x = idx * lbTrack.clientWidth;
    if (smooth && !reduceMotion) lbTrack.scrollTo({ left: x, behavior: 'smooth' }); else lbTrack.scrollLeft = x;
    update();
  }
  lbTrack.addEventListener('scroll', () => {
    const i = Math.round(lbTrack.scrollLeft / (lbTrack.clientWidth || 1));
    if (i !== idx) { idx = i; update(); }
  }, { passive: true });

  function open(i) {
    hold();
    lb.showModal();
    document.documentElement.classList.add('lb-open');
    go(i, false);
    AT.track('photo_open', { photo: i + 1 });
  }
  track.addEventListener('click', (e) => {
    const b = e.target.closest('.shot');
    if (b) open(Number(b.dataset.shot) - 1);
  });
  lb.addEventListener('click', (e) => {
    const step = e.target.closest('[data-lb-step]');
    if (step) go(idx + Number(step.dataset.lbStep), true);
    // Close first, so the ticket checkout opens on the page and not under the viewer
    if (e.target.closest('[data-lb-close], [data-cta]')) lb.close();
  });
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1, true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1, true); }
  });
  addEventListener('resize', () => { if (lb.open) go(idx, false); });
  lb.addEventListener('close', () => { document.documentElement.classList.remove('lb-open'); hold(); });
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

// ── Cookie choice ────────────────────────────────────────────────────────
const consent = (function consentChoice() {
  // Two steps. On arrival, a small bar that can be ignored (#cookieBar). At "Get tickets", if there is still no
  // choice, a sheet (#consent) that asks before the checkout. Accept and No thanks look the same and both go on.
  // Events from before the choice are held in track.js and sent with their original time if they accept.
  // How many choose what is counted on the platform (Meta ads → Results): only the step and the answer, with the
  // event, and no cookie, id or anything else about the visitor.
  const bar = $('#cookieBar'), box = $('#consent');
  let waiting = [];
  let step = 'banner';
  const count = (what) => {
    const body = JSON.stringify({ event_slug: EVENT.slug, what });
    try {
      fetch(PLATFORM + 'consent', { method: 'POST', body, keepalive: true, mode: 'cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    } catch (_) { /* nothing to do */ }
  };
  const showBar = (on) => {
    bar.hidden = !on;
    document.documentElement.classList.toggle('cbar-on', on);
    if (on) document.documentElement.style.setProperty('--cbar-h', `${bar.offsetHeight}px`);
  };
  const show = (on) => {
    if (on && !box.open) {
      if (typeof box.showModal === 'function') box.showModal(); else box.setAttribute('open', '');
      // Focus Accept rather than the Privacy link, so the first Enter/Space lands on a button
      box.querySelector('.c-yes').focus({ preventScroll: true });
    } else if (!on && box.open) {
      box.close ? box.close() : box.removeAttribute('open');
    }
    document.documentElement.classList.toggle('consent-open', on);
  };
  const choose = (e) => {
    const b = e.target.closest('[data-consent]');
    if (!b) return;
    AT.consent.set(b.dataset.consent === 'granted');
    count(`${step}_${b.dataset.consent}`);
    showBar(false);
    show(false);
    const go = waiting;
    waiting = [];
    go.forEach(fn => fn());
  };
  bar.addEventListener('click', choose);
  box.addEventListener('click', choose);
  box.addEventListener('close', () => document.documentElement.classList.remove('consent-open'));
  // Esc only closes it once a choice exists (reopened from Cookie settings)
  box.addEventListener('cancel', (e) => {
    if (!AT.consent.get()) e.preventDefault();
  });
  $('#cookieSettings').addEventListener('click', () => { step = 'settings'; show(true); });
  addEventListener('resize', () => { if (!bar.hidden) showBar(true); });
  if (!AT.consent.get()) {
    showBar(true);
    count('banner_shown');
  }
  // Resolves at once when the visitor has chosen before, else once they tap Accept or No thanks.
  const ask = () => {
    if (AT.consent.get()) return Promise.resolve();
    return new Promise((resolve) => {
      waiting.push(resolve);
      step = 'checkout';
      count('checkout_shown');
      show(true);
    });
  };
  return { ask };
})();
