// 讀 2D 地圖同一份 JSON，依其中的 scenes 產生 3D 沙盤場景（標記、範圍、路線裁到各場景範圍內）
import fs from 'node:fs';
const SLUG = 'cuba_us_strike_deployment_20261229', root = new URL('../', import.meta.url);
const d = JSON.parse(fs.readFileSync(new URL(`../war-map/data/${SLUG}.json`, root), 'utf8'));
const NEAR = ['strike', 'east'];   // 近景不畫古巴國土填色，讓地形露出來
function clipRing(r, [s, w, n, e]) {
  const cut = (p, k, v, sg) => { const o = [], inn = q => (q[k] - v) * sg >= 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (inn(a)) o.push(a); if (inn(a) !== inn(b)) { const t = (v - a[k]) / (b[k] - a[k]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return o; };
  let p = r; for (const [k, v, g] of [[0, s, 1], [0, n, -1], [1, w, 1], [1, e, -1]]) if (p.length) p = cut(p, k, v, g); return p;
}
function clipLine(l, [s, w, n, e]) {
  const pts = []; for (let i = 1; i < l.length; i++) for (let k = i === 1 ? 0 : 1; k <= 40; k++) pts.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / 40, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / 40]);
  const runs = []; let cur = []; for (const p of pts) { if (p[0] >= s && p[0] <= n && p[1] >= w && p[1] <= e) cur.push(p); else { if (cur.length > 3) runs.push(cur); cur = []; } } if (cur.length > 3) runs.push(cur);
  return runs.sort((a, b) => b.length - a.length)[0]?.map(p => p.map(x => +x.toFixed(4)));
}
const maps = d.scenes.map(c => {
  const [s, w, n, e] = c.region, my = (n - s) * 0.03, mx = (e - w) * 0.03, b = [s + my, w + mx, n - my, e - mx], hit = p => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
  const detail = { locations: d.locations.filter(l => hit(l.latlng)), polygons: d.polygons.map(p => ({ ...p, points: clipRing(p.points, b) })).filter(p => p.points.length > 2 && !(NEAR.includes(c.id) && p.fillColor === '#F9A825')).map(p => (p.fillColor === '#F9A825' ? { ...p, fillOpacity: 0.1 } : p)), lines: d.lines.map(l => ({ ...l, points: clipLine(l.points, b) })).filter(l => l.points) };
  return { slug: c.id, label: c.label, text: c.text, region: c.region, table: true, detail };
});
fs.writeFileSync(new URL('src/assets/data.json', root), JSON.stringify({ slug: SLUG, meta: d.meta, paragraphs: d.infoPanel.paragraphs, maps }));
console.log('scenes', maps.map(m => `${m.slug}:${m.detail.locations.length}`).join(' '));
