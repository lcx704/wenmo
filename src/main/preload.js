/** preload.js —— v1.0.0 第二轮：加入描写替换 / 联网整理 / 配置 API */
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('api', {
  matList: (c, k) => call('mat:list', c, k),
  matCats: () => call('mat:cats'),
  matCreate: p => call('mat:create', p),
  matUpdate: (id, p) => call('mat:update', id, p),
  matDelete: id => call('mat:delete', id),
  repList: () => call('rep:list'),
  repGen: (o, s) => call('rep:gen', o, s),
  repSave: p => call('rep:save', p),
  repDelete: id => call('rep:delete', id),
  webSearch: q => call('search:web', q),
  organize: (q, d) => call('search:organize', q, d),
  getCfg: () => call('cfg:get'),
  saveCfg: p => call('cfg:save', p),
  testAI: () => call('cfg:testAI'),
  testSearch: () => call('cfg:testSearch'),
  seedLoad: () => call('seed:load'),
  stats: () => call('stats:all'),
});
