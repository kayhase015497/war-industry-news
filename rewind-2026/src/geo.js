import * as THREE from 'three';
export const RAD = Math.PI / 180, EARTH_M = 6371000;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function ll2v(lat, lng, r = 1, out = new THREE.Vector3()) {
  const a = lat * RAD, o = lng * RAD, c = Math.cos(a);
  return out.set(r * c * Math.sin(o), r * Math.sin(a), r * c * Math.cos(o));
}
export function v2ll(v) { const r = v.length(); return [Math.asin(clamp(v.y / r, -1, 1)) / RAD, Math.atan2(v.x, v.z) / RAD]; }
export function basis(lat, lng) {
  const a = lat * RAD, o = lng * RAD;
  return {
    up: ll2v(lat, lng),
    east: new THREE.Vector3(Math.cos(o), 0, -Math.sin(o)),
    north: new THREE.Vector3(-Math.sin(a) * Math.sin(o), Math.cos(a), -Math.sin(a) * Math.cos(o))
  };
}
export const angle = (a, b) => Math.acos(clamp(ll2v(a[0], a[1]).dot(ll2v(b[0], b[1])), -1, 1));
export const km = (a, b) => (angle(a, b) * EARTH_M) / 1000;
export function near(lng, ref) { while (lng - ref > 180) lng -= 360; while (lng - ref < -180) lng += 360; return lng; }
export function unwrap(points, cx) { let prev = cx; return points.map(([la, lo]) => { prev = near(lo, prev); return [la, prev]; }); }
export function slerpLL(a, b, t) {
  const va = ll2v(a[0], a[1]), vb = ll2v(b[0], b[1]), an = Math.acos(clamp(va.dot(vb), -1, 1)), s = Math.sin(an);
  if (s < 1e-6) return [lerp(a[0], b[0], t), lerp(a[1], near(b[1], a[1]), t)];
  return v2ll(va.multiplyScalar(Math.sin((1 - t) * an) / s).addScaledVector(vb, Math.sin(t * an) / s));
}
export function inRing(la, lo, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > la) !== (yj > la) && lo < ((xj - xi) * (la - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/* 折線重新取樣：great=true 沿大圓，否則沿經緯直線（與原地圖一致） */
export function resample(pts, n, great) {
  const seg = [0]; for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.max(1e-9, angle(pts[i - 1], pts[i])));
  const L = seg[seg.length - 1], out = [];
  for (let k = 0, i = 1; k <= n; k++) {
    const d = (L * k) / n; while (i < pts.length - 1 && seg[i] < d) i++;
    const t = clamp((d - seg[i - 1]) / (seg[i] - seg[i - 1]), 0, 1), a = pts[i - 1], b = pts[i];
    out.push(great ? slerpLL(a, b, t) : [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  out.len = L; return out;
}
