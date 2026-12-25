const q = new URLSearchParams(location.search);
export const PARAMS = q;
export const DEBUG = q.has('debug');
export const NO3D = q.get('renderer') === 'none';
export const QUALITY = q.get('q');                       // high | mid | low，未指定則自動
export const IN_FRAME = window.self !== window.top;
export const IS_TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
export const IS_MOBILE = innerWidth < 760;
export const WM = '../../war-map/';
export const TERRAIN = '../terrain/';
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TYPE_COLOR = { confirmed: '#ff5a4a', dam: '#ff5a4a', capital: '#ffd34d', city: '#ffd34d', possible: '#6db9ff', high_recovery: '#6db9ff', medium_recovery: '#6db9ff', seismic: '#ff9a3d' };
export const typeColor = t => TYPE_COLOR[t] || '#58d68d';
export const isHot = t => t === 'confirmed' || t === 'dam';
export const STATUS = { breaking: '即時戰況', ongoing: '持續中', resource: '資源', reference: '參考', resolved: '已落幕' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 稿件標題本身寫了「→」才顯示流動方向；寫明空中載具才升成弧線，避免替資料加戲
export const hasDirection = t => /→|➜|->/.test(t || '');
export const isAirborne = t => /無人機|飛彈|空襲|空中|航空|航路|駝峰航線|直升機|飛行|打擊走廊|來襲方向|空運/.test(t || '');
