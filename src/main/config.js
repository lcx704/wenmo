/**
 * config.js —— 本地配置（AI + 搜索 API），仅存本机，不入库不上传。
 */
const path = require('path');
const fs = require('fs');
let configPath = null;
const DEFAULTS = {
  aiEndpoint: 'https://api.deepseek.com/v1',
  aiKey: '',
  model: 'deepseek-chat',
  searchEndpoint: 'https://api.tavily.com/search',
  searchKey: '',
  demoMode: false,
};
function init(userDataPath) {
  fs.mkdirSync(userDataPath, { recursive: true });
  configPath = path.join(userDataPath, 'config.json');
  if (!fs.existsSync(configPath)) save(DEFAULTS);
  return get();
}
function get() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(configPath, 'utf-8')) }; }
  catch (e) { return { ...DEFAULTS }; }
}
function save(patch) {
  const merged = { ...get(), ...patch };
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}
module.exports = { init, get, save, DEFAULTS };
