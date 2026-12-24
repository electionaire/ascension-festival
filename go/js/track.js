// track.js — consent, GA4, Meta Pixel + Conversions API for go.ascensionfestival.nl
//
// One call sends an event everywhere it should go:
//   AT.track('initiate_checkout', { value: 17.98, currency: 'EUR', contents: [...] })
//     → Meta Pixel (browser)  fbq('track', 'InitiateCheckout', …, { eventID })
//     → Meta Conversions API  POST /api/e  (same event_id, so Meta counts it once)
//     → GA4                   gtag('event', 'begin_checkout', { items: [...] })
// The EVENTS table below says which names each event gets on each side.
//
// Meta standard events use Meta's own parameter names and types: value (number),
// currency (ISO 4217), content_ids, content_type 'product', contents [{ id, quantity,
// item_price }], num_items, order_id. GA4 gets the same data as its ecommerce items.
//
// Consent (EU / Dutch Telecommunicatiewet): nothing goes to Meta or Google, Google's script
// is not loaded and no marketing or analytics cookies are set until the visitor taps "Accept".
// Events from before that are held in memory and sent the moment they accept (Meta gets their
// original time). If they decline, the queue is dropped.
// The choice is stored in the asc_consent cookie on .ascensionfestival.nl (180 days), shared with
// ascensionfestival.nl and linkinbio (consent.js there).
//
// URL switches:  ?debug=1  log every event to the console
//                ?meta_test=TEST12345  send Conversions API events to Events Manager → Test events
// On localhost nothing is loaded from Google or Meta: events print as [track] … and the
// Conversions API endpoint runs in dry-run mode.
(function () {
  'use strict';

  // ── Config ─────────────────────────────────────────────────────────────
  var CFG = {
    gaId: 'G-8E1937HWYZ',             // same GA4 property as ascensionfestival.nl and linkinbio
    // Meta Pixel / dataset IDs. Must be the same IDs as meta.pixel_ids in go-config.php on the server.
    metaPixelIds: ['1163673416533126'], // Ascension dataset; more IDs = send to several
    capiEndpoint: '/api/e',
    contentGroup: 'go',
    consentCookie: 'asc_consent',
    consentDays: 180,
    idDays: 180,
  };

  // Event key → name per destination. custom: Meta trackCustom instead of a standard event.
  // ga: null = not sent to GA (GA records page_view itself). meta: null = GA only.
  var EVENTS = {
    // Meta standard events: the funnel ads optimise on
    page_view:         { meta: 'PageView',         ga: null },
    view_content:      { meta: 'ViewContent',      ga: 'view_item' },        // offer shown
    add_to_cart:       { meta: 'AddToCart',        ga: 'add_to_cart' },      // tickets reserved on pretix
    initiate_checkout: { meta: 'InitiateCheckout', ga: 'begin_checkout' },   // pretix checkout opened
    add_payment_info:  { meta: 'AddPaymentInfo',   ga: 'add_payment_info' }, // payment method chosen
    purchase:          { meta: 'Purchase',         ga: 'purchase' },         // order placed (pretix confirmation)
    // Meta custom events: audiences and reporting
    engaged:           { meta: 'EngagedVisit',     ga: 'engaged_visit', custom: true },
    scroll:            { meta: 'ScrollDepth',      ga: 'scroll_depth',  custom: true },
    time_on_page:      { meta: 'TimeOnPage',       ga: 'time_on_page',  custom: true },
    section_view:      { meta: 'SectionView',      ga: 'section_view',  custom: true },
    faq_open:          { meta: 'FaqOpen',          ga: 'faq_open',      custom: true },
    photo_open:        { meta: 'PhotoView',        ga: 'photo_view',    custom: true }, // crowd photo opened full screen
    checkout_closed:   { meta: 'CheckoutClosed',   ga: 'checkout_closed', custom: true }, // left without buying
    // GA only
    ticket_tap:        { meta: null,               ga: 'ticket_tap' },
    quantity:          { meta: null,               ga: 'select_quantity' },
    checkout_step:     { meta: null,               ga: 'checkout_progress' },
    checkout_error:    { meta: null,               ga: 'checkout_error' },
    link_click:        { meta: null,               ga: 'link_click' },
    consent:           { meta: null,               ga: 'consent_choice' },
  };
  var META_KEYS = ['content_ids', 'content_type', 'contents', 'content_name', 'num_items', 'order_id'];

  var host = location.hostname;
  var isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|.*\.local$|.*\.test$)/.test(host);
  var params = new URLSearchParams(location.search);
  var debug = isLocal || params.has('debug');
  var testCode = (params.get('meta_test') || '').toUpperCase();
  if (!/^TEST\d{3,12}$/.test(testCode)) testCode = '';
  var cookieDomain = /(^|\.)ascensionfestival\.nl$/.test(host) ? '; domain=.ascensionfestival.nl' : '';
  var log = function () { if (debug) console.log.apply(console, ['[track]'].concat([].slice.call(arguments))); };

  // ── Cookies ────────────────────────────────────────────────────────────
  function getCookie(name) {
    var m = document.cookie.match('(?:^|; )' + name.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)');
    return m ? decodeURIComponent(m[1]) : '';
  }
  function setCookie(name, value, days) {
    document.cookie = name + '=' + encodeURIComponent(value) + '; max-age=' + Math.round(days * 864e2) +
      '; path=/' + cookieDomain + '; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '');
  }
  function rand(n) {
    var a = new Uint8Array(n); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  // ── Attribution: what brought this visitor here ───────────────────────
  // Recommended Ads Manager URL parameters (see README): utm_*, v, ad_id, adset_id, campaign_id, placement, site
  var ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
    'ad_id', 'adset_id', 'campaign_id', 'placement', 'site', 'v'];
  var attribution = {};
  ATTR_KEYS.forEach(function (k) {
    var val = params.get(k);
    if (val) attribution[k === 'v' ? 'variant' : k] = val.slice(0, 100);
  });
  var fbclid = params.get('fbclid') || '';
  if (fbclid) attribution.click = 'meta';
  else if (params.get('gclid')) attribution.click = 'google';
  else if (params.get('ttclid')) attribution.click = 'tiktok';

  // ── Consent state ──────────────────────────────────────────────────────
  var consent = (getCookie(CFG.consentCookie).split(':')[0]) || ''; // 'granted' | 'denied' | ''
  if (consent !== 'granted' && consent !== 'denied') consent = '';
  var consentListeners = [];

  // ── GA4 (loaded only after consent) ────────────────────────────────────
  var gaOn = false;
  var gaHeld = []; // GA events from before consent
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  function startGa() {
    window['ga-disable-' + CFG.gaId] = false;
    if (!gaOn) {
      gaOn = true;
      if (!isLocal) {
        gtag('consent', 'default', {
          ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted',
        });
        var gaCfg = { content_group: CFG.contentGroup, page_title: document.title };
        if (attribution.variant) gaCfg.lp_variant = attribution.variant;
        if (params.has('ga_debug') || params.has('debug')) gaCfg.debug_mode = true;
        gtag('js', new Date());
        gtag('config', CFG.gaId, gaCfg);
        var gs = document.createElement('script');
        gs.async = true;
        gs.src = 'https://www.googletagmanager.com/gtag/js?id=' + CFG.gaId;
        document.head.appendChild(gs);
      }
    }
    var q = gaHeld; gaHeld = [];
    q.forEach(function (e) { sendGa(e[0], e[1]); });
  }
  function stopGa() {
    gaHeld = [];
    window['ga-disable-' + CFG.gaId] = true;
    clearGaCookies();
  }
  function clearGaCookies() {
    document.cookie.split('; ').forEach(function (c) {
      var name = c.split('=')[0];
      if (/^(_ga(_.*)?|_gid|_gat.*|_gcl_.*)$/.test(name)) setCookie(name, '', -1);
    });
  }
  function sendGa(name, data) {
    if (debug) log('ga', name, data);
    if (!isLocal) try { gtag('event', name, data); } catch (e) {}
  }
  if (consent === 'granted') startGa(); else clearGaCookies();

  // ── Meta identifiers (only created after consent) ─────────────────────
  var ids = { vid: '', ext: '', fbp: '', fbc: '' };
  var idsReady = null;

  function sha256(str) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }).catch(function () { return ''; });
  }

  // _fbp / _fbc in Meta's own format, on .ascensionfestival.nl, so the pixel here, the
  // Conversions API and a pixel on tickets.ascensionfestival.nl all see the same browser.
  function prepareIds() {
    if (idsReady) return idsReady;
    ids.vid = getCookie('asc_vid');
    if (!/^[a-f0-9]{32}$/.test(ids.vid)) ids.vid = rand(16);
    setCookie('asc_vid', ids.vid, CFG.idDays);

    ids.fbp = getCookie('_fbp');
    if (!/^fb\.\d\.\d{10,13}\.\d+$/.test(ids.fbp)) {
      ids.fbp = 'fb.1.' + Date.now() + '.' + (Math.floor(Math.random() * 9e9) + 1e9);
      setCookie('_fbp', ids.fbp, 90);
    }
    ids.fbc = getCookie('_fbc');
    if (fbclid && ids.fbc.split('.').slice(3).join('.') !== fbclid) {
      ids.fbc = 'fb.1.' + Date.now() + '.' + fbclid;
      setCookie('_fbc', ids.fbc, 90);
    }
    idsReady = sha256(ids.vid).then(function (h) { ids.ext = h; });
    return idsReady;
  }

  // ── Meta Pixel ─────────────────────────────────────────────────────────
  var pixelOn = false;
  function loadPixel() {
    if (pixelOn || !CFG.metaPixelIds.length) return;
    pixelOn = true;
    if (!isLocal) {
      /* Meta's base code, unchanged apart from not firing PageView itself */
      !function (f, b, e, v, n, t, s) {
        if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
        t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
      }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    } else {
      window.fbq = function () { log('fbq', [].slice.call(arguments)); };
    }
    CFG.metaPixelIds.forEach(function (id) {
      fbq('set', 'autoConfig', false, id); // no automatic button-click events or page scraping
      fbq('init', id, ids.ext ? { external_id: ids.ext } : {});
    });
  }

  // ── Conversions API relay ──────────────────────────────────────────────
  var outbox = [];
  var flushTimer = 0;
  function capiQueue(ev) {
    outbox.push(ev);
    if (!flushTimer) flushTimer = setTimeout(function () { flush(false); }, 500);
  }
  function flush(beacon) {
    clearTimeout(flushTimer); flushTimer = 0;
    if (!outbox.length || !CFG.metaPixelIds.length) { outbox = []; return; }
    while (outbox.length) {
      var body = JSON.stringify({ events: outbox.splice(0, 10), test_event_code: testCode || undefined });
      var sent = false;
      if (beacon && navigator.sendBeacon) {
        try { sent = navigator.sendBeacon(CFG.capiEndpoint, new Blob([body], { type: 'application/json' })); } catch (e) {}
      }
      if (!sent) {
        try {
          fetch(CFG.capiEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true, credentials: 'same-origin' })
            .then(function (r) { log('capi', r.status); }).catch(function () {});
        } catch (e) {}
      }
    }
  }
  addEventListener('pagehide', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });

  // ── Meta send (browser + server, same event_id) ───────────────────────
  var held = []; // Meta events from before consent
  function cleanUrl() {
    var u = new URL(location.href);
    u.searchParams.delete('meta_test'); u.searchParams.delete('debug');
    return u.toString();
  }
  function sendMeta(e) {
    if (!CFG.metaPixelIds.length) { log('meta (no pixel id configured)', e.name, e.data); return; }
    if (window.fbq) {
      fbq(e.custom ? 'trackCustom' : 'track', e.name, e.data, { eventID: e.id });
    }
    capiQueue({
      event_name: e.name,
      event_id: e.id,
      event_time: e.time,
      custom: !!e.custom,
      event_source_url: e.url,
      referrer_url: document.referrer || undefined,
      custom_data: e.data,
      user_data: { fbp: ids.fbp || undefined, fbc: ids.fbc || undefined, external_id: ids.ext || undefined },
    });
    log('meta', e.name, e.id, e.data);
  }

  // ── Public API ─────────────────────────────────────────────────────────
  var sentOnce = {};
  function track(key, data, opts) {
    var def = EVENTS[key];
    if (!def) { log('unknown event', key); return; }
    opts = opts || {};
    if (opts.once) { if (sentOnce[key]) return; sentOnce[key] = 1; }
    data = data || {};
    var ctx = {};
    Object.keys(attribution).forEach(function (k) { ctx[k] = attribution[k]; });
    var page = document.body && document.body.dataset;
    if (page && page.variant) ctx.variant = page.variant;
    Object.keys(data).forEach(function (k) { if (data[k] !== undefined && data[k] !== null && data[k] !== '') ctx[k] = data[k]; });

    // GA4: Meta's product fields become GA4 ecommerce items
    if (def.ga) {
      var g = Object.assign({ page_type: CFG.contentGroup }, ctx);
      if (Array.isArray(data.contents)) {
        g.items = data.contents.map(function (c) { return { item_id: c.id, item_name: data.content_name || c.id, item_variant: data.ticket_round, price: c.item_price, quantity: c.quantity }; });
      }
      if (data.order_id) g.transaction_id = data.order_id;
      META_KEYS.forEach(function (k) { delete g[k]; });
      if (consent === 'granted') sendGa(def.ga, g);
      else if (consent !== 'denied' && gaHeld.length < 60) gaHeld.push([def.ga, g]);
    }

    // Meta
    if (!def.meta || consent === 'denied') return;
    // A fixed event ID (Purchase: purchase.<event>.<order code>) lets Meta merge the browser
    // event, this page's server copy and the pretix webhook's server copy into one.
    var eid = opts.eventId && /^[a-z_]{2,30}\.[\w.-]{4,80}$/.test(opts.eventId) ? opts.eventId : key + '.' + rand(8);
    var ev = { name: def.meta, custom: !!def.custom, id: eid, time: Math.floor(Date.now() / 1000), url: cleanUrl(), data: ctx };
    if (consent === 'granted') {
      (idsReady || prepareIds()).then(function () { sendMeta(ev); });
    } else if (held.length < 60) {
      held.push(ev);
    }
  }

  function setConsent(granted) {
    var prev = consent;
    consent = granted ? 'granted' : 'denied';
    setCookie(CFG.consentCookie, consent + ':' + Math.floor(Date.now() / 1000), CFG.consentDays);
    if (granted) {
      startGa();
      prepareIds().then(function () {
        loadPixel();
        var q = held; held = [];
        q.forEach(sendMeta);
      });
    } else {
      held = [];
      stopGa();
      if (window.fbq && pixelOn) try { fbq('consent', 'revoke'); } catch (e) {}
      ['_fbp', '_fbc', 'asc_vid'].forEach(function (c) { setCookie(c, '', -1); });
    }
    if (prev !== consent) track('consent', { choice: consent });
    consentListeners.forEach(function (fn) { try { fn(consent); } catch (e) {} });
  }

  // Already accepted on an earlier visit (here or elsewhere on ascensionfestival.nl)
  if (consent === 'granted') prepareIds().then(loadPixel);

  window.AT = {
    track: track,
    flush: function () { flush(true); },
    consent: {
      get: function () { return consent; },
      set: setConsent,
      onChange: function (fn) { consentListeners.push(fn); },
    },
    attribution: attribution,
    isLocal: isLocal,
    debug: debug,
  };
  log('ready', { consent: consent || 'not asked', attribution: attribution, pixels: CFG.metaPixelIds.length, test: testCode || null });
})();
