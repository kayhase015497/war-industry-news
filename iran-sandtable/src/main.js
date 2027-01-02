import './style.css';
import DATA from './assets/data.json';
import LABELS from './labels.json';
import { PARAMS, DEBUG, NO3D, IN_FRAME, IS_TOUCH, typeColor, isHot, esc } from './config.js';
import { clamp, km, near } from './geo.js';
import { createEngine } from './engine.js';

// 介面取自 2026 Rewind，精簡成單一報導用：上方場景切換、右側說明、沙盤標記、剖面量測
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#rw'), ui = $('#rw-ui');
const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const ICO = {
 
  play: I('M7 4.5v15l12-7.5z'), pause: I('M7 5v14M17 5v14'), x: I('M5 5l14 14M19 5L5 19'), list: I('M4 6h16M4 12h16M4 18h10'), home: I('M4 11l8-7 8 7v9h-5v-6H9v6H4z'),
  layers: I('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'), snd: I('M4 9h4l5-4v14l-5-4H4zM17 9c1.5 1.5 1.5 4.5 0 6'), full: I('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), tilt: I('M3 17l9-4 9 4-9 4zM12 13V4M9 7l3-3 3 3'),
  rule: I('M3 17L17 3l4 4L7 21zM8 12l2 2M12 8l2 2'), prev: I('M15 5l-7 7 7 7'), next: I('M9 5l7 7-7 7'), back: I('M20 12H5M11 5l-7 7 7 7'), scan: I('M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M4 12h16')
};
let E = null; const maps = DATA.maps, S = { sel: null, labels: true, measure: null, play: true, panel: false };
// 小視窗：新聞 App 的內嵌網頁把蓋板鎖在一小塊（約 380×300），改成「場景列＋整塊地圖＋一條說明列」
const MINI = matchMedia('(max-width:700px) and (max-height:460px)'), mini = () => MINI.matches;
// 小視窗上下各有一條列，偏高的場景（海峽、轟炸機基地）要再拉遠才放得下
const frame = m => { const f = E.frameOf(m), b = m.region; if (m.focus) Object.assign(f, { lat: m.focus[0], lng: m.focus[1], dist: f.dist * m.focus[2] }); if (mini() && (b[2] - b[0]) / ((b[3] - b[1]) * Math.cos((b[0] + b[2]) * Math.PI / 360)) > 0.55) f.dist *= 1.3; return f; };
const wide = () => root.clientWidth > 700, panelW = () => (S.panel ? clamp(root.clientWidth * 0.36, 290, 420) : 0);
const place = l => { const b = String(l.nameLocal || l.name || '').split('・')[0]; return b.replace(/（[^）]*）/g, '').trim() || b; };

async function boot() {
  build();
  if (!NO3D) try {
    E = await createEngine($('#rw-stage'), p => ($('#rw-load-i').style.width = 20 + p * 80 + '%')); E.setSunDate('2027-01-02'); E.spin(false);
    E.on('tap', onTap); E.on('hover', onHover); E.on('frame', tick); E.on('gesture', hint);
    Object.assign(E.cam, { lat: 28, lng: 50, dist: 2.4 }); E.on('phase', onPhase); E.on('frame', beat);
  } catch (e) { console.warn('3D 無法啟動', e); E = null; toast('這個裝置無法顯示 3D，仍可閱讀右側說明'); }
  $('#rw-load').classList.add('is-done'); setTimeout(() => $('#rw-load').remove(), 900);
  select(maps.find(m => m.slug === location.hash.slice(1)) || maps[0]); if (DEBUG) debug();
}
function build() {
  ui.innerHTML = `
  <header class="rw-top cb-top"><div class="cb-title"><h1>伊朗攻防 3D 沙盤</h1><span>張威翔</span></div><nav class="rw-tools" aria-label="工具"><button id="cb-info" aria-pressed="false" title="展開或收合說明">說明</button><button id="rw-l-label" aria-pressed="true" title="國名">國名</button><button id="rw-t-full" title="全螢幕">${ICO.full}<span>全螢幕</span></button></nav></header>
  <nav class="cb-tabs" id="cb-tabs" aria-label="場景">${maps.map(m => `<button data-m="${m.slug}" aria-pressed="false">${esc(m.label)}<i></i></button>`).join('')}</nav>
  <aside class="rw-dos" id="rw-dos" aria-label="地圖說明"></aside>
  <div class="rw-hud" id="rw-hud"><div id="rw-probe"></div><div class="rw-hud__b"><button id="cb-play" aria-pressed="true"></button><button id="rw-h-home" title="回到完整視角">${ICO.home}<span>全景</span></button><button id="rw-h-tilt" title="切換俯視／斜視">${ICO.tilt}<span>視角</span></button><button id="rw-h-rule" title="量測距離與地形剖面" aria-pressed="false">${ICO.rule}<span>剖面</span></button></div></div>
  <div class="rw-rule" id="rw-rule" hidden></div><div class="cb-bar" id="cb-bar"></div><p class="cb-cap" id="cb-cap"></p><div class="cb-key" id="cb-key"><span class="a">美以打擊</span><span class="b">伊朗反擊</span><span class="c">攔截</span><span class="d">伊朗聲稱擊中</span><em>起點、路線與數量為示意</em></div>
  <div class="rw-hint" id="rw-hint">用兩指移動地圖，或按全螢幕</div><div class="rw-toast" id="rw-toast"></div>`;
  $('#cb-tabs').onclick = e => { const b = e.target.closest('[data-m]'); if (b) select(maps.find(m => m.slug === b.dataset.m)); };
  $('#rw-t-full').onclick = fullscreen; if (PARAMS.get('full') === '1') root.classList.add('is-full');
  $('#rw-l-label').onclick = e => { S.labels = !S.labels; e.currentTarget.setAttribute('aria-pressed', S.labels); };
  $('#cb-info').onclick = () => panel(!S.panel); root.classList.add('is-closed');
  $('#cb-play').onclick = () => setPlay(!S.play); setPlay(true);
  $('#rw-h-home').onclick = () => E && E.flyTo(frame(S.sel.m), 900);
  $('#rw-h-tilt').onclick = () => { if (!E) return; const f = frame(S.sel.m), flat = E.cam.pitch > 12; E.flyTo({ pitch: flat ? 0 : 50, head: flat ? 0 : E.cam.head, r: E.cam.r }, 900); };
  $('#rw-h-rule').onclick = () => measure(!S.measure);
  const sync = () => { root.classList.toggle('is-mini', mini()); sheet(false); if (mini() && S.measure) measure(false); if (S.sel) { offset(); E && E.flyTo(frame(S.sel.m), 0); } }; MINI.addEventListener('change', sync); sync();
  $('#cb-bar').onclick = e => { const b = e.target.closest('[data-b]')?.dataset.b; if (b === 'sheet') { setPlay(false); sheet(true); } else if (b === 'play') setPlay(!S.play); else if (b) select(maps[(maps.indexOf(S.sel.m) + 1) % maps.length]); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.measure) measure(false); if (e.key === '.') stepIntel(1); if (e.key === ',') stepIntel(-1); });
}
/* ---------- 自動播放：打開就播，播完一段換下一段，最後回到第一段 ---------- */
function setPlay(v) { S.play = v; const b = $('#cb-play'); b.innerHTML = (v ? ICO.pause : ICO.play) + `<span>${v ? '暫停' : '播放'}</span>`; b.title = v ? '暫停自動播放' : '自動播放'; b.setAttribute('aria-label', b.title); E?.holdFx(!v); const c = $('#cb-bar [data-b=play]'); if (c) { c.innerHTML = v ? ICO.pause : ICO.play; c.setAttribute('aria-label', b.title); } }
function onPhase() { if (!S.play || S.measure) return; if (($('.rw-dos__b')?.scrollTop || 0) > 24) return; select(maps[(maps.indexOf(S.sel.m) + 1) % maps.length]); }   // 讀者捲動說明時不換段
// 內嵌版與蓋板版同時存在時，蓋板開著就讓內嵌版停下，避免兩個 3D 一起跑
const FULL = PARAMS.get('full') === '1', BC = 'BroadcastChannel' in window ? new BroadcastChannel('iran-sandtable') : null; let bcT = 0, wake;
function beat() { const n = performance.now(); if (FULL && BC && n - bcT > 800) { bcT = n; BC.postMessage(1); } }
if (BC && IN_FRAME && !FULL) BC.onmessage = () => { E?.pause(true); clearTimeout(wake); wake = setTimeout(() => E?.pause(false), 2200); };
let toastT; function toast(t) { const e = $('#rw-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3400); }
let hintT; function hint() { const e = $('#rw-hint'); e.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => e.classList.remove('on'), 1400); }
async function fullscreen() { if (document.fullscreenElement) return document.exitFullscreen(); try { await root.requestFullscreen(); } catch (e) { if (IN_FRAME) window.open(location.href, '_blank', 'noopener'); } }
document.addEventListener('fullscreenchange', () => { if (E && IN_FRAME && IS_TOUCH) E.setFreeTouch(!!document.fullscreenElement); });
function sheet(on) { root.classList.toggle('is-sheet', on); if (on && $('.rw-dos__b')) $('.rw-dos__b').scrollTop = 0; }
/* 桌機右側說明：預設收合，地圖佔滿；點標記時自動展開 */
function panel(v) { if (S.panel === v) return; S.panel = v; root.classList.toggle('is-closed', !v); $('#cb-info').setAttribute('aria-pressed', v); if (!v && $('.rw-dos__b')) $('.rw-dos__b').scrollTop = 0; if (wide() && E && S.sel) { offset(); E.flyTo(frame(S.sel.m), 600); } }
function bar() {
  const { m, items, i } = S.sel, x = items[i];
  $('#cb-bar').innerHTML = `<button data-b="play" aria-label="${S.play ? '暫停自動播放' : '自動播放'}">${S.play ? ICO.pause : ICO.play}</button><button data-b="sheet" class="cb-bar__t"><span><b>${esc(x ? x.t : m.label)}</b><small>${esc(x ? x.tag || x.kind : m.time)}</small></span><em>說明</em></button><button data-b="next" aria-label="下一段">${ICO.next}</button>`;
}
function offset() { if (!E) return; if (mini()) return E.setOffset(0, 4); wide() ? E.setOffset(panelW() / 2, -18) : E.setOffset(0, root.clientHeight * ($('#rw-dos').classList.contains('is-min') ? 0.05 : 0.20)); }

let selN = 0;
async function select(m) {
  const my = ++selN, d = m.detail; measure(false); S.sel = { m, d, items: intelOf(m, d), i: -1 };  root.classList.add('has-sel');
  $$('#cb-tabs button').forEach(b => { const on = b.dataset.m === m.slug; b.setAttribute('aria-pressed', on); if (on) { const t = $('#cb-tabs'); t.scrollLeft = b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2; } });
  sheet(false); marks(); dossier(); bar(); $('#cb-cap').innerHTML = `<b>${esc(m.time)}</b>${esc(m.text.split('。')[0])}。`; offset(); if (!E) return; const load = E.showScenario(m, d, m.slug), ok = await E.flyTo(frame(m)); if (ok && my === selN) E.orbit(true); await load; if (my === selN && !S.play) E.holdFx(true);
}
function intelOf(m, d) {
  const o = (d.locations || []).map((l, i) => ({ k: 'm' + i, t: l.nameLocal || l.name, tag: l.tag, desc: l.desc, src: l.source, co: l.coords, c: typeColor(l.type), at: l.latlng, hot: isHot(l.type), shape: l.shape, kind: '標記' }));
  const mid = p => { const x = p.map(q => near(q[1], p[0][1])); return [(Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, (Math.min(...x) + Math.max(...x)) / 2]; };
  (d.polygons || []).forEach((p, i) => p.popup?.title && o.push({ k: 'p' + i, t: p.popup.title, tag: p.popup.tag, desc: p.popup.desc, src: p.popup.source, c: p.fillColor, at: mid(p.points), kind: '範圍' }));
  (d.lines || []).forEach((p, i) => p.popup?.title && o.push({ k: 'l' + i, t: p.popup.title, tag: p.popup.tag, desc: p.popup.desc, src: p.popup.source, c: p.color, at: p.points.length > 2 ? p.points[p.points.length >> 1] : mid(p.points), kind: '路線' }));
  return o.map(x => ({ ...x, id: m.slug + ':' + x.k }));
}

function dossier() {
  const el = $('#rw-dos'), { m, items } = S.sel, n = maps[maps.indexOf(m) + 1];
  el.innerHTML = `<div class="rw-dos__h"><button class="rw-grab" aria-label="收合或展開說明"></button><h2>${esc(m.label)}</h2><button class="cb-map">回地圖</button><button class="cb-fold" aria-label="收合說明">收合${ICO.next}</button></div>
  <div class="rw-dos__b"><div id="rw-int"></div><p class="cb-time">${esc(m.time)}</p><p class="cb-lead">${esc(m.text)}</p>
   <div class="rw-list"${items.length ? '' : ' hidden'}><h3>圖上標記 <em>${items.length}</em><button id="rw-scan">${ICO.scan}逐點看</button></h3>${items.map((x, i) => `<button data-i="${i}" style="--c:${esc(x.c)}"><i class="${x.kind === '範圍' ? 'sq' : x.kind === '路線' ? 'ln' : x.shape ? 's-' + x.shape : ''}"></i><span>${esc(x.t)}</span></button>`).join('')}</div>
   <details class="cb-more"><summary>目前已知與未證實</summary><div class="rw-txt">${DATA.paragraphs.map(p => `<p class="${/^⚠/.test(p) ? 'warn' : ''}">${esc(p)}</p>`).join('')}</div></details>
   <p class="rw-fine">美以打擊由目標正上方落下，因起飛基地與航線未公布，不畫來向。伊朗反擊的弧線共用一個示意起點，不是發射場位置。除沙烏地5枚、約旦7枚外，飛彈數量皆為示意。沙盤為實際高程並依比例誇張。</p>
   <p class="rw-fine">來源：${esc(DATA.sources.join('、'))}｜高程：Terrain Tiles（Mapzen、AWS）｜地球影像：Solar System Scope（CC BY 4.0）</p></div>
  ${n ? `<button class="rw-go">下一個場景：${esc(n.label)}</button>` : `<button class="rw-go">回到第一個場景</button>`}`;
  el.classList.add('is-open'); $('.rw-grab', el).onclick = () => { el.classList.toggle('is-min'); offset(); E && E.flyTo(frame(S.sel.m), 700); }; $('.cb-fold', el).onclick = () => panel(false); $('.cb-map', el).onclick = () => sheet(false); $('.rw-go', el).onclick = () => select(n || maps[0]); $('#rw-scan').onclick = () => { stepIntel(1); sheet(false); };
  el.onclick = e => { const i = e.target.closest('[data-i]'); if (i) { intel(+i.dataset.i); sheet(false); } };
}
function stepIntel(n) { const L = S.sel.items.length; if (L) intel((S.sel.i + n + L) % L); }
function intel(i, fly = true) {
  const s = S.sel, x = s.items[i]; if (!x) return; s.i = i; setPlay(false); if (wide() && !S.panel) { S.panel = true; root.classList.remove('is-closed'); $('#cb-info').setAttribute('aria-pressed', true); offset(); } bar();
  E?.highlight(x.kind === '標記' ? null : x.k); $$('.rw-mk').forEach((b, j) => b.classList.toggle('is-on', x.kind === '標記' && 'm' + j === x.k)); $$('.rw-list [data-i]').forEach((b, j) => { b.classList.toggle('on', j === i); });
  const box = $('#rw-int'); if (box) { box.innerHTML = `<article class="rw-int" style="--c:${esc(x.c)}"><header><em>${x.kind} ${i + 1}/${s.items.length}</em><button data-n="-1" aria-label="上一個情報點">${ICO.prev}</button><button data-n="1" aria-label="下一個情報點">${ICO.next}</button><button data-n="0" aria-label="收起">${ICO.x}</button></header><h3>${esc(x.t)}</h3>${x.tag ? `<p class="tag">${esc(x.tag)}</p>` : ''}<p>${esc(x.desc)}</p><small>${[x.co, x.src].filter(Boolean).map(esc).join('｜')}</small></article>`; box.onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; e.stopPropagation(); +b.dataset.n ? stepIntel(+b.dataset.n) : (box.innerHTML = '', E?.highlight(null), $$('.rw-mk').forEach(q => q.classList.remove('is-on')), (s.i = -1), bar()); }; $('.rw-dos__b').scrollTop = 0; const D = $('#rw-dos'); if (D.classList.contains('is-min')) { D.classList.remove('is-min'); offset(); } }
  if (fly && E) E.flyToPoint(x.at[0], x.at[1], x.kind === '標記' ? 0.5 : 0.75);
}


/* ---------- 沙盤標記 ---------- */
let mk = []; const RK = { confirmed: 0, dam: 0, capital: 1, city: 2, possible: 3 };
function marks() { const L = $('#rw-marks'); L.innerHTML = ''; mk = []; if (!S.sel) return; S.sel.d.locations?.forEach((l, i) => { const b = document.createElement('button'); b.className = 'rw-mk' + (isHot(l.type) ? ' is-hot' : '') + (l.shape ? ' s-' + l.shape : l.type === 'possible' ? ' s-circle' : ''); b.style.setProperty('--c', typeColor(l.type)); b.innerHTML = `<i></i><span>${esc(place(l))}</span>`; b.onclick = () => intel(i); L.append(b); mk.push({ b, l, i, w: 0 }); }); }
function drawMarks() {
  const s = E.scenario, show = s?.ready && S.sel?.d === s.d; $('#rw-marks').hidden = !show; mkPut = []; if (!show) return; const put = mkPut, r = [...mk].sort((a, b) => (b.b.classList.contains('is-on') - a.b.classList.contains('is-on')) || (RK[a.l.type] ?? 4) - (RK[b.l.type] ?? 4));
  for (const m of r) { const p = E.projectHead(s.heads[m.i]); m.b.hidden = !p.vis; if (!p.vis) continue; m.w ||= m.b.lastChild.offsetWidth + 14; const left = p.x + m.w > E.size.w - 8 - (wide() ? panelW() : 0); m.b.classList.toggle('is-l', left); m.b.style.transform = `translate(${p.x}px,${p.y}px)`; const q = left ? [p.x - m.w, p.y - 10, p.x + 7, p.y + 10] : [p.x - 7, p.y - 10, p.x + m.w, p.y + 10], hit = put.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]) || (mini() && q[0] < 0 && !m.b.classList.contains('is-on')); m.b.classList.toggle('no-t', hit); if (!hit) put.push(q); }
}


const lb = []; let mkPut = [];
function drawLabels() {
  const L = $('#rw-labels'), show = S.labels && !(S.sel && !E.scenario?.H && E.cam.dist > 1.6); L.hidden = !show; if (!show) return;
  if (!lb.length) LABELS.forEach(r => { const s = document.createElement('span'); s.textContent = r[0]; L.append(s); lb.push({ s, r, w: r[0].length * 11 + 8 }); });
  const d = E.cam.dist, max = d > 2.4 ? 2 : d > 1.4 ? 3 : d > 0.8 ? 4 : 6, sc = E.scenario?.H ? E.scenario : null, put = [...mkPut];
  for (const o of lb) { const [, la, lo, rk] = o.r; let ok = rk <= max, p;
    if (sc) { const b = sc.b, x = near(lo, sc.cx); ok = la > b[0] && la < b[2] && x > b[1] && x < b[3]; } if (ok) { p = E.project(la, lo, sc ? 1 + sc.lift * sc.rise + 0.004 * sc.S : 1.006); ok = p.vis; }
    if (ok) { const r = [p.x - o.w / 2, p.y - 8, p.x + o.w / 2, p.y + 8]; ok = !put.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (ok) { put.push(r); o.s.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; } } if (o.on !== ok) { o.on = ok; o.s.hidden = !ok; } }
}


/* ---------- 指標、點擊、剖面 ---------- */
let hx = 0; const fmt = v => Math.abs(Math.round(v)).toLocaleString();
const ll = p => `${Math.abs(p.lat).toFixed(2)}°${p.lat < 0 ? 'S' : 'N'} ${Math.abs(near(p.lng, 0)).toFixed(2)}°${near(p.lng, 0) < 0 ? 'W' : 'E'}`;
function hud(p) { const s = E?.scenario; const base = s?.H ? `地形誇張 ${s.ex < 1.05 ? '無' : '×' + s.ex.toFixed(s.ex < 10 ? 1 : 0)}・等高線 ${s.contour} m` : s ? '全球尺度：地形僅供參考' : ''; $('#rw-probe').innerHTML = `${p ? `<b>${ll(p)}</b>${p.elev != null ? `<b>${p.elev < 0 ? '低於海平面' : '海拔'}約 ${fmt(p.elev)} m</b>` : ''}` : ''}<span>${base}</span>`; }
function onHover(x, y) { const n = performance.now(); if (n - hx < 70 || E.flying) return; hx = n; const p = E.pick(x, y); if (S.sel) hud(p); if (S.sel && !S.measure) E.el.style.cursor = E.pickShape(x, y) ? 'pointer' : ''; else E.el.style.cursor = S.measure ? 'crosshair' : ''; }
function onTap(x, y) {
  if (S.measure) return measureAt(E.pick(x, y));
  if (S.sel) { const p = E.pick(x, y); hud(p); const k = E.pickShape(x, y), i = S.sel.items.findIndex(q => q.k === k); if (i >= 0) intel(i, false); }
}
function measure(on) { const b = $('#rw-h-rule'), r = $('#rw-rule'); S.measure = on && E?.scenario?.H ? { a: null } : null; if (on && !S.measure) toast('此圖跨度太大，沒有沙盤可量測'); b.setAttribute('aria-pressed', !!S.measure); r.hidden = !S.measure; if (S.measure) { E.orbit(false); r.innerHTML = '<p>在沙盤上點兩個位置，看直線距離與沿途地形</p>'; } E?.setMeasure(null); }
function measureAt(p) {
  if (!p?.on) return toast('請點在沙盤範圍內'); const M = S.measure, r = $('#rw-rule'); if (!M.a || M.b) { M.a = p; M.b = null; E.setMeasure([p]); r.innerHTML = '<p>再點第二個位置</p>'; return; }
  M.b = p; const pr = E.setMeasure([M.a, p]), D = km([M.a.lat, M.a.lng], [p.lat, p.lng]), hi = Math.max(...pr), lo = Math.min(...pr), rg = Math.max(hi - lo, 1), W = 280, H = 64, y = v => 6 + (1 - (v - lo) / rg) * (H - 12), pts = pr.map((v, i) => `${((i / (pr.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  r.innerHTML = `<div><b>${D < 10 ? D.toFixed(1) : fmt(D)} 公里</b><span>最高約 ${fmt(hi)} m・最低約 ${lo < 0 ? '−' : ''}${fmt(lo)} m</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="地形剖面圖"><polygon points="0,${H} ${pts} ${W},${H}"/>${lo < 0 && hi > 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>` : ''}<polyline points="${pts}"/></svg><p>再點一次重新量測</p>`;
}


let hw = null;
function tick(resized) { if (resized) { offset(); mk.forEach(m => (m.w = 0)); return; } const sc = E.scenario; if (sc !== hw) { hw = sc; hud(null); } drawMarks(); drawLabels(); const a = $('#cb-tabs [aria-pressed=true] i'); if (a) a.style.transform = `scaleX(${E.fxT})`; }
function debug() { window.__rw = { S, get E() { return E; }, select, maps }; }
boot().catch(e => { console.error(e); $('#rw-load-t').textContent = '載入失敗，請重新整理。' + e.message; });
