import './style.css';
import LABELS from './labels.json';
import { PARAMS, DEBUG, NO3D, IN_FRAME, IS_TOUCH, WM, STATUS, REDUCED, typeColor, isHot, esc } from './config.js';
import { clamp, km, near } from './geo.js';
import { sfx } from './sfx.js';
import { createQuiz } from './quiz.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#rw'), ui = $('#rw-ui');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rw26-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('rw26-' + k, JSON.stringify(v)); } catch (e) { /* 無痕模式 */ } } };
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
const BASE_T = ['一般基地', '核武基地', '無人機基地', 'NATO 基地'], BASE_C = ['#58a6ff', '#ff4433', '#ffc21f', '#b48cff'];
const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const ICO = {
  play: I('M7 4.5v15l12-7.5z'), pause: I('M7 5v14M17 5v14'), x: I('M5 5l14 14M19 5L5 19'), list: I('M4 6h16M4 12h16M4 18h10'), home: I('M4 11l8-7 8 7v9h-5v-6H9v6H4z'),
  layers: I('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'), snd: I('M4 9h4l5-4v14l-5-4H4zM17 9c1.5 1.5 1.5 4.5 0 6'), full: I('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), tilt: I('M3 17l9-4 9 4-9 4zM12 13V4M9 7l3-3 3 3'),
  rule: I('M3 17L17 3l4 4L7 21zM8 12l2 2M12 8l2 2'), prev: I('M15 5l-7 7 7 7'), next: I('M9 5l7 7-7 7'), scan: I('M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M4 12h16')
};

let E = null, data, maps, days;
const cache = new Map(); const detail = s => cache.get(s) || (cache.set(s, json(`${WM}data/${s}.json`)), cache.get(s));
const S = { mode: 'menu', cats: new Set(), day: 0, playing: false, speed: 1, sel: null, seen: new Set(store.get('seen', [])), intel: new Set(store.get('intel', [])), tour: null, bases: false, labels: true, measure: null };
const color = m => data.categories[m.category]?.color || '#8fa3c7', by = s => maps.find(m => m.slug === s);
const D0 = iso => Math.round((Date.parse(iso) - Date.parse(days.from)) / 864e5), isoOf = n => new Date(Date.parse(days.from) + n * 864e5).toISOString().slice(0, 10);
const setMode = m => { S.mode = m; root.dataset.mode = m; };
const wide = () => root.clientWidth > 700;
const panelW = () => clamp(root.clientWidth * 0.36, 290, 420);
const place = l => { const b = String(l.nameLocal || l.name || '').split('・')[0]; return b.replace(/（[^）]*）/g, '').trim() || b; };

/* 記者職階：依讀過的情報點數，不以傷亡或戰果計分 */
const RANKS = [[0, '見習記者'], [15, '線上記者'], [60, '資深記者'], [160, '特派員'], [360, '召集人'], [700, '總編輯']];
const rank = () => RANKS.filter(r => S.intel.size >= r[0]).pop();

async function boot() {
  data = await json('./data.json'); maps = data.maps; Object.keys(data.categories).forEach(c => S.cats.add(c));
  const [a, b] = data.stats.range; days = { from: a.slice(0, 8) + '01', to: b }; days.n = D0(b); S.day = days.n;
  build();
  if (!NO3D) try {
    const { createEngine } = await import('./engine.js');
    $('#rw-load-t').textContent = '載入地球地形'; E = await createEngine($('#rw-stage'), p => ($('#rw-load-i').style.width = 20 + p * 80 + '%'));
    E.setSunDate(days.to); E.setPillars(maps.map(m => ({ id: m.slug, lat: m.anchor[0], lng: m.anchor[1], color: color(m), weight: m.counts.loc })));
    E.on('user', () => { if (S.tour?.auto) tourPause(); }); E.on('tap', onTap); E.on('hover', onHover); E.on('frame', tick); E.on('gesture', hint);
  } catch (e) { console.warn('3D 無法啟動，改用清單', e); E = null; }
  $('#rw-load').classList.add('is-done'); setTimeout(() => $('#rw-load').remove(), 900);
  beacons(); quiz = createQuiz({ E, S, maps, data, ui, store, sfx, select, menu, setMode, color, esc, ICO, $ }); syncDay();
  const h = by(decodeURIComponent(location.hash.slice(1)));
  if (!E) { setMode('explore'); archive(true); } else if (h) { setMode('explore'); select(h); } else if (PARAMS.get('mode') === 'quiz') quiz.start(); else if (PARAMS.get('mode') === 'tour') tour(); else if (PARAMS.get('menu') === '0') explore(); else menu();
  if (DEBUG) debug();
}
let quiz = null;

/* ---------- 版面 ---------- */
function build() {
  const st = data.stats, months = []; for (let d = new Date(days.from); d <= new Date(days.to); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const weeks = {}; maps.filter(m => m.category !== 'reference').forEach(m => ((weeks[Math.floor(D0(m.date) / 7)] ||= []).push(m))); const mx = Math.max(...Object.values(weeks).map(w => w.length));
  ui.innerHTML = `
  <header class="rw-top"><button class="rw-logo" id="rw-logo" aria-label="回主選單"><b>2026 REWIND</b><span>戰術沙盤</span></button>
    <div class="rw-prog"><span id="rw-rank"></span><span>戰區 <b id="rw-n1"></b></span><span class="rw-hm">情報 <b id="rw-n2"></b></span></div>
    <nav class="rw-tools" aria-label="工具">
      <button id="rw-t-list" title="戰報檔案">${ICO.list}<span>檔案</span></button><button id="rw-t-layers" title="圖層與篩選" aria-expanded="false">${ICO.layers}<span>圖層</span></button><button id="rw-t-full" title="全螢幕">${ICO.full}<span>全螢幕</span></button></nav></header>
  <section class="rw-pop" id="rw-layers" hidden><h3>分類</h3><div class="rw-cats">${Object.entries(data.categories).map(([k, c]) => `<button data-c="${k}" aria-pressed="true" style="--c:${c.color}"><i></i>${esc(c.label)}<em>${maps.filter(m => m.category === k).length}</em></button>`).join('')}</div>
    <h3>圖層</h3><div class="rw-sw"><button id="rw-l-label" aria-pressed="true">國名</button><button id="rw-l-bases" aria-pressed="false">軍事基地 1,232 座</button><button id="rw-l-snd" aria-pressed="false">音效</button></div>
    <h3>畫質</h3><div class="rw-sw" id="rw-q">${[['high', '高'], ['mid', '中'], ['low', '省電']].map(q => `<button data-q="${q[0]}">${q[1]}</button>`).join('')}</div>
    <p class="rw-fine">光柱高度＝該地圖的標記數。雲層為裝飾，不是即時氣象。</p>
    <p class="rw-fine rw-hm">鍵盤：WASD 移動、Q／E 旋轉、R／F 傾斜、+／− 縮放</p>
    <p class="rw-fine">製作：張威翔｜高程：Terrain Tiles（Mapzen、AWS Open Data）｜國界、河流：Natural Earth｜地球影像：Solar System Scope（CC BY 4.0）</p></section>
  <section class="rw-menu" id="rw-menu"><p class="rw-menu__k">戰爭即工業力・交錯地帶</p><h1>2026 <br>REWIND</h1><p class="rw-menu__s">${st.counted} 張戰區地圖、${st.markers} 個標記，從 4 月到 12 月。<br>點一起事件，看它的地形從地球上升起。</p>
    <div class="rw-menu__b"><button id="rw-m-tour"><b>年度回顧</b><span>${maps.filter(m => m.featured).length} 起事件，依時間自動飛行</span></button><button id="rw-m-exp"><b>自由探索</b><span>時間軸、戰役鏈與全部地圖</span></button><button id="rw-m-quiz"><b>定位挑戰</b><span>看標題，在地球上找出位置</span></button></div></section>
  <aside class="rw-chains" id="rw-chains"><h2>戰役鏈</h2><div></div></aside>
  <footer class="rw-time" id="rw-time"><div class="rw-time__c"><button id="rw-play" aria-label="播放時間軸">${ICO.play}</button><button id="rw-speed" title="播放速度">1×</button></div>
    <div class="rw-time__d"><b id="rw-date"></b><span id="rw-daycount"></span></div>
    <div class="rw-track"><div class="rw-hist" aria-hidden="true">${Object.entries(weeks).map(([w, ms]) => `<div style="left:${(w * 7 / days.n) * 100}%;width:${(7 / days.n) * 100}%">${ms.sort((a, b) => a.category.localeCompare(b.category)).map(m => `<i style="background:${color(m)};height:${100 / mx}%"></i>`).join('')}</div>`).join('')}</div>
      <input type="range" id="rw-range" min="0" max="${days.n}" value="${days.n}" aria-label="日期"><div class="rw-mon">${months.map(m => `<span style="left:${(D0(m + '-01') / days.n) * 100}%">${+m.slice(5)}月</span>`).join('')}</div></div></footer>
  <div class="rw-tick" id="rw-tick" aria-live="polite"></div>
  <aside class="rw-dos" id="rw-dos" aria-label="戰報"></aside>
  <div class="rw-hud" id="rw-hud"><div id="rw-probe"></div><div class="rw-hud__b"><button id="rw-h-tilt" title="切換俯視／斜視">${ICO.tilt}<span>視角</span></button><button id="rw-h-rule" title="量測距離與地形剖面" aria-pressed="false">${ICO.rule}<span>剖面</span></button></div></div>
  <div class="rw-rule" id="rw-rule" hidden></div>
  <div class="rw-tour" id="rw-tour" hidden></div>
  <section class="rw-arch" id="rw-arch" hidden></section>
  <div class="rw-tip" id="rw-tip" hidden></div><div class="rw-hint" id="rw-hint">用兩指移動地球，或開全螢幕單指操作</div><div class="rw-toast" id="rw-toast"></div>
  <div class="rw-ov" id="rw-ov" hidden><div><span></span><button aria-label="關閉">${ICO.x}關閉</button></div><iframe title="戰區地圖" allowfullscreen></iframe></div>`;
  const on = (id, f) => ($(id).onclick = f);
  on('#rw-logo', menu); on('#rw-m-tour', () => tour()); on('#rw-m-exp', explore); on('#rw-m-quiz', () => quiz.start());
  on('#rw-t-list', () => archive()); on('#rw-t-full', fullscreen); on('#rw-t-layers', () => layers()); on('#rw-play', () => (S.playing ? stop() : play())); on('#rw-speed', () => { S.speed = { 1: 2, 2: 4, 4: 1 }[S.speed]; $('#rw-speed').textContent = S.speed + '×'; });
  $('#rw-range').oninput = e => { stop(); S.day = +e.target.value; syncDay(); };
  $('.rw-cats').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.c; S.cats.has(k) ? S.cats.delete(k) : S.cats.add(k); b.setAttribute('aria-pressed', S.cats.has(k)); syncDay(); };
  on('#rw-l-label', e => { S.labels = !S.labels; e.currentTarget.setAttribute('aria-pressed', S.labels); });
  on('#rw-l-snd', e => { sfx.set(!sfx.enabled); e.currentTarget.setAttribute('aria-pressed', sfx.enabled); sfx.play('select'); });
  on('#rw-l-bases', async e => { const b = e.currentTarget; if (!E) return; S.bases = !S.bases; try { E.setBases(S.bases ? await json('./bases.json') : null, BASE_C); } catch (x) { S.bases = false; toast('基地資料載入失敗'); } b.setAttribute('aria-pressed', S.bases); if (S.bases) toast('點基地看名稱。紅色核武、黃色無人機、紫色 NATO、藍色一般'); else $('#rw-tip').hidden = true; });
  $('#rw-q').onclick = e => { const q = e.target.dataset.q; if (q && E) { E.setTier(q); layers(true); } };
  on('#rw-h-tilt', () => { if (!E) return; const f = S.sel ? E.frameOf(S.sel.m) : null, flat = E.cam.pitch > 12; E.flyTo({ pitch: flat ? 0 : f ? 50 : 45, dist: flat ? E.cam.dist : Math.min(E.cam.dist, f ? 9 : 0.9), head: flat ? 0 : E.cam.head, r: E.cam.r }, 900); });
  on('#rw-h-rule', () => measure(!S.measure));
  $('#rw-ov button').onclick = closeOv;
  $('#rw-chains > div').innerHTML = Object.entries(data.series).map(([k, t]) => { const ms = maps.filter(m => m.series === k).sort((a, b) => a.date.localeCompare(b.date)); return ms.length < 2 ? '' : `<button data-k="${k}" style="--c:${color(ms[0])}"><b>${esc(t)}</b><span>${ms.map(m => `<i data-s="${esc(m.slug)}"></i>`).join('')}<em>${ms.length} 則</em></span></button>`; }).join('');
  $('#rw-chains').onclick = e => { const b = e.target.closest('[data-k]'); if (b) select(maps.filter(m => m.series === b.dataset.k).sort((a, z) => a.date.localeCompare(z.date))[0]); };
  $('#rw-chains').onpointerover = e => { const b = e.target.closest('[data-k]'); if (!S.sel && E) E.setArcs(b ? arcs(b.dataset.k) : null); }; $('#rw-chains').onpointerleave = () => { if (!S.sel) E?.setArcs(null); };
  document.addEventListener('keydown', e => {
    if (/input|textarea/i.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.key === 'Escape') { if (!$('#rw-ov').hidden) closeOv(); else if (!$('#rw-arch').hidden) archive(false, true); else if (S.measure) measure(false); else if (S.tour) tourEnd(); else if (S.sel) back(); else if (S.mode === 'quiz') menu(); }
    if (S.sel && e.key === '.') stepIntel(1); if (S.sel && e.key === ',') stepIntel(-1);
  });
  progress();
}
const arcs = k => { const ms = maps.filter(m => m.series === k).sort((a, b) => a.date.localeCompare(b.date)), o = []; for (let i = 1; i < ms.length; i++) if (km(ms[i - 1].anchor, ms[i].anchor) > 120) o.push({ from: ms[i - 1].anchor, to: ms[i].anchor, color: color(ms[i]) }); return o; };
function progress() {
  const r = rank(), tot = maps.reduce((a, m) => a + m.intel, 0), n = maps.filter(m => S.seen.has(m.slug)).length; $('#rw-rank').textContent = r[1]; $('#rw-n1').textContent = `${n}/${maps.length}`; $('#rw-n2').textContent = `${S.intel.size}/${tot}`;
  $$('#rw-chains i').forEach(i => i.classList.toggle('on', S.seen.has(i.dataset.s)));
}
function layers(keep) { const p = $('#rw-layers'); if (!keep) p.hidden = !p.hidden; $('#rw-t-layers').setAttribute('aria-expanded', !p.hidden); if (E) $$('#rw-q button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === E.tier)); }
let toastT; function toast(t) { const e = $('#rw-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3400); }
let hintT; function hint() { const e = $('#rw-hint'); e.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => e.classList.remove('on'), 1400); }
async function fullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  try { await root.requestFullscreen(); } catch (e) { if (IN_FRAME) window.open(location.href, '_blank', 'noopener'); }
}
document.addEventListener('fullscreenchange', () => { if (E && IN_FRAME && IS_TOUCH) E.setFreeTouch(!!document.fullscreenElement); });

/* ---------- 模式 ---------- */
function reset() { stop(); tourEnd(true); quiz?.stop(); measure(false); $('#rw-layers').hidden = true; $('#rw-arch').hidden = true; $('#rw-sum')?.remove(); if (S.sel) { S.sel = null; E?.clearScenario(); marks(); dossier(); } E?.setArcs(null); history.replaceState(null, '', location.pathname + location.search); offset(); }
function menu() { reset(); setMode('menu'); S.day = days.n; syncDay(); if (!E) return archive(true); offset(); E.home({ dist: wide() ? 3.0 : 4.1, lat: 24 }).then(ok => ok && S.mode === 'menu' && E.spin(true)); }
function explore() { reset(); setMode('explore'); if (!E) return archive(true); offset(); E.home().then(ok => ok && !S.sel && S.mode === 'explore' && E.spin(true)); if (!store.get('told', 0)) { store.set('told', 1); toast(IS_TOUCH ? '點光柱上的圓點，開啟該地區的沙盤' : '點圓點開啟沙盤；拖曳移動、滾輪縮放、右鍵旋轉'); } }
function back() { if (S.tour) return tourEnd(); S.sel = null; E?.clearScenario(); E?.setArcs(null); marks(); dossier(); measure(false); history.replaceState(null, '', location.pathname + location.search); offset(); E?.home(); }
function offset() {   // 畫面中心避開面板
  if (!E) return; const w = root.clientWidth, h = root.clientHeight;
  if (S.mode === 'menu') return wide() ? E.setOffset(-w * 0.2, 0) : E.setOffset(0, h * 0.24);
  if (S.tour) return E.setOffset(0, h * (wide() ? 0.09 : 0.14));
  if (S.sel) return wide() ? E.setOffset(panelW() / 2, 0) : E.setOffset(0, h * ($('#rw-dos').classList.contains('is-min') ? 0.06 : 0.22));
  E.setOffset(S.mode === 'explore' && wide() ? -90 : 0, S.mode === 'explore' ? 20 : 0);
}

/* ---------- 時間軸 ---------- */
const shown = m => S.cats.has(m.category) && (m.category === 'reference' ? S.day >= days.n : D0(m.date) <= S.day);
let lastTick = null;
function syncDay() {
  const iso = isoOf(S.day); $('#rw-range').value = S.day; $('#rw-range').style.setProperty('--p', (S.day / days.n) * 100 + '%'); $('#rw-date').textContent = `${+iso.slice(5, 7)}/${iso.slice(8)}`;
  const n = maps.filter(shown).length; $('#rw-daycount').textContent = `${n} 張`; E?.pillarsState(id => shown(by(id))); E?.setSunDate(iso);
}
let acc = 0;
function play() { if (S.sel) back(); S.playing = true; $('#rw-play').innerHTML = ICO.pause; $('#rw-play').setAttribute('aria-label', '暫停時間軸'); if (S.day >= days.n) { S.day = 0; lastTick = null; } E?.spin(true); if (!E) S.day = days.n; syncDay(); }
function stop() { S.playing = false; $('#rw-play').innerHTML = ICO.play; $('#rw-play').setAttribute('aria-label', '播放時間軸'); $('#rw-tick').classList.remove('on'); }
function runTime(dt) {
  acc += dt * 5 * S.speed; if (acc < 1) return; const n = Math.floor(acc); acc -= n; const a = S.day; S.day = Math.min(days.n, S.day + n); syncDay();
  const m = maps.filter(x => x.category !== 'reference' && S.cats.has(x.category) && D0(x.date) > a && D0(x.date) <= S.day).pop();
  if (m) { lastTick = m; sfx.play('tick'); const t = $('#rw-tick'); t.innerHTML = `<button style="--c:${color(m)}"><em>${m.date.slice(5).replace('-', '/')}</em>${esc(m.shortTitle)}</button>`; t.classList.add('on'); t.firstChild.onclick = () => select(m); }
  if (S.day >= days.n) { stop(); summary(); }
}

/* ---------- 光點 ---------- */
const bc = new Map(), cl = [];
function beacons() { const L = $('#rw-beacons'); for (const m of maps) { const b = document.createElement('button'); b.className = 'rw-bc' + (m.status === 'breaking' ? ' is-hot' : ''); b.style.setProperty('--c', color(m)); b.innerHTML = `<i></i><span>${esc(m.shortTitle)}</span>`; b.setAttribute('aria-label', `${m.date} ${m.shortTitle}`); b.onclick = () => select(m); L.append(b); bc.set(m.slug, b); } }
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
  const L = $('#rw-labels'), show = S.labels && S.mode !== 'quiz' && S.mode !== 'menu' && !(S.sel && !E.scenario?.H && E.cam.dist > 1.6); L.hidden = !show; if (!show) return;
  if (!lb.length) LABELS.forEach(r => { const s = document.createElement('span'); s.textContent = r[0]; L.append(s); lb.push({ s, r, w: r[0].length * 11 + 8 }); });
  const d = E.cam.dist, max = d > 2.4 ? 2 : d > 1.4 ? 3 : d > 0.8 ? 4 : 6, sc = E.scenario?.H ? E.scenario : null, put = [...mkPut];
  for (const o of lb) { const [, la, lo, rk] = o.r; let ok = rk <= max, p;
    if (sc) { const b = sc.b, x = near(lo, sc.cx); ok = la > b[0] && la < b[2] && x > b[1] && x < b[3]; } if (ok) { p = E.project(la, lo, sc ? 1 + sc.lift * sc.rise + 0.004 * sc.S : 1.006); ok = p.vis; }
    if (ok) { const r = [p.x - o.w / 2, p.y - 8, p.x + o.w / 2, p.y + 8]; ok = !put.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (ok) { put.push(r); o.s.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; } } if (o.on !== ok) { o.on = ok; o.s.hidden = !ok; } }
}

/* ---------- 選取 ---------- */
let selN = 0;
async function select(m, variant, opt = {}) {
  const my = ++selN; stop(); if (S.tour && !opt.tour) tourEnd(true); if (S.mode === 'quiz') quiz.stop(); measure(false); $('#rw-arch').hidden = true; $('#rw-layers').hidden = true; $('#rw-tip').hidden = true;
  const slug = variant || m.slug; let d; try { d = await detail(slug); } catch (e) { return toast('地圖資料載入失敗，請再點一次'); } if (my !== selN) return;
  const same = S.sel?.m === m; setMode(opt.tour ? 'tour' : 'explore'); S.sel = { m, slug, d, items: intelOf(m, d), i: -1 }; S.seen.add(m.slug); store.set('seen', [...S.seen]); history.replaceState(null, '', '#' + m.slug); sfx.play('select');
  marks(); dossier(); progress(); offset(); if (!E) { $('#rw-arch').hidden = true; return; }
  E.setArcs(m.series ? arcs(m.series) : null); const f = E.frameOf(m); const load = E.showScenario(m, d, slug, same); if (!same) { const ok = await E.flyTo(f); if (ok && my === selN && m.table) E.orbit(true); } await load;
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
  el.innerHTML = `<div class="rw-dos__h"><button class="rw-grab" aria-label="收合或展開戰報"></button><div class="rw-meta"><span style="--c:${color(m)}">${esc(data.categories[m.category].label)}</span><time>${m.date.replace(/-/g, '.')}</time><span class="st">${STATUS[m.status] || ''}</span><button class="rw-x" aria-label="回到地球">${ICO.x}</button></div><h2>${esc(d.meta?.title || m.title)}</h2></div>
  <div class="rw-dos__b"><div id="rw-int"></div>
   ${ch.length > 1 ? `<div class="rw-chain" style="--c:${color(m)}"><h3>${esc(data.series[m.series])}</h3><ol>${ch.map((x, i) => `<li class="${i === ci ? 'on' : ''} ${S.seen.has(x.slug) ? 'seen' : ''}"><button data-s="${esc(x.slug)}" ${i === ci ? 'aria-current="true"' : ''}><time>${x.date.slice(5).replace('-', '/')}</time>${esc(x.shortTitle)}</button></li>`).join('')}</ol></div>` : ''}
   ${m.variants?.length ? `<div class="rw-sw rw-var">${m.variants.map(v => `<button data-v="${esc(v.slug)}" aria-pressed="${v.slug === slug}">${esc(v.label)}</button>`).join('')}</div>` : ''}
   <div class="rw-txt">${ps.map(p => `<p class="${/^⚠/.test(p) ? 'warn' : ''}">${esc(p)}</p>`).join('')}</div>
   <div class="rw-list"><h3>情報點 <em id="rw-ic"></em><button id="rw-scan">${ICO.scan}逐點看</button></h3>${items.map((x, i) => `<button data-i="${i}" class="${S.intel.has(x.id) ? 'seen' : ''}" style="--c:${esc(x.c)}"><i class="${x.kind === '範圍' ? 'sq' : x.kind === '路線' ? 'ln' : ''}"></i><span>${esc(x.t)}</span></button>`).join('')}</div>
   ${rel.length ? `<div class="rw-chain rw-rel"><h3>相關地圖</h3><ol>${rel.map(x => `<li><button data-s="${esc(x.slug)}"><time>${x.date.slice(5).replace('-', '/')}</time>${esc(x.shortTitle)}</button></li>`).join('')}</ol></div>` : ''}
   <p class="rw-fine">沙盤地形為實際高程並依比例誇張；標記、範圍與路線為示意，精確說明與來源請看原始地圖。</p>
   <p class="rw-fine">來源：${esc((d.meta?.sources || []).join('、'))}</p></div>
  <button class="rw-go">開啟原始地圖</button>`;
  el.classList.remove('is-min'); el.classList.add('is-open'); count();
  $('.rw-x', el).onclick = back; $('.rw-grab', el).onclick = () => { el.classList.toggle('is-min'); offset(); if (E && S.sel) E.flyTo(E.frameOf(S.sel.m), 700); }; $('.rw-go', el).onclick = () => openOv(`${WM}siterep.html?d=${encodeURIComponent(S.sel.slug)}`, d.meta?.title || m.title); $('#rw-scan').onclick = () => stepIntel(1);
  el.onclick = e => { const s = e.target.closest('[data-s]'), v = e.target.closest('[data-v]'), i = e.target.closest('[data-i]'); if (s && by(s.dataset.s) !== m) select(by(s.dataset.s)); else if (v) select(m, v.dataset.v); else if (i) intel(+i.dataset.i); };
}
const count = () => { const n = S.sel.items.filter(x => S.intel.has(x.id)).length, e = $('#rw-ic'); if (e) e.textContent = `${n}/${S.sel.items.length}`; return n; };
function stepIntel(n) { const L = S.sel.items.length; if (L) intel((S.sel.i + n + L) % L); }
function intel(i, fly = true) {
  const s = S.sel, x = s.items[i]; if (!x) return; s.i = i; const r0 = rank()[1], c0 = count(); S.intel.add(x.id); store.set('intel', [...S.intel]); progress(); const r1 = rank()[1], c1 = count(); sfx.play('tick');
  if (r1 !== r0) { toast(`升任「${r1}」：已讀 ${S.intel.size} 個情報點`); sfx.play('chime'); } else if (c1 === s.items.length && c0 < c1) { toast('這個戰區的情報點已全部讀完'); sfx.play('chime'); }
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
function onHover(x, y) { const n = performance.now(); if (n - hx < 70 || E.flying) return; hx = n; const p = E.pick(x, y); if (S.sel) hud(p); if (S.sel && !S.measure) E.el.style.cursor = E.pickShape(x, y) ? 'pointer' : ''; else E.el.style.cursor = S.measure || S.mode === 'quiz' ? 'crosshair' : ''; }
function onTap(x, y) {
  if (S.mode === 'quiz') return quiz.tap(E.pick(x, y)); if (S.measure) return measureAt(E.pick(x, y));
  if (S.bases) { const r = E.pickBase(x, y), t = $('#rw-tip'); t.hidden = !r; if (r) { t.innerHTML = `<b>${esc(r[5])}</b><span>${esc(r[4])}・${esc(r[3])}</span><em style="color:${BASE_C[r[2]]}">${BASE_T[r[2]]}</em>`; t.style.transform = `translate(${clamp(x + 12, 8, E.size.w - 230)}px,${clamp(y - 10, 60, E.size.h - 90)}px)`; return; } }
  if (S.sel) { const p = E.pick(x, y); hud(p); const k = E.pickShape(x, y), i = S.sel.items.findIndex(q => q.k === k); if (i >= 0) S.tour ? tourStop(() => intel(i, false)) : intel(i, false); }
}
function measure(on) { const b = $('#rw-h-rule'), r = $('#rw-rule'); S.measure = on && E?.scenario?.H ? { a: null } : null; if (on && !S.measure) toast('此圖跨度太大，沒有沙盤可量測'); b.setAttribute('aria-pressed', !!S.measure); r.hidden = !S.measure; if (S.measure) { E.orbit(false); r.innerHTML = '<p>在沙盤上點兩個位置，看直線距離與沿途地形</p>'; } E?.setMeasure(null); }
function measureAt(p) {
  if (!p?.on) return toast('請點在沙盤範圍內'); const M = S.measure, r = $('#rw-rule'); if (!M.a || M.b) { M.a = p; M.b = null; E.setMeasure([p]); r.innerHTML = '<p>再點第二個位置</p>'; return; }
  M.b = p; const pr = E.setMeasure([M.a, p]), D = km([M.a.lat, M.a.lng], [p.lat, p.lng]), hi = Math.max(...pr), lo = Math.min(...pr), rg = Math.max(hi - lo, 1), W = 280, H = 64, y = v => 6 + (1 - (v - lo) / rg) * (H - 12), pts = pr.map((v, i) => `${((i / (pr.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  r.innerHTML = `<div><b>${D < 10 ? D.toFixed(1) : fmt(D)} 公里</b><span>最高約 ${fmt(hi)} m・最低約 ${lo < 0 ? '−' : ''}${fmt(lo)} m</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="地形剖面圖"><polygon points="0,${H} ${pts} ${W},${H}"/>${lo < 0 && hi > 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>` : ''}<polyline points="${pts}"/></svg><p>再點一次重新量測</p>`;
}

/* ---------- 年度回顧 ---------- */
function tour() { reset(); if (!E) return archive(true); const L = maps.filter(m => m.featured && m.category !== 'reference').sort((a, b) => a.date.localeCompare(b.date)); S.tour = { L, i: -1, auto: true, t: 0 }; setMode('tour'); $('#rw-tour').hidden = false; tourGo(1); }
const LEN = 13;
function tourGo(n) {
  const t = S.tour; t.i += n; t.t = 0; if (t.i >= t.L.length) { tourEnd(true); setMode('explore'); S.sel = null; E.clearScenario(); marks(); dossier(); E.setArcs(null); offset(); E.home(); return summary(); } t.i = Math.max(0, t.i); const m = t.L[t.i], b = $('#rw-tour');
  b.innerHTML = `<div class="rw-tour__p">${t.L.map((x, i) => `<button data-j="${i}" aria-label="第 ${i + 1} 則" class="${i < t.i ? 'done' : ''}"><i></i></button>`).join('')}</div><div class="rw-tour__t" style="--c:${color(m)}"><time>${+m.date.slice(5, 7)}<small>月</small>${+m.date.slice(8)}<small>日</small></time><div><h2>${esc(m.shortTitle)}</h2><p>${esc(m.summary)}</p></div></div>
  <div class="rw-tour__c"><button data-a="prev" aria-label="上一則" ${t.i ? '' : 'disabled'}>${ICO.prev}</button><button data-a="pp"></button><button data-a="next" aria-label="下一則">${ICO.next}</button><button data-a="more" class="w">停下細看</button><button data-a="end" class="w q">結束</button></div>`;
  ppIcon(); b.onclick = e => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.j) return tourGo(+x.dataset.j - t.i); ({ prev: () => tourGo(-1), next: () => tourGo(1), pp: () => { t.auto = !t.auto; ppIcon(); if (t.auto) E.orbit(!!S.sel?.m.table); }, more: () => tourStop(), end: () => tourEnd() })[x.dataset.a]?.(); };
  select(m, null, { tour: true });
}
const ppIcon = () => { const b = $('#rw-tour [data-a=pp]'); if (b) { b.innerHTML = S.tour.auto ? ICO.pause : ICO.play; b.setAttribute('aria-label', S.tour.auto ? '暫停自動播放' : '繼續自動播放'); } };
function tourPause() { S.tour.auto = false; ppIcon(); }
function tourStop(then) { S.tour = null; $('#rw-tour').hidden = true; setMode('explore'); dossier(); offset(); if (then) then(); else E.flyTo(E.frameOf(S.sel.m), 800); }
function tourEnd(silent) { if (!S.tour) return; S.tour = null; $('#rw-tour').hidden = true; if (!silent) menu(); }

/* ---------- 檔案（清單、搜尋、無 3D 備援） ---------- */
function archive(force, close, only) {
  const a = $('#rw-arch'); if (close || (!force && !only && !a.hidden)) { if (!E) return; a.hidden = true; return; } a.hidden = false; const src = only || maps;
  a.innerHTML = `<header><h2>${only ? `這一帶有 ${only.length} 張地圖` : '戰報檔案'}</h2>${only ? '' : '<input type="search" placeholder="搜尋地名、事件" aria-label="搜尋地圖">'}${E ? `<button class="rw-x" aria-label="關閉">${ICO.x}</button>` : ''}</header><div></div>`;
  const list = q => { const g = {}; src.filter(m => !q || (m.title + m.summary + m.date).toLowerCase().includes(q)).sort((x, y) => y.date.localeCompare(x.date)).forEach(m => (g[m.date.slice(0, 7)] ||= []).push(m)); $('div', a).innerHTML = Object.entries(g).map(([k, ms]) => `<h3>${k.replace('-', ' 年 ').replace(' 0', ' ')} 月</h3>${ms.map(m => `<button data-s="${esc(m.slug)}" class="${S.seen.has(m.slug) ? 'seen' : ''}" style="--c:${color(m)}"><time>${m.date.slice(5).replace('-', '/')}</time><span>${esc(m.shortTitle)}</span></button>`).join('')}`).join('') || '<p class="rw-fine">沒有符合的地圖，換個關鍵字試試。</p>'; };
  list(''); const i = $('input', a); if (i) i.oninput = () => list(i.value.trim().toLowerCase()); if (E) $('.rw-x', a).onclick = () => (a.hidden = true); a.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const m = by(b.dataset.s); E ? select(m) : openOv(`${WM}siterep.html?d=${encodeURIComponent(m.slug)}`, m.title); };
}
function openOv(u, t) { const o = $('#rw-ov'); $('span', o).textContent = t; $('iframe', o).src = u; o.hidden = false; E?.pause(true); $('button', o).focus(); } function closeOv() { $('#rw-ov').hidden = true; $('#rw-ov iframe').src = 'about:blank'; E?.pause(false); }

/* ---------- 結語 ---------- */
function summary() {
  $('#rw-sum')?.remove(); const st = data.stats, ms = Object.entries(st.byMonth), mx = Math.max(...ms.map(x => x[1])), cs = Object.entries(st.byCategory).filter(x => x[0] !== 'reference').sort((a, b) => b[1] - a[1]), cm = cs[0][1], e = document.createElement('section'); e.className = 'rw-sum'; e.id = 'rw-sum';
  e.innerHTML = `<div><button class="rw-x" aria-label="關閉">${ICO.x}</button><h2>這一年，${st.counted} 張地圖</h2><p>最多的是「${esc(data.categories[cs[0][0]].label)}」，共 ${cs[0][1]} 張；${ms.filter(x => x[1] === mx).map(x => +x[0].slice(5) + ' 月').join('、')}最密集，${ms.filter(x => x[1] === mx).length > 1 ? '各 ' : ''}${mx} 張。</p>
   <div class="rw-sum__g"><div class="bars" role="img" aria-label="各月地圖數">${ms.map(([k, v]) => `<div><em>${v}</em><i style="height:${(v / mx) * 84}px"></i><span>${+k.slice(5)}月</span></div>`).join('')}</div><div class="cats">${cs.map(([k, v]) => `<div style="--c:${data.categories[k].color}"><span>${esc(data.categories[k].label)}</span><i style="width:${(v / cm) * 100}%"></i><em>${v}</em></div>`).join('')}</div></div>
   <p class="rw-fine">統計不含延伸參考。你讀過 ${maps.filter(m => S.seen.has(m.slug)).length} 個戰區、${S.intel.size} 個情報點，目前是「${rank()[1]}」。</p><div class="rw-sum__b"><button id="rw-s-x">繼續探索</button><button id="rw-s-q">玩定位挑戰</button></div></div>`;
  ui.append(e); $('.rw-x', e).onclick = $('#rw-s-x').onclick = () => e.remove(); $('#rw-s-q').onclick = () => { e.remove(); quiz.start(); };
}

/* ---------- 每格更新 ---------- */
let tp = performance.now(), hw = null;
function tick(resized) {
  if (resized) { offset(); mk.forEach(m => (m.w = 0)); return; } const n = performance.now(), dt = Math.min(0.1, (n - tp) / 1000); tp = n; if (S.playing) runTime(dt);
  if (S.tour?.auto && S.sel && (E.scenario?.ready) && !E.flying) { S.tour.t += dt; const b = $$('.rw-tour__p i')[S.tour.i]; if (b) b.style.width = Math.min(100, (S.tour.t / LEN) * 100) + '%'; if (S.tour.t > LEN) return tourGo(1); }
  const sc = E.scenario; if (sc !== hw) { hw = sc; hud(null); } drawBeacons(); drawMarks(); drawLabels(); quiz?.frame();
}
function debug() { const d = document.createElement('pre'); d.className = 'rw-debug'; root.append(d); setInterval(() => (d.textContent = E ? `fps ${E.fps.toFixed(0)}  ${E.tier}\ndist ${E.cam.dist.toFixed(4)} pitch ${E.cam.pitch.toFixed(0)}\n${E.size.w}x${E.size.h}` : 'no 3d'), 500); window.__rw = { S, get E() { return E; }, select, by, maps }; }
boot().catch(e => { console.error(e); $('#rw-load-t').textContent = '載入失敗，請重新整理。' + e.message; });
