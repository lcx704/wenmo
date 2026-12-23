/**
 * build-web.js —— 从桌面版源码生成「手机网页版 / PWA」到 web/
 * 用法：node scripts/build-web.js
 *
 * 复用的源码：src/renderer/{index.html,app.js,styles.css}、src/main/{ai.js,seed.js}
 * 网页版自有的手写文件：src/renderer/mobile.css、web/api-web.js、web/manifest.webmanifest、web/sw.js、web/icons/*
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'web');
const R = (...p) => path.join(ROOT, ...p);

fs.mkdirSync(OUT, { recursive: true });

// 1) 样式：桌面样式 + 手机适配（mobile.css 仅网页版加载）
fs.copyFileSync(R('src/renderer/styles.css'), path.join(OUT, 'styles.css'));
fs.copyFileSync(R('src/renderer/mobile.css'), path.join(OUT, 'mobile.css'));

// 2) 渲染逻辑（window.api 由 api-web.js 提供；末尾注册 service worker）
let app = fs.readFileSync(R('src/renderer/app.js'), 'utf8');
app += `\n/* 手机网页版：注册 Service Worker（离线缓存壳，AI 调用仍走网络） */\n` +
  `if ('serviceWorker' in navigator) {\n` +
  `  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });\n` +
  `}\n`;
fs.writeFileSync(path.join(OUT, 'app.js'), app);

// 3) 页面：注入 PWA meta、mobile.css 与脚本顺序
let html = fs.readFileSync(R('src/renderer/index.html'), 'utf8');
const headInject = `</title>
<meta name="theme-color" content="#0E0E0C">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="文墨灵泉">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/icon-192.png">`;
html = html.replace('</title>', headInject);
html = html.replace('<link rel="stylesheet" href="styles.css">',
  '<link rel="stylesheet" href="styles.css">\n<link rel="stylesheet" href="mobile.css">');
html = html.replace('<script src="app.js"></script>',
  '<script src="data.js"></script>\n<script src="api-web.js"></script>\n<script src="ai-web.js"></script>\n<script src="app.js"></script>');
if (!html.includes('api-web.js')) throw new Error('index.html 注入脚本失败');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// 4) AI 核心：直接复用 src/main/ai.js（浏览器自带 fetch，config 用 window.__cfg）
let ai = fs.readFileSync(R('src/main/ai.js'), 'utf8');
ai = ai.replace("const config = require('./config');", 'const config = window.__cfg;');
ai = ai.replace('module.exports = { webSearch, replace, organize, deconstruct, testAI, testSearch };',
  'window.__AI = { webSearch, replace, organize, deconstruct, testAI, testSearch };');
if (ai.includes('require(') || ai.includes('module.exports')) throw new Error('ai.js 仍有 Node 依赖');
fs.writeFileSync(path.join(OUT, 'ai-web.js'), ai);

// 5) 内置语料 → data.js（100 条内置素材）
const seed = require(R('src/main/seed.js'));
fs.writeFileSync(path.join(OUT, 'data.js'),
  '/* 由 scripts/build-web.js 生成：内置 ' + seed.materials().length + ' 条素材 */\nwindow.__SEED_MATERIALS = ' +
  JSON.stringify(seed.materials()) + ';\n');

const files = fs.readdirSync(OUT).sort();
console.log('web/ built:', files.join(', '));
