import './style.css';
import LABELS from './labels.json';
import { PARAMS, DEBUG, NO3D, IN_FRAME, IS_TOUCH, WM, REDUCED, typeColor, isHot, esc } from './config.js';
import { clamp, km, near } from './geo.js';
import { sfx } from './sfx.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#rw'), ui = $('#rw-ui');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rw26-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('rw26-' + k, JSON.stringify(v)); } catch (e) { /* 無痕模式 */ } } };
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const ICO = {
  play: I('M7 4.5v15l12-7.5z'), pause: I('M7 5v14M17 5v14'), x: I('M5 5l14 14M19 5L5 19'), list: I('M4 6h16M4 12h16M4 18h10'), home: I('M4 11l8-7 8 7v9h-5v-6H9v6H4z'),
  layers: I('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'), snd: I('M4 9h4l5-4v14l-5-4H4zM17 9c1.5 1.5 1.5 4.5 0 6'), full: I('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), tilt: I('M3 17l9-4 9 4-9 4zM12 13V4M9 7l3-3 3 3'),
  rule: I('M3 17L17 3l4 4L7 21zM8 12l2 2M12 8l2 2'), prev: I('M15 5l-7 7 7 7'), next: I('M9 5l7 7-7 7'), back: I('M20 12H5M11 5l-7 7 7 7'), scan: I('M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M4 12h16')
};

let E = null, data, maps;
const cache = new Map(); const detail = s => cache.get(s) || (cache.set(s, json(`${WM}data/${s}.json`)), cache.get(s));
const S = { mode: 'menu', cats: new Set(), theme: null, paused: null, bases: false, bmode: false, op: null, sel: null, seen: new Set(store.get('seen', [])), intel: new Set(store.get('intel', [])), tour: null, labels: true, measure: null };
const BASE_T = ['一般基地', '核武基地', '無人機基地', 'NATO 基地'], BASE_C = ['#58a6ff', '#ff4433', '#ffc21f', '#b48cff'];
const OPS = { 'United States': '美國', Turkiye: '土耳其', 'United Kingdom': '英國', Russia: '俄羅斯', India: '印度', Israel: '以色列', 'United Arab Emirates': '阿聯', Singapore: '新加坡', France: '法國', China: '中國大陸', Canada: '加拿大', Netherlands: '荷蘭', Australia: '澳洲', Italy: '義大利', 'Saudi Arabia': '沙烏地阿拉伯', Bangladesh: '孟加拉', Japan: '日本', Pakistan: '巴基斯坦', Iran: '伊朗' };
const NUKE = '../../nuclear-globe/dist/index.html';
const color = m => data.categories[m.category]?.color || '#8fa3c7', by = s => maps.find(m => m.slug === s);
const setMode = m => { S.mode = m; root.dataset.mode = m; };
const wide = () => root.clientWidth > 700;
const panelW = () => clamp(root.clientWidth * 0.36, 290, 420);
const place = l => { const b = String(l.nameLocal || l.name || '').split('・')[0]; return b.replace(/（[^）]*）/g, '').trim() || b; };


async function boot() {
  data = await json('./data.json'); maps = data.maps; Object.keys(data.categories).forEach(c => S.cats.add(c));
  build();
  if (!NO3D) try {
    const { createEngine } = await import('./engine.js');
    $('#rw-load-t').textContent = '載入地球地形'; E = await createEngine($('#rw-stage'), p => ($('#rw-load-i').style.width = 20 + p * 80 + '%'));
    E.setSunDate('2026-12-25'); E.setPillars(maps.map(m => ({ id: m.slug, lat: m.anchor[0], lng: m.anchor[1], color: color(m), weight: m.counts.loc })));
    E.on('user', () => { if (S.tour?.auto) tourPause(); }); E.on('tap', onTap); E.on('hover', onHover); E.on('frame', tick); E.on('gesture', hint);
  } catch (e) { console.warn('3D 無法啟動，改用清單', e); E = null; }
  $('#rw-load').classList.add('is-done'); setTimeout(() => $('#rw-load').remove(), 900);
  beacons(); sync();
  const h = by(decodeURIComponent(location.hash.slice(1)));
  if (!E) { setMode('explore'); archive(true); } else if (h) { setMode('explore'); select(h); } else if (PARAMS.get('mode') === 'tour') tour(); else if (PARAMS.get('mode') === 'bases') basesMode(); else if (PARAMS.get('mode') === 'nuclear') { menu(); nuke(); } else if (PARAMS.get('menu') === '0') explore(); else menu();
  if (DEBUG) debug();
}

/* ---------- 版面 ---------- */
function build() {
  ui.innerHTML = `
  <header class="rw-top"><button class="rw-logo" id="rw-logo" aria-label="回主選單"><b>2026 REWIND</b><span>${esc(data.subtitle)}</span></button>
    <span class="rw-by">張威翔</span>
    <nav class="rw-tools" aria-label="工具">
      <button id="rw-t-list" title="地圖檔案">${ICO.list}<span>檔案</span></button><button id="rw-t-layers" title="圖層與篩選" aria-expanded="false">${ICO.layers}<span>圖層</span></button><button id="rw-t-full" title="全螢幕">${ICO.full}<span>全螢幕</span></button></nav></header>
  <section class="rw-pop" id="rw-layers" hidden><h3>主題</h3><div class="rw-cats">${Object.entries(data.categories).map(([k, c]) => `<button data-c="${k}" aria-pressed="true" style="--c:${c.color}"><i></i>${esc(c.label)}<em>${maps.filter(m => m.category === k).length}</em></button>`).join('')}</div>
    <h3>圖層</h3><div class="rw-sw"><button id="rw-l-label" aria-pressed="true">國名</button><button id="rw-l-bases" aria-pressed="false">軍事基地</button><button id="rw-l-snd" aria-pressed="false">操作音效</button></div>
    <h3>畫質</h3><div class="rw-sw" id="rw-q">${[['high', '高'], ['mid', '中'], ['low', '省電']].map(q => `<button data-q="${q[0]}">${q[1]}</button>`).join('')}</div>
    <p class="rw-fine">光柱高度＝該地圖的標記數。雲層為裝飾，不是即時氣象。</p>
    <p class="rw-fine rw-hm">鍵盤：WASD 移動、Q／E 旋轉、R／F 傾斜、+／− 縮放</p>
    <p class="rw-fine">製作：張威翔｜高程：Terrain Tiles（Mapzen、AWS Open Data）｜國界、河流：Natural Earth｜地球影像：Solar System Scope（CC BY 4.0）</p></section>
  <section class="rw-menu" id="rw-menu"><p class="rw-menu__k">戰爭即工業力・交錯地帶</p><h1>2026 <br>REWIND</h1><h2>${esc(data.subtitle)}</h2><p class="rw-menu__s">從公元 100 年的絲路，到今年通車的鐵路。<br>${maps.length} 張地圖，看路線怎麼穿過地形。</p>
    <div class="rw-menu__b"><button id="rw-m-tour"><b>主題導覽</b><span>${data.tour.length} 張地圖分四章，自動飛行</span></button><button id="rw-m-exp"><b>自由探索</b><span>依主題瀏覽全部地圖</span></button><button id="rw-m-bases"><b>全球軍事基地</b><span>1,232 座，看誰在哪裡駐軍</span></button><button id="rw-m-nuke"><b>全球核試爆</b><span>1945 至 2017 年，逐次重播</span></button></div></section>
  <nav class="rw-themes" id="rw-themes" aria-label="主題">${Object.entries(data.categories).map(([k, c]) => { const ms = maps.filter(m => m.category === k); return `<div style="--c:${c.color}"><button data-k="${k}" aria-expanded="false"><i></i><b>${esc(c.label)}</b><em>${ms.length}</em></button><div hidden>${items(ms)}</div></div>`; }).join('')}</nav>
  <div class="rw-strip" id="rw-strip" hidden></div>
  <section class="rw-bases" id="rw-bases" aria-label="全球軍事基地" hidden></section>
  <aside class="rw-dos" id="rw-dos" aria-label="地圖說明"></aside>
  <div class="rw-hud" id="rw-hud"><div id="rw-probe"></div><div class="rw-hud__b"><button id="rw-h-tilt" title="切換俯視／斜視">${ICO.tilt}<span>視角</span></button><button id="rw-h-rule" title="量測距離與地形剖面" aria-pressed="false">${ICO.rule}<span>剖面</span></button></div></div>
  <div class="rw-rule" id="rw-rule" hidden></div>
  <div class="rw-tour" id="rw-tour" hidden></div>
  <div class="rw-resume" id="rw-resume" hidden></div>
  <section class="rw-arch" id="rw-arch" hidden></section>
  <div class="rw-tip" id="rw-tip" hidden></div><div class="rw-hint" id="rw-hint">用兩指移動地球，或開全螢幕單指操作</div><div class="rw-toast" id="rw-toast"></div>
  <div class="rw-ov" id="rw-ov" hidden><div><button class="rw-home" data-home hidden>${ICO.back}回主選單</button><span></span><button data-close aria-label="關閉">${ICO.x}關閉</button></div><iframe title="原始地圖" allowfullscreen></iframe></div>`;
  const on = (id, f) => ($(id).onclick = f);
  on('#rw-logo', menu); on('#rw-m-tour', () => tour()); on('#rw-m-exp', explore); on('#rw-m-bases', basesMode); on('#rw-m-nuke', nuke);
  on('#rw-t-list', () => archive()); on('#rw-t-full', fullscreen); on('#rw-t-layers', () => layers());
  $('.rw-cats').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.c; S.cats.has(k) ? S.cats.delete(k) : S.cats.add(k); S.theme = null; sync(); };
  on('#rw-l-label', e => { S.labels = !S.labels; e.currentTarget.setAttribute('aria-pressed', S.labels); });
  on('#rw-l-bases', async () => { S.op = null; await setBases(!S.bases); if (S.bases) toast('點基地看名稱與營運國'); });
  on('#rw-l-snd', e => { sfx.set(!sfx.enabled); e.currentTarget.setAttribute('aria-pressed', sfx.enabled); sfx.play('select'); });
  $('#rw-q').onclick = e => { const q = e.target.dataset.q; if (q && E) { E.setTier(q); layers(true); } };
  on('#rw-h-tilt', () => { if (!E) return; const f = S.sel ? E.frameOf(S.sel.m) : null, flat = E.cam.pitch > 12; E.flyTo({ pitch: flat ? 0 : f ? 50 : 45, dist: flat ? E.cam.dist : Math.min(E.cam.dist, f ? 9 : 0.9), head: flat ? 0 : E.cam.head, r: E.cam.r }, 900); });
  on('#rw-h-rule', () => measure(!S.measure));
  $('#rw-ov [data-close]').onclick = closeOv; $('#rw-ov [data-home]').onclick = () => { closeOv(); menu(); };
  const go = e => { const s = e.target.closest('[data-s]'), k = e.target.closest('[data-k]'); if (s) select(by(s.dataset.s)); else if (k) pickTheme(k.dataset.k); };
  $('#rw-themes').onclick = go; $('#rw-strip').onclick = go;
  document.addEventListener('keydown', e => {
    if (/input|textarea/i.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.key === 'Escape') { if (!$('#rw-ov').hidden) closeOv(); else if (!$('#rw-arch').hidden) archive(false, true); else if (S.measure) measure(false); else if (S.tour) tourEnd(); else if (S.sel) back(); else if (S.mode === 'bases') menu(); }
    if (S.sel && e.key === '.') stepIntel(1); if (S.sel && e.key === ',') stepIntel(-1);
  });
}
const items = ms => ms.map(m => `<button data-s="${esc(m.slug)}">${esc(m.shortTitle)}</button>`).join('');
const visited = () => $$('#rw-themes [data-s],#rw-strip [data-s]').forEach(b => b.classList.toggle('seen', S.seen.has(b.dataset.s)));
/* 選主題：只亮該主題的光柱；再點一次恢復全部 */
function pickTheme(k) { S.theme = S.theme === k ? null : k; S.cats = new Set(S.theme ? [S.theme] : Object.keys(data.categories)); sfx.play('tick'); sync(); }
const shown = m => S.cats.has(m.category);
function sync() {
  $$('#rw-themes [data-k]').forEach(b => { const on = b.dataset.k === S.theme; b.setAttribute('aria-expanded', on); b.nextElementSibling.hidden = !on; }); $$('.rw-cats button').forEach(b => b.setAttribute('aria-pressed', S.cats.has(b.dataset.c)));
  const st = $('#rw-strip'); st.hidden = !S.theme; if (S.theme) { st.style.setProperty('--c', data.categories[S.theme].color); st.innerHTML = items(maps.filter(shown)); st.scrollLeft = 0; }
  E?.pillarsState(id => shown(by(id))); visited();
}
function layers(keep) { const p = $('#rw-layers'); if (!keep) p.hidden = !p.hidden; $('#rw-t-layers').setAttribute('aria-expanded', !p.hidden); if (E) $$('#rw-q button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === E.tier)); }
let toastT; function toast(t) { const e = $('#rw-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3400); }
let hintT; function hint() { const e = $('#rw-hint'); e.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => e.classList.remove('on'), 1400); }
if (PARAMS.get('full') === '1') $('#rw').classList.add('is-full');
async function fullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  try { await root.requestFullscreen(); } catch (e) { if (IN_FRAME) window.open(location.href, '_blank', 'noopener'); }
}
document.addEventListener('fullscreenchange', () => { if (E && IN_FRAME && IS_TOUCH) E.setFreeTouch(!!document.fullscreenElement); });

/* ---------- 模式 ---------- */
function reset() { leaveBases(); resumeBar(null); tourEnd(true); measure(false); $('#rw-layers').hidden = true; $('#rw-arch').hidden = true; $('#rw-sum')?.remove(); if (S.sel) { S.sel = null; E?.clearScenario(); marks(); dossier(); } E?.setArcs(null); history.replaceState(null, '', location.pathname + location.search); offset(); }
function menu() { reset(); setMode('menu'); S.theme = null; S.cats = new Set(Object.keys(data.categories)); sync(); if (!E) return archive(true); offset(); E.home({ dist: wide() ? 3.0 : 4.1, lat: 24 }).then(ok => ok && S.mode === 'menu' && E.spin(true)); }
function explore() { reset(); setMode('explore'); if (!E) return archive(true); offset(); E.home().then(ok => ok && !S.sel && S.mode === 'explore' && E.spin(true)); if (!store.get('told', 0)) { store.set('told', 1); toast(IS_TOUCH ? '點光柱上的圓點，開啟該地區的沙盤' : '點圓點開啟沙盤；拖曳移動、滾輪縮放、右鍵旋轉'); } }
/* 軍事基地：可當圖層疊在任何地圖上，也可從主選單單獨看 */
let baseRows = null;
async function setBases(on) {
  if (!E) return false; if (on && !baseRows) try { baseRows = await json('./bases.json'); } catch (e) { toast('基地資料載入失敗，請再試一次'); on = false; }
  S.bases = on; E.setBases(on ? baseRows.filter(b => !S.op || (S.op === '*' ? !TOP.includes(b[3]) : b[3] === S.op)) : null, BASE_C); $('#rw-l-bases').setAttribute('aria-pressed', on); $('#rw-tip').hidden = true; return on;
}
const TOP = ['United States', 'Turkiye', 'United Kingdom', 'Russia', 'India'];
async function basesMode() {
  if (!E) return openOv(`${WM}military-bases-world.html`, '全球軍事基地'); reset(); setMode('bases'); S.op = null; S.cats = new Set(); sync(); offset(); E.home({ lat: 28 }).then(ok => ok && S.mode === 'bases' && E.spin(true));
  if (!await setBases(true) || S.mode !== 'bases') return; S.bmode = true; const n = o => baseRows.filter(b => (o === '*' ? !TOP.includes(b[3]) : b[3] === o)).length, all = baseRows.length, row = (k, t, v) => `<button data-o="${k}" aria-pressed="${k === ''}"><span>${t}</span><i style="width:${(v / all) * 100}%"></i><em>${v.toLocaleString()}</em></button>`, el = $('#rw-bases');
  el.innerHTML = `<button class="rw-home" data-home>${ICO.back}回主選單</button><h2>全球軍事基地</h2><div class="rw-bases__o">${row('', '全部', all)}${TOP.map(o => row(o, OPS[o], n(o))).join('')}${row('*', `其他 ${new Set(baseRows.map(b => b[3])).size - TOP.length} 國`, n('*'))}</div><div class="rw-bases__k">${BASE_T.map((t, i) => `<span><i style="background:${BASE_C[i]}"></i>${t}</span>`).join('')}</div><p class="rw-fine">依營運國計算，點基地看名稱。較高的光柱是核武、無人機與 NATO 基地。資料：World BEYOND War，張威翔整理。</p><button class="rw-bases__l">開啟可搜尋的完整地圖</button>`; el.hidden = false;
  el.onclick = e => { const b = e.target.closest('[data-o]'); if (e.target.closest('[data-home]')) return menu(); if (e.target.closest('.rw-bases__l')) return openOv(`${WM}military-bases-world.html`, '全球軍事基地'); if (!b) return; S.op = b.dataset.o || null; $$('[data-o]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); sfx.play('tick'); setBases(true); };
}
function leaveBases() { if (S.mode === 'bases' || S.bmode) { S.bmode = false; S.op = null; $('#rw-bases').hidden = true; setBases(false); S.cats = new Set(Object.keys(data.categories)); S.theme = null; sync(); } }
function nuke() { openOv(NUKE, '全球核試爆 1945–2017', true); }
function back() { if (S.tour) return tourEnd(); S.sel = null; E?.clearScenario(); E?.setArcs(null); marks(); dossier(); measure(false); history.replaceState(null, '', location.pathname + location.search); offset(); E?.home(); }
function offset() {   // 畫面中心避開面板
  if (!E) return; const w = root.clientWidth, h = root.clientHeight;
  if (S.mode === 'menu') return wide() ? E.setOffset(-w * 0.2, 0) : E.setOffset(0, h * 0.24);
  if (S.tour) return E.setOffset(0, h * (wide() ? 0.09 : 0.14));
  if (S.sel) return wide() ? E.setOffset(panelW() / 2, 0) : E.setOffset(0, h * ($('#rw-dos').classList.contains('is-min') ? 0.06 : 0.22));
  if (S.mode === 'bases') return wide() ? E.setOffset(-110, 0) : E.setOffset(0, h * 0.17);
  E.setOffset(S.mode === 'explore' && wide() ? -90 : 0, S.mode === 'explore' ? 20 : 0);
}

/* ---------- 光點 ---------- */
const bc = new Map(), cl = [];
function beacons() { const L = $('#rw-beacons'); for (const m of maps) { const b = document.createElement('button'); b.className = 'rw-bc'; b.style.setProperty('--c', color(m)); b.innerHTML = `<i></i><span>${esc(m.shortTitle)}</span>`; b.setAttribute('aria-label', m.shortTitle); b.onclick = () => select(m); L.append(b); bc.set(m.slug, b); } }
function drawBeacons() {
  const show = (S.mode === 'explore' || S.mode === 'menu') && !S.sel, its = []; $('#rw-beacons').hidden = !show; if (!show) return;
  for (const m of maps) { const b = bc.get(m.slug); if (!shown(m)) { b.hidden = true; continue; } const p = E.project(m.anchor[0], m.anchor[1], 1.012); if (!p.vis) { b.hidden = true; continue; } b.classList.toggle('is-seen', S.seen.has(m.slug)); its.push({ m, b, p }); }
  const used = new Set(), R = IS_TOUCH ? 30 : 22; let k = 0;
  for (const a of its) { if (used.has(a)) continue; const g = its.filter(o => !used.has(o) && Math.hypot(o.p.x - a.p.x, o.p.y - a.p.y) < R); g.forEach(o => used.add(o)); if (g.length === 1) { a.b.hidden = false; a.b.style.transform = `translate(${a.p.x}px,${a.p.y}px)`; a.b.classList.toggle('is-l', a.p.x > E.size.w - 230); continue; }
    g.forEach(o => (o.b.hidden = true)); let c = cl[k]; if (!c) { c = document.createElement('button'); c.className = 'rw-cl'; c.onclick = () => cluster(c.g); $('#rw-beacons').append(c); cl.push(c); } k++; c.g = g.map(o => o.m); c.hidden = false; c.textContent = g.length; c.setAttribute('aria-label', `${g.length} 張地圖`); c.style.transform = `translate(${a.p.x}px,${a.p.y}px)`; }
  for (; k < cl.length; k++) cl[k].hidden = true;
}
function cluster(ms) {
  const la = ms.reduce((a, m) => a + m.anchor[0], 0) / ms.length, lo = ms.reduce((a, m) => a + near(m.anchor[1], ms[0].anchor[1]), 0) / ms.length, spread = Math.max(...ms.map(m => km(m.anchor, [la, lo])));
  if (spread < 160 || E.cam.dist < 0.45) return archive(false, false, ms); E.flyTo({ lat: la, lng: lo, dist: clamp(spread / 6371 * 4.2, 0.3, E.cam.dist * 0.55), pitch: 28 });
}

/* ---------- 國名 ---------- */
const lb = []; let mkPut = [];
function drawLabels() {
  const L = $('#rw-labels'), show = S.labels && S.mode !== 'menu' && !(S.sel && !E.scenario?.H && E.cam.dist > 1.6); L.hidden = !show; if (!show) return;
  if (!lb.length) LABELS.forEach(r => { const s = document.createElement('span'); s.textContent = r[0]; L.append(s); lb.push({ s, r, w: r[0].length * 11 + 8 }); });
  const d = E.cam.dist, max = d > 2.4 ? 2 : d > 1.4 ? 3 : d > 0.8 ? 4 : 6, sc = E.scenario?.H ? E.scenario : null, put = [...mkPut];
  for (const o of lb) { const [, la, lo, rk] = o.r; let ok = rk <= max, p;
    if (sc) { const b = sc.b, x = near(lo, sc.cx); ok = la > b[0] && la < b[2] && x > b[1] && x < b[3]; } if (ok) { p = E.project(la, lo, sc ? 1 + sc.lift * sc.rise + 0.004 * sc.S : 1.006); ok = p.vis; }
    if (ok) { const r = [p.x - o.w / 2, p.y - 8, p.x + o.w / 2, p.y + 8]; ok = !put.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (ok) { put.push(r); o.s.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; } } if (o.on !== ok) { o.on = ok; o.s.hidden = !ok; } }
}

/* ---------- 選取 ---------- */
let selN = 0;
async function select(m, variant, opt = {}) {
  const my = ++selN; leaveBases(); if (S.tour && !opt.tour) { resumeBar(S.tour); tourEnd(true); } measure(false); $('#rw-arch').hidden = true; $('#rw-layers').hidden = true; $('#rw-tip').hidden = true;
  const slug = variant || m.slug; let d; try { d = await detail(slug); } catch (e) { return toast('地圖資料載入失敗，請再點一次'); } if (my !== selN) return;
  const same = S.sel?.m === m; setMode(opt.tour ? 'tour' : 'explore'); S.sel = { m, slug, d, items: intelOf(m, d), i: -1 }; S.seen.add(m.slug); store.set('seen', [...S.seen]); history.replaceState(null, '', '#' + m.slug); sfx.play('select');
  marks(); dossier(); visited(); offset(); if (!E) { $('#rw-arch').hidden = true; return; }
  const f = E.frameOf(m); const load = E.showScenario(m, d, slug, same); if (!same) { const ok = await E.flyTo(f); if (ok && my === selN && m.table) E.orbit(true); } await load;
}
/* 情報點＝標記＋有說明的範圍與路線 */
function intelOf(m, d) {
  const o = (d.locations || []).map((l, i) => ({ k: 'm' + i, t: l.nameLocal || l.name, tag: l.tag, desc: l.desc, src: l.source, co: l.coords, c: typeColor(l.type), at: l.latlng, hot: isHot(l.type), kind: '標記' }));
  const mid = p => { const x = p.map(q => near(q[1], p[0][1])); return [(Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, (Math.min(...x) + Math.max(...x)) / 2]; };
  (d.polygons || []).forEach((p, i) => p.popup?.title && o.push({ k: 'p' + i, t: p.popup.title, tag: p.popup.tag, desc: p.popup.desc, src: p.popup.source, c: p.fillColor, at: mid(p.points), kind: '範圍' }));
  (d.lines || []).forEach((p, i) => p.popup?.title && o.push({ k: 'l' + i, t: p.popup.title, tag: p.popup.tag, desc: p.popup.desc, src: p.popup.source, c: p.color, at: p.points.length > 2 ? p.points[p.points.length >> 1] : mid(p.points), kind: '路線' }));
  return o.map(x => ({ ...x, id: m.slug + ':' + x.k }));
}
function dossier() {
  const el = $('#rw-dos'); if (!S.sel) { el.classList.remove('is-open', 'is-min'); root.classList.remove('has-sel'); return; } if (S.mode === 'tour') { el.classList.remove('is-open'); root.classList.add('has-sel'); return; }
  root.classList.add('has-sel'); const { m, d, slug, items } = S.sel, ch = m.series ? maps.filter(x => x.series === m.series).sort((a, b) => a.date.localeCompare(b.date)) : [], ci = ch.indexOf(m), rel = (m.related || []).map(by).filter(Boolean), ps = d.infoPanel?.paragraphs || [];
  el.innerHTML = `<div class="rw-dos__h"><button class="rw-grab" aria-label="收合或展開說明"></button><div class="rw-meta"><span style="--c:${color(m)}">${esc(data.categories[m.category].label)}</span><button class="rw-x" aria-label="回到地球">${ICO.x}</button></div><h2>${esc(d.meta?.title || m.title)}</h2></div>
  <div class="rw-dos__b"><div id="rw-int"></div>
   ${ch.length > 1 ? `<div class="rw-chain" style="--c:${color(m)}"><h3>${esc(data.series[m.series])}</h3><ol>${ch.map((x, i) => `<li class="${i === ci ? 'on' : ''} ${S.seen.has(x.slug) ? 'seen' : ''}"><button data-s="${esc(x.slug)}" ${i === ci ? 'aria-current="true"' : ''}>${esc(x.shortTitle)}</button></li>`).join('')}</ol></div>` : ''}
   ${m.variants?.length ? `<div class="rw-sw rw-var">${m.variants.map(v => `<button data-v="${esc(v.slug)}" aria-pressed="${v.slug === slug}">${esc(v.label)}</button>`).join('')}</div>` : ''}
   <div class="rw-txt">${ps.map(p => `<p class="${/^⚠/.test(p) ? 'warn' : ''}">${esc(p)}</p>`).join('')}</div>
   <div class="rw-list"><h3>情報點 <em>${items.length}</em><button id="rw-scan">${ICO.scan}逐點看</button></h3>${items.map((x, i) => `<button data-i="${i}" class="${S.intel.has(x.id) ? 'seen' : ''}" style="--c:${esc(x.c)}"><i class="${x.kind === '範圍' ? 'sq' : x.kind === '路線' ? 'ln' : ''}"></i><span>${esc(x.t)}</span></button>`).join('')}</div>
   ${rel.length ? `<div class="rw-chain rw-rel"><h3>相關地圖</h3><ol>${rel.map(x => `<li><button data-s="${esc(x.slug)}">${esc(x.shortTitle)}</button></li>`).join('')}</ol></div>` : ''}
   <p class="rw-fine">沙盤地形為實際高程並依比例誇張；標記、範圍與路線為示意，精確說明與來源請看原始地圖。${m.category === 'history' ? '' : `內容為 ${m.date.replace(/-/g, '.')} 製圖時的情況。`}</p>
   <p class="rw-fine">來源：${esc((d.meta?.sources || []).join('、'))}</p></div>
  <button class="rw-go">開啟原始地圖</button>`;
  el.classList.remove('is-min'); el.classList.add('is-open');
  $('.rw-x', el).onclick = back; $('.rw-grab', el).onclick = () => { el.classList.toggle('is-min'); offset(); if (E && S.sel) E.flyTo(E.frameOf(S.sel.m), 700); }; $('.rw-go', el).onclick = () => openOv(`${WM}siterep.html?d=${encodeURIComponent(S.sel.slug)}`, d.meta?.title || m.title); $('#rw-scan').onclick = () => stepIntel(1);
  el.onclick = e => { const s = e.target.closest('[data-s]'), v = e.target.closest('[data-v]'), i = e.target.closest('[data-i]'); if (s && by(s.dataset.s) !== m) select(by(s.dataset.s)); else if (v) select(m, v.dataset.v); else if (i) intel(+i.dataset.i); };
}
function stepIntel(n) { const L = S.sel.items.length; if (L) intel((S.sel.i + n + L) % L); }
function intel(i, fly = true) {
  const s = S.sel, x = s.items[i]; if (!x) return; s.i = i; S.intel.add(x.id); store.set('intel', [...S.intel]); sfx.play('tick');
  E?.highlight(x.kind === '標記' ? null : x.k); $$('.rw-mk').forEach((b, j) => b.classList.toggle('is-on', x.kind === '標記' && 'm' + j === x.k)); $$('.rw-list [data-i]').forEach((b, j) => { b.classList.toggle('on', j === i); if (j === i) b.classList.add('seen'); });
  const box = $('#rw-int'); if (box) { box.innerHTML = `<article class="rw-int" style="--c:${esc(x.c)}"><header><em>${x.kind} ${i + 1}/${s.items.length}</em><button data-n="-1" aria-label="上一個情報點">${ICO.prev}</button><button data-n="1" aria-label="下一個情報點">${ICO.next}</button><button data-n="0" aria-label="收起">${ICO.x}</button></header><h3>${esc(x.t)}</h3>${x.tag ? `<p class="tag">${esc(x.tag)}</p>` : ''}<p>${esc(x.desc)}</p><small>${[x.co, x.src].filter(Boolean).map(esc).join('｜')}</small></article>`; box.onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; e.stopPropagation(); +b.dataset.n ? stepIntel(+b.dataset.n) : (box.innerHTML = '', E?.highlight(null), $$('.rw-mk').forEach(q => q.classList.remove('is-on')), (s.i = -1)); }; $('.rw-dos__b').scrollTop = 0; const D = $('#rw-dos'); if (D.classList.contains('is-min')) { D.classList.remove('is-min'); offset(); } }
  if (fly && E) E.flyToPoint(x.at[0], x.at[1], x.kind === '標記' ? 0.5 : 0.75);
}

/* ---------- 沙盤標記 ---------- */
let mk = []; const RK = { confirmed: 0, dam: 0, capital: 1, city: 2, possible: 3 };
function marks() { const L = $('#rw-marks'); L.innerHTML = ''; mk = []; if (!S.sel) return; S.sel.d.locations?.forEach((l, i) => { const b = document.createElement('button'); b.className = 'rw-mk' + (isHot(l.type) ? ' is-hot' : ''); b.style.setProperty('--c', typeColor(l.type)); b.innerHTML = `<i></i><span>${esc(place(l))}</span>`; b.onclick = () => (S.tour ? tourStop(() => intel(i)) : intel(i)); L.append(b); mk.push({ b, l, i, w: 0 }); }); }
function drawMarks() {
  const s = E.scenario, show = s?.ready && S.sel?.d === s.d; $('#rw-marks').hidden = !show; mkPut = []; if (!show) return; const put = mkPut, r = [...mk].sort((a, b) => (b.b.classList.contains('is-on') - a.b.classList.contains('is-on')) || (RK[a.l.type] ?? 4) - (RK[b.l.type] ?? 4));
  for (const m of r) { const p = E.projectHead(s.heads[m.i]); m.b.hidden = !p.vis; if (!p.vis) continue; m.w ||= m.b.lastChild.offsetWidth + 14; const left = p.x + m.w > E.size.w - 8 - (wide() && !S.tour ? panelW() : 0); m.b.classList.toggle('is-l', left); m.b.style.transform = `translate(${p.x}px,${p.y}px)`; const q = left ? [p.x - m.w, p.y - 10, p.x + 7, p.y + 10] : [p.x - 7, p.y - 10, p.x + m.w, p.y + 10], hit = put.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]); m.b.classList.toggle('no-t', hit); if (!hit) put.push(q); }
}

/* ---------- 指標、點擊、剖面 ---------- */
let hx = 0; const fmt = v => Math.abs(Math.round(v)).toLocaleString();
const ll = p => `${Math.abs(p.lat).toFixed(2)}°${p.lat < 0 ? 'S' : 'N'} ${Math.abs(near(p.lng, 0)).toFixed(2)}°${near(p.lng, 0) < 0 ? 'W' : 'E'}`;
function hud(p) { const s = E?.scenario; const base = s?.H ? `地形誇張 ${s.ex < 1.05 ? '無' : '×' + s.ex.toFixed(s.ex < 10 ? 1 : 0)}・等高線 ${s.contour} m` : s ? '全球尺度：地形僅供參考' : ''; $('#rw-probe').innerHTML = `${p ? `<b>${ll(p)}</b>${p.elev != null ? `<b>${p.elev < 0 ? '低於海平面' : '海拔'}約 ${fmt(p.elev)} m</b>` : ''}` : ''}<span>${base}</span>`; }
function onHover(x, y) { const n = performance.now(); if (n - hx < 70 || E.flying) return; hx = n; const p = E.pick(x, y); if (S.sel) hud(p); if (S.sel && !S.measure) E.el.style.cursor = E.pickShape(x, y) ? 'pointer' : ''; else E.el.style.cursor = S.measure ? 'crosshair' : ''; }
function onTap(x, y) {
  if (S.measure) return measureAt(E.pick(x, y));
  if (S.bases && !(S.sel && E.scenario?.H)) { const b = E.pickBase(x, y), t = $('#rw-tip'); t.hidden = !b; if (b) { t.innerHTML = `<b>${esc(b[5])}</b><span>所在：${esc(b[4])}</span><span>營運國：${esc(OPS[b[3]] || b[3])}</span><em style="color:${BASE_C[b[2]]}">${BASE_T[b[2]]}</em>`; t.style.transform = `translate(${clamp(x + 12, 8, E.size.w - 230)}px,${clamp(y - 10, 60, E.size.h - 110)}px)`; return; } }
  if (S.sel) { const p = E.pick(x, y); hud(p); const k = E.pickShape(x, y), i = S.sel.items.findIndex(q => q.k === k); if (i >= 0) S.tour ? tourStop(() => intel(i, false)) : intel(i, false); }
}
function measure(on) { const b = $('#rw-h-rule'), r = $('#rw-rule'); S.measure = on && E?.scenario?.H ? { a: null } : null; if (on && !S.measure) toast('此圖跨度太大，沒有沙盤可量測'); b.setAttribute('aria-pressed', !!S.measure); r.hidden = !S.measure; if (S.measure) { E.orbit(false); r.innerHTML = '<p>在沙盤上點兩個位置，看直線距離與沿途地形</p>'; } E?.setMeasure(null); }
function measureAt(p) {
  if (!p?.on) return toast('請點在沙盤範圍內'); const M = S.measure, r = $('#rw-rule'); if (!M.a || M.b) { M.a = p; M.b = null; E.setMeasure([p]); r.innerHTML = '<p>再點第二個位置</p>'; return; }
  M.b = p; const pr = E.setMeasure([M.a, p]), D = km([M.a.lat, M.a.lng], [p.lat, p.lng]), hi = Math.max(...pr), lo = Math.min(...pr), rg = Math.max(hi - lo, 1), W = 280, H = 64, y = v => 6 + (1 - (v - lo) / rg) * (H - 12), pts = pr.map((v, i) => `${((i / (pr.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  r.innerHTML = `<div><b>${D < 10 ? D.toFixed(1) : fmt(D)} 公里</b><span>最高約 ${fmt(hi)} m・最低約 ${lo < 0 ? '−' : ''}${fmt(lo)} m</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="地形剖面圖"><polygon points="0,${H} ${pts} ${W},${H}"/>${lo < 0 && hi > 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>` : ''}<polyline points="${pts}"/></svg><p>再點一次重新量測</p>`;
}

/* ---------- 主題導覽 ---------- */
function tour() { reset(); if (!E) return archive(true); const L = data.tour.map(by); S.tour = { L, i: -1, auto: true, t: 0 }; setMode('tour'); $('#rw-tour').hidden = false; tourGo(1); }
const LEN = 13;
function tourGo(n) {
  const t = S.tour; t.i += n; t.t = 0; if (t.i >= t.L.length) { tourEnd(true); setMode('explore'); S.sel = null; E.clearScenario(); marks(); dossier(); E.setArcs(null); offset(); E.home(); return summary(); } t.i = Math.max(0, t.i); const m = t.L[t.i], b = $('#rw-tour'), cat = data.categories[m.category], ch = [...new Set(t.L.map(x => x.category))], own = t.L.filter(x => x.category === m.category);
  b.innerHTML = `<div class="rw-tour__p">${t.L.map((x, i) => `<button data-j="${i}" aria-label="第 ${i + 1} 張：${esc(x.shortTitle)}" class="${i < t.i ? 'done' : ''} ${i && x.category !== t.L[i - 1].category ? 'gap' : ''}"><i></i></button>`).join('')}</div><div class="rw-tour__t" style="--c:${color(m)}"><div class="rw-tour__k"><b>第${'一二三四五'[ch.indexOf(m.category)]}章</b><span>${esc(cat.label)}</span><em>${own.indexOf(m) + 1}/${own.length}</em></div><div>${own[0] === m ? `<p class="lead">${esc(cat.lead)}</p>` : ''}<h2>${esc(m.shortTitle)}</h2><p>${esc(m.summary)}</p></div></div>
  <div class="rw-tour__c"><button data-a="prev" aria-label="上一張" ${t.i ? '' : 'disabled'}>${ICO.prev}</button><button data-a="pp"></button><button data-a="next" aria-label="下一張">${ICO.next}</button><button data-a="more" class="w">停下細看</button><button data-a="end" class="w q">結束</button></div>`;
  ppIcon(); b.onclick = e => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.j) return tourGo(+x.dataset.j - t.i); ({ prev: () => tourGo(-1), next: () => tourGo(1), pp: () => { t.auto = !t.auto; ppIcon(); if (t.auto) E.orbit(!!S.sel?.m.table); }, more: () => tourStop(), end: () => tourEnd() })[x.dataset.a]?.(); };
  select(m, null, { tour: true });
}
const ppIcon = () => { const b = $('#rw-tour [data-a=pp]'); if (b) { b.innerHTML = S.tour.auto ? ICO.pause : ICO.play; b.setAttribute('aria-label', S.tour.auto ? '暫停自動播放' : '繼續自動播放'); } };
function tourPause() { S.tour.auto = false; ppIcon(); }
/* 停下細看後保留進度，按「繼續導覽」從下一張接著走 */
function resumeBar(t) {
  S.paused = t ? { L: t.L, i: t.i } : null; const el = $('#rw-resume'); el.hidden = !t; if (!t) return; const n = t.L[t.i + 1];
  el.innerHTML = `<button data-go><b>${n ? '繼續導覽' : '完成導覽'}</b>${n ? `<span>下一張：${esc(n.shortTitle)}</span>` : ''}${ICO.next}</button><button data-x aria-label="結束導覽">${ICO.x}</button>`;
  $('[data-go]', el).onclick = () => { const p = S.paused; leaveBases(); resumeBar(null); measure(false); $('#rw-arch').hidden = true; $('#rw-layers').hidden = true; S.tour = { L: p.L, i: p.i, auto: true, t: 0 }; setMode('tour'); $('#rw-tour').hidden = false; tourGo(1); };
  $('[data-x]', el).onclick = () => resumeBar(null);
}
function tourStop(then) { resumeBar(S.tour); S.tour = null; $('#rw-tour').hidden = true; setMode('explore'); dossier(); offset(); if (then) then(); else E.flyTo(E.frameOf(S.sel.m), 800); }
function tourEnd(silent) { if (!S.tour) return; S.tour = null; $('#rw-tour').hidden = true; if (!silent) menu(); }

/* ---------- 檔案（清單、搜尋、無 3D 備援） ---------- */
function archive(force, close, only) {
  const a = $('#rw-arch'); if (close || (!force && !only && !a.hidden)) { if (!E) return; a.hidden = true; return; } a.hidden = false; const src = only || maps, K = Object.keys(data.categories);
  a.innerHTML = `<header><h2>${only ? `這一帶有 ${only.length} 張地圖` : '地圖檔案'}</h2>${only ? '' : '<input type="search" placeholder="搜尋地名、路線、礦產" aria-label="搜尋地圖">'}${E ? `<button class="rw-x" aria-label="關閉">${ICO.x}</button>` : ''}</header><div></div>`;
  const list = q => { const g = {}; src.filter(m => !q || (m.title + m.summary + m.date).toLowerCase().includes(q)).sort((x, y) => K.indexOf(x.category) - K.indexOf(y.category)).forEach(m => (g[m.category] ||= []).push(m)); $('div', a).innerHTML = Object.entries(g).map(([k, ms]) => `<h3 style="color:${data.categories[k].color}">${esc(data.categories[k].label)}</h3>${ms.map(m => `<button data-s="${esc(m.slug)}" class="${S.seen.has(m.slug) ? 'seen' : ''}" style="--c:${color(m)}"><span>${esc(m.shortTitle)}</span></button>`).join('')}`).join('') || '<p class="rw-fine">沒有符合的地圖，換個關鍵字試試。</p>'; };
  list(''); const i = $('input', a); if (i) i.oninput = () => list(i.value.trim().toLowerCase()); if (E) $('.rw-x', a).onclick = () => (a.hidden = true); a.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const m = by(b.dataset.s); E ? select(m) : openOv(`${WM}siterep.html?d=${encodeURIComponent(m.slug)}`, m.title); };
}
function openOv(u, t, home) { const o = $('#rw-ov'), h = $('[data-home]', o), x = $('[data-close]', o); h.hidden = !home; x.hidden = !!home; $('span', o).textContent = t; $('iframe', o).src = u; o.hidden = false; E?.pause(true); (home ? h : x).focus(); } function closeOv() { $('#rw-ov').hidden = true; $('#rw-ov iframe').src = 'about:blank'; E?.pause(false); }

/* ---------- 結語 ---------- */
function summary() {
  $('#rw-sum')?.remove(); const cs = Object.entries(data.categories).map(([k, c]) => [k, c, maps.filter(m => m.category === k).length]), cm = Math.max(...cs.map(x => x[2])), e = document.createElement('section'); e.className = 'rw-sum'; e.id = 'rw-sum';
  e.innerHTML = `<div><button class="rw-x" aria-label="關閉">${ICO.x}</button><h2>還有 ${maps.length - data.tour.length} 張地圖沒走到</h2><p>導覽只帶你看了 ${data.tour.length} 張。選一個主題，自己往下走。</p>
   <div class="rw-sum__c">${cs.map(([k, c, v]) => `<button data-k="${k}" style="--c:${c.color}"><span>${esc(c.label)}</span><i style="width:${(v / cm) * 100}%"></i><em>${v}</em></button>`).join('')}</div>
   <div class="rw-sum__b"><button id="rw-s-x">自由探索</button></div></div>`;
  $('.rw-sum__c', e).onclick = x => { const b = x.target.closest('[data-k]'); if (b) { e.remove(); S.theme = null; pickTheme(b.dataset.k); } };
  ui.append(e); $('.rw-x', e).onclick = $('#rw-s-x').onclick = () => e.remove();
}

/* ---------- 每格更新 ---------- */
let tp = performance.now(), hw = null;
function tick(resized) {
  if (resized) { offset(); mk.forEach(m => (m.w = 0)); return; } const n = performance.now(), dt = Math.min(0.1, (n - tp) / 1000); tp = n;
  if (S.tour?.auto && S.sel && (E.scenario?.ready) && !E.flying) { S.tour.t += dt; const b = $$('.rw-tour__p i')[S.tour.i]; if (b) b.style.width = Math.min(100, (S.tour.t / LEN) * 100) + '%'; if (S.tour.t > LEN) return tourGo(1); }
  const sc = E.scenario; if (sc !== hw) { hw = sc; hud(null); } drawBeacons(); drawMarks(); drawLabels();
}
function debug() { const d = document.createElement('pre'); d.className = 'rw-debug'; root.append(d); setInterval(() => (d.textContent = E ? `fps ${E.fps.toFixed(0)}  ${E.tier}\ndist ${E.cam.dist.toFixed(4)} pitch ${E.cam.pitch.toFixed(0)}\n${E.size.w}x${E.size.h}` : 'no 3d'), 500); window.__rw = { S, get E() { return E; }, select, by, maps }; }
boot().catch(e => { console.error(e); $('#rw-load-t').textContent = '載入失敗，請重新整理。' + e.message; });
