// ga.js — Google Analytics 4 for linkinbio.ascensionfestival.nl
// Same GA4 property as ascensionfestival.nl, so a visitor can be followed from the
// bio link → website in one session (cookies are set on .ascensionfestival.nl).
//
// Source shortcuts: share the link as  linkinbio.ascensionfestival.nl/?s=story  (etc.)
// and the visit is attributed to that campaign source without long UTM strings.
// Real utm_* parameters always win over a shortcut.
//
// On localhost nothing is sent: events are printed to the console as [ga] …
// Add ?ga_debug=1 on the live site to see events in GA4 → Admin → DebugView.
(function () {
  var GA_ID = 'G-8E1937HWYZ';
  var CAMPAIGN = 'valentines-2027';
  var SOURCES = {
    bio:      ['instagram', 'social', 'bio'],
    story:    ['instagram', 'social', 'story'],
    dm:       ['instagram', 'social', 'dm'],
    tiktok:   ['tiktok', 'social', 'bio'],
    whatsapp: ['whatsapp', 'social', 'message'],
    qr:       ['qr', 'offline', 'qr'],
    flyer:    ['flyer', 'offline', 'flyer'],
    poster:   ['poster', 'offline', 'poster'],
    rose:     ['rose', 'email', 'rose-card'],
    rose_back:['rose', 'referral', 'send-back'],
  };

  var host = location.hostname;
  var isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|.*\.local$|.*\.test$)/.test(host);
  var params = new URLSearchParams(location.search);

  // Build the page_location GA sees: shortcut → utm_* (only if no utm_* present)
  var url = new URL(location.href);
  var s = (params.get('s') || '').toLowerCase();
  if (s && !params.has('utm_source')) {
    var m = SOURCES[s] || [s.replace(/[^a-z0-9_-]/g, '').slice(0, 30), 'referral', s];
    url.searchParams.set('utm_source', m[0]);
    url.searchParams.set('utm_medium', m[1]);
    url.searchParams.set('utm_campaign', CAMPAIGN);
    url.searchParams.set('utm_content', m[2]);
  }
  url.searchParams.delete('r'); // rose card payload: personal note, never sent to GA

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };

  if (!isLocal) {
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(tag);
    var cfg = {
      page_location: url.toString(),
      page_title: document.title,
      content_group: 'linkinbio',
    };
    if (params.has('ga_debug')) cfg.debug_mode = true;
    gtag('js', new Date());
    gtag('config', GA_ID, cfg);
  }

  // track('event_name', { … })  — all events carry page_type so they're easy to filter
  window.track = function (name, p) {
    var payload = Object.assign({ page_type: document.body ? (document.body.dataset.page || 'linkinbio') : 'linkinbio' }, p || {});
    if (isLocal) { console.log('[ga]', name, payload); return; }
    try { gtag('event', name, payload); } catch (e) {}
  };
  window.__lib = { isLocal: isLocal, source: s };
})();
