// soon.js — Ascension Season 2 "coming soon" link-in-bio (pre-announcement)
// GA4 events: link_click, share. Page views carry content_group=linkinbio.
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var track = function (name, p) { window.track && window.track(name, p); };
  var SITE_URL = 'https://linkinbio.ascensionfestival.nl/';

  $('#yr').textContent = new Date().getFullYear();

  // Background: the blurred glow loop (poster only on Save-Data / reduced motion)
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var v = $('#bgVideo');
  if (v && !reduceMotion && !saveData) {
    v.src = v.dataset.src;
    v.addEventListener('playing', function () { v.classList.add('is-playing'); }, { once: true });
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  // Dim the background as the visitor scrolls into the links
  var bg = $('.bg'), raf = 0;
  function dim() { raf = 0; bg.style.setProperty('--dim', Math.min(1, scrollY / (innerHeight * 0.75)).toFixed(3)); }
  addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(dim); }, { passive: true });
  dim();

  // Click tracking for every [data-track] link
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var outbound = false;
    try { outbound = new URL(href, location.href).hostname !== location.hostname; } catch (_) {}
    track('link_click', {
      link_id: a.dataset.track,
      link_text: (a.querySelector('.tt, .t') || a).textContent.trim().slice(0, 60),
      link_url: href,
      link_position: a.dataset.pos || '',
      outbound: outbound,
    });
  });

  // Share
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  $('#shareBtn').addEventListener('click', function () {
    var data = { title: 'Ascension — Season 2', text: 'You asked. We listened. Ascension Season 2 is coming 👀', url: SITE_URL + '?s=share' };
    if (navigator.share) {
      navigator.share(data).then(function () { track('share', { method: 'web_share', content_type: 'linkinbio' }); }, function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(data.url).then(function () {
        toast('Link copied');
        track('share', { method: 'copy_link', content_type: 'linkinbio' });
      }, function () { toast(data.url); });
    } else toast(data.url);
  });
})();
