// 把 vite 輸出的 JS/CSS 內嵌成單一 index.html（可離線、file:// 直接開啟）
import fs from 'node:fs';
const dir = new URL('../.vite-out/', import.meta.url);
let html = fs.readFileSync(new URL('index.html', dir), 'utf8');
const js = fs.readFileSync(new URL('app.js', dir), 'utf8').replace(/<\/script/g, '<\\/script');
const css = fs.readFileSync(new URL('app.css', dir), 'utf8');
html = html.replace(/<script[^>]*src="[^"]*app\.js"[^>]*><\/script>/, '').replace(/<link[^>]*href="[^"]*app\.css"[^>]*>/, '');
html = html.replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<script type="module">${js}</script></body>`);
fs.writeFileSync(new URL('../.vite-out/out.html', import.meta.url), html);
fs.mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../dist/index.html', import.meta.url), html);
fs.rmSync(new URL('../.vite-out/out.html', import.meta.url));
console.log('dist/index.html', (html.length / 1024 / 1024).toFixed(2), 'MB');
