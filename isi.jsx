// isi.jsx — Ascension International Student Intro 2027 (/intro)
// What the ISI is, how it started in 2026, and photos/video from Ascension.
// 2027 dates, venues and lineup are not decided: keep this page free of them.

const { MonoNav, MonoFooter, BWPhoto, monoStyles, Lightbox, ALBUMS, ALBUM_LAYOUTS, pageRoot } = window;

const ISI_INSTAGRAM = 'https://instagram.com/ascensionfestival.nl';

const isiH2   = { fontFamily: 'Montserrat', fontWeight: 300, fontSize: 60, lineHeight: 0.98, letterSpacing: '-0.032em', margin: 0 };
const isiBody = { fontFamily: 'Montserrat', fontWeight: 400, fontSize: 16, lineHeight: 1.72, margin: '0 0 16px', opacity: .85 };
const isiEyebrow = { ...monoStyles.mono, opacity: .55, fontSize: 10, marginBottom: 18 };
const isiBtn  = { display: 'inline-block', color: '#fafafa', border: '1px solid rgba(255,255,255,.7)', padding: '14px 24px', textDecoration: 'none', ...monoStyles.mono, fontSize: 11, WebkitTapHighlightColor: 'transparent' };

// ── Video tile that plays only while on screen, with an optional sound toggle ─
function IsiVideo({ src, poster, label, sound = true }) {
  const ref = React.useRef(null);
  const [muted, setMuted] = React.useState(true);
  React.useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true; v.defaultMuted = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    if (!('IntersectionObserver' in window)) { play(); return; }
    const io = new IntersectionObserver(([e]) => { e.isIntersecting ? play() : v.pause(); }, { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  const toggle = (e) => {
    e.stopPropagation();
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (!v.muted) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    track(`ISI Page – Video ${v.muted ? 'Mute' : 'Sound On'}: ${label}`, 'media');
  };
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0a0a0a' }}>
      <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" aria-label={label}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {sound && <button onClick={toggle} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
        style={{ position: 'absolute', right: 14, bottom: 14, background: 'rgba(0,0,0,.55)', color: '#fafafa', border: '1px solid rgba(255,255,255,.35)', padding: '9px 14px', cursor: 'pointer', ...monoStyles.mono, fontSize: 9, backdropFilter: 'blur(6px)', WebkitTapHighlightColor: 'transparent' }}>
        {muted ? 'Sound on ♪' : 'Sound off'}
      </button>}
    </div>
  );
}

// ── 01 · What is the ISI: photo collage + two lines ──────────────────────
function IsiAbout() {
  return (
    <section id="about" className="af-reveal af-isi-sec" style={{ padding: '110px 48px 90px', position: 'relative', overflow: 'hidden' }}>
      <div className="af-isi-split" style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 72, alignItems: 'center' }}>
        <div className="af-isi-collage" style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gridTemplateRows: '230px 230px', gap: 8 }}>
          <BWPhoto src="assets/gallery/cf50.jpg" objectPosition="72% 30%" style={{ gridRow: 'span 2' }} />
          <BWPhoto src="assets/gallery/ob79.jpg" objectPosition="center 40%" />
          <BWPhoto src="assets/gallery/ob67.jpg" objectPosition="center 40%" />
          <BWPhoto src="assets/gallery/cf37.jpg" objectPosition="center 45%" />
          <BWPhoto src="assets/gallery/cf46.jpg" objectPosition="center 30%" />
        </div>
        <div>
          <div style={isiEyebrow}>§ 01 — What is the ISI</div>
          <h2 className="af-isi-h2" style={{ ...isiH2, fontSize: 52 }}>
            Eindhoven's International <span style={{ fontStyle: 'italic' }}>Student Intro.</span>
          </h2>
          <p style={{ ...isiBody, marginTop: 26 }}>
            Ascension's festival series to welcome international students to Eindhoven. Run by students, for students.
          </p>
          <div style={{ ...monoStyles.mono, fontSize: 10, opacity: .7, marginTop: 26, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {['Dates · soon', 'Venues · soon', 'Lineup · soon'].map((t) => (
              <span key={t} style={{ border: '1px solid rgba(250,250,250,.3)', padding: '8px 12px' }}>{t}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 02 · History: the three 2026 nights as photo cards, stats on a photo ──
const ISI_2026 = [
  { num: '01', date: '04 Sep 2026', title: 'The Opening Ball', act: 'Ft. Miguelito', venue: 'Effenaar Main Stage', album: 'openingball',     photo: 'assets/gallery/ob34.jpg', pos: 'center 40%' },
  { num: '02', date: '11 Sep 2026', title: 'Main Act',         act: 'Ft. DJ359',     venue: 'Effenaar Main Stage', album: 'mainact',         photo: 'assets/gallery/ma22.jpg', pos: 'center 50%' },
  { num: '03', date: '02 Oct 2026', title: 'New Dawn Closing Festival', act: 'Ft. Amoros', venue: 'Vibes Eindhoven', album: 'closingfestival', photo: 'assets/gallery/cf40.jpg', pos: 'center 50%' },
];

function IsiHistory() {
  const photos = ISI_2026.reduce((n, e) => n + (ALBUM_LAYOUTS[e.album] || []).length, 0);
  const stats = [['3', 'Nights'], ['3', 'Headliners'], ['3,000', 'Cap at the closing festival'], [String(photos), 'Photos']];
  return (
    <section className="af-reveal af-isi-sec" style={{ padding: '20px 48px 100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 36 }}>
        <div>
          <div style={isiEyebrow}>§ 02 — History · ISI 2026</div>
          <h2 className="af-isi-h2" style={isiH2}>Where it <span style={{ fontStyle: 'italic' }}>started.</span></h2>
        </div>
        <p style={{ ...isiBody, margin: 0, maxWidth: 420 }}>
          The first edition: three Fridays in September and October 2026, with residents Baray and Chab on every night.
        </p>
      </div>

      <div className="af-isi-cards" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {ISI_2026.map((e) => (
          <a key={e.num} href={`/gallery?album=${e.album}`} className="af-photo-item" onClick={() => track(`ISI Page – History Card: ${e.album}`, 'navigation')}
            style={{ position: 'relative', display: 'block', aspectRatio: '3 / 4', overflow: 'hidden', color: '#fafafa', textDecoration: 'none' }}>
            <BWPhoto src={e.photo} objectPosition={e.pos} style={{ position: 'absolute', inset: 0 }} />
            <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 45%, rgba(0,0,0,.85) 100%)' }} />
            <div style={{ position: 'absolute', top: 20, left: 22, right: 22, display: 'flex', justifyContent: 'space-between', ...monoStyles.mono, fontSize: 10 }}>
              <span>{e.date}</span><span style={{ opacity: .7 }}>{e.num}</span>
            </div>
            <div style={{ position: 'absolute', left: 22, right: 22, bottom: 22 }}>
              <div style={{ fontFamily: 'Montserrat', fontWeight: 300, fontSize: 32, lineHeight: 1.05, letterSpacing: '-0.02em' }}>{e.title}</div>
              <div style={{ fontFamily: 'Montserrat', fontWeight: 300, fontStyle: 'italic', fontSize: 20, marginTop: 6 }}>{e.act}</div>
              <div style={{ ...monoStyles.mono, fontSize: 9, opacity: .7, marginTop: 14, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span>{e.venue}</span><span>Photos →</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      <div className="af-isi-statband" style={{ position: 'relative', marginTop: 12, overflow: 'hidden' }}>
        <BWPhoto src="assets/gallery/ma43.jpg" objectPosition="center 40%" style={{ position: 'absolute', inset: 0 }} />
        <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.62)' }} />
        <div className="af-isi-stats" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 24, padding: '44px 40px' }}>
          {stats.map(([n, l]) => (
            <div key={l}>
              <div style={{ fontFamily: 'Montserrat', fontWeight: 200, fontSize: 64, lineHeight: 1, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{n}</div>
              <div style={{ ...monoStyles.mono, fontSize: 9, opacity: .75, marginTop: 10 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 36, flexWrap: 'wrap', textAlign: 'center' }}>
        <span style={{ ...monoStyles.mono, opacity: .55, fontSize: 9 }}>ISI 2026 was made with</span>
        <img loading="lazy" src="assets/IntStuExp (1).png" alt="International Student Experience NL" style={{ height: 24, opacity: .8, filter: 'brightness(0) invert(1)' }} />
        <img loading="lazy" src="assets/Effenaar-1024x235 (1).webp" alt="Effenaar" style={{ height: 16, opacity: .8, filter: 'brightness(0) invert(1)' }} />
        <img loading="lazy" src="assets/Vibes_logo_2022_Event_RGB_Vibes_logo_Badge_Wit.png" alt="Vibes Eindhoven" style={{ height: 30, opacity: .8 }} />
        <img loading="lazy" src="assets/starjungle-square-white.svg" alt="Starjungle Entertainment" style={{ height: 30, width: 30, opacity: .85 }} />
      </div>
    </section>
  );
}

// ── 03 · In pictures (+ the trailer, muted, and one video tile) ──────────
const ISI_PHOTOS = [
  { video: 'assets/ascension-trailer.mp4', poster: 'assets/ascension-trailer-poster.jpg', trailer: true, label: 'Ascension trailer' },
  { src: 'assets/gallery/ob76.jpg', col: 'span 4', h: 340 },
  { src: 'assets/gallery/cf13.jpg', col: 'span 4', h: 340 },
  { src: 'assets/gallery/ob31.jpg', col: 'span 4', h: 340, wideOnPhone: true },
  { video: 'assets/hero.mp4', poster: 'assets/hero-poster.jpg', col: 'span 8', h: 520, label: 'Ascension in motion' },
  { src: 'assets/gallery/cf81.jpg', col: 'span 4', h: 520 },
  { src: 'assets/gallery/ob46.jpg', col: 'span 4', h: 480 },
  { src: 'assets/gallery/ma49.jpg', col: 'span 8', h: 480, wideOnPhone: true },
];

function IsiPictures() {
  const [lightbox, setLightbox] = React.useState(null);
  const stills = ISI_PHOTOS.filter(p => p.src);
  const images = stills.map(p => p.src);
  return (
    <section className="af-reveal af-isi-sec" style={{ padding: '20px 48px 100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 32 }}>
        <div>
          <div style={isiEyebrow}>§ 03 — In pictures</div>
          <h2 className="af-isi-h2" style={isiH2}><span style={{ fontStyle: 'italic' }}>Ascension,</span> in pictures.</h2>
        </div>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          {[['openingball', 'Opening Ball'], ['mainact', 'Main Act'], ['closingfestival', 'Closing Festival']].map(([id, label]) => (
            <a key={id} href={`/gallery?album=${id}`} className="af-link" onClick={() => track(`ISI Page – Album: ${id}`, 'navigation')}
              style={{ color: '#fafafa', textDecoration: 'none', borderBottom: '1px solid #fafafa', paddingBottom: 3, ...monoStyles.mono, fontSize: 10 }}>{label} →</a>
          ))}
        </div>
      </div>
      <div className="af-gallery-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 8 }}>
        {ISI_PHOTOS.map((p, i) => p.video
          ? (
            <div key={p.video} className={p.trailer ? 'af-isi-trailer-tile' : 'af-isi-video-tile'}
              style={p.trailer
                ? { gridColumn: '1 / -1', aspectRatio: '1600 / 670', position: 'relative', overflow: 'hidden' }
                : { gridColumn: p.col, height: p.h, position: 'relative', overflow: 'hidden' }}>
              <IsiVideo src={p.video} poster={p.poster} label={p.label} sound={!p.trailer} />
            </div>
          ) : (
            <div key={p.src} className={p.wideOnPhone ? 'af-photo-item af-isi-wide-m' : 'af-photo-item'} style={{ gridColumn: p.col, height: p.h, position: 'relative' }}
              onClick={() => { const j = images.indexOf(p.src); setLightbox(j); track(`ISI Page – Open Photo ${j + 1}`, 'gallery'); }}>
              <BWPhoto src={p.src} objectPosition="center 60%" style={{ width: '100%', height: '100%' }} />
            </div>
          ))}
      </div>
      {lightbox !== null && <Lightbox images={images} startIndex={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  );
}

// ── Coming soon CTA ──────────────────────────────────────────────────────
function IsiComingSoon() {
  return (
    <section style={{ textAlign: 'center' }}>
      <div className="af-reveal af-isi-sec" style={{ padding: '40px 48px 64px' }}>
      <div style={{ ...isiEyebrow, marginBottom: 22 }}>International Student Intro 2027</div>
      <h2 className="af-isi-h2 af-isi-big" style={{ ...isiH2, fontSize: 112, lineHeight: 0.92 }}>
        Coming <span style={{ fontStyle: 'italic', fontWeight: 200 }}>soon.</span>
      </h2>
      <p style={{ ...isiBody, maxWidth: 480, margin: '24px auto 32px' }}>
        Dates, venues, lineup and tickets are announced on Instagram first.
      </p>
      <a href={ISI_INSTAGRAM} target="_blank" rel="noopener" className="af-cta-light" onClick={() => track('ISI Page – Follow Instagram', 'social')}
        style={{ ...isiBtn, background: '#fafafa', color: '#000', border: '1px solid #fafafa', fontWeight: 700 }}>
        Follow @ascensionfestival.nl →
      </a>
      </div>
      {/* Eindhoven at night, full width under the call to action */}
      <div aria-hidden className="af-isi-city" style={{ position: 'relative', height: 380, overflow: 'hidden' }}>
        <img loading="lazy" src="assets/eindhoven-city-isi.jpg" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%', display: 'block' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, #000 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 70%, #000 100%)', pointerEvents: 'none' }} />
      </div>
    </section>
  );
}

// ── Hero: Miguelito multicam, ISI 2026 Opening Ball (clip 01, drop at 31m04s) ─
// Desktop: a 16:9 recut of the same shots from the landscape cameras, so the hero
// is filled edge to edge. Phones: the vertical multicam render.
const ISI_HERO = {
  wide:     { video: 'assets/hero-isi-2027-wide.mp4', poster: 'assets/hero-isi-2027-wide-poster.jpg' },
  vertical: { video: 'assets/hero-isi-2027.mp4?v=2', poster: 'assets/hero-isi-2027-poster.jpg?v=2' },
};
// Lockup PNG: the vector Ascension logo + "INTERNATIONAL STUDENT INTRO 2027" in
// Montserrat 700 caps at .22em, run to the logo's width (2400x544, transparent).
const ISI_LOGO = 'assets/isi-2027-logo.png';

function useIsiMobile() {
  const q = '(max-width: 767px)';
  const [mobile, setMobile] = React.useState(() => window.matchMedia(q).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(q);
    const on = (e) => setMobile(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

// Same layout as the homepage hero (MonoHero / MobileMonoHero in mono.jsx)
function IsiHero() {
  const mobile = useIsiMobile();
  const media = mobile ? ISI_HERO.vertical : ISI_HERO.wide;
  return (
    <section id="home" className="af-hero" style={{ position: 'relative' }}>
      <BWPhoto key={media.video} tone="crowd" caption="" src={media.poster} video={media.video} style={{ position: 'absolute', inset: 0 }} />
      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(ellipse 70% 45% at 50% 55%, rgba(0,0,0,.6) 0%, rgba(0,0,0,0) 100%), linear-gradient(180deg, rgba(0,0,0,.3) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,.4) 100%)' }} />
      <MonoNav inverted />
      <div style={mobile
        ? { position: 'absolute', left: 0, right: 0, top: '30%', color: '#fafafa', textAlign: 'center', padding: '0 22px' }
        : { position: 'absolute', left: 0, right: 0, top: '20%', bottom: '20%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: '0 60px', textAlign: 'center' }}>
        <h1 style={{ margin: 0, width: '100%', display: 'flex', justifyContent: 'center' }}>
          <img src={ISI_LOGO} alt="Ascension International Student Intro 2027" width="2400" height="544"
            style={{ width: mobile ? '88%' : 860, maxWidth: '90%', height: 'auto', display: 'block', opacity: .92, filter: 'drop-shadow(0 0 6px rgba(255,255,255,.45)) drop-shadow(0 0 22px rgba(255,200,170,.3))' }} />
        </h1>
        <div style={{ ...monoStyles.mono, marginTop: mobile ? 20 : 32, fontSize: mobile ? 14 : 22, fontWeight: 600, letterSpacing: mobile ? '.26em' : '.32em', color: '#fafafa', textShadow: '0 2px 18px rgba(0,0,0,.6)' }}>
          Coming soon
        </div>
        <a href={ISI_INSTAGRAM} target="_blank" rel="noopener" className="af-cta-light"
          onClick={() => track(`${mobile ? 'Mobile ' : ''}ISI Hero – Follow Instagram`, 'social')}
          style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: mobile ? 22 : 30,
            background: '#fafafa', color: '#000', textDecoration: 'none', padding: mobile ? '14px 22px' : '16px 30px',
            boxShadow: '0 10px 40px rgba(0,0,0,.35)', WebkitTapHighlightColor: 'transparent' }}>
          <span style={{ ...monoStyles.mono, fontSize: mobile ? 11 : 12, fontWeight: 700, color: '#000' }}>Get notified →</span>
          <span style={{ ...monoStyles.mono, fontSize: mobile ? 8 : 9, color: '#000', opacity: .6, letterSpacing: '.16em' }}>
            Dates · venues · lineup on Instagram first
          </span>
        </a>
      </div>
      <a href="#about" className="af-scroll-hint" aria-label="Scroll down" onClick={() => track('ISI Hero – Scroll Hint', 'navigation')}
        style={{ position: 'absolute', left: '50%', bottom: mobile ? 22 : 28, transform: 'translateX(-50%)', zIndex: 2, display: 'block', padding: 10, color: '#fafafa', WebkitTapHighlightColor: 'transparent' }}>
        <svg width={mobile ? 24 : 28} height={mobile ? 12 : 14} viewBox="0 0 28 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 2l12 10 12-10" /></svg>
      </a>
    </section>
  );
}

function IsiPage() {
  return (
    <div style={pageRoot}>
      <IsiHero />
      <IsiAbout />
      <IsiHistory />
      <IsiPictures />
      <IsiComingSoon />
      <MonoFooter />
    </div>
  );
}

Object.assign(window, { IsiPage });
