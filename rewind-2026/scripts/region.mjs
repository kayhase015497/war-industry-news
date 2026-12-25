// 從地圖原始 JSON 計算沙盤範圍（build-data 與 bake-terrain 共用）
const TABLE_MAX = 36;   // 超過此跨度（度）改用「全球戰區」模式，不升起沙盤
const rad = Math.PI / 180;

const span = xs => Math.max(...xs) - Math.min(...xs);

export function regionOf(d) {
  const pts = [
    ...(d.locations || []).map(l => l.latlng),
    ...(d.polygons || []).flatMap(p => p.points),
    ...(d.lines || []).flatMap(l => l.points)
  ].filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (!pts.length) pts.push(d.map.center);
  // 跨換日線：-180..180 與 0..360 兩種表示取跨度小者
  let xs = pts.map(p => p[1]);
  const alt = xs.map(x => ((x % 360) + 360) % 360);
  if (span(alt) < span(xs) - 1) xs = alt;
  const ys = pts.map(p => p[0]);
  let s = Math.min(...ys), n = Math.max(...ys), w = Math.min(...xs), e = Math.max(...xs);
  const pad = Math.max((n - s) * 0.14, (e - w) * 0.14 * Math.cos(((s + n) / 2) * rad), 0.03);
  const k = Math.max(0.15, Math.cos(((s + n) / 2) * rad));
  s -= pad; n += pad; w -= pad / k; e += pad / k;
  let H = n - s, W = (e - w) * k;
  const cy = (n + s) / 2, cx = (e + w) / 2;
  if (W < H * 0.9) W = H * 0.9;
  if (H < W * 0.66) H = W * 0.66;
  s = Math.max(-84, cy - H / 2); n = Math.min(84, cy + H / 2);
  w = cx - W / k / 2; e = cx + W / k / 2;
  if (e - w > 358) { w = cx - 179; e = cx + 179; }
  const f = x => +x.toFixed(4);
  return { b: [f(s), f(w), f(n), f(e)], table: Math.max(W, H) <= TABLE_MAX };
}
