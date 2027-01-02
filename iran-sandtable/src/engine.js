import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mesh as topoMesh } from 'topojson-client';
import topo50 from 'world-atlas/countries-50m.json';
import * as S from './shaders.js';
import { FILES } from './files.js';
import { PARAMS, IS_MOBILE, IS_TOUCH, IN_FRAME, QUALITY, REDUCED, typeColor, isHot, hasDirection, isAirborne } from './config.js';
import { RAD, EARTH_M, clamp, lerp, smooth, ease, ll2v, v2ll, basis, angle, near, unwrap, slerpLL, inRing, resample } from './geo.js';
import { paintBase, paintEvent } from './paint.js';

const FOV = 36, TAN = Math.tan((FOV / 2) * RAD);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function createEngine(box, onProgress = () => {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x03050b, 1);
  const el = renderer.domElement; box.appendChild(el);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 60);

  /* ---------- 素材 ---------- */
  const loader = new THREE.TextureLoader();
  const tex = async (f, srgb) => { const t = await loader.loadAsync(f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  let done = 0; const files = [['globe_day.webp', 1], ['globe_night.webp', 0], ['globe_n.webp', 0], ['globe_h.webp', 0], ['globe_clouds.webp', 0]];
  const [tDay, tNight, tN, tH, tClouds] = await Promise.all(files.map(([f, s]) => tex(FILES[f], s).then(t => { onProgress(++done / files.length); return t; })));
  // CPU 端也留一份全球高程，讓標記能站在地形上
  const GH = { w: 1024, h: 512, d: null };
  { const c = document.createElement('canvas'); c.width = GH.w; c.height = GH.h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(tH.image, 0, 0, GH.w, GH.h); GH.d = x.getImageData(0, 0, GH.w, GH.h).data; }
  const globeLand = (la, lo) => { const x = Math.floor((((lo + 180) % 360 + 360) % 360) / 360 * GH.w) % GH.w, y = clamp(Math.floor((90 - la) / 180 * GH.h), 0, GH.h - 1), h = Math.max(GH.d[(y * GH.w + x) * 4] / 127.5 - 1, 0); return h * h; };

  /* ---------- 共用 uniforms ---------- */
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
  const U = {
    tDay: { value: tDay }, tNight: { value: tNight }, tN: { value: tN }, tH: { value: tH }, tClouds: { value: tClouds }, tEvent: { value: blank },
    uEvB: { value: new THREE.Vector4(0, 0, 1, 1) }, uEvOn: { value: 0 }, uDim: { value: 0 }, uTime: { value: 0 }, uClouds: { value: 1 }, uScale: { value: 1 },
    uSun: { value: V(0, 0, 1) }, uCam: { value: V(0, 0, 3) }, uDisp: { value: 0.024 }, uAtmo: { value: 1 }, uA: { value: 0.32 }, uPx: { value: 1 }
  };
  const mat = (vs, fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: S.SAFE + vs, fragmentShader: S.SAFE + fs, uniforms: u, ...o });
  const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  /* ---------- 地球 ---------- */
  function sphere(nx, ny, r) {
    const n = (nx + 1) * (ny + 1), p = new Float32Array(n * 3), nn = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(nx * ny * 6), v = V();
    let k = 0; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) { ll2v(-90 + 180 * j / ny, -180 + 360 * i / nx, 1, v); nn.set([v.x, v.y, v.z], k * 3); p.set([v.x * r, v.y * r, v.z * r], k * 3); uv.set([i / nx, j / ny], k * 2); }
    k = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; idx.set([a, b, c, b, c + 1, c], k); k += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }
  const globe = new THREE.Mesh(IS_MOBILE ? sphere(440, 220, 1) : sphere(720, 360, 1), mat(S.globeVert, S.globeFrag, U)); globe.frustumCulled = false; scene.add(globe);
  {
    const m = topoMesh(topo50, topo50.objects.countries), p = [], a = [], v = V();
    for (const l of m.coordinates) for (let i = 1; i < l.length; i++) { if (Math.abs(l[i][0] - l[i - 1][0]) > 180) continue; for (const q of [l[i - 1], l[i]]) { ll2v(q[1], q[0], 1, v); p.push(v.x, v.y, v.z); a.push((q[0] + 180) / 360, (q[1] + 90) / 180); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('auv', new THREE.Float32BufferAttribute(a, 2));
    const b = new THREE.LineSegments(g, mat(S.borderVert, S.borderFrag, U, { transparent: true, depthWrite: false })); b.frustumCulled = false; b.renderOrder = 1; scene.add(b);
  }
  const clouds = new THREE.Mesh(sphere(96, 48, 1.034), mat(S.cloudVert, S.cloudFrag, U, { transparent: true, depthWrite: false })); clouds.renderOrder = 6; scene.add(clouds);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.5, 48, 32), mat(S.atmoVert, S.atmoFrag, U, { ...ADD, side: THREE.BackSide })); atmo.renderOrder = -1; scene.add(atmo);
  {
    const n = IS_MOBILE ? 1200 : 2600, p = [], c = [];
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 6.283, s = Math.sqrt(1 - u * u); p.push(30 * s * Math.cos(t), 30 * u, 30 * s * Math.sin(t)); const b = 0.15 + Math.random() ** 5 * 0.85; c.push(b * 0.85, b * 0.92, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const s = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false })); s.renderOrder = -2; scene.add(s);
  }

  /* ---------- 光柱：高度＝該圖標記數 ---------- */
  let pillars = null, pItems = [];
  function setPillars(items) {
    pItems = items.map(it => ({ ...it, a: 0, target: 1, flash: 0, h: 0.03 + 0.10 * Math.sqrt(clamp(it.weight, 1, 30) / 30) }));
    const g = new THREE.CylinderGeometry(0.35, 1, 1, 10, 1, true); g.translate(0, 0.5, 0);
    const col = [], c = new THREE.Color(); pItems.forEach(p => { c.set(p.color); col.push(c.r, c.g, c.b); });
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(col), 3)); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(pItems.length), 1));
    pillars = new THREE.InstancedMesh(g, mat(S.pillarVert, S.pillarFrag, {}, { ...ADD, side: THREE.DoubleSide }), pItems.length); pillars.frustumCulled = false; pillars.renderOrder = 5; scene.add(pillars);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), YUP = V(0, 1, 0), tmp = V(), tmp2 = V();
  function updatePillars(dt) {
    if (!pillars) return; const aA = pillars.geometry.attributes.aA, hide = clamp(1 - U.uDim.value * 1.4 - U.uEvOn.value * 1.2, 0, 1), k = clamp(cam.dist / 2.2, 0.12, 1);
    pItems.forEach((p, i) => {
      p.a += (p.target - p.a) * Math.min(1, dt * 5); p.flash = Math.max(0, p.flash - dt * 0.7);
      const A = p.a * hide; aA.array[i] = A * (0.85 + p.flash * 2.5);
      ll2v(p.lat, p.lng, 1, tmp); q4.setFromUnitVectors(YUP, tmp); const w = 0.0052 * k * (1 + p.flash * 1.5);
      m4.compose(tmp, q4, tmp2.set(w, Math.max(1e-5, p.h * A * lerp(0.35, 1, k) * (1 + p.flash * 0.8)), w)); pillars.setMatrixAt(i, m4);
    });
    aA.needsUpdate = true; pillars.instanceMatrix.needsUpdate = true; pillars.visible = hide > 0.01;
  }

  /* ---------- 相機 ---------- */
  const HOME = () => (cw < 700 ? 3.75 : 3.1);
  const cam = { lat: 22, lng: 55, dist: 6.5, pitch: 0, head: 0, r: 1 };
  let cw = 1, ch = 1, flight = null, vel = [0, 0], idle = 0, autoSpin = true, orbit = false, orbT = 0, off = [0, 0], offT = [0, 0], dragging = false, version = 0;
  const maxPitch = d => lerp(74, 0, smooth((d - 0.55) / 1.9));
  function applyCam() {
    const b = basis(cam.lat, cam.lng), p = Math.min(cam.pitch, maxPitch(cam.dist)) * RAD, h = cam.head * RAD;
    const f = b.north.multiplyScalar(Math.cos(h)).addScaledVector(b.east, Math.sin(h)), T = tmp.copy(b.up).multiplyScalar(cam.r);
    camera.position.copy(T).addScaledVector(b.up, cam.dist * Math.cos(p)).addScaledVector(f, -cam.dist * Math.sin(p));
    camera.up.copy(b.up).multiplyScalar(Math.sin(p)).addScaledVector(f, Math.cos(p)).normalize(); camera.lookAt(T);
    camera.near = Math.max(1e-5, cam.dist * 0.04); camera.far = cam.dist + 45;
    camera.setViewOffset(cw, ch, Math.round(off[0]), Math.round(off[1]), cw, ch); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    U.uCam.value.copy(camera.position);
  }
  function flyTo(to, ms) {
    const a = { ...cam }, z = { lat: a.lat, lng: a.lng, dist: a.dist, pitch: a.pitch, head: 0, r: 1, ...to };
    const an = angle([a.lat, a.lng], [z.lat, z.lng]); z.head = near(z.head, a.head);
    const hump = Math.max(0, Math.log(clamp(an * 1.5 + 0.02, 0.02, 2.2)) - Math.max(Math.log(a.dist), Math.log(z.dist)));
    const dur = REDUCED ? 1 : ms || clamp(1100 + an * 900 + Math.abs(Math.log(z.dist / a.dist)) * 420, 1100, 4200);
    vel = [0, 0]; autoSpin = false; orbit = false;
    return new Promise(res => { flight?.res(false); flight = { a, z, t: 0, dur, hump, res }; });
  }
  function stepFlight(dt) {
    const f = flight; f.t += dt * 1000; const t = clamp(f.t / f.dur, 0, 1), e = ease(t), m = slerpLL([f.a.lat, f.a.lng], [f.z.lat, f.z.lng], e);
    cam.lat = m[0]; cam.lng = m[1]; cam.dist = Math.exp(lerp(Math.log(f.a.dist), Math.log(f.z.dist), e) + f.hump * Math.sin(Math.PI * e));
    cam.pitch = lerp(f.a.pitch, f.z.pitch, smooth(t * 1.4 - 0.4)); cam.head = lerp(f.a.head, f.z.head, e); cam.r = lerp(f.a.r, f.z.r, e);
    if (t >= 1) { flight = null; f.res(true); }
  }
  const interacted = () => { idle = 0; autoSpin = false; orbit = false; if (flight) { const f = flight; flight = null; f.res(false); } listeners.user.forEach(f => f()); };
  function panPx(dx, dy) {
    const u = (2 * TAN * cam.dist) / ch, h = cam.head * RAD, k = Math.min(1, 0.9), pf = 1 / Math.max(0.35, Math.cos(Math.min(cam.pitch, maxPitch(cam.dist)) * RAD));
    const x = -dx * u * k, y = dy * u * k * pf, E = x * Math.cos(h) + y * Math.sin(h), N = -x * Math.sin(h) + y * Math.cos(h);
    let la = clamp(cam.lat + N / RAD, -82, 82), lo = cam.lng + E / RAD / Math.max(0.2, Math.cos(cam.lat * RAD));
    if (table) { const b = table.meta.b; la = clamp(la, b[0], b[2]); lo = clamp(near(lo, (b[1] + b[3]) / 2), b[1], b[3]); }
    cam.lat = la; cam.lng = lo; vel = [dx, dy];
  }
  function zoom(f) { const lo = table ? table.S * 0.12 : 0.18, hi = table ? table.S * 5 : HOME() * 1.5; cam.dist = clamp(cam.dist * f, lo, hi); }
  function turn(dh, dp) { cam.head += dh; cam.pitch = clamp(Math.min(cam.pitch, maxPitch(cam.dist)) + dp, 0, maxPitch(cam.dist)); }

  /* ---------- 輸入 ---------- */
  const listeners = { user: [], tap: [], hover: [], frame: [], gesture: [], phase: [] };
  let freeTouch = !(IN_FRAME && IS_TOUCH) || PARAMS.get('full') === '1';
  const applyTouch = () => (el.style.touchAction = freeTouch ? 'none' : 'pan-y'); applyTouch();
  let m0 = null, moved = 0;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; el.setPointerCapture(e.pointerId); m0 = [e.clientX, e.clientY, e.button === 2 || e.shiftKey || e.ctrlKey]; moved = 0; dragging = true; });
  el.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    if (!m0) { const r = el.getBoundingClientRect(); listeners.hover.forEach(f => f(e.clientX - r.left, e.clientY - r.top)); return; }
    const dx = e.clientX - m0[0], dy = e.clientY - m0[1]; moved += Math.abs(dx) + Math.abs(dy); m0[0] = e.clientX; m0[1] = e.clientY;
    if (moved > 4) { interacted(); m0[2] ? turn(dx * 0.35, -dy * 0.3) : panPx(dx, dy); }
  });
  const up = e => { if (e.pointerType === 'touch' || !m0) return; m0 = null; dragging = false; if (moved <= 4 && e.type === 'pointerup') tapAt(e.clientX, e.clientY); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  const tapAt = (x, y) => { const r = el.getBoundingClientRect(); listeners.tap.forEach(f => f(x - r.left, y - r.top)); };
  el.addEventListener('wheel', e => { e.preventDefault(); interacted(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
  let tt = null;
  const T2 = t => { const a = t[0], b = t[1]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) }; };
  el.addEventListener('touchstart', e => {
    if (e.touches.length === 1) { tt = { x: e.touches[0].clientX, y: e.touches[0].clientY, x0: e.touches[0].clientX, y0: e.touches[0].clientY, one: true }; moved = 0; }
    else { e.preventDefault(); tt = T2(e.touches); moved = 99; dragging = true; }
  }, { passive: false });
  el.addEventListener('touchmove', e => {
    if (!tt) return;
    if (e.touches.length === 1) {
      const a = e.touches[0], dx = a.clientX - tt.x, dy = a.clientY - tt.y; moved += Math.abs(dx) + Math.abs(dy);
      if (!freeTouch) { if (moved > 12) listeners.gesture.forEach(f => f()); return; }
      e.preventDefault(); tt.x = a.clientX; tt.y = a.clientY; if (moved > 8) { dragging = true; interacted(); panPx(dx, dy); }
    } else {
      e.preventDefault(); const n = T2(e.touches); if (tt.one) { tt = n; return; }
      interacted(); panPx(n.x - tt.x, n.y - tt.y); zoom(tt.d / Math.max(20, n.d)); let r = n.r - tt.r; if (r > 3) r -= 6.283; if (r < -3) r += 6.283; turn(-r / RAD, 0); tt = n;
    }
  }, { passive: false });
  el.addEventListener('touchend', e => { if (tt?.one && moved <= 8 && !e.touches.length) { e.preventDefault(); tapAt(tt.x0, tt.y0); } dragging = false; if (e.touches.length === 1) tt = { x: e.touches[0].clientX, y: e.touches[0].clientY, x0: 0, y0: 0, one: true }; else tt = null; }, { passive: false });
  el.addEventListener('touchcancel', () => { if (tt?.one && !freeTouch) listeners.gesture.forEach(f => f()); tt = null; dragging = false; });
  const keys = new Set(), KEY = /^(w|a|s|d|q|e|r|f|\+|=|-|arrow(up|down|left|right))$/;
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || e.altKey || !KEY.test(k) || /input|textarea|select/i.test(e.target.tagName) || !keysOn) return; keys.add(k); e.preventDefault(); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
  let keysOn = true;
  function stepKeys(dt) {
    if (!keys.size) return; const h = (...k) => (k.some(x => keys.has(x)) ? 1 : 0), s = ch * 0.75 * dt; interacted();
    const x = h('a', 'arrowleft') - h('d', 'arrowright'), y = h('w', 'arrowup') - h('s', 'arrowdown'); if (x || y) panPx(x * s, y * s);
    const t = h('e') - h('q'), p = h('r') - h('f'); if (t || p) turn(t * 60 * dt, p * 45 * dt); const z = h('-') - h('+', '='); if (z) zoom(Math.exp(z * dt * 1.4));
  }

  /* ---------- 事件圖層（沙盤／全球戰區） ---------- */
  let table = null, scenario = null; const metaP = Promise.resolve(FILES.tables);
  const disposeOf = o => o.traverse(n => { n.geometry?.dispose(); [].concat(n.material || []).forEach(m => { for (const u of ['tRelief', 'tBase']) m.uniforms?.[u]?.value?.dispose?.(); m.dispose(); }); });
  const evTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const EVMAX = IS_MOBILE ? 1536 : 2560;

  function clearScenario() {
    version++; if (!scenario) return; const s = scenario; scenario = null; table = null;
    s.dying = 1; ghosts.push(s);
  }
  const ghosts = [];

  async function showScenario(m, d, slug, instant) {
    clearScenario(); const my = version, metas = await metaP, meta = m.table ? metas[m.tb] : null;
    let img = null, vec = null;
    if (meta) try { [img, vec] = await Promise.all([loader.loadAsync(FILES[m.tb + '.webp']), FILES[m.tb + '.json']]); } catch (e) { img = null; }
    if (my !== version) return false;
    const s = { m, d, slug, b: m.region, group: new THREE.Group(), t: 0, rise: 0, uni: { uAmp: { value: 0 }, uScan: { value: 0 }, uWall: { value: 0 }, uA: { value: 0 }, uEvOn: { value: 0 }, uTime: U.uTime, uPx: U.uPx, uSun: U.uSun }, cx: (m.region[1] + m.region[3]) / 2, cy: (m.region[0] + m.region[2]) / 2, hi: null };
    s.S = Math.max((m.region[2] - m.region[0]), (m.region[3] - m.region[1]) * Math.max(0.15, Math.cos(s.cy * RAD))) * RAD;
    s.canvas = paintEvent(s.b, d, EVMAX); s.tex = evTex(s.canvas);
    s.C = ll2v(s.cy, s.cx); s.up = s.C.clone();
    if (img) buildTable(s, meta, img, vec); else { s.lift = 0; s.ex = 1; U.tEvent.value = s.tex; U.uEvB.value.set(...s.b); }
    s.group.position.copy(s.C).multiplyScalar(1 + s.lift); buildFx(s); buildStrikes(s); scene.add(s.group);
    scenario = s; table = img ? s : null; if (instant) s.t = 9; return true;
  }

  function buildTable(s, meta, tRelief, vec) {
    const { w, h, lo, hi, sl, b } = meta; s.meta = meta; tRelief.flipY = false; tRelief.generateMipmaps = false; tRelief.minFilter = THREE.LinearFilter; tRelief.needsUpdate = true;
    const cv = document.createElement('canvas'), N = IS_MOBILE ? 170 : 260, gw = w >= h ? N : Math.round(N * w / h), gh = w >= h ? Math.round(N * h / w) : N; cv.width = gw + 1; cv.height = gh + 1;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(tRelief.image, 0, 0, w, h, 0, 0, gw + 1, gh + 1); const px = x.getImageData(0, 0, gw + 1, gh + 1).data;
    let H = new Float32Array((gw + 1) * (gh + 1)); for (let i = 0; i < H.length; i++) H[i] = lo + (hi - lo) * px[i * 4] / 255;
    { const o = new Float32Array(H); for (let j = 1; j < gh; j++) for (let i = 1; i < gw; i++) { const k = j * (gw + 1) + i; o[k] = (H[k] * 4 + H[k - 1] + H[k + 1] + H[k - gw - 1] + H[k + gw + 1]) / 8; } H = o; }   // 消除 8-bit 階梯
    const eff = v => (v >= 0 ? v : Math.max(v * 0.22, lo >= 0 ? v : -900)); const rel = Math.max(1, eff(hi) - eff(lo));
    s.ex = clamp((lerp(0.028, 0.10, smooth((rel - 80) / 2400)) * s.S * EARTH_M) / rel, 1, 30);   // 低緩地形少誇張，避免丘陵看成高山
    const k = s.ex / EARTH_M, base = eff(lo);
    const n = H.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), aT = new Float32Array(n * 2), aH = new Float32Array(n), idx = new Uint32Array(gw * gh * 6), v = V();
    const pt = (i, j) => [b[2] - (b[2] - b[0]) * j / gh, b[1] + (b[3] - b[1]) * i / gw];
    let q = 0; for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++, q++) { const [la, lo2] = pt(i, j); ll2v(la, lo2, 1, v); nor.set([v.x, v.y, v.z], q * 3); pos.set([v.x - s.C.x, v.y - s.C.y, v.z - s.C.z], q * 3); aT.set([i / gw, j / gh], q * 2); aH[q] = (eff(H[q]) - base) * k; }
    q = 0; for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const a = j * (gw + 1) + i, c = a + gw + 1; idx.set([a, c, a + 1, a + 1, c, c + 1], q); q += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 2)); g.setAttribute('aH', new THREE.BufferAttribute(aH, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const bs = basis(s.cy, s.cx), tb = new THREE.CanvasTexture(paintBase(b, vec, IS_MOBILE ? 1024 : 1800)); tb.anisotropy = 8;
    const range = rel, step = [1, 2, 5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000].find(z => range / z <= 11) || 2000; s.contour = step;
    Object.assign(s.uni, { tRelief: { value: tRelief }, tBase: { value: tb }, tEvent: { value: s.tex }, uE: { value: bs.east }, uN: { value: bs.north }, uU: { value: bs.up }, uSl: { value: sl }, uLo: { value: lo }, uHi: { value: hi }, uK: { value: step * k }, uHc: { value: clamp(s.ex * 0.7, 1, 14) } });
    const mesh = new THREE.Mesh(g, mat(S.tableVert, S.tableFrag, s.uni)); mesh.frustumCulled = false; s.group.add(mesh);
    s.H = H; s.gw = gw; s.gh = gh; s.lift = s.S * 0.16; s.eff = eff; s.k = k; s.baseH = base;
    // 側壁
    const ring = []; for (let i = 0; i <= gw; i++) ring.push(i); for (let j = 1; j <= gh; j++) ring.push(j * (gw + 1) + gw); for (let i = gw - 1; i >= 0; i--) ring.push(gh * (gw + 1) + i); for (let j = gh - 1; j >= 0; j--) ring.push(j * (gw + 1));
    const sp = [], sn = [], sh = [], sd = [], sx = [], si = [], T = s.S * 0.045;
    ring.forEach((r, i) => { for (const z of [0, 1]) { sp.push(pos[r * 3] - nor[r * 3] * T * z, pos[r * 3 + 1] - nor[r * 3 + 1] * T * z, pos[r * 3 + 2] - nor[r * 3 + 2] * T * z); sn.push(nor[r * 3], nor[r * 3 + 1], nor[r * 3 + 2]); sh.push(z ? 0 : aH[r]); sd.push(z); sx.push(i / ring.length); } if (i) { const a = i * 2; si.push(a - 2, a - 1, a, a, a - 1, a + 1); } });
    const sg = new THREE.BufferGeometry(); for (const [n2, a, z] of [['position', sp, 3], ['normal', sn, 3], ['aH', sh, 1], ['aD', sd, 1], ['aX', sx, 1]]) sg.setAttribute(n2, new THREE.Float32BufferAttribute(a, z)); sg.setIndex(si);
    const sk = new THREE.Mesh(sg, mat(S.skirtVert, S.skirtFrag, s.uni, { side: THREE.DoubleSide })); sk.frustumCulled = false; s.group.add(sk);
  }
  function rawElev(s, la, lo) {
    if (!s.H) return null; const b = s.meta.b, x = ((lo - b[1]) / (b[3] - b[1])) * s.gw, y = ((b[2] - la) / (b[2] - b[0])) * s.gh; if (x < 0 || y < 0 || x > s.gw || y > s.gh) return null;
    const i = Math.min(s.gw - 1, Math.floor(x)), j = Math.min(s.gh - 1, Math.floor(y)), fx = x - i, fy = y - j, W = s.gw + 1, H = s.H, k = j * W + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fy) + (H[k + W] * (1 - fx) + H[k + W + 1] * fx) * fy;
  }
  const surf = (s, la, lo) => { if (!s.H) return globeLand(la, lo) * THEATRE_DISP + 0.0012; const e = rawElev(s, la, near(lo, s.cx)); return e == null ? 0 : (s.eff(e) - s.baseH) * s.k; };
  const THEATRE_DISP = 0.007;
  /* 群組座標：地表上方 extra */
  const local = (s, la, lo, extra = 0, out = V()) => { ll2v(la, lo, 1, out); const n = out.clone(); return out.sub(s.C).addScaledVector(n, surf(s, la, lo) + extra); };

  function buildFx(s) {
    const { d, S: Z, cx } = s, c = new THREE.Color();
    // 範圍光牆
    const wp = [], wu = [], wv = [], wc = [], wi = [];
    (d.polygons || []).forEach(p => {
      const pts = unwrap(p.points, cx); if (pts.length < 3) return; pts.push([pts[0][0], near(pts[0][1], pts[pts.length - 1][1])]); c.set(p.borderColor || p.fillColor || '#fff').lerp(new THREE.Color(p.fillColor || '#fff'), 0.45); const lum = Math.max(c.r, c.g, c.b); if (lum < 0.5) c.multiplyScalar(0.5 / Math.max(0.05, lum));
      const n = clamp(Math.round(pts.reduce((a, q, i) => a + (i ? angle(pts[i - 1], q) : 0), 0) / (Z / 90)), 12, 420), r = resample(pts, n, false);
      r.forEach((q, i) => { const v = local(s, q[0], q[1], Z * 0.0006), u = ll2v(q[0], q[1]); for (const z of [0, 1]) { wp.push(v.x, v.y, v.z); wu.push(u.x, u.y, u.z); wv.push(z); wc.push(c.r, c.g, c.b); } if (i) { const a = wv.length - 4; wi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } });
    });
    if (wi.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(wu, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(wc, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(wv, 1)); g.setIndex(wi); const w = new THREE.Mesh(g, mat(S.wallVert, S.wallFrag, s.uni, { ...ADD, side: THREE.DoubleSide })); w.frustumCulled = false; w.renderOrder = 3; s.group.add(w); }
    // 標記：立桿＋地面波紋
    const locs = d.locations || []; s.stem = Z * 0.045; s.heads = locs.map(l => ({ l, base: local(s, l.latlng[0], l.latlng[1], Z * 0.0012), up: ll2v(l.latlng[0], l.latlng[1]) }));
    if (locs.length) {
      const sp = [], sc = [], rg = new THREE.CircleGeometry(1, 40), rc = [], rp = [];
      s.heads.forEach((h, i) => { c.set(typeColor(h.l.type)); const t = h.base.clone().addScaledVector(h.up, s.stem); sp.push(h.base.x, h.base.y, h.base.z, t.x, t.y, t.z); sc.push(c.r, c.g, c.b, c.r, c.g, c.b); rc.push(c.r, c.g, c.b); rp.push((i * 0.37) % 1); h.top = t; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); const st = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true })); st.frustumCulled = false; s.stems = st; s.group.add(st);
      rg.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(rc), 3)); rg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(rp), 1));
      const im = new THREE.InstancedMesh(rg, mat(S.ringVert, S.ringFrag, s.uni, { ...ADD, side: THREE.DoubleSide, depthTest: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), locs.length); im.frustumCulled = false; im.renderOrder = 4;
      s.heads.forEach((h, i) => { q4.setFromUnitVectors(V(0, 0, 1), h.up); const r = Z * (isHot(h.l.type) ? 0.034 : 0.015) * clamp(9 / locs.length, 0.45, 1) * (s.H ? 1 : 0.8); im.setMatrixAt(i, m4.compose(h.base.clone().addScaledVector(h.up, Z * 0.002), q4, V(r, r, r))); }); s.group.add(im);
    }
    // 路線：空中弧線與方向光點（僅稿件標明方向者）
    s.flows = []; const ap = [], ac = [];
    (d.lines || []).forEach(l => {
      const t = l.popup?.title || '', air = isAirborne(t) && l.points.length >= 2, dir = hasDirection(t); if (!air && !dir) return;
      const r = resample(unwrap(l.points, cx), 72, air), H = air ? Math.min(r.len * 0.22, Z * 0.20) : 0; c.set(l.color || '#fff'); const m = Math.max(c.r, c.g, c.b); if (m < 0.6) c.multiplyScalar(0.6 / Math.max(m, 0.05));
      const path = r.map((q, i) => local(s, q[0], q[1], Z * 0.003 + H * Math.sin(Math.PI * i / 72)));
      if (air) for (let i = 1; i < path.length; i++) { ap.push(...path[i - 1].toArray(), ...path[i].toArray()); ac.push(c.r, c.g, c.b, c.r, c.g, c.b); }
      if (dir) s.flows.push({ path, c: c.clone(), n: clamp(Math.round(r.len / (Z * 0.16)), 1, 6), v: clamp((Z * 0.13) / r.len, 0.05, 0.6) });
    });
    if (ap.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(ac, 3)); const a = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false })); a.frustumCulled = false; s.arcs = a; s.group.add(a); }
    const TR = 7, n = s.flows.reduce((a, f) => a + f.n * TR, 0);
    if (n) { const g = new THREE.BufferGeometry(), col = [], sz = []; s.flows.forEach(f => { for (let i = 0; i < f.n; i++) for (let k = 0; k < TR; k++) { const a = 1 - k / TR; col.push(f.c.r * a, f.c.g * a, f.c.b * a); sz.push(15 * (0.45 + a * 0.55)); } }); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 1)); s.dots = new THREE.Points(g, mat(S.dotVert, S.dotFrag, s.uni, ADD)); s.dots.frustumCulled = false; s.dots.renderOrder = 5; s.TR = TR; s.group.add(s.dots); }
  }
  /* 攻防動畫：drop 低空斜向滑入（來向為示意）、arc 弧線、in 自圖邊進入；end: hit 打擊／claim 單方聲稱／intercept 攔截 */
  function buildStrikes(s) {
    const list = s.d.fx || [], Z = s.S; s.fx = { t: 0, D: s.d.dur || 10, uni: { uFx: { value: 0 }, uStill: { value: REDUCED ? 1 : 0 }, uA: s.uni.uA, uPx: U.uPx, uSz: { value: IS_MOBILE ? 26 : 34 } }, paths: [] }; if (!list.length) return;
    const N = 56, pos = [], au = [], at = [], col = [], idx = [], c = new THREE.Color(), bs = basis(s.cy, s.cx), ground = [], air = [];
    for (const f of list) {
      c.set(f.color); const E = local(s, ...f.to, Z * 0.003), up = ll2v(...f.to), path = [];
      if (f.kind === 'drop') { const big = f.big ? 1 : 0, L = Z * (big ? 0.10 : 0.25), H = Z * (big ? 0.085 : 0.075);   // 低空自西南側滑入再俯衝；開頭淡出，不指向任何基地
        const side = bs.east.clone().multiplyScalar(-0.88).addScaledVector(bs.north, -0.48); for (let i = 0; i <= N; i++) { const u = i / N; path.push(E.clone().addScaledVector(side, L * (1 - u)).addScaledVector(up, H * (1 - u ** 2.6))); } }
      else {
        const r = resample([f.from, f.to], N, true), sa = surf(s, ...f.from), sb = surf(s, ...f.to), H = f.kind === 'in' ? Z * 0.17 : clamp(r.len * 0.30, Z * 0.05, Z * 0.19), cut = f.end === 'intercept' ? 0.84 : 1;
        for (let i = 0; i <= N; i++) { const u = (i / N) * cut, x = u * N, k = Math.min(N - 1, Math.floor(x)), la = lerp(r[k][0], r[k + 1][0], x - k), lo = lerp(r[k][1], r[k + 1][1], x - k), n = ll2v(la, lo), h = f.kind === 'in' ? H * Math.cos(u * Math.PI / 2) : H * Math.sin(Math.PI * u); path.push(n.clone().sub(s.C).addScaledVector(n, lerp(sa, sb, u) + h + Z * 0.003)); }
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), N, Z * (f.kind === 'drop' ? (f.big ? 0.0032 : 0.0042) : 0.0025) * (f.w || 1), 5), o = pos.length / 3, P = g.attributes.position, T = g.attributes.uv;
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); const k = f.kind === 'drop' ? smooth(T.getX(i) / 0.4) * (f.big ? 1 : 1.5) : 1; au.push(T.getX(i)); at.push(f.t, f.d); col.push(c.r * k, c.g * k, c.b * k); } for (const i of g.index.array) idx.push(i + o); g.dispose();
      s.fx.paths.push({ path, f, c: c.clone() }); (f.end === 'intercept' ? air : ground).push({ f, p: path[N], up });
    }
    const att = (g, k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)), add = (m, o) => { m.frustumCulled = false; m.renderOrder = o; s.group.add(m); return m; };
    { const g = new THREE.BufferGeometry(); att(g, 'position', pos, 3); att(g, 'aU', au, 1); att(g, 'aT', at, 2); att(g, 'aCol', col, 3); g.setIndex(idx); add(new THREE.Mesh(g, mat(S.trailVert, S.trailFrag, s.fx.uni, ADD)), 6); }
    if (ground.length) {
      const g = new THREE.CircleGeometry(1, 40), a = [], k = []; ground.forEach(({ f }) => { c.set(f.end === 'claim' ? '#ffc64a' : '#ff7a3c'); a.push(c.r, c.g, c.b); k.push(f.t + f.d, f.end === 'claim' ? 0 : 1); });
      g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(a), 3)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(k), 2));
      const im = new THREE.InstancedMesh(g, mat(S.hitVert, S.hitFrag, s.fx.uni, { ...ADD, side: THREE.DoubleSide, depthTest: false }), ground.length); ground.forEach(({ f, p, up }, i) => { const q = Z * 0.036 * (f.big || 1); q4.setFromUnitVectors(V(0, 0, 1), up); im.setMatrixAt(i, m4.compose(p.clone().addScaledVector(up, Z * 0.002), q4, V(q, q, q))); }); add(im, 7);
    }
    if (air.length) { const g = new THREE.BufferGeometry(); att(g, 'position', air.flatMap(x => x.p.toArray()), 3); att(g, 'aT', air.map(x => x.f.t + x.f.d), 1); add(new THREE.Points(g, mat(S.burstVert, S.burstFrag, s.fx.uni, { ...ADD, depthTest: false })), 8); }
    { const n = s.fx.paths.length, g = new THREE.BufferGeometry(), b = []; s.fx.paths.forEach(x => b.push(x.c.r, x.c.g, x.c.b)); att(g, 'position', new Float32Array(n * 3), 3); att(g, 'aCol', b, 3); att(g, 'aS', new Float32Array(n), 1); s.fx.heads = add(new THREE.Points(g, mat(S.dotVert, S.dotFrag, s.uni, ADD)), 8); }
  }
  function stepStrikes(s, dt) {
    const x = s.fx; if (!x || s.dying || !s.ready) return; if (!x.hold) x.t += dt;
    if (x.t >= x.D) { x.t = REDUCED ? 0 : 0; listeners.phase.forEach(f => f()); if (s !== scenario) return; }
    x.uni.uFx.value = x.t; if (!x.heads) return;
    const P = x.heads.geometry.attributes.position, A = x.heads.geometry.attributes.aS; x.heads.visible = !REDUCED;
    x.paths.forEach(({ path, f }, i) => { const h = (x.t - f.t) / f.d, on = h > 0 && h < 1, u = clamp(h, 0, 1) * (path.length - 1), k = Math.min(path.length - 2, Math.floor(u)), a = path[k], b = path[k + 1], w = u - k; P.setXYZ(i, lerp(a.x, b.x, w), lerp(a.y, b.y, w), lerp(a.z, b.z, w)); A.setX(i, on ? 15 * (f.w || 1) * (f.kind === 'drop' ? smooth(h / 0.35) : 1) : 0); }); P.needsUpdate = A.needsUpdate = true;
  }
  function stepScenario(s, dt, time) {
    if (s.dying) { s.dying -= dt * 3.2; } else s.t += dt;
    const out = s.dying ? clamp(s.dying, 0, 1) : 1, t = s.t, k = REDUCED ? 9 : 1;
    s.rise = ease(clamp(t * k / 1.1, 0, 1)) * out; const amp = ease(clamp((t * k - 0.55) / 1.3, 0, 1)) * out, ev = smooth((t * k - 1.1) / 0.8) * out;
    s.uni.uScan.value = 0.02 + smooth(t * k / 1.5) * 1.12 * (s.dying ? out : 1); s.uni.uAmp.value = amp; s.uni.uEvOn.value = ev; s.uni.uA.value = smooth((t * k - 1.6) / 0.7) * out; s.uni.uWall.value = s.S * 0.036 * smooth((t * k - 1.6) / 0.9) * out;
    s.group.position.copy(s.C).multiplyScalar(1 + s.lift * s.rise); if (s.stems) { s.stems.material.opacity = s.uni.uA.value * 0.9; s.stems.visible = s.uni.uA.value > 0.01; } if (s.arcs) s.arcs.material.opacity = s.uni.uA.value * 0.9;
    if (s.dots) { const p = s.dots.geometry.attributes.position; let i = 0; for (const f of s.flows) for (let j = 0; j < f.n; j++) { const h = (time * f.v + j / f.n) % 1; for (let q = 0; q < s.TR; q++) { const u = clamp(h - q * 0.008, 0, 1) * 72, a = Math.min(71, Math.floor(u)), A = f.path[a], B = f.path[a + 1], w = u - a; p.setXYZ(i++, lerp(A.x, B.x, w), lerp(A.y, B.y, w), lerp(A.z, B.z, w)); } } p.needsUpdate = true; s.dots.visible = s.uni.uA.value > 0.3; }
    s.ready = !s.dying && s.uni.uA.value > 0.05; stepStrikes(s, dt);
  }
  function highlight(key) { if (!scenario || scenario.hi === key) return; scenario.hi = key; paintEvent(scenario.b, scenario.d, EVMAX, key, scenario.canvas); scenario.tex.needsUpdate = true; }

  /* 鏡頭構圖：讓沙盤填滿扣除面板後的可視區 */
  function frameOf(m) {
    const b = m.region, cy = (b[0] + b[2]) / 2, cx = (b[1] + b[3]) / 2, H = (b[2] - b[0]) * RAD, W = (b[3] - b[1]) * RAD * Math.max(0.15, Math.cos(cy * RAD)), vw = Math.max(200, cw - Math.abs(offT[0]) * 2) / ch, vh = Math.max(0.3, (ch - Math.abs(offT[1]) * 2) / ch);
    const d = Math.max((W * 0.56) / (TAN * vw), (H * 0.50) / (TAN * vh)) * 1.1;
    if (m.table) return { lat: cy - (b[2] - b[0]) * 0.02, lng: cx, dist: d + H * 0.24, pitch: 46, head: 0, r: 1 + Math.max(H, W) * 0.16 };
    return { lat: clamp(cy, -55, 60), lng: cx, dist: clamp(2 * Math.sin(Math.min(1.35, Math.max(W / vw * 0.62, H / vh * 0.6) / 2)) / (2 * TAN) * 1.25, 0.7, HOME()), pitch: 24, head: 0, r: 1 };
  }

  /* ---------- 其他圖層：弧線、基地、圖釘 ---------- */
  let chainObj = null, basesObj = null, baseRows = null;
  function setArcs(list) {   // [{from,to,color}]
    if (chainObj) { scene.remove(chainObj); disposeOf(chainObj); chainObj = null; } if (!list?.length) return;
    const p = [], c = [], col = new THREE.Color();
    for (const a of list) { const an = angle(a.from, a.to), r = resample([a.from, [a.to[0], near(a.to[1], a.from[1])]], 80, true), v = r.map((q, i) => ll2v(q[0], q[1], 1.012 + Math.min(0.32, an * 0.22) * Math.sin(Math.PI * i / 80))); col.set(a.color); for (let i = 1; i < v.length; i++) { p.push(...v[i - 1].toArray(), ...v[i].toArray()); const k = 0.35 + 0.65 * i / 80; c.push(col.r * k, col.g * k, col.b * k, col.r * k, col.g * k, col.b * k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); chainObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); chainObj.frustumCulled = false; chainObj.renderOrder = 5; scene.add(chainObj);
  }
  const BU = { uW: { value: 0.003 }, uK: { value: 1 }, uGrow: { value: 0 }, uFade: { value: 1 }, uGain: { value: 1 }, uPx: U.uPx };
  function setBases(rows, colors) {
    if (basesObj) { scene.remove(basesObj); disposeOf(basesObj); basesObj = null; } if (!rows?.length) return; baseRows = rows; BU.uGain.value = rows.length < 200 ? 2.2 : 1; BU.uGrow.value = REDUCED ? 1 : 0;
    const n = rows.length, p = [], c = [], sz = [], ab = [], ht = [], col = new THREE.Color(), v = V();
    rows.forEach(r => { const R = 1 + globeLand(r[0], r[1]) * 0.024 + 0.002; ll2v(r[0], r[1], 1, v); ab.push(v.x, v.y, v.z, R); p.push(v.x * R, v.y * R, v.z * R); col.set(colors[r[2]]); c.push(col.r, col.g, col.b); sz.push((r[2] ? 16 : 11) * (rows.length < 200 ? 1.25 : 1)); ht.push(r[2] ? 0.105 : 0.055); });
    basesObj = new THREE.Group();
    const cy = new THREE.CylinderGeometry(0.35, 1, 1, 7, 1, true); cy.translate(0, 0.5, 0); const ig = new THREE.InstancedBufferGeometry(); ig.index = cy.index; ig.setAttribute('position', cy.attributes.position); ig.instanceCount = n;
    ig.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(ab), 4)); ig.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(c), 3)); ig.setAttribute('aHt', new THREE.InstancedBufferAttribute(new Float32Array(ht), 1));
    const beams = new THREE.Mesh(ig, mat(S.baseVert, S.beamFrag, BU, { ...ADD, side: THREE.DoubleSide })); beams.frustumCulled = false; beams.renderOrder = 5;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 1));
    const dots = new THREE.Points(g, mat(S.dotVert, S.baseFrag, BU, { transparent: true, depthWrite: false })); dots.frustumCulled = false; dots.renderOrder = 4; basesObj.add(dots, beams); scene.add(basesObj);
  }
  function stepBases(dt) { if (!basesObj) return; const k = clamp(cam.dist / 2.2, 0.10, 1); BU.uGrow.value += (1 - BU.uGrow.value) * Math.min(1, dt * 3); BU.uW.value = 0.0034 * k; BU.uK.value = lerp(0.3, 1, k); BU.uFade.value = clamp(1 - U.uDim.value * 0.9, 0, 1); }
  function pickBase(x, y) { if (!basesObj?.visible) return null; let best = null, bd = IS_TOUCH ? 18 : 10; for (const r of baseRows) { const p = project(r[0], r[1]); if (!p.vis) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = r; } } return best; }

  /* 量測線：回傳沿線高程（公尺） */
  let measureObj = null;
  function setMeasure(pts) {
    if (measureObj) { measureObj.parent?.remove(measureObj); disposeOf(measureObj); measureObj = null; } const s = scenario; if (!pts?.length || !s?.H) return null;
    const a = [pts[0].lat, pts[0].lng], z = pts[1] ? [pts[1].lat, pts[1].lng] : a, r = pts[1] ? resample([a, z], 160, true) : [a], out = r.map(q => rawElev(s, q[0], near(q[1], s.cx)) ?? 0), p = [];
    const v = r.map(q => local(s, q[0], near(q[1], s.cx), s.S * 0.003)); if (v.length === 1) v.push(v[0]);
    for (const i of [0, v.length - 1]) { const u = ll2v(...(i ? z : a)); p.push(...v[i].toArray(), ...v[i].clone().addScaledVector(u, s.S * 0.05).toArray()); } for (let i = 1; i < v.length; i++) p.push(...v[i - 1].toArray(), ...v[i].toArray());
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); measureObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false })); measureObj.frustumCulled = false; measureObj.renderOrder = 9; s.group.add(measureObj); return out;
  }

  /* ---------- 投影與拾取 ---------- */
  const pv = V();
  const toScreen = v => { pv.copy(v).project(camera); return { x: (pv.x * 0.5 + 0.5) * cw, y: (-pv.y * 0.5 + 0.5) * ch, front: pv.z < 1 }; };
  function project(la, lo, r = 1.004) { ll2v(la, lo, r, tmp2); const vis = tmp2.dot(camera.position) > 1.0 + (r - 1) * 0.5; const p = toScreen(tmp2); p.vis = vis && p.front && p.x > -40 && p.x < cw + 40 && p.y > -40 && p.y < ch + 40; return p; }
  function projectHead(h) { const s = scenario; tmp2.copy(h.top).add(s.group.position); const p = toScreen(tmp2); p.vis = p.front && (s.H ? true : tmp2.dot(camera.position) > 1) && p.x > -60 && p.x < cw + 60 && p.y > -30 && p.y < ch + 30; return p; }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(x, y) {   // → {lat,lng,elev}
    ndc.set((x / cw) * 2 - 1, 1 - (y / ch) * 2); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, dir = ray.ray.direction;
    if (table?.H && table.ready) {   // 沿視線步進，比對沙盤高度場
      const s = table, far = cam.dist + s.S * 2, n = 260; let prev = null; const up = 1 + s.lift, top = 0.13 * s.S; let t0 = 0;
      { const R = up + top, B = o.dot(dir), C = o.dot(o) - R * R, D = B * B - C; if (D < 0) return null; t0 = Math.max(0, -B - Math.sqrt(D)); }
      const at = t => { pv.copy(o).addScaledVector(dir, t); const loc = pv.clone().sub(s.group.position).add(s.C), ll = v2ll(loc), lo = near(ll[1], s.cx), e = rawElev(s, ll[0], lo); return { lat: ll[0], lng: lo, elev: e, on: true, hit: e != null && loc.length() - 1 < (s.eff(e) - s.baseH) * s.k }; };
      for (let i = 0; i <= n; i++) { const t = t0 + ((far - t0) * i) / n / 2.2, h = at(t); if (h.hit) { let a = prev ?? t, z = t, r = h; for (let k = 0; k < 14; k++) { const m = (a + z) / 2, q = at(m); if (q.hit) { z = m; r = q; } else a = m; } return r; } prev = t; }
      return null;
    }
    const B = o.dot(dir), C = o.dot(o) - 1, D = B * B - C; if (D < 0) return null; const t = -B - Math.sqrt(D); if (t < 0) return null; const ll = v2ll(o.clone().addScaledVector(dir, t)); return { lat: ll[0], lng: ll[1], elev: null, on: false };
  }
  function pickShape(x, y) {
    const p = pick(x, y), s = scenario; if (!p || !s) return null; const lo = near(p.lng, s.cx); let hit = null, area = Infinity;
    (s.d.polygons || []).forEach((g, i) => { if (!g.popup?.title) return; const r = unwrap(g.points, s.cx); if (!inRing(p.lat, lo, r)) return; const a = (Math.max(...r.map(q => q[0])) - Math.min(...r.map(q => q[0]))) * (Math.max(...r.map(q => q[1])) - Math.min(...r.map(q => q[1]))); if (a < area) { area = a; hit = 'p' + i; } });
    const tol = (s.S / RAD) * 0.014, k = Math.cos(s.cy * RAD); (s.d.lines || []).forEach((l, i) => { if (!l.popup?.title) return; const r = unwrap(l.points, s.cx); for (let j = 1; j < r.length; j++) { const [ay, ax] = r[j - 1], [by, bx] = r[j], X = (bx - ax) * k, Y = by - ay, u = clamp((((lo - ax) * k) * X + (p.lat - ay) * Y) / (X * X + Y * Y || 1), 0, 1); if (Math.hypot((lo - ax) * k - X * u, p.lat - ay - Y * u) < tol) { hit = 'l' + i; } } });
    return hit;
  }

  /* ---------- 畫質 ---------- */
  let composer = null, bloom = null, tier = QUALITY || (IS_MOBILE ? 'mid' : 'high'), autoQ = !QUALITY;
  const dpr = () => Math.min(devicePixelRatio || 1, tier === 'high' ? 2 : tier === 'mid' ? 1.6 : 1);
  function setTier(t) {
    tier = t; composer?.dispose(); composer = null; U.uClouds.max = t === 'low' ? 0 : 1; clouds.visible = t !== 'low';
    renderer.setClearColor(t === 'low' ? 0x03050b : 0x000000, 1);   // 後製流程的清除色不經色彩轉換，用非黑色會偏藍
    if (t !== 'low') { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: t === 'high' ? 4 : 2 }); composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.5, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass()); }
    resize();
  }
  function resize() { cw = Math.max(1, box.clientWidth); ch = Math.max(1, box.clientHeight); const p = dpr(); renderer.setPixelRatio(p); renderer.setSize(cw, ch, false); el.style.width = '100%'; el.style.height = '100%'; camera.aspect = cw / ch; U.uPx.value = p; if (composer) { composer.setPixelRatio(p); composer.setSize(cw, ch); } }
  new ResizeObserver(() => { resize(); listeners.frame.forEach(f => f(true)); }).observe(box); setTier(tier);

  /* ---------- 主迴圈 ---------- */
  let last = performance.now(), sunDecl = -23.4, onScreen = true, paused = false, fps = 60, slow = 0; const ema = { sunLng: null };
  new IntersectionObserver(e => (onScreen = e[0].isIntersecting)).observe(box);
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!onScreen || paused || document.hidden) return; const dt = Math.min(raw, 0.1), time = (U.uTime.value += dt);
    fps = lerp(fps, 1 / Math.max(raw, 0.001), 0.05);
    if (autoQ && time > 5) { slow = fps < 24 ? slow + dt : Math.max(0, slow - dt); if (slow > 4 && tier !== 'low') { slow = -3; setTier(tier === 'high' ? 'mid' : 'low'); } }
    stepKeys(dt); if (flight) stepFlight(dt); else {
      if (!dragging && (Math.abs(vel[0]) + Math.abs(vel[1]) > 0.15)) { const v = vel; panPx(v[0], v[1]); vel = [v[0] * Math.exp(-dt * 5), v[1] * Math.exp(-dt * 5)]; } else if (dragging) vel = [vel[0] * 0.8, vel[1] * 0.8];
      if (autoSpin && !REDUCED && !table) cam.lng += dt * 2.2; if (orbit && !REDUCED && table) { orbT += dt; cam.head = Math.sin(orbT * 0.16) * 16; }
      if (!table && !scenario && cam.r !== 1) cam.r = lerp(cam.r, 1, dt * 4);
    }
    off = [lerp(off[0], offT[0], Math.min(1, dt * 5)), lerp(off[1], offT[1], Math.min(1, dt * 5))];
    const td = table ? 1 : 0; U.uDim.value += (td * smooth((1.3 - cam.dist) * 1.6 + 0.4) - U.uDim.value) * Math.min(1, dt * 4);
    U.uScale.value = table ? [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].find(z => z >= table.S / RAD / 8) || 10 : U.uScale.value;
    const wantD = table ? 0 : scenario ? THEATRE_DISP : 0.024; U.uDisp.value += (wantD - U.uDisp.value) * Math.min(1, dt * 4);
    U.uClouds.value = (U.uClouds.max ?? 1) * smooth((cam.dist - 0.5) / 1.1) * (scenario ? 1 - smooth(scenario.t) * 0.85 : 1); U.uAtmo.value = 1 - U.uDim.value * 0.85; U.uA.value = lerp(0.34, 0.16, U.uDim.value);
    const evT = scenario && !scenario.H ? scenario.uni.uEvOn.value : 0; U.uEvOn.value += (evT - U.uEvOn.value) * Math.min(1, dt * 6);
    ema.sunLng = ema.sunLng === null ? cam.lng - 48 : lerp(ema.sunLng, near(cam.lng - (scenario ? 28 : 52), ema.sunLng), Math.min(1, dt * 1.2)); ll2v(sunDecl, ema.sunLng, 1, U.uSun.value);
    if (scenario) stepScenario(scenario, dt, time);
    for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; stepScenario(g, dt, time); if (g.dying <= 0) { scene.remove(g.group); disposeOf(g.group); if (U.tEvent.value === g.tex) U.tEvent.value = blank; g.tex.dispose(); ghosts.splice(i, 1); } }
    updatePillars(dt); stepBases(dt); applyCam(); listeners.frame.forEach(f => f());
    composer ? composer.render(dt) : renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return {
    get fxT() { const x = scenario?.fx; return x ? clamp(x.t / x.D, 0, 1) : 0; }, holdFx: v => { if (scenario?.fx) scenario.fx.hold = v; }, seekFx: t => { if (scenario?.fx) scenario.fx.t = t; },
    el, cam, camera, on: (k, f) => listeners[k].push(f), get size() { return { w: cw, h: ch }; }, get tier() { return tier; }, get fps() { return fps; }, get scenario() { return scenario; }, get flying() { return !!flight; },
    setTier: t => { autoQ = false; setTier(t); }, setPillars, pillarsState: f => pItems.forEach(p => { const n = f(p.id); if (n && !p.target) p.flash = 1; p.target = n ? 1 : 0; }), pillarTop: p => p.h,
    flyTo, frameOf, home: (k = {}) => flyTo({ lat: clamp(cam.lat, -35, 45), lng: cam.lng, dist: HOME(), pitch: 0, head: 0, r: 1, ...k }), setOffset: (x, y) => (offT = [x, y]), showScenario, clearScenario, highlight, setArcs, setBases, setMeasure, pickBase, project, projectHead, pick, pickShape,
    setSunDate: iso => { const n = (new Date(iso) - new Date(iso.slice(0, 4) + '-01-01')) / 864e5; sunDecl = -23.44 * Math.cos((2 * Math.PI * (n + 10)) / 365); },
    spin: v => { autoSpin = v; }, orbit: v => { orbit = v; orbT = Math.asin(clamp(cam.head / 16, -1, 1)) / 0.16; }, pause: v => { paused = v; last = performance.now(); }, keys: v => { keysOn = v; if (!v) keys.clear(); }, setFreeTouch: v => { freeTouch = v; applyTouch(); }, get freeTouch() { return freeTouch; },
    flyToPoint: (la, lo, k = 0.55) => { const f = scenario ? frameOf(scenario.m) : { dist: 1, pitch: 0, r: 1 }; return flyTo({ lat: la, lng: near(lo, cam.lng), dist: f.dist * k, pitch: Math.min(56, f.pitch + 8), head: cam.head + (scenario?.H ? 14 : 0), r: f.r }, 1300); }
  };
}
