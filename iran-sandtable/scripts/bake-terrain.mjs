// 烘焙地形：AWS Terrain Tiles（Terrarium 高程）＋ Natural Earth 10m 向量 → terrain/
// 已存在且範圍未變的會跳過，所以新增地圖後只補烘新的那張。--force 全部重做。
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { feature, mesh } from 'topojson-client';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'src/assets'), cache = path.join(root, '.cache');
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(cache, { recursive: true });
const FORCE = process.argv.includes('--force');
const rad = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

async function dl(url, file) {
  const f = path.join(cache, file);
  if (fs.existsSync(f) && fs.statSync(f).size > 60) return f;
  await run('curl', ['-sSf', '--retry', '4', '-m', '90', '-o', f, url]);
  return f;
}
const tileCache = new Map();
function tile(z, x, y) {
  const n = 2 ** z; x = ((x % n) + n) % n; y = clamp(y, 0, n - 1);
  const k = `${z}_${x}_${y}`;
  if (!tileCache.has(k)) tileCache.set(k, dl(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${x}/${y}.png`, `t_${k}.png`).then(async f => {
    const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const h = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) { const j = i * info.channels; h[i] = data[j] * 256 + data[j + 1] + data[j + 2] / 256 - 32768; }
    return h;
  }));
  return tileCache.get(k);
}
const mx = (lng, z) => ((lng + 180) / 360) * 256 * 2 ** z;
const my = (lat, z) => { const s = Math.sin(clamp(lat, -85.05, 85.05) * rad); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };

async function grid([s, w, n, e], W, H, z) {
  const x0 = Math.floor((mx(w, z) - 1) / 256), x1 = Math.floor((mx(e, z) + 1) / 256), y0 = Math.floor((my(n, z) - 1) / 256), y1 = Math.floor((my(s, z) + 1) / 256);
  const jobs = []; const T = new Map();
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y]);
  let q = 0;
  await Promise.all(Array.from({ length: 16 }, async () => { while (q < jobs.length) { const [x, y] = jobs[q++]; T.set(x + '_' + y, await tile(z, x, y)); } }));
  const px = (X, Y) => { const t = T.get(Math.floor(X / 256) + '_' + Math.floor(Y / 256)); return t ? t[(((Y % 256) + 256) % 256) * 256 + (((X % 256) + 256) % 256)] : 0; };
  const g = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const Y = my(n - ((n - s) * (j + 0.5)) / H, z) - 0.5, Y0 = Math.floor(Y), fy = Y - Y0;
    for (let i = 0; i < W; i++) {
      const X = mx(w + ((e - w) * (i + 0.5)) / W, z) - 0.5, X0 = Math.floor(X), fx = X - X0;
      g[j * W + i] = (px(X0, Y0) * (1 - fx) + px(X0 + 1, Y0) * fx) * (1 - fy) + (px(X0, Y0 + 1) * (1 - fx) + px(X0 + 1, Y0 + 1) * fx) * fy;
    }
  }
  return g;
}
function slopes(g, W, H, [s, w, n, e], wrap) {
  const dx = new Float32Array(W * H), dy = new Float32Array(W * H), my_ = ((n - s) / H) * 111320;
  for (let j = 0; j < H; j++) {
    const mxm = Math.max(0.05, Math.cos((n - ((n - s) * (j + 0.5)) / H) * rad)) * ((e - w) / W) * 111320;
    for (let i = 0; i < W; i++) {
      const l = wrap ? (i - 1 + W) % W : Math.max(0, i - 1), r = wrap ? (i + 1) % W : Math.min(W - 1, i + 1), u = Math.max(0, j - 1), d = Math.min(H - 1, j + 1);
      dx[j * W + i] = (g[j * W + r] - g[j * W + l]) / (2 * mxm);
      dy[j * W + i] = (g[u * W + i] - g[d * W + i]) / (2 * my_);
    }
  }
  return [dx, dy];
}
const quant = (arr, q) => { const a = Float32Array.from(arr, Math.abs).sort(); return a[Math.floor(a.length * q)]; };
const enc = (v, m) => Math.round(128 + 127 * clamp(v / m, -1, 1));

/* ---------- 全球 ---------- */
if (false) {   // 全球底圖沿用 rewind-2026 的素材（已縮小放在 src/assets）
  const W = 4096, H = 2048, b = [-90, -180, 90, 180];
  const g = await grid(b, W, H, 4);
  const [dx, dy] = slopes(g, W, H, b, true);
  const m = Math.max(quant(dx, 0.985), quant(dy, 0.985));
  const n = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { n[i * 3] = enc(dx[i], m); n[i * 3 + 1] = enc(dy[i], m); n[i * 3 + 2] = 128; }
  await sharp(n, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 80, smartSubsample: true }).toFile(path.join(out, 'globe_n.webp'));
  const h8 = Buffer.alloc(W * H); // 陸高與海深各用平方根編碼，0.5 = 海平面
  for (let i = 0; i < W * H; i++) h8[i] = Math.round(127.5 + 127.5 * Math.sign(g[i]) * Math.sqrt(Math.min(1, Math.abs(g[i]) / 9000)));
  await sharp(h8, { raw: { width: W, height: H, channels: 1 } }).resize(2048, 1024).webp({ quality: 88 }).toFile(path.join(out, 'globe_h.webp'));
  const P = 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/';
  await sharp(await dl(P + 'earth_day_4096.jpg', 'day.jpg')).webp({ quality: 78 }).toFile(path.join(out, 'globe_day.webp'));
  await sharp(await dl(P + 'earth_night_4096.jpg', 'night.jpg')).resize(4096).greyscale().webp({ quality: 70 }).toFile(path.join(out, 'globe_night.webp'));
  await sharp(await dl(P + 'earth_bump_roughness_clouds_4096.jpg', 'brc.jpg')).extractChannel(2).resize(2048).webp({ quality: 70 }).toFile(path.join(out, 'globe_clouds.webp'));
  console.log('globe ok');
}

/* ---------- 向量裁切 ---------- */
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
let vec = null;
async function loadVec() {
  if (vec) return vec;
  const topo = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/world-atlas/countries-10m.json'), 'utf8'));
  const polysOf = fc => (fc.type === 'FeatureCollection' ? fc.features.map(f => f.geometry) : [fc.geometry]).filter(Boolean).flatMap(g => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []));
  const linesOf = fc => fc.features.map(f => f.geometry).filter(Boolean).flatMap(g => (g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : []));
  const rv = JSON.parse(fs.readFileSync(await dl(NE + 'ne_10m_rivers_lake_centerlines.geojson', 'rivers.geojson'), 'utf8'));
  const lk = JSON.parse(fs.readFileSync(await dl(NE + 'ne_10m_lakes.geojson', 'lakes.geojson'), 'utf8'));
  const wb = c => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const [x, y] of c) { if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; } return { c, x0: a, x1: d, y0: b, y1: e }; };
  vec = {
    land: polysOf(feature(topo, topo.objects.land)).flat().map(wb),
    lakes: polysOf(lk).flat().map(wb),
    borders: mesh(topo, topo.objects.countries, (a, b) => a !== b).coordinates.map(wb),
    rivers: linesOf(rv).map(wb)
  };
  return vec;
}
function clipRing(ring, x0, y0, x1, y1) {
  const cut = (pts, inside, isect) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b); if (ia) o.push(a); if (ia !== ib) o.push(isect(a, b)); } return o; };
  const X = v => (a, b) => [v, a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0])], Y = v => (a, b) => [a[0] + ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]), v];
  let p = ring;
  p = cut(p, q => q[0] >= x0, X(x0)); if (p.length) p = cut(p, q => q[0] <= x1, X(x1)); if (p.length) p = cut(p, q => q[1] >= y0, Y(y0)); if (p.length) p = cut(p, q => q[1] <= y1, Y(y1));
  return p;
}
function thin(line, eps) { const o = [line[0]]; for (let i = 1; i < line.length - 1; i++) { const l = o[o.length - 1]; if (Math.hypot(line[i][0] - l[0], line[i][1] - l[1]) > eps) o.push(line[i]); } if (line.length > 1) o.push(line[line.length - 1]); return o; }
async function vectors([s, w, n, e]) {
  const v = await loadVec(), eps = Math.max(n - s, e - w) / 1400, m = (e - w) * 0.02;
  const x0 = w - m, x1 = e + m, y0 = s - m, y1 = n + m, r = { land: [], lakes: [], borders: [], rivers: [] };
  const dp = eps < 0.0006 ? 5 : eps < 0.006 ? 4 : 3, rd = l => l.map(([x, y]) => [+x.toFixed(dp), +y.toFixed(dp)]);
  for (const off of [-360, 0, 360]) for (const k of Object.keys(r)) for (const g of v[k]) {
    if (g.x1 + off < x0 || g.x0 + off > x1 || g.y1 < y0 || g.y0 > y1) continue;
    const c = off ? g.c.map(([x, y]) => [x + off, y]) : g.c;
    if (k === 'land' || k === 'lakes') { const p = clipRing(c, x0, y0, x1, y1); if (p.length > 2) { const t = thin(p, eps); if (t.length > 2) r[k].push(rd(t)); } }
    else {
      let cur = [];
      const flush = () => { if (cur.length > 1) r[k].push(rd(thin(cur, eps))); cur = []; };
      for (let i = 0; i < c.length - 1; i++) {
        const a = c[i], b = c[i + 1];
        const hit = Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1;
        if (hit) { if (!cur.length) cur.push(a); cur.push(b); } else flush();
      }
      flush();
    }
  }
  return r;
}

/* ---------- 各地圖沙盤 ---------- */
const data = JSON.parse(fs.readFileSync(path.join(root, 'src/assets/data.json'), 'utf8'));
const metaFile = path.join(out, 'tables.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
const L = 720; let made = 0, bad = 0;
const todo = data.tables.filter(m => m.table);
for (const m of todo) {
  const old = meta[m.slug];
  if (!FORCE && old && JSON.stringify(old.b) === JSON.stringify(m.region) && fs.existsSync(path.join(out, m.slug + '.webp'))) continue;
  try {
    const [s, w, n, e] = m.region, asp = ((e - w) * Math.cos(((s + n) / 2) * rad)) / (n - s);
    const W = asp >= 1 ? L : Math.round(L * asp), H = asp >= 1 ? Math.round(L / asp) : L;
    const z = clamp(Math.ceil(Math.log2((W * 360) / ((e - w) * 256)) - 0.2), 2, 13);
    const g = await grid(m.region, W, H, z);
    for (let i = 0; i < g.length; i++) if (g[i] < -700) g[i] = -700;   // 截掉海溝，把 8-bit 精度留給陸地
    let lo = Infinity, hi = -Infinity; for (const v of g) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 1) hi = lo + 1;
    const [dx, dy] = slopes(g, W, H, m.region, false), sl = Math.max(0.004, quant(dx, 0.992), quant(dy, 0.992));
    const buf = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) { buf[i] = Math.round((255 * (g[i] - lo)) / (hi - lo)); buf[W * H + i] = enc(dx[i], sl); buf[2 * W * H + i] = enc(dy[i], sl); }
    await sharp(buf, { raw: { width: W, height: H * 3, channels: 1 } }).webp({ quality: 84 }).toFile(path.join(out, m.slug + '.webp'));
    fs.writeFileSync(path.join(out, m.slug + '.json'), JSON.stringify(await vectors(m.region)));
    meta[m.slug] = { b: m.region, w: W, h: H, lo: Math.round(lo), hi: Math.round(hi), sl: +sl.toFixed(5), z };
    tileCache.clear(); made++; process.stdout.write('.');
  } catch (err) { bad++; console.warn(`\n⚠ ${m.slug} 地形烘焙失敗：${err.message}（前台會改用全球模式）`); }
}
for (const k of Object.keys(meta)) if (!todo.some(m => m.slug === k)) { delete meta[k]; fs.rmSync(path.join(out, k + '.webp'), { force: true }); fs.rmSync(path.join(out, k + '.json'), { force: true }); }
fs.writeFileSync(metaFile, JSON.stringify(meta));
console.log(`\n沙盤：新烘 ${made}、失敗 ${bad}、共 ${Object.keys(meta).length}`);
