/** 开发辅助脚本（非交付物）：加载应用，切换视图截图到 assets/screenshots/ */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'assets', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const db = require('./src/main/db');
const config = require('./src/main/config');
const ai = require('./src/main/ai');
const seed = require('./src/main/seed');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const reply = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => {
  try { return { ok: true, data: await fn(...a) }; } catch (err) { return { ok: false, error: err.message }; }
});
function ipc() {
  reply('mat:list', (c, k) => db.listMaterials(c, k)); reply('mat:cats', () => db.materialCategories());
  reply('mat:create', p => db.createMaterial(p)); reply('mat:update', (id, p) => db.updateMaterial(id, p)); reply('mat:delete', id => db.deleteMaterial(id));
  reply('rep:list', () => db.listReplacements()); reply('rep:gen', (o, s) => ai.replace(o, s));
  reply('rep:save', p => db.saveReplacement(p)); reply('rep:delete', id => db.deleteReplacement(id));
  reply('search:web', q => ai.webSearch(q)); reply('search:organize', (q, d) => ai.organize(q, d));
  reply('cfg:get', () => config.get()); reply('cfg:save', p => config.save(p));
  reply('cfg:testAI', () => ai.testAI()); reply('cfg:testSearch', () => ai.testSearch());
  reply('book:list', () => db.listBooks()); reply('book:get', id => db.getBook(id));
  reply('book:deconstruct', (t, a, n) => ai.deconstruct(t, a, n)); reply('book:save', p => db.saveBook(p)); reply('book:delete', id => db.deleteBook(id));
  reply('seed:load', () => seed.load(db)); reply('stats:all', () => db.countAll());
}
let win;
async function snap(name) { fs.writeFileSync(path.join(OUT, name + '.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved', name); }
async function run() {
  const dir = path.join(__dirname, '.capdata'); fs.mkdirSync(dir, { recursive: true });
  await db.init(dir); config.init(dir);
  if (db.countAll().materials === 0) seed.load(db);
  ipc();
  win = new BrowserWindow({ width: 1240, height: 820, show: false, webPreferences: {
    preload: path.join(__dirname, 'src', 'main', 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  await win.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
  await win.webContents.insertCSS('*{animation:none!important;transition:none!important;opacity:1!important}');
  await wait(700); await snap('00_首页');

  // 素材库
  await win.webContents.executeJavaScript("state.currentView='library'; switchView('library')").catch(() => {});
  await wait(500); await snap('01_素材库');

  // 描写替换
  await win.webContents.executeJavaScript("window.__switchView ? window.__switchView('replace') : (state.currentView='replace', switchView('replace'))").catch(async () => {
    await win.webContents.executeJavaScript("switchView('replace')");
  });
  await wait(300);
  await win.webContents.executeJavaScript("document.getElementById('repOriginal').value='他愣了一下'; document.getElementById('repGenBtn').click()");
  await wait(1200); await snap('02_描写替换');

  // 联网搜资料
  await win.webContents.executeJavaScript("state.currentView='search'; switchView('search'); document.getElementById('webQuery').value='宋代科举制度'; document.getElementById('webSearchBtn').click()").catch(() => {});
  await wait(900); await snap('03_联网搜资料');

  // 拆书
  await win.webContents.executeJavaScript("state.currentView='books'; switchView('books'); document.getElementById('bkTitle').value='庆余年'; document.getElementById('bkAuthor').value='猫腻'; document.getElementById('bkDeconstructBtn').click()").catch(() => {});
  await wait(600);
  for (let i = 0; i < 30; i++) {
    const ready = await win.webContents.executeJavaScript("!!document.querySelector('#bookDetail .arc-card')").catch(() => false);
    if (ready) break;
    await wait(300);
  }
  await wait(400);
  await snap('04_拆书分析');
  await win.webContents.executeJavaScript("document.querySelectorAll('#bookDetail .arc-head').forEach(h=>h.click())").catch(() => {});
  await wait(300);
  await snap('05_拆书_副本与思维导图');
  app.quit();
}
app.whenReady().then(run).catch(e => { console.error('CAPTURE FAIL', e); app.quit(); });
