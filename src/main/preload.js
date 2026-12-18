/**
 * preload.js —— 安全桥接层，contextBridge 只暴露必要方法。
 */
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
contextBridge.exposeInMainWorld('api', {
  matList: (c, k) => call('mat:list', c, k),
  matCats: () => call('mat:cats'),
  matCreate: (p) => call('mat:create', p),
  matUpdate: (id, p) => call('mat:update', id, p),
  matDelete: (id) => call('mat:delete', id),
  repList: () => call('rep:list'),
  repGen: (o, s) => call('rep:gen', o, s),
  repSave: (p) => call('rep:save', p),
  repDelete: (id) => call('rep:delete', id),
  webSearch: (q) => call('search:web', q),
  organize: (q, d) => call('search:organize', q, d),
  getCfg: () => call('cfg:get'),
  saveCfg: (p) => call('cfg:save', p),
  testAI: () => call('cfg:testAI'),
  testSearch: () => call('cfg:testSearch'),
  bookList: () => call('book:list'),
  bookGet: (id) => call('book:get', id),
  deconstruct: (t, a, n) => call('book:deconstruct', t, a, n),
  bookSave: (p) => call('book:save', p),
  bookDelete: (id) => call('book:delete', id),
  seedLoad: () => call('seed:load'),
  stats: () => call('stats:all'),
});
