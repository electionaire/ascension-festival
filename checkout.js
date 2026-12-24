// checkout.js — ticket checkout on the site itself, like go.ascensionfestival.nl
//
// Every link to the ticket shop (https://tickets.ascensionfestival.nl/<event>/…) opens
// the shop in a sheet on this page instead of taking people to pretix: full screen on
// phones, a centred window on computers. Buyers pick their tickets, fill in their details
// and pay inside it, then close it and they are still on the site.
//
// pretix only lets its widget pages be framed (/<event>/w/<widget id>/…; the normal shop
// page says X-Frame-Options: DENY), so the sheet opens the event's widget page. That is
// the whole shop: ticket choice, cart, checkout and payment. tickets.ascensionfestival.nl is
// the same site as ascensionfestival.nl, so the frame keeps its cookies, also in Safari.
//
// Anything unexpected (no <dialog> support, a link without an event, a ctrl/cmd-click, the
// shop not loading) → the normal shop page: a sale is never lost.
//
// Analytics: each checkout step and pretix's own ecommerce events (begin_checkout,
// add_payment_info, purchase) go to GA4. No personal data leaves pretix.

(function () {
  'use strict';

  var SHOP = 'https://tickets.ascensionfestival.nl';
  var LOAD_TIMEOUT = 15000;
  if (typeof HTMLDialogElement !== 'function') return; // very old browsers: links work as before

  var widgetId = (function () {
    var b = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  })();

  var dlg, frame, loading, err, errMsg, errLink, timer, session = null;

  function ga(name, params) {
    try { window.gtag('event', name, params || {}); } catch (e) { /* GA blocked: fine */ }
  }

  function build() {
    if (dlg) return;
    dlg = document.createElement('dialog');
    dlg.className = 'af-co';
    dlg.setAttribute('aria-label', 'Ticket checkout');
    dlg.innerHTML =
      '<div class="af-co-bar">' +
        '<span class="af-co-title"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 1 1 8 0v2h1v8H3V7h1zm2 0h4V5a2 2 0 1 0-4 0v2z" fill="currentColor"/></svg> Secure checkout</span>' +
        '<button type="button" class="af-co-close" data-close aria-label="Close checkout">' +
          '<svg viewBox="0 0 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="af-co-body">' +
        '<div class="af-co-loading"><span class="af-co-spinner" aria-hidden="true"></span><p>Opening the ticket shop…</p></div>' +
        '<div class="af-co-error" hidden><p></p><a class="af-co-errlink" target="_blank" rel="noopener">Open the ticket shop →</a></div>' +
        '<iframe title="Ticket checkout" allow="payment" referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      '</div>';
    document.body.appendChild(dlg);
    frame = dlg.querySelector('iframe');
    loading = dlg.querySelector('.af-co-loading');
    err = dlg.querySelector('.af-co-error');
    errMsg = err.querySelector('p');
    errLink = err.querySelector('a');

    frame.addEventListener('load', function () {
      if (!frame.getAttribute('src')) return;
      clearTimeout(timer);
      show('frame');
    });
    dlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || e.target === dlg) dlg.close(); // X, or a click on the backdrop
    });
    dlg.addEventListener('close', function () {
      clearTimeout(timer);
      document.documentElement.classList.remove('af-co-open');
      if (session && !session.done) {
        ga('checkout_closed', { event_label: session.event, last_step: session.last || 'loading', seconds: Math.round((Date.now() - session.started) / 1000) });
      }
      frame.removeAttribute('src');
      show('loading');
      session = null;
    });
  }

  function show(state, msg) {
    loading.hidden = state !== 'loading';
    err.hidden = state !== 'error';
    frame.classList.toggle('ready', state === 'frame');
    if (msg) errMsg.textContent = msg;
  }

  // https://tickets.ascensionfestival.nl/valentines/… → "valentines"; the shop front (no event) → null
  function eventOf(url) {
    if (url.origin !== SHOP) return null;
    var slug = url.pathname.split('/')[1] || '';
    return /^[\w-]{1,60}$/.test(slug) ? slug : null;
  }

  // Ad labels from this page's address go along, so pretix's own stats still see them
  function passParams() {
    var out = [];
    new URLSearchParams(location.search).forEach(function (v, k) {
      if (/^utm_/.test(k) || k === 'gclid' || k === '_gl') out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    });
    // The cookie choice made here goes along, so pretix doesn't ask again (no choice yet: pretix asks).
    // Unlike on go, this page has no Meta pixel of its own, so pretix's may run after Accept.
    var choice = window.afConsent ? window.afConsent.get() : '';
    if (choice) out.push('consent=' + encodeURIComponent(choice === 'granted' ? 'google_analytics,google_ads,facebook' : 'none'));
    return out.join('&');
  }

  function open(event, href) {
    build();
    session = { event: event, started: Date.now(), steps: 0, last: '', done: false };
    var extra = passParams();
    errLink.href = href;
    show('loading');
    dlg.showModal();
    document.documentElement.classList.add('af-co-open');
    frame.src = SHOP + '/' + event + '/w/' + widgetId + '/?iframe=1&locale=en' + (extra ? '&' + extra : '');
    clearTimeout(timer);
    timer = setTimeout(function () {
      show('error', 'The ticket shop is taking long to load.');
      ga('checkout_error', { event_label: event, reason: 'timeout' });
    }, LOAD_TIMEOUT);
    ga('checkout_open', { event_label: event });
  }

  // pretix → this page: each step's title, and its GA4-style ecommerce events
  window.addEventListener('message', function (e) {
    if (e.origin !== SHOP || !e.data || !session) return;
    var d = e.data;
    if (d.type === 'pretix:widget:title') {
      frame.title = d.title || 'Ticket checkout';
      var step = String(d.title || '').split('::')[0].trim().slice(0, 60);
      if (!step || step === session.last) return;
      session.last = step;
      session.steps++;
      ga('checkout_step', { event_label: session.event, step: step, step_number: session.steps });
      return;
    }
    if (d.type !== 'pretix:tracking' || !Array.isArray(d.data) || d.data[0] !== 'event') return;
    var name = d.data[1], p = d.data[2] && typeof d.data[2] === 'object' ? d.data[2] : {};
    if (['add_to_cart', 'begin_checkout', 'add_payment_info', 'purchase'].indexOf(name) < 0) return;
    if (name === 'purchase') {
      var code = String(p.transaction_id || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{3,16}$/.test(code)) return;
      session.done = true;
      if (!window.afConsent || window.afConsent.get() !== 'granted') return; // nothing to report, so nothing to remember
      var key = 'asc_purchase_' + session.event + '_' + code; // once per order, even if the confirmation shows again
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (x) { /* private mode */ }
    }
    var params = {};
    ['transaction_id', 'value', 'currency', 'items', 'payment_type'].forEach(function (k) { if (p[k] !== undefined) params[k] = p[k]; });
    params.event_label = session.event;
    ga(name, params);
  });

  // Every ticket-shop link on the site, also ones React adds later
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="' + SHOP + '/"]');
    if (!a || a.hasAttribute('data-shop-direct')) return;
    var url;
    try { url = new URL(a.href); } catch (x) { return; }
    var event = eventOf(url);
    if (!event) return; // the shop front: there is no single event to open
    e.preventDefault(); // React's own onClick (the click tracking) still runs
    open(event, a.href);
  });
})();
