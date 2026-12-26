// 產生 public/data.json。地圖索引沿用 year-review-2026 的 manifest；主題、隱藏、導覽順序由 theme.json 決定
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { regionOf } from './region.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const yr = path.resolve(root, '../year-review-2026');
const wm = path.resolve(root, '../war-map/data');
execFileSync('node', [path.join(yr, 'scripts/build-index.mjs')], { stdio: 'inherit' });

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const idx = read(path.join(yr, 'public/index.json'));
const theme = read(path.join(root, 'theme.json'));
const byFrom = Object.fromEntries(Object.entries(theme.themes).map(([k, t]) => [t.from, k]));
for (const s of [...theme.tour, ...theme.hide, ...Object.keys(theme.move)]) if (!idx.maps.some(m => m.slug === s)) throw new Error('theme.json 引用不存在的地圖：' + s);
// 未對應到主題的分類（conflict、military）自動隱藏
const picked = idx.maps.map(m => ({ ...m, category: theme.move[m.slug] || byFrom[m.category] })).filter(m => m.category && !theme.hide.includes(m.slug));

// 摘要收在完整句子，不截在句中
const whole = t => { if (t.length <= 130) return t; const i = t.slice(0, 130).lastIndexOf('。'); return i > 30 ? t.slice(0, i + 1) : t.slice(0, 128) + '…'; };
const maps = picked.map(m => {
  const d = read(path.join(wm, m.slug + '.json'));
  const r = regionOf(d);
  const intel = (d.locations || []).length + [...(d.polygons || []), ...(d.lines || [])].filter(x => x.popup?.title).length;
  const { bbox, hasGeo, theme: _t, featured, status, ...rest } = m;
  const rel = new Set([...(m.related || []), ...theme.related.filter(p => p.includes(m.slug)).map(p => p.find(x => x !== m.slug))]);
  rest.related = [...rel].filter(x => picked.some(q => q.slug === x));
  return { ...rest, summary: whole(d.infoPanel?.paragraphs?.[0] || rest.summary), title: d.meta?.title || m.title, region: r.b, table: r.table, intel };
});
fs.writeFileSync(path.join(root, 'public/data.json'), JSON.stringify({ subtitle: theme.subtitle, categories: theme.themes, series: idx.seriesLabels, tour: theme.tour, maps }));
fs.copyFileSync(path.join(yr, 'public/bases.json'), path.join(root, 'public/bases.json'));
console.log(`rewind: ${maps.length} 張（隱藏 ${idx.maps.length - maps.length}），沙盤 ${maps.filter(m => m.table).length}、全球尺度 ${maps.filter(m => !m.table).length}`);
