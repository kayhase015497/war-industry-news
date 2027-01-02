// 真實顯卡上 pow(負數)、smoothstep(a, a) 會得到 NaN，經輝光擴散後整個畫面變黑（軟體渲染看不出來）。
// 自寫 shader 一律用下列安全版本，不直接呼叫 pow／smoothstep。
export const SAFE = /* glsl */`
float sq(float x){ return x * x; }
float pw(float x, float e){ return pow(max(x, 0.0), e); }
float ss(float a, float b, float x){ float d = b - a; d = abs(d) < 1e-7 ? 1e-7 : d; float t = clamp((x - a) / d, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;
const HSAMPLE = /* glsl */`
uniform sampler2D tH; uniform float uDisp;
float landH(vec2 uv){ float h = max(texture2D(tH, uv).r * 2.0 - 1.0, 0.0); return h * h; }
`;
const END = '\ngl_FragColor = clamp(gl_FragColor, 0.0, 32.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

export const globeVert = /* glsl */`
${HSAMPLE}
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){
  vUv = uv; vN = normal;
  vec3 p = position + normal * landH(uv) * uDisp;
  vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export const globeFrag = /* glsl */`
uniform sampler2D tDay, tNight, tN, tH, tClouds, tEvent; uniform vec4 uEvB; uniform float uEvOn, uDim, uTime, uClouds, uScale;
uniform vec3 uSun, uCam;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){
  vec3 up = normalize(vN), V = normalize(uCam - vP);
  vec3 east = normalize(vec3(up.z, 0.0, -up.x) + vec3(1e-5)); vec3 north = cross(up, east);
  vec2 sl = texture2D(tN, vUv).rg * 2.0 - 1.0; sl -= 0.004;
  float hr = texture2D(tH, vUv).r * 2.0 - 1.0;
  vec3 day = texture2D(tDay, vUv).rgb;
  float land = ss(-0.02, 0.03, hr);
  vec3 n = normalize(up - (east * sl.x + north * sl.y) * mix(0.28, 1.15, land));
  float NL = dot(n, uSun), UL = dot(up, uSun);
  float lit = ss(-0.12, 0.35, UL);
  float lum = dot(day, vec3(0.3, 0.59, 0.11));
  day = day / (1.0 + lum * 1.5); lum = dot(day, vec3(0.3, 0.59, 0.11));
  vec3 landC = mix(vec3(lum) * vec3(0.86, 0.95, 1.08), day, 0.60) * 1.15 + vec3(0.006, 0.010, 0.016);
  float depth = clamp(-hr, 0.0, 1.0);
  vec3 seaC = mix(vec3(0.020, 0.105, 0.150), vec3(0.004, 0.018, 0.045), ss(0.05, 0.75, depth));
  vec3 base = mix(seaC, landC, land);
  float diff = max(NL, 0.0);
  float relief = 0.62 + 0.55 * dot(n, normalize(up + east * -0.65 + north * 0.65));   // 固定西北光，夜側仍讀得出地形
  vec3 c = base * (diff * 1.40 * lit + 0.17 * relief + 0.05);
  vec3 H = normalize(uSun + V);
  c += (1.0 - land) * pw(max(dot(normalize(up + (n - up) * 0.3), H), 0.0), 60.0) * vec3(0.55, 0.62, 0.68) * lit * 0.55;
  float night = texture2D(tNight, vUv).r;
  c += pw(night, 1.7) * vec3(1.0, 0.66, 0.30) * 1.5 * (1.0 - ss(-0.18, 0.12, UL)) * (1.0 - uDim * 0.8);
  if (uClouds > 0.01) { float cs = texture2D(tClouds, vUv + vec2(uTime * 0.0004, 0.0)).r; c *= 1.0 - ss(0.35, 0.9, cs) * 0.30 * uClouds * lit; }
  if (uEvOn > 0.001) {
    float lng = vUv.x * 360.0 - 180.0, lat = vUv.y * 180.0 - 90.0, mid = (uEvB.y + uEvB.w) * 0.5;
    lng += 360.0 * floor((mid - lng) / 360.0 + 0.5);
    vec2 e = vec2((lng - uEvB.y) / (uEvB.w - uEvB.y), (lat - uEvB.x) / (uEvB.z - uEvB.x));
    if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) {
      vec4 o = texture2D(tEvent, e); float k = o.a * uEvOn;
      c = mix(c * mix(1.0, 0.8, uEvOn), o.rgb * (0.55 + 0.55 * relief), k);
    }
  }
  float fr = pw(1.0 - max(dot(up, V), 0.0), 3.2);
  c += vec3(0.10, 0.30, 0.72) * fr * (0.16 + 0.95 * lit) * (1.0 - uDim * 0.75);
  if (uDim > 0.01) {                                   // 沙盤模式：地表退為暗色方格桌面
    vec2 g = vec2(vUv.x * 360.0, vUv.y * 180.0) / uScale; vec2 fw = fwidth(g) * 1.2; vec2 a = abs(fract(g - 0.5) - 0.5);
    float grid = max(1.0 - ss(0.0, fw.x, a.x), 1.0 - ss(0.0, fw.y, a.y)) * (1.0 - ss(0.15, 0.6, max(fw.x, fw.y)));
    vec3 t = c * 0.42 + vec3(0.003, 0.007, 0.014) + grid * vec3(0.020, 0.042, 0.066);
    c = mix(c, t, uDim);
  }
  gl_FragColor = vec4(c, 1.0);${END}}`;

export const borderVert = /* glsl */`
${HSAMPLE}
attribute vec2 auv; varying float vF; uniform vec3 uCam;
void main(){ vec3 n = normalize(position); vec3 p = n * (1.0 + landH(auv) * uDisp + 0.0011);
  vF = ss(0.0, 0.25, dot(n, normalize(uCam - p)));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
export const borderFrag = /* glsl */`uniform float uA; varying float vF; void main(){ gl_FragColor = vec4(vec3(0.62, 0.80, 1.0), uA * vF);${END}}`;

export const cloudVert = /* glsl */`varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv = uv; vN = normal; vP = position * 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const cloudFrag = /* glsl */`uniform sampler2D tClouds; uniform vec3 uSun, uCam; uniform float uTime, uClouds; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){ float a = ss(0.32, 0.95, texture2D(tClouds, vUv + vec2(uTime * 0.0004, 0.0)).r); float l = ss(-0.15, 0.5, dot(vN, uSun));
  float f = ss(0.0, 0.35, dot(vN, normalize(uCam - vP)));
  gl_FragColor = vec4(vec3(0.80, 0.88, 1.0) * (0.05 + l * 0.85), a * 0.46 * uClouds * f);${END}}`;

export const atmoVert = /* glsl */`varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
export const atmoFrag = /* glsl */`uniform vec3 uSun, uCam; uniform float uAtmo; varying vec3 vP;
void main(){ vec3 rd = normalize(vP - uCam); float tc = max(-dot(uCam, rd), 0.0); vec3 q = uCam + rd * tc; float b = length(q);
  float alt = max(b - 1.0, 0.0); vec3 n = q / b; float s = dot(n, uSun);
  float day = ss(-0.35, 0.45, s); float d = exp(-alt / 0.013) * 0.62 + exp(-alt / 0.045) * 0.16;
  float dusk = exp(-sq((s + 0.02) / 0.20));
  vec3 c = mix(vec3(0.16, 0.42, 1.0), vec3(1.0, 0.46, 0.20), dusk * 0.55 * exp(-alt / 0.018));
  float edge = ss(1.16, 1.06, b);
  gl_FragColor = vec4(c * d * (0.10 + day) * edge * uAtmo, 1.0);${END}}`;

export const pillarVert = /* glsl */`attribute vec3 aCol; attribute float aA; varying vec3 vC; varying float vA; varying float vY;
void main(){ vC = aCol; vA = aA; vY = position.y; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
export const pillarFrag = /* glsl */`varying vec3 vC; varying float vA; varying float vY;
void main(){ float g = pw(1.0 - vY, 1.6); gl_FragColor = vec4(vC * (0.35 + g * 1.6), (0.10 + g * 0.85) * vA);${END}}`;

export const tableVert = /* glsl */`attribute float aH; attribute vec2 aT; uniform float uAmp; varying vec2 vT; varying float vH; varying vec3 vN; varying vec3 vW;
void main(){ vT = aT; vH = aH; vN = normal; vec4 w = modelMatrix * vec4(position + normal * aH * uAmp, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * aH * uAmp, 1.0); }`;
export const tableFrag = /* glsl */`
uniform sampler2D tRelief, tBase, tEvent; uniform vec3 uE, uN, uU, uSun, uCamL; uniform float uSl, uLo, uHi, uContour, uK, uAmp, uEvOn, uTime, uScan, uHc;
varying vec2 vT; varying float vH; varying vec3 vN; varying vec3 vW;
float pan(float p){ return texture2D(tRelief, vec2(vT.x, (p + clamp(vT.y, 0.002, 0.998)) / 3.0)).r; }
void main(){
  float hN = pan(0.0), hm = mix(uLo, uHi, hN);
  vec2 s = (vec2(pan(1.0), pan(2.0)) * 2.0 - 1.004) * uSl * uHc;
  vec4 b = texture2D(tBase, vec2(vT.x, 1.0 - vT.y));
  float land = b.r;
  vec3 n = normalize(uU - (uE * s.x + uN * s.y) * mix(0.35, 1.0, land));
  vec3 L = normalize(uU * 0.85 - uE * 0.75 + uN * 0.60);
  float d = max(dot(n, L), 0.0), amb = 0.5 + 0.5 * dot(n, uU);
  float e = clamp(mix(max(hm, 0.0) / 4800.0, hN, 0.35), 0.0, 1.0);
  vec3 lc = mix(vec3(0.060, 0.085, 0.075), vec3(0.150, 0.145, 0.095), ss(0.0, 0.22, e));
  lc = mix(lc, vec3(0.270, 0.205, 0.130), ss(0.18, 0.48, e));
  lc = mix(lc, vec3(0.340, 0.315, 0.300), ss(0.45, 0.78, e));
  lc = mix(lc, vec3(0.500, 0.530, 0.580), ss(0.80, 0.98, e));
  float dp = clamp(-hm / 4500.0, 0.0, 1.0);
  vec3 sc = mix(vec3(0.018, 0.085, 0.120), vec3(0.004, 0.020, 0.048), ss(0.0, 0.7, sqrt(dp)));
  vec3 c = mix(sc, lc, land);
  c = mix(c, vec3(0.040, 0.170, 0.250), b.g * 0.85);
  c *= 0.42 * amb + 1.55 * d;
  float q = vH / uK, f = fwidth(q) * 1.1, ln = 1.0 - ss(0.0, f, abs(fract(q - 0.5) - 0.5)); ln *= ss(0.004, 0.022, f);
  c += ln * vec3(0.050, 0.060, 0.058) * uAmp * (1.0 - ss(0.2, 0.55, f)) * mix(0.5, 1.0, land);
  vec4 o = texture2D(tEvent, vec2(vT.x, 1.0 - vT.y));
  c = mix(c, o.rgb * (0.34 + 0.85 * d), o.a * uEvOn);
  c = mix(c, vec3(0.75, 0.86, 1.0), b.b * 0.62);
  float r = max(abs(vT.x - 0.5), abs(vT.y - 0.5)) * 2.0;
  float w = 1.0 - ss(0.0, 0.035, abs(r - uScan)); c += w * vec3(0.95, 0.76, 0.45) * 0.55 * step(uScan, 1.02);
  c += ss(0.988, 0.999, r) * vec3(0.90, 0.72, 0.42) * 0.55;
  c *= ss(uScan + 0.02, uScan - 0.02, r) * 0.94 + 0.06;
  gl_FragColor = vec4(c, 1.0);${END}}`;

export const skirtVert = /* glsl */`attribute float aH; attribute float aD; uniform float uAmp; varying float vD; varying float vX; attribute float aX;
void main(){ vD = aD; vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * aH * uAmp, 1.0); }`;
export const skirtFrag = /* glsl */`varying float vD; varying float vX;
void main(){ float st = 0.5 + 0.5 * sin(vD * 26.0 + sin(vX * 40.0) * 0.5); vec3 c = mix(vec3(0.115, 0.088, 0.060), vec3(0.028, 0.030, 0.040), vD) * (0.75 + 0.35 * st);
  c += vec3(0.95, 0.74, 0.42) * ss(0.05, 0.0, vD) * 0.7; gl_FragColor = vec4(c, 1.0);${END}}`;

export const wallVert = /* glsl */`attribute float aV; attribute vec3 aUp; attribute vec3 aCol; uniform float uWall; varying float vV; varying vec3 vC;
void main(){ vV = aV; vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aUp * aV * uWall, 1.0); }`;
export const wallFrag = /* glsl */`uniform float uA; varying float vV; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * 1.25, pw(1.0 - vV, 1.8) * 0.62 * uA);${END}}`;

export const ringVert = /* glsl */`attribute vec3 aCol; attribute float aP; varying vec2 vQ; varying vec3 vC; varying float vP; void main(){ vQ = position.xy; vC = aCol; vP = aP; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
export const ringFrag = /* glsl */`uniform float uTime, uA; varying vec2 vQ; varying vec3 vC; varying float vP;
void main(){ float r = length(vQ), t = fract(uTime * 0.38 + vP); float a = ss(0.10, 0.0, abs(r - t)) * (1.0 - t) + ss(0.16, 0.10, r) * 0.9; if (r > 1.0) discard; gl_FragColor = vec4(vC * 1.4, a * uA);${END}}`;

export const dotVert = /* glsl */`attribute vec3 aCol; attribute float aS; uniform float uPx; varying vec3 vC; varying float vA; void main(){ vC = aCol; vA = step(0.01, aS); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uPx; }`;
export const dotFrag = /* glsl */`varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = ss(1.0, 0.0, r); if (r > 1.0) discard; gl_FragColor = vec4(mix(vC, vec3(1.0), ss(0.45, 0.0, r) * 0.8) * 1.5, a * a * vA);${END}}`;

// 軍事基地：與自由探索相同的光柱，加上帶光暈的色點
export const baseVert = /* glsl */`attribute vec4 aB; attribute vec3 aCol; attribute float aHt; uniform float uW, uK, uGrow, uFade; varying vec3 vC; varying float vA; varying float vY;
void main(){ vec3 d = normalize(aB.xyz), r = abs(d.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), t = normalize(cross(r, d)), b = cross(d, t);
  vY = position.y; vC = aCol; vA = uFade * uGrow; vec3 p = d * (aB.w + position.y * aHt * uK * uGrow) + (t * position.x + b * position.z) * uW; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
export const baseFrag = /* glsl */`uniform float uFade; varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
  float core = ss(0.44, 0.32, r), halo = sq(1.0 - r); gl_FragColor = vec4(mix(vC * 0.85, mix(vC, vec3(1.0), 0.35), ss(0.20, 0.0, r)), max(core, halo * 0.34) * uFade);${END}}`;
// 1,232 根光柱同時出現，單根亮度壓低，密集區才不會過曝成一片
export const beamFrag = /* glsl */`uniform float uGain; varying vec3 vC; varying float vA; varying float vY; void main(){ float g = pw(1.0 - vY, 1.5); gl_FragColor = vec4(vC * (0.22 + g * 0.55), (0.10 + g * 0.42) * vA * uGain);${END}}`;

/* ---------- 攻防動畫：軌跡、落點、攔截 ---------- */
export const trailVert = /* glsl */`attribute float aU; attribute vec2 aT; attribute vec3 aCol; varying float vU; varying vec2 vT; varying vec3 vC;
void main(){ vU = aU; vT = aT; vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const trailFrag = /* glsl */`uniform float uFx, uStill, uA; varying float vU; varying vec2 vT; varying vec3 vC;
void main(){ float h = (uFx - vT.x) / max(vT.y, 0.01), a = 0.5; vec3 c = vC;
  if (uStill < 0.5) { if (h < 0.0 || vU > h) discard; float tail = exp(-(min(h, 1.0) - vU) * 5.0) * (1.0 - ss(1.0, 1.9, h)); a = 0.20 + 0.80 * tail; c = mix(vC, vec3(1.0), tail * tail * tail * 0.18); }
  gl_FragColor = vec4(c * 1.15, a * uA);${END}}`;
export const hitVert = /* glsl */`attribute vec3 aCol; attribute vec2 aT; varying vec2 vQ; varying vec3 vC; varying vec2 vT; void main(){ vQ = position.xy; vC = aCol; vT = aT; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
// vT.x = 到達時間，vT.y = 1 已知打擊（實心）／0 單方聲稱（虛線圈）
export const hitFrag = /* glsl */`uniform float uFx, uStill, uA; varying vec2 vQ; varying vec3 vC; varying vec2 vT;
void main(){ float r = length(vQ); if (r > 1.0) discard; float t = uStill > 0.5 ? 9.0 : uFx - vT.x; if (t < 0.0) discard;
  float e = clamp(t / 1.3, 0.0, 1.0), wave = ss(0.09, 0.0, abs(r - e)) * (1.0 - e), flash = exp(-t * 3.2) * ss(0.75, 0.0, r);
  float ang = atan(vQ.y, vQ.x) * 1.9098593, dash = mix(ss(0.15, 0.30, abs(fract(ang) - 0.5)), 1.0, vT.y);
  float ring = ss(0.07, 0.02, abs(r - 0.46)) * dash * 0.85, core = ss(0.40, 0.0, r) * 0.45 * vT.y;
  gl_FragColor = vec4(mix(vC, vec3(1.0), flash * 0.6) * 1.2, clamp(wave + flash + ring + core, 0.0, 1.0) * uA);${END}}`;
export const burstVert = /* glsl */`attribute float aT; uniform float uFx, uStill, uPx, uSz; varying float vT; void main(){ vT = uStill > 0.5 ? 9.0 : uFx - aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (vT < 0.0 ? 0.0 : uSz) * uPx; }`;
export const burstFrag = /* glsl */`uniform float uA; varying float vT; void main(){ if (vT < 0.0) discard; vec2 q = (gl_PointCoord - 0.5) * 2.0; float r = length(q); if (r > 1.0) discard;
  float e = clamp(vT / 0.7, 0.0, 1.0), f = exp(-vT * 3.0), d = min(abs(q.x - q.y), abs(q.x + q.y));
  float a = ss(0.35, 0.0, abs(r - e)) * (1.0 - e) * 0.6 + f * 0.7 * ss(0.6, 0.0, r) + ss(0.10, 0.04, d) * step(r, 0.36) * 0.9;
  gl_FragColor = vec4(mix(vec3(0.62, 1.0, 0.86), vec3(1.0), f) * 1.25, clamp(a, 0.0, 1.0) * uA);${END}}`;
