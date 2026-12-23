/**
 * api-web.js —— 手机网页版 / PWA 的 window.api 实现
 * 接口签名与 Electron 的 preload.js 一致，统一返回 { ok, data } / { ok, error }。
 * 数据存本机浏览器 localStorage（等价于桌面版的本地 SQLite，换设备不互通）；
 * AI 与搜索直接复用 ai-web.js（window.__AI）访问 DeepSeek / Tavily，Key 只存在本机。
 */
(function () {
  // 兼容旧浏览器：AbortSignal.timeout
  if (typeof AbortSignal !== 'undefined' && !AbortSignal.timeout) {
    AbortSignal.timeout = function (ms) {
      const c = new AbortController();
      setTimeout(() => { try { c.abort(); } catch (e) {} }, ms);
      return c.signal;
    };
  }

  const KEY = 'wmlq.v1';
  const DEFAULTS = {
    aiEndpoint: 'https://api.deepseek.com/v1', aiKey: '', model: 'deepseek-chat',
    searchEndpoint: 'https://api.tavily.com/search', searchKey: '', demoMode: false,
  };
  const empty = () => ({ materials: [], replacements: [], books: [], cfg: Object.assign({}, DEFAULTS), seq: { materials: 1, replacements: 1, books: 1 } });
  let store = empty();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.materials)) {
      store = Object.assign(empty(), raw);
      store.cfg = Object.assign({}, DEFAULTS, raw.cfg || {});
      store.seq = Object.assign({ materials: 1, replacements: 1, books: 1 }, raw.seq || {});
    }
  } catch (e) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  const now = () => new Date().toISOString();
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // ---- AI 核心（ai-web.js）使用的配置对象 ----
  window.__cfg = {
    get() { return Object.assign({}, DEFAULTS, store.cfg); },
    save(patch) { store.cfg = Object.assign({}, this.get(), patch || {}); persist(); return this.get(); },
    DEFAULTS,
  };

  // ================= 与 db.js 对应的本地数据操作 =================
  function listMaterials(category, keyword) {
    let list = store.materials.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    if (category && category !== '全部') list = list.filter((m) => m.category === category);
    const kw = String(keyword || '').trim().toLowerCase();
    if (kw) list = list.filter((m) => [m.title, m.content, m.tags, m.source].some((v) => String(v || '').toLowerCase().includes(kw)));
    return clone(list);
  }
  function materialCategories() {
    const map = {};
    store.materials.forEach((m) => { const c = m.category || '其他'; map[c] = (map[c] || 0) + 1; });
    return Object.keys(map).map((category) => ({ category, n: map[category] })).sort((a, b) => b.n - a.n);
  }
  function createMaterial(p) {
    const id = store.seq.materials++;
    store.materials.push({
      id, title: p.title || '未命名素材', category: p.category || '其他',
      tags: JSON.stringify(Array.isArray(p.tags) ? p.tags : []), content: p.content || '',
      source: p.source || '', created_at: now(),
    });
    persist(); return { id };
  }
  function updateMaterial(id, p) {
    const m = store.materials.find((x) => x.id === id);
    if (m) {
      m.title = p.title; m.category = p.category;
      m.tags = JSON.stringify(Array.isArray(p.tags) ? p.tags : []);
      m.content = p.content || ''; m.source = p.source || '';
    }
    persist(); return { id };
  }
  function deleteMaterial(id) { store.materials = store.materials.filter((x) => x.id !== id); persist(); return { id }; }

  function listReplacements() { return clone(store.replacements.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1))); }
  function saveReplacement(p) {
    const id = store.seq.replacements++;
    store.replacements.push({ id, original: p.original || '', style: p.style || '', result: p.result || '', note: p.note || '', created_at: now() });
    persist(); return { id };
  }
  function deleteReplacement(id) { store.replacements = store.replacements.filter((x) => x.id !== id); persist(); return { id }; }

  function listBooks() {
    return clone(store.books.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((b) => ({ id: b.id, title: b.title, author: b.author, genre: b.genre, theme: b.theme, created_at: b.created_at })));
  }
  function getBook(id) { const b = store.books.find((x) => x.id === id); return b ? clone(b) : null; }
  function saveBook(p) {
    const id = store.seq.books++;
    store.books.push({
      id, title: p.title, author: p.author || '', genre: p.genre || '',
      writing_ideas: JSON.stringify(p.writingIdeas || []), worldview: p.worldview || '',
      arcs: JSON.stringify(p.arcs || []), theme: p.theme || '',
      mindmap: JSON.stringify(p.mindmap || {}), characters: JSON.stringify(p.characters || []),
      qa: JSON.stringify(p.coreQA || p.qa || []), created_at: now(),
    });
    persist(); return { id };
  }
  function deleteBook(id) { store.books = store.books.filter((x) => x.id !== id); persist(); return { id }; }

  function countAll() {
    return { materials: store.materials.length, replacements: store.replacements.length, books: store.books.length };
  }

  // 与 Electron 主进程 seed:load 相同语义：库里没有素材时才载入内置语料（跳过同名）
  function seedLoad() {
    if (store.materials.length > 0) return { count: 0 };
    let added = 0;
    for (const m of (window.__SEED_MATERIALS || [])) { createMaterial(m); added++; }
    return { count: added };
  }

  // ================= 统一包装：{ ok, data } / { ok, error } =================
  const wrap = (fn) => async (...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  };
  const AI = () => window.__AI || {};

  window.api = {
    matList: wrap((c, k) => listMaterials(c, k)),
    matCats: wrap(() => materialCategories()),
    matCreate: wrap((p) => createMaterial(p)),
    matUpdate: wrap((id, p) => updateMaterial(id, p)),
    matDelete: wrap((id) => deleteMaterial(id)),
    repList: wrap(() => listReplacements()),
    repGen: wrap((o) => AI().replace(o)),
    repSave: wrap((p) => saveReplacement(p)),
    repDelete: wrap((id) => deleteReplacement(id)),
    webSearch: wrap((q) => AI().webSearch(q)),
    organize: wrap((q, d) => AI().organize(q, d)),
    getCfg: wrap(() => window.__cfg.get()),
    saveCfg: wrap((p) => window.__cfg.save(p)),
    testAI: wrap(() => AI().testAI()),
    testSearch: wrap(() => AI().testSearch()),
    bookList: wrap(() => listBooks()),
    bookGet: wrap((id) => getBook(id)),
    deconstruct: wrap((t, a, n) => AI().deconstruct(t, a, n)),
    bookSave: wrap((p) => saveBook(p)),
    bookDelete: wrap((id) => deleteBook(id)),
    seedLoad: wrap(() => seedLoad()),
    stats: wrap(() => countAll()),
  };

  // 首次打开（本机还没有数据）：自动载入内置 100 条素材，打开就有内容可看
  try {
    if (!localStorage.getItem(KEY)) {
      for (const m of (window.__SEED_MATERIALS || [])) createMaterial(m);
      persist();
    }
  } catch (e) {}
})();
