/**
 * main.js —— Electron 主进程入口（文墨灵泉）
 * 迭代：v0.1.0 素材库；v1.0.0 描写替换+联网整理；v2.2.0 拆书+思维导图。
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const db = require('./db');
const config = require('./config');
const ai = require('./ai');
const seed = require('./seed');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240, height: 820, minWidth: 1000, minHeight: 640,
    title: '文墨灵泉', backgroundColor: '#F7F4EC',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.setMenuBarVisibility(false);
}

app.whenReady().then(async () => {
  if (process.env.WC_USER_DATA) app.setPath('userData', process.env.WC_USER_DATA);
  await db.init(app.getPath('userData'));
  config.init(app.getPath('userData'));
  registerIpc();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

function reply(ch, fn) {
  ipcMain.handle(ch, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (err) { console.error(`[IPC ${ch}]`, err); return { ok: false, error: err.message || String(err) }; }
  });
}

function registerIpc() {
  // 素材库
  reply('mat:list', (cat, kw) => db.listMaterials(cat, kw));
  reply('mat:cats', () => db.materialCategories());
  reply('mat:create', (p) => db.createMaterial(p));
  reply('mat:update', (id, p) => db.updateMaterial(id, p));
  reply('mat:delete', (id) => db.deleteMaterial(id));

  // 描写替换
  reply('rep:list', () => db.listReplacements());
  reply('rep:gen', async (original, style) => ai.replace(original, style));
  reply('rep:save', (p) => db.saveReplacement(p));
  reply('rep:delete', (id) => db.deleteReplacement(id));

  // 联网搜索 + AI 整理
  reply('search:web', (q) => ai.webSearch(q));
  reply('search:organize', (q, data) => ai.organize(q, data));
  reply('cfg:get', () => config.get());
  reply('cfg:save', (p) => config.save(p));
  reply('cfg:testAI', () => ai.testAI());
  reply('cfg:testSearch', () => ai.testSearch());

  // 拆书
  reply('book:list', () => db.listBooks());
  reply('book:get', (id) => db.getBook(id));
  reply('book:deconstruct', (title, author, note) => ai.deconstruct(title, author, note));
  reply('book:save', (p) => db.saveBook(p));
  reply('book:delete', (id) => db.deleteBook(id));

  // 示例数据 / 统计
  reply('seed:load', () => {
    if (db.countAll().materials === 0) return seed.load(db);
    return { count: 0 };
  });
  reply('stats:all', () => db.countAll());
}
