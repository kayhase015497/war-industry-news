import { REDUCED } from './config.js';
/* 背景音樂：讀者點擊後才播放；畫面捲離、蓋板關閉、切到其他分頁時自動暫停 */
const SRC = '../../music/incredulity.mp3', VOL = 0.38;
let a = null, want = false, blocked = new Set(), raf = 0; const subs = [];
function apply() {
  const play = want && !blocked.size; if (!a && !play) return; if (!a) { a = new Audio(SRC); a.loop = true; a.preload = 'none'; a.volume = 0; }
  cancelAnimationFrame(raf); clearInterval(raf); const to = play ? VOL : 0; if (play && a.paused) a.play().catch(() => { want = false; emit(); });
  if (!play && blocked.size) { a.pause(); a.volume = 0; return; }   // 看不見時立即停，不淡出
  raf = setInterval(() => { const d = to - a.volume; if (Math.abs(d) < 0.02) { a.volume = to; clearInterval(raf); if (!play) a.pause(); } else a.volume = Math.min(1, Math.max(0, a.volume + Math.sign(d) * 0.02)); }, REDUCED ? 1 : 50);
}
const emit = () => subs.forEach(f => f(want));
export const music = {
  get on() { return want; }, get playing() { return !!a && !a.paused; },
  set(v) { want = v; apply(); emit(); }, block(k, v) { v ? blocked.add(k) : blocked.delete(k); apply(); }, onChange: f => subs.push(f),
  watch(el) { new IntersectionObserver(e => music.block('view', !e[e.length - 1].isIntersecting)).observe(el); document.addEventListener('visibilitychange', () => music.block('tab', document.hidden)); }
};
