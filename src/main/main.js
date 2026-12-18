/** main.js —— v0.1.0 第一轮：素材库数据闭环。AI/联网/拆书后续迭代加入。 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const db = require('./db');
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
  await db.init(app.getPath('userData'));
  registerIpc(); createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
function reply(ch, fn) {
  ipcMain.handle(ch, async (_e, ...a) => {
    try { return { ok: true, data: await fn(...a) }; } catch (err) { return { ok: false, error: err.message }; }
  });
}
function registerIpc() {
  reply('mat:list', (c, k) => db.listMaterials(c, k));
  reply('mat:cats', () => db.materialCategories());
  reply('mat:create', p => db.createMaterial(p));
  reply('mat:update', (id, p) => db.updateMaterial(id, p));
  reply('mat:delete', id => db.deleteMaterial(id));
  reply('seed:load', () => db.countAll().materials === 0 ? seed.load(db) : { count: 0 });
  reply('stats:all', () => db.countAll());
}
