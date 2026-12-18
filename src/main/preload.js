/** preload.js —— v0.1.0 第一轮：仅素材库 API */
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('api', {
  matList: (c, k) => call('mat:list', c, k),
  matCats: () => call('mat:cats'),
  matCreate: p => call('mat:create', p),
  matUpdate: (id, p) => call('mat:update', id, p),
  matDelete: id => call('mat:delete', id),
  seedLoad: () => call('seed:load'),
  stats: () => call('stats:all'),
});
