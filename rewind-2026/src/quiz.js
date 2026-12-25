import { km, near } from './geo.js';
/* 定位挑戰：只用既有地圖的標題與錨點出題，距離越近分數越高 */
const N = 5, MAXP = 1000;
export function createQuiz({ E, S, maps, data, ui, store, sfx, select, menu, setMode, color, esc, ICO, $ }) {
  let q = null; const box = document.createElement('section'); box.className = 'rw-quiz'; box.hidden = true; ui.append(box);
  const pins = document.createElement('div'); pins.className = 'rw-layer rw-pins'; pins.hidden = true; ui.append(pins);
  const pool = () => { const u = {}; maps.filter(m => m.category !== 'reference' && m.table && !m.regional).sort(() => Math.random() - 0.5).forEach(m => { u[m.series || m.slug] ||= m; }); const o = []; for (const m of Object.values(u)) if (o.length < N && o.every(x => km(x.anchor, m.anchor) > 600)) o.push(m); return o; };
  const points = d => (d < 60 ? MAXP : Math.round(MAXP * Math.exp(-(d - 60) / 1700)));
  function start() { if (!E) return; menu(); setMode('quiz'); E.pillarsState(() => false); q = { L: pool(), i: -1, sum: 0, log: [], guess: null, done: false }; box.hidden = false; pins.hidden = false; next(); }
  function stop() { if (!q) return; q = null; box.hidden = true; pins.hidden = true; E.setArcs(null); }
  function next() {
    q.i++; q.guess = null; q.done = false; E.setArcs(null); if (q.i >= q.L.length) return end(); const m = q.L[q.i];
    E.setOffset(0, E.size.w > 900 ? 40 : E.size.h * 0.13); E.home({ lat: 18, lng: E.cam.lng + 50, dist: E.size.w < 700 ? 4 : 3.1 }); 
    box.innerHTML = `<header><em>第 ${q.i + 1} / ${q.L.length} 題</em><b>${q.sum} 分</b><button data-a="x" aria-label="離開挑戰">${ICO.x}</button></header><div class="rw-quiz__q" style="--c:${color(m)}"><time>${m.date.replace(/-/g, '.')}</time><h2>${esc(m.shortTitle)}</h2></div><footer><span>轉動地球，點出事件地點</span><button data-a="ok" disabled>確認位置</button></footer>`; draw();
  }
  function tap(p) { if (!q || q.done || !p || q.i >= q.L.length) return; q.guess = [p.lat, p.lng]; sfx.play('tick'); const b = $('[data-a=ok]', box); if (b) b.disabled = false; draw(); }
  function reveal() {
    const m = q.L[q.i], d = km(q.guess, m.anchor), s = points(d); q.done = true; q.sum += s; q.log.push({ m, d, s }); sfx.play(s > 700 ? 'chime' : 'select'); if (d > 60) E.setArcs([{ from: q.guess, to: m.anchor, color: '#f2c77a' }]); draw();
    E.flyTo({ lat: (q.guess[0] + m.anchor[0]) / 2, lng: (q.guess[1] + near(m.anchor[1], q.guess[1])) / 2, dist: Math.min(3.4, Math.max(0.5, (d / 6371) * 2.6)), pitch: 0 });
    $('header b', box).textContent = `${q.sum} 分`;
    $('footer', box).innerHTML = `<span><b>${d < 60 ? '命中' : `差 ${Math.round(d).toLocaleString()} 公里`}</b>　+${s} 分</span><button data-a="read">看這張沙盤</button><button data-a="next">${q.i + 1 < q.L.length ? '下一題' : '看成績'}</button>`; $('.rw-quiz__q', box).insertAdjacentHTML('beforeend', `<p>${esc(m.summary)}</p>`);
  }
  function end() {
    const best = Math.max(store.get('best', 0), q.sum), isB = q.sum > store.get('best', 0); store.set('best', best); draw(); E.home();
    box.innerHTML = `<header><em>定位挑戰</em><b></b><button data-a="x" aria-label="離開挑戰">${ICO.x}</button></header><div class="rw-quiz__e"><h2>${q.sum}<small> / ${q.L.length * MAXP}</small></h2><p>${isB ? '新的個人最佳成績' : `個人最佳 ${best} 分`}</p>${q.log.map((l, i) => `<button data-r="${i}" style="--c:${color(l.m)}"><i></i><span>${esc(l.m.shortTitle)}</span><em>${l.d < 60 ? '命中' : Math.round(l.d).toLocaleString() + ' km'}</em></button>`).join('')}</div><footer><span>點題目可打開沙盤</span><button data-a="again">再玩一次</button></footer>`;
  }
  box.onclick = e => { const b = e.target.closest('button'); if (!b || !q) return; if (b.dataset.r) return select(q.log[+b.dataset.r].m); ({ x: menu, ok: reveal, next, again: start, read: () => select(q.L[q.i]) })[b.dataset.a]?.(); };
  function draw() { pins.innerHTML = ''; if (!q) return; const add = (at, c, t) => { const i = document.createElement('i'); i.className = c; i.innerHTML = t ? `<span>${t}</span>` : ''; i.at = at; pins.append(i); }; if (q.i < q.L.length) { if (q.guess) add(q.guess, 'g', q.done ? '你的位置' : ''); if (q.done) add(q.L[q.i].anchor, 't', '事件地點'); } }
  function frame() { if (!q) return; for (const i of pins.children) { const p = E.project(i.at[0], i.at[1], 1.006); i.hidden = !p.vis; i.style.transform = `translate(${p.x}px,${p.y}px)`; } }
  return { start, stop, tap, frame };
}
