import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { geoEquirectangular, geoPath, geoGraticule10 } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-50m.json';
import DATA from '../../misc-data/nuclear-tests/data/tests.json';

/* ───────── 常數與對照表 ───────── */
const COUNTRIES = [
  { k: 'USA', zh: '美國', c: '#4aa3ff' },
  { k: 'USSR', zh: '蘇聯／俄羅斯', sh: '蘇聯', c: '#ff5a4d' },
  { k: 'UK', zh: '英國', c: '#7ee081' },
  { k: 'FRANCE', zh: '法國', c: '#c58bff' },
  { k: 'CHINA', zh: '中國', c: '#ffd24a' },
  { k: 'INDIA', zh: '印度', c: '#ff9f43' },
  { k: 'PAKIST', zh: '巴基斯坦', c: '#3de3d0' },
  { k: 'DPRK', zh: '北韓（補充）', c: '#ff6fb0' }
];
const CI = Object.fromEntries(COUNTRIES.map((c, i) => [c.k, i]));
const PURPOSE = { WR: '武器研發', WE: '武器效應', SE: '安全試驗', PNE: '和平核爆', SAM: '事故模擬', FMS: '現象研究', ME: '軍事演習', COMBAT: '實戰（廣島／長崎）', TRANSP: '運輸儲存' };
const TYPE = { ATMOSPH: '大氣層', AIRDROP: '空投', BALLOON: '氣球', ROCKET: '火箭', TOWER: '塔架', BARGE: '駁船', WATERSURFACE: '水面', SURFACE: '地表', CRATER: '爆坑', UW: '水下', SHIP: '船上', SPACE: '高空', SHAFT: '豎井', TUNNEL: '坑道', GALLERY: '坑道', MINE: '礦井', UG: '地下' };
const REGION = [
  [/^NTS|NELLIS|C\. NEVADA|FALLON/, '內華達試驗場（美）'], [/ENEWETAK/, '埃尼威托克環礁'], [/BIKINI/, '比基尼環礁'], [/CHRISTMAS/, '聖誕島'],
  [/JOHNSTON/, '強斯頓島'], [/AMCHITKA/, '阿姆奇特卡島（阿拉斯加）'], [/ALAMOGORDO/, '阿拉莫戈多（三位一體）'], [/HIROSHIMA/, '廣島'], [/NAGASAKI/, '長崎'],
  [/SEMI/, '塞米巴拉金斯克（哈薩克）'], [/NZ RUSS|N2 RUSS|NZ$/, '新地島（俄）'], [/AZGI/, '阿茲吉爾（哈薩克）'], [/MURU|HURUROA|MUEUEOA|MURUHOA/, '穆魯羅瓦環礁（法屬玻里尼西亞）'],
  [/FANGATAUFA/, '方加陶法環礁'], [/REGGANE/, '雷根（阿爾及利亞）'], [/ECKER/, '因埃克（阿爾及利亞）'], [/LOP NOR/, '羅布泊（中國）'], [/MARALI/, '馬拉林加（澳洲）'],
  [/EMU/, '艾姆（澳洲）'], [/MONTEB/, '蒙特貝洛群島（澳洲）'], [/MALDEN/, '馬爾登島'], [/POKHRAN/, '博克蘭（印度）'], [/CHAGAI|KHARAN/, '查蓋（巴基斯坦）'], [/PUNGGYE/, '豐溪里（北韓）'],
  [/ATLANTIC/, '南大西洋'], [/PACIFIC|OFFUSW/, '太平洋'], [/KAZAKH|KZ RUSS/, '哈薩克'], [/RUSS|UKR|UZBEK|TURKMEN|PAMUK/, '蘇聯／俄羅斯境內（和平核爆）']
];
const zhRegion = (r) => { for (const [re, z] of REGION) if (re.test(r)) return z; return r; };

/* ───────── 資料整理 ───────── */
const T_START = 6.0;                         // 1945-07
const monthsOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return (y - 1945) * 12 + (m - 1) + (d - 1) / 30.44; };
const rows = DATA.map((o) => ({
  ...o, t0: monthsOf(o.date), ci: CI[o.country], yr: +o.date.slice(0, 4),
  mult: o.salvo_n || 1, vis: true
})).sort((a, b) => a.t0 - b.t0);
const T_END = Math.ceil(rows[rows.length - 1].t0) + 4;
const totals = COUNTRIES.map((c) => rows.filter((r) => r.country === c.k).length);
const pts = rows.map((r, i) => ({ r, i })).filter((p) => p.r.lat != null);

/* ───────── 狀態 ───────── */
const state = { t: T_START, playing: false, speed: 1, cat: 'all', era: [1945, 2017], on: COUNTRIES.map(() => true), dprk: true, sound: false, hover: -1, lastT: T_START };
const $ = (id) => document.getElementById(id);
const IS_MOBILE = innerWidth < 760;

/* ───────── three.js 場景 ───────── */
const host = $('nk-canvas');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio || 1, IS_MOBILE ? 2 : 2.5);
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x000000, 0);
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 50);
camera.position.set(0.9, 1.0, 2.7);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1.12; controls.maxDistance = 4.6; controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.7;
controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
controls.addEventListener('start', () => { controls.autoRotate = false; tween = null; });

function ll2v(lat, lon, r, out = new THREE.Vector3()) {
  const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180;
  return out.set(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

function paintBasemap(width) {
  const height = width / 2, c = document.createElement('canvas'); c.width = width; c.height = height;
  const ctx = c.getContext('2d'), s = width / 4096;
  const proj = geoEquirectangular().scale(width / (2 * Math.PI)).translate([width / 2, height / 2]).precision(0.1);
  const path = geoPath(proj, ctx);
  ctx.fillStyle = '#060c18'; ctx.fillRect(0, 0, width, height);
  ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = 'rgba(100,150,210,.13)'; ctx.lineWidth = s; ctx.stroke();
  const land = feature(world, world.objects.land);
  ctx.beginPath(); path(land); ctx.fillStyle = '#14223a'; ctx.fill();
  const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
  ctx.beginPath(); path(borders); ctx.strokeStyle = 'rgba(130,180,235,.40)'; ctx.lineWidth = 1.0 * s; ctx.stroke();
  ctx.beginPath(); path(land); ctx.strokeStyle = 'rgba(150,205,255,.65)'; ctx.lineWidth = 1.2 * s; ctx.stroke();
  return c;
}
const tex = new THREE.CanvasTexture(paintBasemap(IS_MOBILE ? 4096 : 6144));
tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshBasicMaterial({ map: tex }));
scene.add(globe);

// 大氣光暈
scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({
  transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 vN;void main(){float i=pow(.62-dot(vN,vec3(0.,0.,1.)),3.);gl_FragColor=vec4(.25,.45,.85,1.)*i*1.1;}'
})));

// 星空
{
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 8); p.set([v.x, v.y, v.z], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb4d8, size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0.6, depthWrite: false })));
}

/* 爆炸點：自訂 shader，閃光＋殘留點 */
const N = pts.length;
const aPos = new Float32Array(N * 3), aT0 = new Float32Array(N), aSize = new Float32Array(N), aColor = new Float32Array(N * 3), aShow = new Float32Array(N).fill(1);
const tmp = new THREE.Vector3(), col = new THREE.Color();
pts.forEach(({ r }, j) => {
  ll2v(r.lat, r.lon, 1.004, tmp); aPos.set([tmp.x, tmp.y, tmp.z], j * 3);
  aT0[j] = r.t0;
  aSize[j] = 5.5 + 7.0 * Math.log10(1 + (r.yield_kt || 0));       // 對數尺度：0 → 小點、50 Mt → 約 38px
  col.set(COUNTRIES[r.ci].c); aColor.set([col.r, col.g, col.b], j * 3);
});
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
geo.setAttribute('aT0', new THREE.BufferAttribute(aT0, 1));
geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
geo.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
const showAttr = new THREE.BufferAttribute(aShow, 1); geo.setAttribute('aShow', showAttr);
geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
const uni = { uT: { value: T_START }, uFlash: { value: 1 }, uPx: { value: DPR }, uHover: { value: -1 } };
const pointsMat = new THREE.ShaderMaterial({
  uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uT,uFlash,uPx,uHover; attribute float aT0,aSize,aShow; attribute vec3 aColor;
    varying vec3 vC; varying float vA,vF,vH;
    void main(){
      float age=uT-aT0; float on=step(0.,age)*aShow;
      float f=clamp(1.-age/uFlash,0.,1.)*step(0.,age); f=f*f;
      vF=f; vC=aColor; vH=0.;
      vA=on*(.62+.38*f);
      float sz=aSize*(.72+1.8*f);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=on>0.? sz*uPx : 0.;
    }`,
  fragmentShader: `
    varying vec3 vC; varying float vA,vF,vH;
    void main(){
      vec2 p=gl_PointCoord-.5; float d=length(p)*2.; if(d>1.) discard;
      float core=pow(1.-d,1.6);
      float ring=smoothstep(.18,0.,abs(d-.78))*vF;
      vec3 c=mix(vC,vec3(1.,.97,.9),vF*core*.85);
      float a=vA*(core*.95+ring*.7+ (1.-smoothstep(.0,.3,d))*vF*.6);
      gl_FragColor=vec4(c*a,a);
    }`
});
const pointsObj = new THREE.Points(geo, pointsMat); pointsObj.frustumCulled = false;
scene.add(pointsObj);

// 場址聚焦圈
const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.0225, 48), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
ring.visible = false; scene.add(ring);

function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 52 : 38; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ───────── 篩選 ───────── */
function applyFilters() {
  const [ya, yb] = state.era;
  rows.forEach((r) => {
    let v = state.on[r.ci] && r.yr >= ya && r.yr <= yb;
    if (state.cat !== 'all' && r.category !== state.cat) v = false;
    if (r.country === 'DPRK' && !state.dprk) v = false;
    r.vis = v;
  });
  pts.forEach((p, j) => { aShow[j] = p.r.vis ? 1 : 0; });
  showAttr.needsUpdate = true;
  updateStats(true);
}

/* ───────── 統計 ───────── */
const statList = $('nk-stat-list'), elTotal = $('nk-total'), elAtm = $('nk-mt-atm'), elUg = $('nk-mt-ug');
statList.innerHTML = COUNTRIES.map((c) => `<li><span><i style="background:${c.c}"></i>${c.sh || c.zh.replace('（補充）', '')}</span><b>0</b></li>`).join('');
const statB = [...statList.querySelectorAll('b')];
const chipsEl = $('nk-countries');
chipsEl.innerHTML = COUNTRIES.map((c, i) => `<button class="nk-chip" data-i="${i}"><i style="background:${c.c}"></i>${c.zh}<small class="nk-chip-n">0/${totals[i]}</small></button>`).join('');
const chipN = [...chipsEl.querySelectorAll('.nk-chip-n')];
const fmtMt = (kt) => { const mt = kt / 1000; return mt >= 100 ? mt.toFixed(0) : mt >= 10 ? mt.toFixed(1) : mt.toFixed(2); };
let lastStatKey = '';
function updateStats(force) {
  const key = state.t.toFixed(2) + (force ? Math.random() : '');
  if (key === lastStatKey) return; lastStatKey = key;
  const cnt = new Array(COUNTRIES.length).fill(0), cntAll = new Array(COUNTRIES.length).fill(0);
  let atm = 0, ug = 0, tot = 0;
  for (const r of rows) {
    if (r.t0 > state.t) break;
    cntAll[r.ci]++;
    if (!r.vis) continue;
    cnt[r.ci]++; tot++;
    const e = (r.yield_kt || 0) * r.mult;
    if (r.category === 'atm') atm += e; else ug += e;
  }
  elTotal.textContent = tot.toLocaleString();
  cnt.forEach((n, i) => { statB[i].textContent = n.toLocaleString(); chipN[i].textContent = `${cntAll[i]}/${totals[i]}`; });
  elAtm.textContent = fmtMt(atm); elUg.textContent = fmtMt(ug);
  const y = 1945 + Math.floor(state.t / 12), m = Math.floor(state.t % 12) + 1;
  $('nk-date').textContent = `${y}-${String(m).padStart(2, '0')}`;
}

/* ───────── 提示框／點選 ───────── */
const tip = $('nk-tip');
const fmtYield = (r) => {
  if (!r.yield_kt && !r.yield_up_kt) return '不明或可忽略';
  const f = (v) => (v >= 1000 ? (v / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' Mt' : v.toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' kt');
  if (r.yield_low_kt === r.yield_up_kt) return f(r.yield_up_kt) + (r.mult > 1 ? `（×${r.mult} 齊射）` : '');
  return `${f(r.yield_low_kt)}–${f(r.yield_up_kt)}（平均 ${f(r.yield_kt)}）` + (r.mult > 1 ? `（×${r.mult} 齊射）` : '');
};
function showTip(r, x, y) {
  const cat = r.category === 'atm' ? '大氣層／水下' : '地下';
  const ty = r.type.split('/')[0];
  const nm = r.name || '—';
  tip.innerHTML = `<div>${r.date}　${COUNTRIES[r.ci].zh.replace('（補充）', '')}</div><b>${nm}</b>`
    + `<div>場址：${zhRegion(r.region)}</div><div>當量：${fmtYield(r)}</div><div>類型：${TYPE[ty] || ty}（${r.type}）· ${cat}</div>`
    + `<div>用途：${PURPOSE[r.purpose.split('/')[0]] || r.purpose}</div>`
    + (r.supplement ? '<div class="est">補充資料，非 PDF 來源；估計值（地震學估算，誤差大）</div>' : '')
    + (r.coord_est ? '<div class="est">座標依場址推定</div>' : '');
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight, W = host.clientWidth, H = host.clientHeight;
  tip.style.left = Math.min(Math.max(8, x + 14), W - w - 8) + 'px';
  tip.style.top = Math.min(Math.max(8, y + 14), H - h - 8) + 'px';
}
const camDir = new THREE.Vector3(), nrm = new THREE.Vector3(), pr = new THREE.Vector3();
function pick(mx, my) {
  const W = host.clientWidth, H = host.clientHeight; let best = -1, bd = 1e9;
  camDir.copy(camera.position).normalize();
  for (let j = 0; j < N; j++) {
    const r = pts[j].r;
    if (!r.vis || r.t0 > state.t) continue;
    nrm.set(aPos[j * 3], aPos[j * 3 + 1], aPos[j * 3 + 2]).normalize();
    if (nrm.dot(camDir) < 0.12) continue;          // 背面
    pr.set(aPos[j * 3], aPos[j * 3 + 1], aPos[j * 3 + 2]).project(camera);
    const sx = (pr.x + 1) / 2 * W, sy = (1 - pr.y) / 2 * H;
    const d = Math.hypot(sx - mx, sy - my), lim = Math.max(10, aSize[j] * 0.55);
    if (d < lim && d < bd) { bd = d; best = j; }
  }
  return best;
}
host.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.buttons) { if (e.buttons) tip.hidden = true; return; }
  const b = host.getBoundingClientRect(), j = pick(e.clientX - b.left, e.clientY - b.top);
  state.hover = j;
  if (j >= 0) { showTip(pts[j].r, e.clientX - b.left, e.clientY - b.top); host.style.cursor = 'pointer'; } else { tip.hidden = true; host.style.cursor = 'grab'; }
});
host.addEventListener('pointerleave', () => { tip.hidden = true; });
let downAt = null;
host.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
host.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const b = host.getBoundingClientRect(), j = pick(e.clientX - b.left, e.clientY - b.top);
  if (j >= 0) { focusOn(pts[j].r); showTip(pts[j].r, e.clientX - b.left, e.clientY - b.top); }
});

/* ───────── 相機聚焦 ───────── */
let tween = null;
function focusOn(r, dist = 1.45) {
  const from = camera.position.clone(), to = ll2v(r.lat, r.lon, 1).normalize().multiplyScalar(dist);
  tween = { t: 0, from, to };
  controls.autoRotate = false;
  ll2v(r.lat, r.lon, 1.006, ring.position); ring.lookAt(ring.position.clone().multiplyScalar(2)); ring.visible = true; ring.userData.t = 0;
}
function stepTween(dt) {
  if (!tween) return;
  tween.t = Math.min(1, tween.t + dt / 1.1);
  const e = tween.t < .5 ? 2 * tween.t * tween.t : 1 - Math.pow(-2 * tween.t + 2, 2) / 2;
  const a = tween.from.clone().normalize(), b = tween.to.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(a, b).slerp(new THREE.Quaternion(), 1 - e);
  const len = tween.from.length() + (tween.to.length() - tween.from.length()) * e;
  camera.position.copy(a.applyQuaternion(q).multiplyScalar(len));
  if (tween.t >= 1) tween = null;
}

/* ───────── 代表性試爆 ───────── */
const byId = (id) => rows.find((r) => r.id === id);
const MARKS = [
  { label: '三位一體', sub: '1945-07-16', id: '45001', note: '人類第一次核爆（21 kt）' },
  { label: 'Mike', sub: '1952-10-31', id: '52010', note: '第一顆氫彈，約 10.4 Mt（埃尼威托克）' },
  { label: '布拉沃', sub: '1954-03-01', id: '54001', note: 'Castle Bravo，15 Mt，美國史上最大。表內為 GMT 日期 2/28（當地 3/1）' },
  { label: '新地島', sub: '1961-10-30', id: '61053', note: '沙皇炸彈，約 50 Mt，史上最大一次' },
  { label: '部分禁試條約', sub: '1963-08-05', date: '1963-08-05', note: '《部分禁止核試條約》簽署：美、英、蘇之後大氣層試爆幾乎消失（法國至 1974、中國至 1980 仍有）' }
];
$('nk-marks').innerHTML = MARKS.map((m, i) => `<button class="nk-mark" data-i="${i}">${m.label}<small>${m.sub}</small></button>`).join('');
let toastTimer = 0;
function toast(msg) { const t = $('nk-toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 6500); }
$('nk-marks').addEventListener('click', (e) => {
  const b = e.target.closest('.nk-mark'); if (!b) return; const m = MARKS[+b.dataset.i];
  // 重置篩選，確保看得到
  state.on.fill(true); state.cat = 'all'; state.era = [1945, 2017]; syncFilterUI(); applyFilters();
  const r = m.id ? byId(m.id) : null;
  const t0 = r ? r.t0 : monthsOf(m.date);
  setTime(state.playing ? t0 - 0.2 * Math.max(1, state.speed) : t0 + 0.02);
  if (r) focusOn(r); toast(m.note);
});

/* ───────── 控制列 ───────── */
const slider = $('nk-time'), SL = 1000;
const t2s = (t) => Math.round((t - T_START) / (T_END - T_START) * SL);
const s2t = (s) => T_START + s / SL * (T_END - T_START);
function setTime(t) { state.t = Math.min(T_END, Math.max(T_START, t)); state.lastT = state.t - 0.0001; slider.value = t2s(state.t); updateStats(); }
slider.addEventListener('input', () => { state.lastT = state.t = s2t(+slider.value); updateStats(); });
const playBtn = $('nk-play');
function setPlaying(p) { state.playing = p; playBtn.textContent = p ? '❚❚' : '▶'; }
playBtn.addEventListener('click', () => { if (state.t >= T_END - 0.01) setTime(T_START); setPlaying(!state.playing); });
$('nk-replay').addEventListener('click', () => { setTime(T_START); setPlaying(true); });
$('nk-speed').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; state.speed = +b.dataset.v;
  [...$('nk-speed').children].forEach((x) => x.classList.toggle('on', x === b));
});
// 年份刻度（含 1963 條約標記）
$('nk-ticks').innerHTML = (IS_MOBILE ? [1960, 1980, 2000] : [1950, 1960, 1970, 1980, 1990, 2000, 2010]).map((y) => `<span style="left:${t2s((y - 1945) * 12) / 10}%">${y}</span>`).join('')
  + `<span class="ptbt" style="left:${t2s(monthsOf('1963-08-05')) / 10}%" title="1963 部分禁止核試條約">▲</span>`;

$('nk-countries').addEventListener('click', (e) => {
  const b = e.target.closest('.nk-chip'); if (!b) return; const i = +b.dataset.i;
  state.on[i] = !state.on[i];
  if (COUNTRIES[i].k === 'DPRK') { state.dprk = state.on[i]; $('nk-dprk').checked = state.dprk; }
  syncFilterUI(); applyFilters();
});
$('nk-cat').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.cat = b.dataset.v; syncFilterUI(); applyFilters(); });
const eraA = $('nk-era-a'), eraB = $('nk-era-b');
function onEra(which) {
  let a = +eraA.value, b = +eraB.value;
  if (a > b) { if (which === 'a') { b = a; eraB.value = b; } else { a = b; eraA.value = a; } }
  state.era = [a, b]; $('nk-era-label').textContent = `${a}–${b}`; applyFilters();
}
eraA.addEventListener('input', () => onEra('a')); eraB.addEventListener('input', () => onEra('b'));
$('nk-dprk').addEventListener('change', (e) => { state.dprk = e.target.checked; state.on[CI.DPRK] = state.dprk; syncFilterUI(); applyFilters(); });
$('nk-sound').addEventListener('change', (e) => { state.sound = e.target.checked; if (state.sound) audio(); });
function syncFilterUI() {
  [...chipsEl.children].forEach((b, i) => b.classList.toggle('off', !state.on[i]));
  [...$('nk-cat').children].forEach((b) => b.classList.toggle('on', b.dataset.v === state.cat));
  eraA.value = state.era[0]; eraB.value = state.era[1]; $('nk-era-label').textContent = `${state.era[0]}–${state.era[1]}`;
  state.dprk = state.on[CI.DPRK]; $('nk-dprk').checked = state.dprk;
}
function togglePanel(btn, panel, other, otherBtn) {
  const open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  if (open) { other.hidden = true; otherBtn.setAttribute('aria-expanded', 'false'); }
}
$('nk-btn-filter').addEventListener('click', () => togglePanel($('nk-btn-filter'), $('nk-filter'), $('nk-info'), $('nk-btn-info')));
$('nk-btn-info').addEventListener('click', () => togglePanel($('nk-btn-info'), $('nk-info'), $('nk-filter'), $('nk-btn-filter')));
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.key !== ' ') return;
  if (e.key === ' ') { e.preventDefault(); playBtn.click(); }
});

/* ───────── 音效（預設關閉）───────── */
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* 無音效 */ } } if (actx && actx.state === 'suspended') actx.resume(); return actx; }
let lastBoom = 0;
function boom(kt) {
  const a = audio(); if (!a || a.state !== 'running') return;
  const now = a.currentTime; if (now - lastBoom < 0.07) return; lastBoom = now;
  const dur = 0.35 + Math.min(1.1, Math.log10(1 + kt) * 0.25), buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160 + 600 / (1 + Math.log10(1 + kt));
  const g = a.createGain(); g.gain.value = Math.min(0.5, 0.05 + Math.log10(1 + kt) * 0.07);
  src.connect(f); f.connect(g); g.connect(a.destination); src.start();
}

/* ───────── 主迴圈 ───────── */
let prev = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  if (state.playing) {
    state.lastT = state.t;
    state.t += dt * state.speed;                 // 1x：1 個月 = 1 秒
    if (state.t >= T_END) { state.t = T_END; setPlaying(false); }
    slider.value = t2s(state.t);
    if (state.sound) {
      let n = 0;
      for (const r of rows) { if (r.t0 > state.t) break; if (r.t0 > state.lastT && r.vis && n++ < 4) boom((r.yield_kt || 0) * r.mult); }
    }
  }
  updateStats();
  uni.uT.value = state.t;
  uni.uFlash.value = Math.max(0.35, 0.85 * state.speed);
  stepTween(dt);
  if (ring.visible) { ring.userData.t += dt; const k = ring.userData.t; ring.scale.setScalar(1 + Math.sin(k * 5) * 0.12); ring.material.opacity = Math.max(0, 0.9 - k * 0.12); if (k > 7) ring.visible = false; ring.lookAt(ring.position.clone().multiplyScalar(2)); }
  controls.update();
  renderer.render(scene, camera);
}
syncFilterUI(); applyFilters(); updateStats(true);
requestAnimationFrame(frame);
window.__nk = { state, rows, setTime, setPlaying, applyFilters, camera, focusOn }; // 除錯／測試用
