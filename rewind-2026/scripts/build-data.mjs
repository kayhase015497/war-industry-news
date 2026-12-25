// 產生 public/data.json。分類、精選、戰役鏈沿用 year-review-2026 的 manifest（單一維護點）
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
const stats = read(path.join(yr, 'public/stats.json'));

// 摘要收在完整句子，不截在句中
const whole = t => { if (t.length <= 130) return t; const i = t.slice(0, 130).lastIndexOf('。'); return i > 30 ? t.slice(0, i + 1) : t.slice(0, 128) + '…'; };
const maps = idx.maps.map(m => {
  const d = read(path.join(wm, m.slug + '.json'));
  const r = regionOf(d);
  const intel = (d.locations || []).length + [...(d.polygons || []), ...(d.lines || [])].filter(x => x.popup?.title).length;
  const { bbox, hasGeo, theme, ...rest } = m;
  return { ...rest, summary: whole(d.infoPanel?.paragraphs?.[0] || rest.summary), title: d.meta?.title || m.title, region: r.b, table: r.table, intel };
});
fs.writeFileSync(path.join(root, 'public/data.json'), JSON.stringify({ categories: idx.categories, series: idx.seriesLabels, stats, maps }));
fs.copyFileSync(path.join(yr, 'public/bases.json'), path.join(root, 'public/bases.json'));
console.log(`rewind: ${maps.length} 張，沙盤 ${maps.filter(m => m.table).length}、全球戰區 ${maps.filter(m => !m.table).length}`);
