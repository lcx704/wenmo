/** main.js —— v1.0.0 第二轮：加入描写替换 + 联网整理。拆书第三轮加入。 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const db = require('./db');
const config = require('./config');
const ai = require('./ai');
const seed = require('./seed');
let mainWindow = null;
function createWindow() {
  mainWindow = new BrowserWindow({ width: 1240, height: 820, title: '文墨资库', backgroundColor: '#F7F4EC',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.setMenuBarVisibility(false);
}
app.whenReady().then(async () => {
  if (process.env.WC_USER_DATA) app.setPath('userData', process.env.WC_USER_DATA);
  await db.init(app.getPath('userData')); config.init(app.getPath('userData'));
  registerIpc(); createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
function reply(ch, fn) {
  ipcMain.handle(ch, async (_e, ...a) => {
    try { return { ok: true, data: await fn(...a) }; } catch (err) { console.error(`[IPC ${ch}]`, err); return { ok: false, error: err.message }; }
  });
}
function registerIpc() {
  reply('mat:list', (c, k) => db.listMaterials(c, k));
  reply('mat:cats', () => db.materialCategories());
  reply('mat:create', p => db.createMaterial(p));
  reply('mat:update', (id, p) => db.updateMaterial(id, p));
  reply('mat:delete', id => db.deleteMaterial(id));
  // 第二轮：描写替换
  reply('rep:list', () => db.listReplacements());
  reply('rep:gen', (o, s) => ai.replace(o, s));
  reply('rep:save', p => db.saveReplacement(p));
  reply('rep:delete', id => db.deleteReplacement(id));
  // 第二轮：联网搜索 + AI 整理 + 配置
  reply('search:web', q => ai.webSearch(q));
  reply('search:organize', (q, d) => ai.organize(q, d));
  reply('cfg:get', () => config.get());
  reply('cfg:save', p => config.save(p));
  reply('cfg:testAI', () => ai.testAI());
  reply('cfg:testSearch', () => ai.testSearch());
  reply('seed:load', () => db.countAll().materials === 0 ? seed.load(db) : { count: 0 });
  reply('stats:all', () => db.countAll());
}
