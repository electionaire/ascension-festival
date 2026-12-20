// isi.jsx — Ascension International Student Intro 2027 (/intro)
// What the ISI is, how it started in 2026, and photos/video from Ascension.
// 2027 dates, venues and lineup are not decided: keep this page free of them.

const { MonoNav, MonoFooter, BWPhoto, monoStyles, Lightbox, ALBUMS, ALBUM_LAYOUTS, pageRoot } = window;

const ISI_INSTAGRAM = 'https://instagram.com/ascensionfestival.nl';

const isiH2   = { fontFamily: 'Montserrat', fontWeight: 300, fontSize: 60, lineHeight: 0.98, letterSpacing: '-0.032em', margin: 0 };
const isiBody = { fontFamily: 'Montserrat', fontWeight: 400, fontSize: 16, lineHeight: 1.72, margin: '0 0 16px', opacity: .85 };
const isiEyebrow = { ...monoStyles.mono, opacity: .55, fontSize: 10, marginBottom: 18 };
const isiBtn  = { display: 'inline-block', color: '#fafafa', border: '1px solid rgba(255,255,255,.7)', padding: '14px 24px', textDecoration: 'none', ...monoStyles.mono, fontSize: 11, WebkitTapHighlightColor: 'transparent' };

// ── Poster decor (from the ISI 2027 cover): planets, stars, shooting stars, the plains ──
// Planets are the cover's NASA photos (public domain) in the dusk tints, rendered by
// ~/ISI2027/source (nibera_space.planet_png). Silhouettes: Catharinakerk, Evoluon, the Blob.
const ISI_PLANET = {
  jupiter:  'assets/isi/planet-jupiter.webp',
  mars:     'assets/isi/planet-mars.webp',
  callisto: 'assets/isi/planet-callisto.webp',
  // the same planets lit like the hero video: red stage light from the rig above, a teal bounce from the screen
  'hero-jupiter':  'assets/isi/planet-hero-jupiter.webp',
  'hero-mars':     'assets/isi/planet-hero-mars.webp',
  'hero-callisto': 'assets/isi/planet-hero-callisto.webp',
};

// Slow hover: each planet bobs on its own period so they never move in step
function IsiPlanet({ name, size, style, dur = 9, delay = 0, drift = 10, className = '', imgClass = '', eager = false }) {
  return (
    <span aria-hidden className={`af-isi-orbit ${className}`}
      style={{ position: 'absolute', display: 'block', width: size, height: size, pointerEvents: 'none', zIndex: 0,
        '--rx': `${Math.round(drift * 2.4)}px`, animationDuration: `${dur}s`, animationDelay: `${-delay}s`, ...style }}>
      <img src={ISI_PLANET[name]} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} draggable="false"
        className={`af-isi-planet ${imgClass}`}
        style={{ display: 'block', width: '100%', height: '100%', userSelect: 'none',
          '--ry': `${Math.round(drift * 1.5)}px`, animationDuration: `${dur}s`, animationDelay: `${-(delay + dur / 2)}s` }} />
    </span>
  );
}

function isiRng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

// Star field, fixed per seed. A quarter of the stars twinkle.
function IsiStars({ count = 60, seed = 1, style, className = '' }) {
  const stars = React.useMemo(() => {
    const r = isiRng(seed);
    return Array.from({ length: count }, () => {
      const big = r() > .88;
      return { x: r() * 100, y: r() * 100, s: big ? 1.6 + r() * 1.2 : .7 + r() * .8, o: .3 + r() * .6,
        tw: r() < .25, d: 3 + r() * 5, dl: r() * 8, warm: r() < .3 };
    });
  }, [count, seed]);
  return (
    <div aria-hidden className={`af-isi-stars ${className}`} style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0, ...style }}>
      {stars.map((s, i) => (
        <span key={i} className={s.tw ? 'af-isi-star af-isi-tw' : 'af-isi-star af-isi-tw-soft'}
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, '--o': s.o, opacity: s.o,
            background: s.warm ? '#ffd9c2' : '#f2e8ff', animationDuration: `${s.d}s`, animationDelay: `${-s.dl}s` }} />
      ))}
    </div>
  );
}

// Shooting stars: each crosses once per cycle, at its own angle and time
function IsiShootingStars({ items }) {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}>
      {items.map((s, i) => (
        <span key={i} className="af-isi-shoot"
          style={{ top: s.top, left: s.left, '--a': `${s.angle}deg`, '--len': `${s.len || 130}px`, '--dist': `${s.dist || 420}px`,
            animationDuration: `${s.dur || 11}s`, animationDelay: `${s.delay || 0}s` }} />
      ))}
    </div>
  );
}

// The plains: three ridges like the poster's (far violet, mid navy, near ink), drawn in a
// 1600x140 box stretched to the page width. The same function places the silhouettes on them.
const ISI_RIDGE_W = 1600, ISI_RIDGE_H = 140;
const ISI_RIDGES = [
  { seed: 11, base: 40, amp: 16, color: '#3a2a6a' },
  { seed: 23, base: 64, amp: 11, color: '#1c2150' },
  { seed: 37, base: 88, amp: 8,  color: '#0e1230' },
].map((rd) => {
  const r = isiRng(rd.seed);
  return { ...rd, ph: [r(), r(), r(), r(), r()].map(v => v * Math.PI * 2) };
});
const ISI_FREQ = [1.1, 2.7, 5.3, 11.9, 23.7], ISI_WT = [.46, .27, .15, .08, .04];
function isiRidgeY(rd, x) {
  let y = 0;
  for (let i = 0; i < 5; i++) y += ISI_WT[i] * Math.sin(x / ISI_RIDGE_W * ISI_FREQ[i] * Math.PI * 2 + rd.ph[i]);
  return rd.base + rd.amp * 1.5 * y;
}
function isiRidgePath(rd) {
  let d = `M0 ${ISI_RIDGE_H}`;
  for (let x = 0; x <= ISI_RIDGE_W; x += 8) d += ` L${x} ${isiRidgeY(rd, x).toFixed(1)}`;
  return `${d} L${ISI_RIDGE_W} ${ISI_RIDGE_H} Z`;
}

// Eindhoven on the far plain, at the poster's spots: feet tucked behind the mid ridge
const ISI_SKYLINE = [
  { src: 'assets/isi/sil-catharinakerk.png', x: .20, h: 150, hm: 92, alt: 'Catharinakerk' },
  { src: 'assets/isi/sil-evoluon.png?v=2',       x: .41, h: 47,  hm: 30, alt: 'Evoluon' },
  { src: 'assets/isi/sil-blob.png',          x: .86, h: 62,  hm: 40, alt: 'The Blob' },
];

function IsiPlains() {
  const mobile = useIsiMobile();
  const ridgeBox = (layers, z) => (
    <svg aria-hidden viewBox={`0 0 ${ISI_RIDGE_W} ${ISI_RIDGE_H}`} preserveAspectRatio="none"
      style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: ISI_RIDGE_H, display: 'block', zIndex: z }}>
      {layers.map((rd) => <path key={rd.seed} d={isiRidgePath(rd)} fill={rd.color} />)}
    </svg>
  );
  const midY = (x) => isiRidgeY(ISI_RIDGES[1], x * ISI_RIDGE_W);
  const nearY = (x) => isiRidgeY(ISI_RIDGES[2], x * ISI_RIDGE_W);
  const fx = .75;
  const figH = mobile ? 26 : 36;
  return (
    <div aria-hidden className="af-isi-plains" style={{ position: 'relative', height: mobile ? 360 : 520, overflow: 'hidden',
      background: 'linear-gradient(180deg, #000 0%, #05041a 20%, #110c36 40%, #2d1a5e 54%, #5a2779 63%, #9a3a84 70%, #d24f7e 76%, #f2865c 81%, #ffc07a 86%, #ffc07a 100%)' }}>
      {/* Milky Way: a faint violet-pink band across the sky */}
      <div style={{ position: 'absolute', inset: 0, WebkitMaskImage: 'linear-gradient(transparent 0%, #000 32%, #000 70%, transparent 85%)', maskImage: 'linear-gradient(transparent 0%, #000 32%, #000 70%, transparent 85%)' }}>
        <div style={{ position: 'absolute', left: '-30%', right: '-30%', top: '0%', height: '80%', transform: 'rotate(-9deg)',
          background: 'radial-gradient(ellipse 48% 22% at 55% 50%, rgba(190,120,220,.20) 0%, rgba(120,70,180,.09) 50%, rgba(120,70,180,0) 100%)' }} />
      </div>
      <IsiStars count={mobile ? 70 : 140} seed={7} style={{ bottom: '22%', WebkitMaskImage: 'linear-gradient(#000 55%, transparent)', maskImage: 'linear-gradient(#000 55%, transparent)' }} />
      <IsiShootingStars items={[
        { top: '10%', left: '78%', angle: 152, delay: 1.5, dur: 9 },
        { top: '22%', left: '30%', angle: 148, delay: 6, dur: 12, len: 100 },
      ]} />
      <IsiPlanet name="jupiter" size={mobile ? 46 : 72} dur={11} delay={2} drift={7} style={{ right: '9%', top: mobile ? '22%' : '14%' }} />
      <IsiPlanet name="callisto" size={mobile ? 20 : 30} dur={8} delay={5} drift={5} style={{ left: '7%', top: mobile ? '24%' : '26%' }} />
      {ridgeBox([ISI_RIDGES[0]], 1)}
      {ISI_SKYLINE.map((s) => (
        <img key={s.alt} src={s.src} alt="" loading="lazy" draggable="false"
          style={{ position: 'absolute', zIndex: 2, left: `${s.x * 100}%`, transform: 'translateX(-50%)', height: mobile ? s.hm : s.h, width: 'auto',
            bottom: ISI_RIDGE_H - (midY(s.x) + 5), pointerEvents: 'none', userSelect: 'none' }} />
      ))}
      {ridgeBox([ISI_RIDGES[1]], 3)}
      {/* the lone figure from the poster, on the near ridge */}
      <svg viewBox="0 0 14 36" style={{ position: 'absolute', zIndex: 4, left: `${fx * 100}%`, transform: 'translateX(-50%)', height: figH, width: figH * 14 / 36,
        bottom: ISI_RIDGE_H - (nearY(fx) + 3) }}>
        <g fill="#070818"><circle cx="7" cy="6" r="5" />
          <path d="M1,13 L13,13 L14,30 L10,30 L10,36 L8,36 L7,27 L6,36 L4,36 L4,30 L0,30 Z" /></g>
      </svg>
      {ridgeBox([ISI_RIDGES[2]], 5)}
    </div>
  );
}

// Footer: the plains, then the usual footer on the dark ground under the near ridge
function IsiFooter() {
  return (
    <div style={{ position: 'relative' }}>
      <IsiPlains />
      {/* the ground colour sits on the wrapper, so it is there before the footer fades in */}
      <div style={{ background: 'linear-gradient(180deg, #0e1230 0%, #0a0c24 45%, #05060f 100%)', marginTop: -1 }}>
        <MonoFooter style={{ background: 'transparent' }} />
      </div>
    </div>
  );
}

// ── Video tile: muted, plays only while on screen ────────────────────────
function IsiVideo({ src, poster, label }) {
  const ref = React.useRef(null);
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
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0a0a0a' }}>
      <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" aria-label={label}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
    </div>
  );
}

// ── 01 · What is the ISI: photo collage + two lines ──────────────────────
function IsiAbout() {
  return (
    <section id="about" className="af-reveal af-isi-sec" style={{ padding: '110px 48px 90px', position: 'relative', overflow: 'hidden' }}>
      <IsiStars count={38} seed={3} />
      <IsiPlanet name="mars" size={96} dur={10} delay={1} className="af-isi-p-about-mars" style={{ right: '6%', top: 22 }} />
      <IsiPlanet name="callisto" size={26} dur={7.5} delay={3} drift={6} className="af-isi-p-about-cal" style={{ left: '3%', bottom: 34 }} />
      <div className="af-isi-split" style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 72, alignItems: 'center' }}>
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
    <section className="af-reveal af-isi-sec" style={{ padding: '20px 48px 100px', position: 'relative', overflow: 'hidden' }}>
      <IsiStars count={30} seed={5} style={{ bottom: 'auto', height: 260 }} />
      <IsiPlanet name="callisto" size={40} dur={8.5} delay={2} drift={7} className="af-isi-p-hist-cal" style={{ left: '44%', top: 18 }} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 36 }}>
        <div>
          <div style={isiEyebrow}>§ 02 — History · ISI 2026</div>
          <h2 className="af-isi-h2" style={isiH2}>Where it <span style={{ fontStyle: 'italic' }}>started.</span></h2>
        </div>
        <p style={{ ...isiBody, margin: 0, maxWidth: 420 }}>
          The first edition: three Fridays in September and October 2026.
        </p>
      </div>

      <div className="af-isi-cards" style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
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

// ── 03 · In pictures (+ the trailer and one video tile, both muted) ──────
const ISI_PHOTOS = [
  { video: 'assets/ascension-trailer.mp4?v=2', poster: 'assets/ascension-trailer-poster.jpg?v=2', trailer: true, label: 'Ascension trailer' },
  { src: 'assets/gallery/ob76.jpg', col: 'span 4', h: 340 },
  { src: 'assets/gallery/cf13.jpg', col: 'span 4', h: 340 },
  { src: 'assets/gallery/ob31.jpg', col: 'span 4', h: 340, wideOnPhone: true },
  // Miguelito multicam, ISI 2026 Opening Ball, drop at 32m46s (Ascension Multicam/renders/v5_r2 clip06): vertical, tall tile
  { video: 'assets/isi-miguelito-multicam.mp4', poster: 'assets/isi-miguelito-multicam-poster.jpg', col: 'span 4', h: 620, label: 'Miguelito at the ISI 2026 Opening Ball' },
  { src: 'assets/gallery/cf81.jpg', col: 'span 4', h: 620 },
  { src: 'assets/gallery/ob46.jpg', col: 'span 4', h: 620 },
  { src: 'assets/gallery/ma49.jpg', col: 'span 12', h: 520, wideOnPhone: true },
];

function IsiPictures() {
  const [lightbox, setLightbox] = React.useState(null);
  const stills = ISI_PHOTOS.filter(p => p.src);
  const images = stills.map(p => p.src);
  return (
    <section className="af-reveal af-isi-sec" style={{ padding: '20px 48px 100px', position: 'relative', overflow: 'hidden' }}>
      <IsiStars count={26} seed={9} style={{ bottom: 'auto', height: 220 }} />
      <IsiShootingStars items={[{ top: '30px', left: '62%', angle: 160, delay: 4, dur: 14, len: 110, dist: 360 }]} />
      <IsiPlanet name="jupiter" size={64} dur={12} delay={4} drift={8} className="af-isi-p-pics-jup" style={{ left: '54%', top: 4 }} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 32 }}>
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
      <div className="af-gallery-grid" style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 8 }}>
        {ISI_PHOTOS.map((p, i) => p.video
          ? (
            <div key={p.video} className={p.trailer ? 'af-isi-trailer-tile' : 'af-isi-video-tile'}
              style={p.trailer
                ? { gridColumn: '1 / -1', aspectRatio: '1600 / 670', position: 'relative', overflow: 'hidden' }
                : { gridColumn: p.col, height: p.h, position: 'relative', overflow: 'hidden' }}>
              <IsiVideo src={p.video} poster={p.poster} label={p.label} />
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

// ── Pre-registration (POST /api/preregister.php → CSV outside the web root) ─
const PREREG_YEARS = ['2024 or earlier', '2025', '2026', '2027', '2028 or later'];
const PREREG_EMPTY = { name: '', dob: '', email: '', street: '', postcode: '', city: '', country: '', year: '', consent: false, website: '' };

const preregLabel = { ...monoStyles.mono, display: 'block', fontSize: 10, opacity: .7, marginBottom: 8, textAlign: 'left' };
const preregInput = (bad) => ({
  width: '100%', boxSizing: 'border-box', background: '#0a0a0a', color: '#fafafa',
  border: `1px solid ${bad ? '#ff8a9a' : 'rgba(255,255,255,.3)'}`, borderRadius: 0, padding: '0 14px', height: 50,
  fontFamily: 'Montserrat', fontSize: 16, fontWeight: 400, outline: 'none', colorScheme: 'dark', WebkitAppearance: 'none',
});
const preregErr = { fontFamily: 'Montserrat', fontSize: 12, color: '#ff8a9a', marginTop: 6, textAlign: 'left' };

function PreregField({ id, label, span, error, children }) {
  return (
    <div className={`af-prereg-f af-prereg-s${span}`} style={{ gridColumn: `span ${span}` }}>
      <label htmlFor={`prereg-${id}`} style={preregLabel}>{label}</label>
      {children}
      {error && <div id={`prereg-${id}-err`} style={preregErr}>{error}</div>}
    </div>
  );
}

function IsiPreregister() {
  const [v, setV] = React.useState(PREREG_EMPTY);
  const [errors, setErrors] = React.useState({});
  const [status, setStatus] = React.useState('idle'); // idle | sending | done
  const [message, setMessage] = React.useState('');
  const opened = React.useRef(Date.now());
  const started = React.useRef(false);
  const today = new Date().toISOString().slice(0, 10);

  const set = (k) => (e) => {
    const val = e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setV((o) => ({ ...o, [k]: val }));
    if (errors[k]) setErrors((o) => { const n = { ...o }; delete n[k]; return n; });
    if (!started.current) { started.current = true; track('ISI Page – Pre-register Start', 'engagement'); }
  };
  const input = (k, type, autoComplete, extra = {}) => (
    <input id={`prereg-${k}`} name={k} type={type} value={v[k]} onChange={set(k)} autoComplete={autoComplete} required
      aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `prereg-${k}-err` : undefined}
      style={preregInput(errors[k])} {...extra} />
  );

  const submit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending'); setMessage('');
    try {
      const res = await fetch('/api/preregister.php', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...v, elapsed: Date.now() - opened.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setStatus('done');
        track('ISI Page – Pre-register Done', 'conversion');
        return;
      }
      setErrors(data.fields || {});
      setMessage(data.error || 'Something went wrong. Please try again.');
      track('ISI Page – Pre-register Error', 'engagement');
    } catch (err) {
      setMessage('No connection. Check your internet and try again.');
    }
    setStatus('idle');
  };

  if (status === 'done') {
    return (
      <div role="status" style={{ maxWidth: 560, margin: '0 auto', padding: '40px 0 8px' }}>
        <div style={{ fontFamily: 'Montserrat', fontWeight: 300, fontSize: 40, letterSpacing: '-0.02em', lineHeight: 1.05 }}>
          You're on the <span style={{ fontStyle: 'italic', fontWeight: 200 }}>list.</span>
        </div>
        <p style={{ ...isiBody, margin: '18px auto 28px' }}>
          We'll email {v.email} as soon as dates, venues and tickets for ISI 2027 are out.
        </p>
        <a href={ISI_INSTAGRAM} target="_blank" rel="noopener" onClick={() => track('ISI Page – Follow Instagram (after pre-register)', 'social')} style={isiBtn}>
          Follow @ascensionfestival.nl →
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left' }}>
      <div className="af-prereg-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '22px 16px' }}>
        <PreregField id="name" label="Full name" span={3} error={errors.name}>{input('name', 'text', 'name', { maxLength: 100 })}</PreregField>
        <PreregField id="email" label="Email" span={3} error={errors.email}>{input('email', 'email', 'email', { maxLength: 254, inputMode: 'email' })}</PreregField>
        <PreregField id="dob" label="Date of birth" span={2} error={errors.dob}>{input('dob', 'date', 'bday', { min: '1926-01-01', max: today })}</PreregField>
        <PreregField id="street" label="Street and house number" span={4} error={errors.street}>{input('street', 'text', 'street-address', { maxLength: 120 })}</PreregField>
        <PreregField id="postcode" label="Postcode" span={2} error={errors.postcode}>{input('postcode', 'text', 'postal-code', { maxLength: 12 })}</PreregField>
        <PreregField id="city" label="City" span={2} error={errors.city}>{input('city', 'text', 'address-level2', { maxLength: 80 })}</PreregField>
        <PreregField id="country" label="Country" span={2} error={errors.country}>{input('country', 'text', 'country-name', { maxLength: 60 })}</PreregField>

        <div className="af-prereg-f af-prereg-s6" style={{ gridColumn: 'span 6' }}>
          <div id="prereg-year-label" style={preregLabel}>Year you came, or are coming, to Eindhoven</div>
          <div role="radiogroup" aria-labelledby="prereg-year-label" aria-describedby={errors.year ? 'prereg-year-err' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {PREREG_YEARS.map((y) => {
              const on = v.year === y;
              return (
                <button key={y} type="button" role="radio" aria-checked={on} onClick={() => set('year')(y)}
                  style={{ ...monoStyles.mono, fontSize: 11, padding: '12px 16px', cursor: 'pointer', borderRadius: 0,
                    background: on ? '#fafafa' : 'transparent', color: on ? '#000' : '#fafafa', fontWeight: on ? 700 : 500,
                    border: `1px solid ${errors.year ? '#ff8a9a' : on ? '#fafafa' : 'rgba(255,255,255,.3)'}`, WebkitTapHighlightColor: 'transparent' }}>
                  {y}
                </button>
              );
            })}
          </div>
          {errors.year && <div id="prereg-year-err" style={preregErr}>{errors.year}</div>}
        </div>

        <div className="af-prereg-f af-prereg-s6" style={{ gridColumn: 'span 6' }}>
          <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer', fontFamily: 'Montserrat', fontSize: 13, lineHeight: 1.6, opacity: .85 }}>
            <input type="checkbox" checked={v.consent} onChange={set('consent')} aria-invalid={!!errors.consent}
              style={{ width: 18, height: 18, marginTop: 2, flex: '0 0 auto', accentColor: '#fafafa' }} />
            <span>
              I agree that Ascension keeps these details to email me about ISI 2027. I can ask for them to be deleted at any time
              {' '}(<a href="/legal" target="_blank" rel="noopener" style={{ color: '#fafafa' }}>privacy</a>).
            </span>
          </label>
          {errors.consent && <div style={preregErr}>{errors.consent}</div>}
        </div>

        {/* Hidden from people; bots fill it in */}
        <div aria-hidden style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }}>
          <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set('website')} /></label>
        </div>
      </div>

      <div style={{ marginTop: 30, display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <button type="submit" disabled={status === 'sending'} className="af-cta-light"
          style={{ ...isiBtn, background: '#fafafa', color: '#000', border: '1px solid #fafafa', fontWeight: 700, cursor: status === 'sending' ? 'wait' : 'pointer', opacity: status === 'sending' ? .7 : 1 }}>
          {status === 'sending' ? 'Sending…' : 'Pre-register →'}
        </button>
        {message && <div role="alert" style={{ ...preregErr, marginTop: 0, fontSize: 13 }}>{message}</div>}
      </div>
    </form>
  );
}

// ── Coming soon + pre-register ───────────────────────────────────────────
function IsiComingSoon() {
  return (
    <section id="preregister" style={{ textAlign: 'center', scrollMarginTop: 40, position: 'relative', overflow: 'hidden' }}>
      <IsiStars count={110} seed={13} />
      <IsiShootingStars items={[
        { top: '6%', left: '86%', angle: 150, delay: 0.5, dur: 10 },
        { top: '30%', left: '18%', angle: 32, delay: 5.5, dur: 13, len: 110 },
        { top: '58%', left: '94%', angle: 158, delay: 9, dur: 15, len: 90, dist: 340 },
      ]} />
      <IsiPlanet name="jupiter" size={170} dur={13} delay={3} drift={12} className="af-isi-p-cs-jup" style={{ left: '7%', top: 30 }} />
      <IsiPlanet name="mars" size={84} dur={10} delay={6} drift={9} className="af-isi-p-cs-mars" style={{ right: '8%', top: 210 }} />
      <IsiPlanet name="callisto" size={34} dur={7} delay={1} drift={6} className="af-isi-p-cs-cal" style={{ right: '22%', top: 56 }} />
      <div className="af-reveal af-isi-sec" style={{ position: 'relative', zIndex: 1, padding: '40px 48px 24px' }}>
      <div style={{ ...isiEyebrow, marginBottom: 22 }}>International Student Intro 2027</div>
      <h2 className="af-isi-h2 af-isi-big" style={{ ...isiH2, fontSize: 112, lineHeight: 0.92 }}>
        Coming <span style={{ fontStyle: 'italic', fontWeight: 200 }}>soon.</span>
      </h2>
      <p style={{ ...isiBody, maxWidth: 520, margin: '24px auto 40px' }}>
        Pre-register and you'll be the first to hear about dates, venues, lineup and tickets.
      </p>
      <IsiPreregister />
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
          <span style={{ position: 'relative', display: 'block', width: mobile ? '88%' : 860, maxWidth: '90%' }}>
            {/* as on the cover: Jupiter up to the right of the wordmark, Callisto out to the left, Mars low by the "2027" */}
            <IsiPlanet name="hero-jupiter" imgClass="af-isi-planet-hero" eager size={mobile ? 58 : 118} dur={11} delay={0} drift={mobile ? 6 : 10}
              style={mobile ? { right: '-2%', top: -66 } : { right: -64, top: -124 }} />
            <IsiPlanet name="hero-callisto" imgClass="af-isi-planet-hero" eager size={mobile ? 22 : 40} dur={7.5} delay={2} drift={6}
              style={mobile ? { left: '2%', top: -34 } : { left: -96, top: 8 }} />
            <IsiPlanet name="hero-mars" imgClass="af-isi-planet-hero" eager size={mobile ? 26 : 56} dur={9.5} delay={4} drift={mobile ? 5 : 7}
              style={mobile ? { left: '0%', bottom: -40 } : { right: -104, bottom: -36 }} />
            <img src={ISI_LOGO} alt="Ascension International Student Intro 2027" width="2400" height="544"
              style={{ position: 'relative', zIndex: 1, width: '100%', height: 'auto', display: 'block', opacity: .92, filter: 'drop-shadow(0 0 6px rgba(255,255,255,.45)) drop-shadow(0 0 22px rgba(255,200,170,.3))' }} />
          </span>
        </h1>
        <div style={{ ...monoStyles.mono, marginTop: mobile ? 20 : 32, fontSize: mobile ? 14 : 22, fontWeight: 600, letterSpacing: mobile ? '.26em' : '.32em', color: '#fafafa', textShadow: '0 2px 18px rgba(0,0,0,.6)' }}>
          Coming soon
        </div>
        <a href="#preregister" className="af-cta-light"
          onClick={() => track(`${mobile ? 'Mobile ' : ''}ISI Hero – Pre-register`, 'cta')}
          style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: mobile ? 22 : 30,
            background: '#fafafa', color: '#000', textDecoration: 'none', padding: mobile ? '14px 22px' : '16px 30px',
            boxShadow: '0 10px 40px rgba(0,0,0,.35)', WebkitTapHighlightColor: 'transparent' }}>
          <span style={{ ...monoStyles.mono, fontSize: mobile ? 11 : 12, fontWeight: 700, color: '#000' }}>Pre-register →</span>
          <span style={{ ...monoStyles.mono, fontSize: mobile ? 8 : 9, color: '#000', opacity: .6, letterSpacing: '.16em' }}>
            Be the first to hear dates · venues · lineup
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
      <IsiFooter />
    </div>
  );
}

Object.assign(window, { IsiPage });
