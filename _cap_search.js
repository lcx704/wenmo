const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, 'assets', 'screenshots');
const db = require('./src/main/db'), config = require('./src/main/config'), ai = require('./src/main/ai'), seed = require('./src/main/seed');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const reply = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.message }; } });
let win;
async function snap(name) {
  const b = win.getBounds(); await win.setBounds({ ...b, width: b.width + 1 }); await wait(120); await win.setBounds(b); await wait(250);
  fs.writeFileSync(path.join(OUT, name + '.png'), (await win.webContents.capturePage()).toPNG());
  console.log('saved', name);
}
app.whenReady().then(async () => {
  const dir = path.join(__dirname, '.capdata2'); fs.mkdirSync(dir, { recursive: true });
  await db.init(dir); config.init(dir);
  config.save({ aiEndpoint: 'https://api.deepseek.com/v1', aiKey: '', model: 'deepseek-chat', searchEndpoint: 'https://api.tavily.com/search', searchKey: '', demoMode: true });
  seed.load(db);
  reply('mat:list', (c, k) => db.listMaterials(c, k)); reply('mat:cats', () => db.materialCategories());
  reply('mat:create', p => db.createMaterial(p)); reply('mat:update', (id, p) => db.updateMaterial(id, p)); reply('mat:delete', id => db.deleteMaterial(id));
  reply('rep:list', () => db.listReplacements()); reply('rep:gen', (o, s) => ai.replace(o, s)); reply('rep:save', p => db.saveReplacement(p)); reply('rep:delete', id => db.deleteReplacement(id));
  reply('search:web', q => ai.webSearch(q)); reply('search:organize', (q, d) => ai.organize(q, d));
  reply('cfg:get', () => config.get()); reply('cfg:save', p => config.save(p)); reply('cfg:testAI', () => ai.testAI()); reply('cfg:testSearch', () => ai.testSearch());
  reply('book:list', () => db.listBooks()); reply('book:get', id => db.getBook(id)); reply('book:deconstruct', (t, a, n) => ai.deconstruct(t, a, n)); reply('book:save', p => db.saveBook(p)); reply('book:delete', id => db.deleteBook(id));
  reply('seed:load', () => seed.load(db)); reply('stats:all', () => db.countAll());
  win = new BrowserWindow({ width: 1366, height: 860, show: false, webPreferences: { preload: path.join(__dirname, 'src', 'main', 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  await win.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
  await win.webContents.insertCSS('.view.active{animation:none!important}');
  await wait(600);
  await win.webContents.executeJavaScript("document.querySelector('#topNav [data-view=\"search\"]').click()"); await wait(300);
  await win.webContents.executeJavaScript("document.getElementById('webQuery').value='端午 五彩绳 习俗 讲究'; document.getElementById('webSearchBtn').click()");
  for (let i = 0; i < 30; i++) { if (await win.webContents.executeJavaScript("!!document.querySelector('.src-card')").catch(() => false)) break; await wait(300); }
  await wait(300); await snap('08_联网搜资料');
  await win.webContents.executeJavaScript("document.querySelector('.src-card').click()"); await wait(400); await snap('09_检索结果_放大');
  await win.webContents.executeJavaScript("closeViewer()"); await wait(200);
  await win.webContents.executeJavaScript("document.getElementById('organizeBtn').click()");
  for (let i = 0; i < 40; i++) { if (await win.webContents.executeJavaScript("!!document.getElementById('orgCardItem')").catch(() => false)) break; await wait(300); }
  await wait(300); await snap('10_整理资料卡');
  await win.webContents.executeJavaScript("document.getElementById('orgCardItem').click()"); await wait(400); await snap('11_资料卡_放大');
  app.quit();
}).catch(e => { console.error('FAIL', e); app.quit(); });
