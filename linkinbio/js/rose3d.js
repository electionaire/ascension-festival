// rose3d.js — a procedural 3D rose that spins, used by the "Send a rose" button,
// the send sheet and the recipient's rose card. No model files: every petal is a
// bent plane laid out on a golden-angle spiral, so the whole rose costs ~0 KB of assets.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°

// One petal / leaf / sepal: a subdivided plane, shaped, cupped, curled and tilted open.
// Local frame: the petal grows along +y from its base and faces +z (away from the
// rose's centre), so cupping pulls its edges toward -z, around the bud.
function petalGeometry(o) {
  const { w, h, cup = 0, curl = 0, open = 0, ruffle = 0, fold = 0, seed = 0,
          shape = 'petal', base, tip, edge, segW = 14, segH = 18 } = o;
  const g = new THREE.PlaneGeometry(1, 1, segW, segH);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const co = Math.cos(open), so = Math.sin(open);

  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i);         // -0.5 … 0.5 across
    const v = p.getY(i) + 0.5;   //  0   … 1   along

    let prof;
    if (shape === 'leaf')       prof = Math.pow(Math.sin(Math.PI * v), 0.85);
    else if (shape === 'sepal') prof = Math.pow(1 - v, 1.1) * 0.85 + 0.15 * (1 - v);
    else prof = v < 0.6
      ? 0.18 + 0.82 * Math.pow(Math.sin((v / 0.6) * Math.PI / 2), 0.85)   // narrow claw widening out
      : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.6) / 0.43, 2)));      // broad rounded lip

    const x = u * w * prof;
    const y = v * h;
    let z = -cup * x * x / Math.max(w, 1e-3);
    z += fold * Math.abs(x);
    z += curl * h * Math.pow(Math.max(0, v - 0.45) / 0.55, 2.4);
    if (ruffle) z += ruffle * h * 0.12 * Math.sin(u * 9 + seed * 1.7) * v * v;

    p.setXYZ(i, x, y * co - z * so, y * so + z * co);

    c.copy(base).lerp(tip, Math.pow(v, 0.8));
    if (edge) c.lerp(edge, Math.min(1, Math.pow(Math.abs(u) * 2, 3) * v * 0.7 + Math.pow(v, 6) * 0.35));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function buildRose() {
  const rose = new THREE.Group();
  const head = new THREE.Group();
  rose.add(head);

  const petalMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide,
    roughness: 0.48, metalness: 0,
    sheen: 0.8, sheenColor: new THREE.Color('#ff5fae'), sheenRoughness: 0.4,
    clearcoat: 0.3, clearcoatRoughness: 0.35,
  });
  const greenMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, clearcoat: 0.2,
  });

  const deep = new THREE.Color('#24000f');
  head.scale.setScalar(0.86);
  const N = 30;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const geo = petalGeometry({
      w: 0.34 + 0.7 * t,
      h: 0.6 + 0.36 * t,
      cup: 3.0 - 1.5 * t,
      curl: 0.04 + 0.5 * Math.pow(t, 1.6),
      open: 0.03 + 0.78 * Math.pow(t, 1.9),
      ruffle: 0.1 + 0.25 * t,
      seed: i,
      base: deep,
      tip: new THREE.Color().setHSL(0.945 + 0.012 * t, 0.88, 0.38 - 0.06 * t),
      edge: new THREE.Color('#ff86c2'),
    });
    const m = new THREE.Mesh(geo, petalMat);
    m.position.set(0, -0.04 * t, 0.01 + 0.1 * t);
    const pivot = new THREE.Group();
    pivot.rotation.y = i * GOLDEN;
    pivot.add(m);
    head.add(pivot);
  }

  // Sepals: five green points folding down under the bloom
  for (let i = 0; i < 5; i++) {
    const geo = petalGeometry({
      shape: 'sepal', w: 0.2, h: 0.5, cup: 0.6, curl: 0.25, open: 2.05,
      base: new THREE.Color('#1c4d26'), tip: new THREE.Color('#2f7a3a'),
    });
    const m = new THREE.Mesh(geo, greenMat);
    m.position.set(0, -0.02, 0.08);
    const pivot = new THREE.Group();
    pivot.rotation.y = i * (Math.PI * 2 / 5) + 0.3;
    pivot.add(m);
    head.add(pivot);
  }

  const receptacle = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 20, 14),
    new THREE.MeshStandardMaterial({ color: '#21592c', roughness: 0.6 })
  );
  receptacle.scale.set(1, 0.85, 1);
  receptacle.position.y = -0.06;
  rose.add(receptacle);

  // Stem with a gentle S-curve
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3(0.04, -0.7, 0.03),
    new THREE.Vector3(-0.05, -1.45, -0.01),
    new THREE.Vector3(0.02, -2.25, 0.02),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 0.036, 10),
    new THREE.MeshStandardMaterial({ color: '#1f5a2b', roughness: 0.55 })
  );
  rose.add(stem);

  // Two leaves on opposite sides of the stem, plus a couple of thorns
  [[0.38, 0.4], [0.6, 0.4 + Math.PI]].forEach(([at, rotY], k) => {
    const geo = petalGeometry({
      shape: 'leaf', w: 0.3, h: 0.6, fold: 0.22, curl: 0.18, open: 0.95,
      base: new THREE.Color('#163f20'), tip: new THREE.Color('#3b8a45'), edge: new THREE.Color('#5fae5c'),
    });
    const leaf = new THREE.Mesh(geo, greenMat);
    const pivot = new THREE.Group();
    pivot.position.copy(curve.getPoint(at));
    pivot.rotation.y = rotY;
    pivot.rotation.z = k ? 0.2 : -0.2;
    pivot.add(leaf);
    rose.add(pivot);
  });
  const thornMat = new THREE.MeshStandardMaterial({ color: '#2a5a2a', roughness: 0.5 });
  [0.25, 0.5, 0.75].forEach((at, k) => {
    const th = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 6), thornMat);
    const pt = curve.getPoint(at);
    const a = k * 2.3;
    th.position.set(pt.x + Math.cos(a) * 0.04, pt.y, pt.z + Math.sin(a) * 0.04);
    th.rotation.set(Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4);
    rose.add(th);
  });

  return rose;
}

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,190,235,.85)');
  grd.addColorStop(1, 'rgba(255,80,180,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FRAMING = {
  // [camera position, look-at target, field of view]
  head: [[0, 0.75, 3.5], [0, 0.12, 0], 30],
  badge: [[0, 1.05, 5.5], [0, -0.05, 0], 30],   // whole bloom inside a small circle, with breathing room
  full:  [[0, 0.05, 7.8], [0, -0.5, 0], 30],
  bloom: [[0, 0.3, 5.0], [0, -0.3, 0], 30],
};

/**
 * Render a spinning rose into a canvas.
 * Returns { pause, resume, dispose, renderOnce } or null when WebGL is unavailable.
 */
export function mountRose(canvas, { framing = 'full', speed = 0.8, sparkles = true, angle = null } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: angle !== null });
  } catch (e) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#ffc4ea', '#2a0a3d', 0.7));
  const key = new THREE.DirectionalLight('#ffe0f0', 2.4);
  key.position.set(2.5, 3.5, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#a463ff', 3.2);
  rim.position.set(-3, 1.5, -2.5);
  scene.add(rim);
  const under = new THREE.PointLight('#ff4fb4', 6, 6, 1.6);
  under.position.set(0, -0.8, 1.6);
  scene.add(under);

  const tilt = new THREE.Group();
  tilt.rotation.x = 0.48;
  const rose = buildRose();
  tilt.add(rose);
  scene.add(tilt);

  let points = null;
  if (sparkles) {
    const n = framing === 'head' ? 26 : 70;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 1.0 + Math.random() * (framing === 'head' ? 0.5 : 1.0);
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = (Math.random() - 0.5) * (framing === 'head' ? 1.4 : 3.2) + (framing === 'head' ? 0.25 : -0.5);
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: framing === 'head' ? 0.09 : 0.11, map: sparkleTexture(), transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9,
    }));
    scene.add(points);
  }

  const [camPos, target, fov] = FRAMING[framing] || FRAMING.full;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 50);
  camera.position.set(...camPos);
  camera.lookAt(...target);

  function resize() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  ro && ro.observe(canvas);

  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, last = 0, t = 0, paused = false, onScreen = true;

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    t += dt;
    rose.rotation.y += dt * speed * (reduceMotion ? 0.25 : 1);
    tilt.position.y = Math.sin(t * 1.3) * 0.035;
    if (points) { points.rotation.y -= dt * 0.12; points.material.opacity = 0.65 + Math.sin(t * 2.2) * 0.25; }
    renderer.render(scene, camera);
    schedule();
  }
  function schedule() {
    if (!raf && !paused && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function renderOnce() { renderer.render(scene, camera); }

  if (angle !== null) {
    rose.rotation.y = angle;
    renderOnce();
  } else {
    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; last = 0; schedule(); })
      : null;
    io && io.observe(canvas);
    document.addEventListener('visibilitychange', () => { last = 0; schedule(); });
    schedule();
  }

  return {
    pause() { paused = true; if (raf) cancelAnimationFrame(raf); raf = 0; },
    resume() { paused = false; last = 0; schedule(); },
    renderOnce,
    dispose() { this.pause(); ro && ro.disconnect(); renderer.dispose(); },
  };
}
