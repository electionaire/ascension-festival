// consent.js — cookie choice and Google Analytics for ascensionfestival.nl and linkinbio.ascensionfestival.nl
// (linkinbio/js/consent.js is an exact copy, because that site has its own web root: change both)
//
// Nothing is loaded from Google and no analytics cookie is set until the visitor taps "Accept"
// (Dutch Telecommunicatiewet / GDPR). Until then gtag() does nothing, so clicks are not kept either.
// The choice is the asc_consent cookie on .ascensionfestival.nl (180 days), the same one
// go.ascensionfestival.nl uses (go/js/track.js): a visitor chooses once for both, which is why the
// text names Google and Meta. "Cookie settings" in the footer ([data-cookie-settings]) reopens the bar.
// Accept and No thanks look the same: refusing must be as easy and as visible as accepting.
//
// window.afGaConfig (optional, set before this file): extra settings for GA's config call.
// On localhost nothing is sent to Google: events print as [ga] … in the console.
(function () {
  'use strict';

  var GA_ID = 'G-8E1937HWYZ';
  var COOKIE = 'asc_consent';
  var DAYS = 180;
  var host = location.hostname;
  var isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|.*\.local$|.*\.test$)/.test(host);
  var domain = /(^|\.)ascensionfestival\.nl$/.test(host) ? '; domain=.ascensionfestival.nl' : '';
  var loaded = false;
  var bar = null;
  var opener = null;

  function read() {
    var m = document.cookie.match('(?:^|; )' + COOKIE + '=([^;]*)');
    var v = m ? decodeURIComponent(m[1]).split(':')[0] : '';
    return v === 'granted' || v === 'denied' ? v : '';
  }
  function write(name, value, seconds, dom) {
    document.cookie = name + '=' + encodeURIComponent(value) + '; max-age=' + seconds + '; path=/' + dom +
      '; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '');
  }

  var choice = read();

  // ── Google Analytics ───────────────────────────────────────────────────
  window.dataLayer = window.dataLayer || [];
  function push() { window.dataLayer.push(arguments); }
  window.gtag = function () {
    if (choice !== 'granted') return;
    if (isLocal) { console.log('[ga]', [].slice.call(arguments)); return; }
    push.apply(null, arguments);
  };
  function startGa() {
    window['ga-disable-' + GA_ID] = false;
    if (loaded) return;
    loaded = true;
    gtag('consent', 'default', {
      ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted',
    });
    gtag('js', new Date());
    gtag('config', GA_ID, window.afGaConfig || {});
    if (isLocal) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }
  // Also clears what the site set before it asked
  function stopGa() {
    window['ga-disable-' + GA_ID] = true;
    document.cookie.split('; ').forEach(function (c) {
      var name = c.split('=')[0];
      if (!/^(_ga(_.*)?|_gid|_gat.*|_gcl_.*|_fbp|_fbc|asc_vid)$/.test(name)) return;
      write(name, '', 0, '');
      if (domain) write(name, '', 0, domain);
    });
  }
  if (choice === 'granted') startGa(); else stopGa();

  // ── The bar ────────────────────────────────────────────────────────────
  function build() {
    bar = document.createElement('div');
    bar.className = 'af-cbar';
    bar.id = 'cookieBar';
    bar.hidden = true;
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookies');
    bar.innerHTML =
      '<p>Cookies? Google and Meta cookies show us how our sites are used and which ads work. <a href="https://ascensionfestival.nl/legal">Privacy</a></p>' +
      '<div class="af-cbar-btns">' +
        '<button type="button" data-consent="denied">No thanks</button>' +
        '<button type="button" data-consent="granted">Accept</button>' +
      '</div>';
    document.body.appendChild(bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]');
      if (b) set(b.dataset.consent === 'granted');
    });
    window.addEventListener('resize', measure);
  }
  // The page gets room at the bottom, so the bar never hides the end of the footer
  function measure() {
    document.documentElement.style.setProperty('--af-cbar-h', bar.hidden ? '0px' : bar.offsetHeight + 'px');
  }
  function show(on) {
    bar.hidden = !on;
    document.documentElement.classList.toggle('af-cbar-on', on);
    measure();
  }
  function set(granted) {
    choice = granted ? 'granted' : 'denied';
    write(COOKIE, choice + ':' + Math.floor(Date.now() / 1000), DAYS * 86400, domain);
    if (granted) startGa(); else stopGa();
    show(false);
    if (opener) { opener.focus(); opener = null; }
  }
  function init() {
    build();
    if (!choice) show(true);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cookie-settings]');
      if (!b) return;
      opener = b;
      show(true);
      bar.querySelector('button').focus();
    });
    // Chosen meanwhile in another tab or on the ticket page
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var now = read();
      if (!now || now === choice) return;
      choice = now;
      if (now === 'granted') startGa(); else stopGa();
      show(false);
    });
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);

  window.afConsent = { get: function () { return choice; } };
})();
