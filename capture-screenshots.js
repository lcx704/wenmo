/** 开发辅助脚本（非交付物）：点击真实导航切换视图并截图，逐页验证。 */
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
async function snap(name) {
  // 强制重绘：改窗口尺寸再改回，触发合成器刷新
  const b = win.getBounds();
  await win.setBounds({ ...b, width: b.width + 1 });
  await wait(120);
  await win.setBounds(b);
  await wait(200);
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
  const active = await win.webContents.executeJavaScript("document.querySelector('.view.active')?.id").catch(() => '?');
  const firstText = await win.webContents.executeJavaScript("(document.querySelector('.view.active .page-head h2, .view.active .hero-title')?.textContent||'').trim().slice(0,20)").catch(() => '');
  console.log(`saved ${name} | active=${active} | head="${firstText}"`);
}
async function go(sel) {
  const ok = await win.webContents.executeJavaScript(`(()=>{const el=document.querySelector('${sel}'); if(!el)return false; el.click(); return true;})()`).catch(() => false);
  await wait(450);
  if (!ok) console.log('  !! not found:', sel);
}
async function run() {
  const dir = path.join(__dirname, '.capdata'); fs.mkdirSync(dir, { recursive: true });
  await db.init(dir); config.init(dir);
  if (db.countAll().materials === 0) seed.load(db);
  ipc();
  win = new BrowserWindow({ width: 1366, height: 860, show: false, webPreferences: {
    preload: path.join(__dirname, 'src', 'main', 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  await win.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
  // 仅禁用动画，不碰 opacity/display（否则会破坏视图切换的渲染）
  await win.webContents.insertCSS('#view-home.active{animation:none!important}.view.active{animation:none!important}');
  await wait(700);
  await snap('00_首页');
  await go('#topNav [data-view="library"]'); await snap('01_素材库');
  await go('#topNav [data-view="replace"]'); await snap('02_描写替换');
  await go('#topNav [data-view="search"]'); await snap('03_联网搜资料');
  await go('#topNav [data-view="books"]'); await snap('04_拆书');
  await go('.settings-link'); await snap('05_设置');

  // 拆书结果页（从首页书卡进入）
  await go('.brand'); await wait(300);
  // 直接用拆书页表单触发，避免书卡点击的时序问题
  await go('#topNav [data-view="books"]');
  await win.webContents.executeJavaScript("document.getElementById('bkTitle').value='红楼梦';document.getElementById('bkAuthor').value='曹雪芹';document.getElementById('bkNote').value='大家族的兴衰';document.getElementById('bkDeconstructBtn').click()").catch(()=>{});
  for (let i=0;i<30;i++){
    const ok=await win.webContents.executeJavaScript("!!document.querySelector('#bookDetail .arc-card')").catch(()=>false);
    if(ok)break; await wait(250);
  }
  await snap('06_拆书结果');
  await win.webContents.executeJavaScript("document.querySelectorAll('#bookDetail .arc-head').forEach(h=>h.click())").catch(()=>{});
  await wait(250);
  await snap('07_思维导图');
  app.quit();
}
app.whenReady().then(run).catch(e => { console.error('CAPTURE FAIL', e); app.quit(); });
