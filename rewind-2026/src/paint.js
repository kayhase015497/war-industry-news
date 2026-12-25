import { near, unwrap, clamp } from './geo.js';
import { hasDirection } from './config.js';

const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
export function sizeFor(b, max) {
  const asp = ((b[3] - b[1]) * Math.max(0.15, Math.cos(((b[0] + b[2]) / 2) * Math.PI / 180))) / (b[2] - b[0]);
  return asp >= 1 ? [max, Math.max(64, Math.round(max / asp))] : [Math.max(64, Math.round(max * asp)), max];
}
const tracer = (ctx, W, H, b) => (pts, close) => {
  pts.forEach(([la, lo], i) => { const x = ((lo - b[1]) / (b[3] - b[1])) * W, y = ((b[2] - la) / (b[2] - b[0])) * H; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  if (close) ctx.closePath();
};

/* R=陸地 G=水系 B=國界／海岸線 */
export function paintBase(b, vec, max) {
  const [W, H] = sizeFor(b, max), c = mkCanvas(W, H), ctx = c.getContext('2d'), u = max / 1024, tr = tracer(ctx, W, H, b), ll = l => l.map(([x, y]) => [y, x]);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); vec.land.forEach(r => tr(ll(r), true)); ctx.fillStyle = '#f00'; ctx.fill('evenodd');
  ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath(); vec.lakes.forEach(r => tr(ll(r), true)); ctx.fillStyle = '#0f0'; ctx.fill('evenodd');
  ctx.beginPath(); vec.rivers.forEach(l => tr(ll(l))); ctx.strokeStyle = '#0c0'; ctx.lineWidth = 1.5 * u; ctx.stroke();
  // 海岸線：只描真正的岸，不描裁切框
  const m = 1e-6 + (b[3] - b[1]) * 0.019, edge = p => p[0] < b[1] - m || p[0] > b[3] + m || p[1] < b[0] - m || p[1] > b[2] + m;
  ctx.beginPath(); vec.land.forEach(r => { for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (edge(p) && edge(q)) continue; tr([[p[1], p[0]], [q[1], q[0]]]); } });
  ctx.strokeStyle = 'rgba(0,0,255,.45)'; ctx.lineWidth = 1.2 * u; ctx.stroke();
  ctx.beginPath(); vec.borders.forEach(l => tr(ll(l))); ctx.strokeStyle = 'rgba(0,0,255,.95)'; ctx.lineWidth = 1.9 * u; ctx.setLineDash([7 * u, 4 * u]); ctx.stroke();
  return c;
}

const dash = (s, k) => { const a = String(s || '').split(/[ ,]+/).map(Number).filter(n => n > 0); return a.length ? (a.length % 2 ? [...a, ...a] : a).map(n => n * k) : []; };
/* 事件圖層：保留原地圖的填色、透明度、線型 */
export function paintEvent(b, d, max, hi, canvas) {
  const [W, H] = sizeFor(b, max), c = canvas || mkCanvas(W, H), ctx = c.getContext('2d'), u = max / 900, cx = (b[1] + b[3]) / 2, tr = tracer(ctx, W, H, b);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineJoin = ctx.lineCap = 'round';
  (d.polygons || []).forEach((p, i) => {
    const on = hi === 'p' + i, pts = unwrap(p.points, cx);
    ctx.beginPath(); tr(pts, true);
    ctx.globalAlpha = clamp((p.fillOpacity ?? 0.35) * 1.15 + 0.08 + (on ? 0.2 : 0), 0.14, 0.9); ctx.fillStyle = p.fillColor || '#e74c3c'; ctx.fill();
    ctx.globalAlpha = clamp(p.borderOpacity ?? 0.9, 0.3, 1); ctx.setLineDash(dash(p.borderDashArray || p.dashArray, u));
    ctx.strokeStyle = on ? '#fff' : p.borderColor || p.fillColor; ctx.lineWidth = clamp(p.borderWeight ?? 2, 1, 4) * u * (on ? 1.5 : 1); ctx.stroke();
  });
  (d.lines || []).forEach((l, i) => {
    const on = hi === 'l' + i, pts = unwrap(l.points, cx), w = clamp(l.weight ?? 3, 1.5, 6) * u;
    ctx.setLineDash([]); ctx.globalAlpha = 0.5; ctx.beginPath(); tr(pts); ctx.strokeStyle = '#04070d'; ctx.lineWidth = w + 2.4 * u; ctx.stroke();
    ctx.globalAlpha = clamp((l.opacity ?? 0.85) + 0.1, 0.4, 1); ctx.setLineDash(dash(l.dashArray, u * 1.1));
    ctx.beginPath(); tr(pts); ctx.strokeStyle = on ? '#fff' : l.color || '#e67e22'; ctx.lineWidth = w * (on ? 1.4 : 1); ctx.stroke();
  });
  ctx.globalAlpha = 1; ctx.setLineDash([]);
  return c;
}
export { near, hasDirection };
