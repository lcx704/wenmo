/**
 * app.js —— 渲染进程主逻辑（文墨灵泉）
 * 四模块：素材库 / 描写替换 / 联网搜资料 / 拆书分析。
 * 渲染层不直接访问数据库，全部经 window.api（preload）。
 */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const state = { cat: '全部', kw: '', materials: [], cats: [] };

const CAT_COLORS = { '神话传说': '#7B4FA8', '民俗风情': '#C0392B', '江湖宗门': '#2C6E63',
  '历史制度': '#8A6116', '异能设定': '#1B6E9C', '描写素材': '#B5476B', '写作技法': '#B06A2C', '其他': '#6C757D' };

/* ---------- 通用 ---------- */
let toastTimer;
function toast(msg, type = 'ok') {
  $$('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = `toast ${type}`; el.textContent = (type === 'ok' ? '✓ ' : '⚠ ') + msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 2600);
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
let modalCb = null;
function confirmBox(title, body, cb) {
  $('#modalTitle').textContent = title; $('#modalBody').textContent = body;
  modalCb = cb; $('#modalMask').classList.add('show');
}
$('#modalCancel').onclick = () => { $('#modalMask').classList.remove('show'); modalCb = null; };
$('#modalOk').onclick = async () => { $('#modalMask').classList.remove('show'); const cb = modalCb; modalCb = null; if (cb) await cb(); };

/* 放大查看弹层 */
function openViewer(html) { $('#viewerBody').innerHTML = html; $('#viewerMask').classList.add('show'); }
function closeViewer() { $('#viewerMask').classList.remove('show'); }
$('#viewerClose').onclick = closeViewer;
$('#viewerMask').onclick = (e) => { if (e.target === $('#viewerMask')) closeViewer(); };
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('#matReaderMask').classList.contains('show')) closeMatRead();
  else if ($('#viewerMask').classList.contains('show')) closeViewer();
});

/* 素材阅读卡：点素材卡后以卡片形式展开全文阅读 */
function closeMatRead() { $('#matReaderMask').classList.remove('show'); }
function openMatRead(m) {
  let tags = []; try { tags = JSON.parse(m.tags || '[]'); } catch (e) {}
  const cat = m.category || '其他';
  const paras = String(m.content || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  $('#matReaderBody').innerHTML = `<div class="rd-top">
      <span class="rd-seal">${esc((cat || '素').slice(0, 1))}</span>
      <div><div class="rd-kicker">写作素材卡 · ${esc(cat)}</div><div class="rd-title">${esc(m.title)}</div></div>
    </div>
    <div class="rd-tags">
      <span class="tag" style="background:${CAT_COLORS[cat] || '#2C6E63'}">${esc(cat)}</span>
      ${tags.map(t => `<span class="kw">#${esc(t)}</span>`).join('')}
    </div>
    <div class="rd-body">${paras.length ? paras.map(x => `<p>${esc(x)}</p>`).join('') : '<p class="rd-empty">（暂无正文）</p>'}</div>
    <div class="rd-foot">
      <span class="rd-src">${m.source ? '来源：' + esc(m.source) : ''}</span>
      <div class="rd-actions">
        <button class="btn btn-primary btn-sm" id="rdEditBtn">✎ 编辑此条</button>
        <button class="btn btn-ghost btn-sm" id="rdCloseBtn">关闭</button>
      </div>
    </div>`;
  $('#matReaderMask').classList.add('show');
  $('#rdEditBtn').onclick = () => { closeMatRead(); openMatEdit(m.id); };
  $('#rdCloseBtn').onclick = closeMatRead;
}
$('#matReaderClose').onclick = closeMatRead;
$('#matReaderMask').onclick = (e) => { if (e.target === $('#matReaderMask')) closeMatRead(); };

const TITLES = {
  home: ['首页', ''], library: ['素材库', '分类检索你的写作资料'], matedit: ['素材详情', '编辑一条写作素材'],
  replace: ['描写替换', '把平淡的句子写得生动'], search: ['联网搜资料', '搜索并 AI 整理成资料卡入库'],
  books: ['拆书分析', '看懂一本书是怎么写的'], bookdetail: ['拆书结果', '写作思路 · 世界观 · 副本 · 思维导图'],
  settings: ['设置', 'AI / 搜索接口与演示数据'],
};
function switchView(v) {
  $$('.view').forEach(x => x.classList.remove('active'));
  const t = document.getElementById('view-' + v); if (t) t.classList.add('active');
  $$('#topNav .nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === v));
  if (v === 'library') renderLibrary();
  if (v === 'replace') renderFavs();
  if (v === 'books') renderBookList();
  if (v === 'settings') loadCfg();
  if (v === 'home') renderBookWall();
}
$$('#topNav .nav-item, .settings-link, .brand').forEach(n => n.onclick = () => { state.currentView = n.dataset.view; switchView(n.dataset.view); });
state.currentView = 'home';

/* ---------- 首页：八本书交错书脊 ---------- */
const FEATURED_BOOKS = [
  { title: '红楼梦', author: '曹雪芹', genre: '古典世情', cls: 'bc-1', note: '一个大家族的兴衰，写尽人情与秩序。' },
  { title: '活着', author: '余华', genre: '当代文学', cls: 'bc-2', note: '以最平的笔，写最重的命运。' },
  { title: '围城', author: '钱钟书', genre: '现代讽刺', cls: 'bc-3', note: '机智的比喻下，是人生的进退两难。' },
  { title: '平凡的世界', author: '路遥', genre: '现实主义', cls: 'bc-4', note: '普通人的奋斗，如何撑起时代。' },
  { title: '天官赐福', author: '墨香铜臭', genre: '仙侠', cls: 'bc-5', note: '神武大街的设定与宿命结构。' },
  { title: '魔道祖师', author: '墨香铜臭', genre: '仙侠', cls: 'bc-6', note: '双线叙事与正邪辨识的世界观。' },
  { title: '将进酒', author: '唐酒卿', genre: '古风权谋', cls: 'bc-7', note: '朝堂博弈与人物群像的铺陈。' },
  { title: '城南旧事', author: '林海音', genre: '童年叙事', cls: 'bc-8', note: '用孩子的眼睛，写出成长的告别。' },
];
function renderBookWall() {
  const wall = $('#bookWall');
  if (wall.dataset.ready) return;
  wall.innerHTML = FEATURED_BOOKS.map((b, i) => `<div class="book-card ${b.cls}" data-book="${i}" title="${esc(b.note)}">
    <span class="book-idx">${String(i + 1).padStart(2, '0')}</span>
    <span class="book-tag">${esc(b.genre)}</span>
    <div class="book-title">${esc(b.title)}</div>
    <div class="book-author">${esc(b.author)}</div>
    <div class="book-deco">${esc(b.title[0])}</div>
  </div>`).join('');
  wall.dataset.ready = '1';
  $$('#bookWall .book-card').forEach(c => c.onclick = () => quickDeconstruct(FEATURED_BOOKS[Number(c.dataset.book)]));
}
async function quickDeconstruct(book) {
  $('#bkTitle').value = book.title; $('#bkAuthor').value = book.author; $('#bkNote').value = book.note;
  state.currentView = 'books'; switchView('books');
  $('#bkDeconstructBtn').click();
}
$('#heroStartBtn').onclick = () => { state.currentView = 'books'; switchView('books'); };
const scrollToBooks = () => { const el = document.querySelector('#view-home .books-section'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
$('#heroBookBtn').onclick = scrollToBooks;
$('#hbScroll').onclick = scrollToBooks;
$('#globalSearchBtn').onclick = () => { state.currentView = 'search'; switchView('search'); };
$('#matAddBtn').onclick = () => openMatEdit(null);

/* ---------- 素材库 ---------- */
async function loadMaterials() {
  const [r, c] = await Promise.all([window.api.matList('全部', ''), window.api.matCats()]);
  if (r.ok) state.materials = r.data;
  if (c.ok) state.cats = c.data;
  renderChips(); renderLibrary();
}
function renderChips() {
  const cats = ['全部', ...state.cats.map(x => x.category)];
  $('#catChips').innerHTML = cats.map(cat => {
    const n = cat === '全部' ? state.materials.length : (state.cats.find(x => x.category === cat)?.n || 0);
    return `<button class="chip ${state.cat === cat ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}<span class="n">${n}</span></button>`;
  }).join('');
  $$('.chip').forEach(ch => ch.onclick = async () => {
    state.cat = ch.dataset.cat;
    const r = await window.api.matList(state.cat, state.kw);
    if (r.ok) state.materials = r.data;
    renderChips(); renderLibrary();
  });
}
function renderLibrary() {
  $('#matStat').textContent = `共 ${state.materials.length} 条素材`;
  const box = $('#matList');
  if (!state.materials.length) {
    box.innerHTML = `<div class="empty"><div class="icon">📚</div><h3>还没有素材</h3>
      <p>去「联网搜资料」搜一条并整理入库，或在设置里载入 100 条内置素材，也可以点右上角手动新增。</p></div>`;
    return;
  }
  box.innerHTML = `<div class="grid">${state.materials.map(m => {
    let tags = []; try { tags = JSON.parse(m.tags || '[]'); } catch (e) {}
    return `<div class="card mcard" data-id="${m.id}" style="border-top-color:${CAT_COLORS[m.category] || '#2C6E63'}">
      <h3>${esc(m.title)}</h3>
      <div class="meta"><span class="tag" style="background:${CAT_COLORS[m.category] || '#2C6E63'}">${esc(m.category)}</span><span>${esc(m.source || '')}</span></div>
      <div class="desc">${esc(m.content)}</div>
      <div class="foot">${tags.slice(0, 4).map(t => `<span class="kw">#${esc(t)}</span>`).join('')}</div>
    </div>`;
  }).join('')}</div>`;
  $$('.mcard').forEach(c => c.onclick = () => {
    const m = state.materials.find(x => x.id === Number(c.dataset.id));
    if (m) openMatRead(m);
  });
}
let searchTimer;
$('#matSearch').oninput = async (e) => {
  state.kw = e.target.value; clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const r = await window.api.matList(state.cat, state.kw);
    if (r.ok) { state.materials = r.data; renderLibrary(); }
  }, 200);
};
async function openMatEdit(id) {
  state.currentView = 'matedit'; switchView('matedit');
  $('#matDeleteBtn').style.display = id ? '' : 'none';
  if (!id) {
    $('#matId').value = ''; $('#matTitle').value = ''; $('#matTags').value = '';
    $('#matContent').value = ''; $('#matSource').value = ''; $('#matCategory').value = '神话传说';
    return;
  }
  const r = await window.api.matList('全部', '');
  const m = r.data.find(x => x.id === id); if (!m) return;
  $('#matId').value = m.id; $('#matTitle').value = m.title; $('#matCategory').value = m.category;
  let tags = []; try { tags = JSON.parse(m.tags || '[]'); } catch (e) {}
  $('#matTags').value = tags.join(','); $('#matContent').value = m.content; $('#matSource').value = m.source;
}
$('#matSaveBtn').onclick = async () => {
  const p = { title: $('#matTitle').value.trim() || '未命名素材', category: $('#matCategory').value,
    tags: $('#matTags').value.split(/[,，]/).map(s => s.trim()).filter(Boolean),
    content: $('#matContent').value, source: $('#matSource').value.trim() };
  const id = Number($('#matId').value);
  const r = id ? await window.api.matUpdate(id, p) : await window.api.matCreate(p);
  if (!r.ok) return toast(r.error, 'err');
  toast(id ? '已保存修改' : '素材已添加'); await loadMaterials();
  state.currentView = 'library'; switchView('library');
};
$('#matBackBtn').onclick = () => { state.currentView = 'library'; switchView('library'); };
$('#matDeleteBtn').onclick = () => {
  const id = Number($('#matId').value); if (!id) return;
  confirmBox('删除素材', '确定删除这条素材吗？不可恢复。', async () => {
    const r = await window.api.matDelete(id); if (!r.ok) return toast(r.error, 'err');
    toast('已删除'); await loadMaterials(); state.currentView = 'library'; switchView('library');
  });
};

/* ---------- 描写替换 ---------- */
async function renderFavs() {
  const r = await window.api.repList(); if (!r.ok) return;
  const box = $('#repFavList');
  if (!r.data.length) { box.innerHTML = '<div class="hint">还没有收藏。生成替换后点"收藏"保存到这里。</div>'; return; }
  box.innerHTML = r.data.slice(0, 12).map(x => `<div class="result-item" style="margin-bottom:8px">
    <div class="style-tag">${esc(x.style)} · 原句「${esc(x.original)}」</div>
    <div class="text">${esc(x.result)}</div>
    <button class="btn btn-danger btn-sm" data-del="${x.id}">删除</button></div>`).join('');
  $$('#repFavList [data-del]').forEach(b => b.onclick = async () => {
    const rr = await window.api.repDelete(Number(b.dataset.del));
    if (rr.ok) { toast('已删除'); renderFavs(); }
  });
}
$('#repGenBtn').onclick = async () => {
  const original = $('#repOriginal').value.trim();
  if (!original) return toast('请先输入要替换的词条', 'err');
  const btn = $('#repGenBtn'), box = $('#repResult');
  btn.disabled = true; btn.textContent = '生成中…';
  box.innerHTML = '<div class="status loading"><span class="spinner"></span><span>AI 正在整理替换词、替换句与代入情景…</span></div>';
  const r = await window.api.repGen(original);
  btn.disabled = false; btn.textContent = '✨ 生成替换';
  if (!r.ok) { box.innerHTML = `<div class="status error">⚠ ${esc(r.error)}<br>输入已保留，可检查设置后重试。</div>`; return toast(r.error, 'err'); }
  const list = Array.isArray(r.data) ? r.data : [];
  if (!list.length) { box.innerHTML = '<div class="status error">⚠ 没有返回结果，请重试</div>'; return; }
  const demoTag = list.some(x => x.demo) ? ' · ⚠ 演示数据（未配置 AI Key）' : '';
  box.innerHTML = `<div class="hint" style="margin-bottom:12px">共 ${list.length} 个词条${demoTag}</div>` + list.map((item, i) => {
    const words = item.words || [], sentences = item.sentences || [], scenes = item.scenes || [];
    return `<div class="rep-doc">
      <div class="rep-doc-h"><span class="rep-doc-tag">原词条</span><span class="rep-doc-word">${esc(item.word || '')}</span></div>
      <div class="rep-part">
        <div class="rep-part-h"><span class="rep-part-mark">壹</span>替换词<em>${words.length} 个</em></div>
        <div class="rep-words">${words.map(w => esc(w)).join('、')}</div>
      </div>
      <div class="rep-part">
        <div class="rep-part-h"><span class="rep-part-mark">贰</span>替换句<em>${sentences.length} 句</em></div>
        <ol class="rep-ol">${sentences.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      </div>
      <div class="rep-part">
        <div class="rep-part-h"><span class="rep-part-mark">叁</span>代入情景<em>${scenes.length} 条</em></div>
        <ol class="rep-ol">${scenes.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      </div>
      <button class="btn btn-ghost btn-sm rep-fav" data-fav="${i}">⭐ 收藏入库</button>
    </div>`;
  }).join('');
  $$('#repResult [data-fav]').forEach(b => b.onclick = async () => {
    const item = list[Number(b.dataset.fav)];
    const w = item.words || [], se = item.sentences || [], sc = item.scenes || [];
    const text = '【替换词】' + w.join('、') + '\n【替换句】\n' + se.map((x, k) => (k + 1) + '. ' + x).join('\n') +
      '\n【代入情景】\n' + sc.map((x, k) => (k + 1) + '. ' + x).join('\n');
    const rr = await window.api.repSave({ original: item.word || original, style: '替换词·替换句·代入情景', result: text,
      note: `共 ${w.length} 词 / ${se.length} 句 / ${sc.length} 情景` });
    if (rr.ok) { toast('已收藏'); renderFavs(); } else toast(rr.error, 'err');
  });
};

/* ---------- 联网搜资料 ---------- */
$('#webSearchBtn').onclick = async () => {
  const q = $('#webQuery').value.trim(); if (!q) return toast('请输入搜索关键词', 'err');
  const btn = $('#webSearchBtn'), box = $('#webResult');
  btn.disabled = true; btn.textContent = '搜索中…';
  box.innerHTML = '<div class="status loading"><span class="spinner"></span><span>正在联网检索…</span></div>';
  const r = await window.api.webSearch(q);
  btn.disabled = false; btn.textContent = '🌐 搜索';
  if (!r.ok) { box.innerHTML = `<div class="status error">⚠ ${esc(r.error)}</div>`; return toast(r.error, 'err'); }
  const demoTag = r.data.demo ? '<div class="hint" style="margin-bottom:10px">⚠ 内置语料演示（未配置搜索 Key）</div>' : '';
  const results = r.data.results || [];
  box.innerHTML = demoTag + `<div class="card panel"><h2 class="panel-h"><span class="dot"></span>检索结果<span class="ph-num">${results.length} 条 · 点卡片放大</span></h2>
    <div class="src-cards">${results.map((x, i) => `<div class="src-card" data-src="${i}">
      <div class="src-card-idx">资料 ${i + 1}</div>
      <div class="src-card-title">${esc(x.title || '（无标题）')}</div>
      <div class="src-card-snippet">${esc(x.content || '')}</div>
      <div class="src-card-more">点击放大查看 ▸</div>
    </div>`).join('')}</div>
    <div style="display:flex;align-items:center;gap:12px;margin-top:16px;flex-wrap:wrap">
      <button class="btn btn-cinnabar" id="organizeBtn">🧩 AI 整理成资料卡入库</button><span class="hint" id="orgStatus"></span>
    </div>
    <div id="orgCard"></div>
  </div>`;
  $$('#webResult .src-card').forEach(c => c.onclick = () => {
    const idx = Number(c.dataset.src); const x = results[idx] || {};
    openViewer(`<div class="vw-kicker">检索结果 · 资料 ${idx + 1}</div>
      <h3 class="vw-title">${esc(x.title || '（无标题）')}</h3>
      <div class="vw-body">${esc(x.content || '')}</div>
      ${x.url ? `<div class="vw-url">来源：${esc(x.url)}</div>` : ''}`);
  });
  $('#organizeBtn').onclick = async () => {
    const b = $('#organizeBtn'), st = $('#orgStatus');
    b.disabled = true; b.textContent = '整理中…'; st.textContent = 'AI 正在整理民俗说法与灵感点…';
    const o = await window.api.organize(q, r.data);
    b.disabled = false; b.textContent = '🧩 AI 整理成资料卡入库';
    if (!o.ok) { st.textContent = o.error; return toast(o.error, 'err'); }
    const card = o.data;
    const sv = await window.api.matCreate({ title: card.title, category: card.category, tags: card.tags,
      content: buildOrgText(card), source: card.demo ? 'AI 整理（演示数据）' : 'AI 整理' });
    if (!sv.ok) return toast(sv.error, 'err');
    st.textContent = '已入库，去素材库查看'; toast('资料卡已入库'); await loadMaterials();
    renderOrgCard(card);
  };
};

/* 资料卡 → 纯文本（存进素材库 content） */
function buildOrgText(c) {
  let t = c.summary || '';
  if (c.origin) t += '\n\n典籍出处：' + c.origin;
  if ((c.folklore || []).length) t += '\n\n民俗说法：\n' + c.folklore.map(x => '· ' + x).join('\n');
  if ((c.points || []).length) t += '\n\n写作要点：\n' + c.points.map(x => '· ' + x).join('\n');
  if ((c.inspiration || []).length) t += '\n\n小说灵感点：\n' + c.inspiration.map(x => '· ' + x).join('\n');
  if (c.usage) t += '\n\n写作用法：' + c.usage;
  return t;
}
/* 资料卡 → 放大查看的 HTML */
function orgCardHTML(c) {
  const li = (arr) => `<ul class="vw-list">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<div class="vw-kicker">写作资料卡 · 已入库</div>
    <h3 class="vw-title">${esc(c.title)}</h3>
    <div class="vw-tags"><span class="tag tag-soft">${esc(c.category)}</span>${(c.tags || []).map(t => `<span class="kw">#${esc(t)}</span>`).join('')}</div>
    <div class="vw-sec"><div class="vw-sec-h">概述</div><p>${esc(c.summary)}</p></div>
    ${c.origin ? `<div class="vw-sec"><div class="vw-sec-h">典籍出处 <small>一句话带过</small></div><p class="vw-origin">${esc(c.origin)}</p></div>` : ''}
    ${(c.folklore || []).length ? `<div class="vw-sec"><div class="vw-sec-h">民俗说法 <small>民间怎么说、怎么讲究</small></div>${li(c.folklore)}</div>` : ''}
    ${(c.points || []).length ? `<div class="vw-sec"><div class="vw-sec-h">写作要点</div>${li(c.points)}</div>` : ''}
    ${(c.inspiration || []).length ? `<div class="vw-sec vw-insp"><div class="vw-sec-h">小说灵感点 <small>可直接化成情节 / 设定</small></div>${li(c.inspiration)}</div>` : ''}
    ${c.usage ? `<div class="vw-sec"><div class="vw-sec-h">写作用法</div><p>${esc(c.usage)}</p></div>` : ''}`;
}
/* 整理后在检索页显示可点开的资料卡 */
function renderOrgCard(c) {
  const box = $('#orgCard'); if (!box) return;
  box.innerHTML = `<div class="org-card" id="orgCardItem">
    <div class="org-top"><span class="tag" style="background:#2C4A42">${esc(c.category)}</span><span class="org-badge">✓ 已入库</span></div>
    <div class="org-title">${esc(c.title)}</div>
    <div class="org-sum">${esc(c.summary)}</div>
    <div class="org-meta">
      <span>民俗说法<b>${(c.folklore || []).length}</b></span>
      <span>写作要点<b>${(c.points || []).length}</b></span>
      <span>小说灵感<b>${(c.inspiration || []).length}</b></span>
    </div>
    <div class="src-card-more">点击放大查看 ▸</div>
  </div>`;
  $('#orgCardItem').onclick = () => openViewer(orgCardHTML(c));
}

/* ---------- 拆书 ---------- */
async function renderBookList() {
  const r = await window.api.bookList(); if (!r.ok) return;
  const box = $('#bookList');
  if (!r.data.length) { box.innerHTML = '<div class="hint">还没有拆书卡。左边填一本书，AI 会帮你拆解。</div>'; return; }
  box.innerHTML = r.data.map(b => `<div class="result-item" style="margin-bottom:9px">
    <div style="font-weight:600">📖 ${esc(b.title)} <span class="hint">${esc(b.author || '')}</span></div>
    <div class="note">主题：${esc(b.theme || '—')}</div>
    <div style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-open="${b.id}">查看</button>
    <button class="btn btn-danger btn-sm" data-del="${b.id}">删除</button></div></div>`).join('');
  $$('#bookList [data-open]').forEach(b => b.onclick = () => openBook(Number(b.dataset.open)));
  $$('#bookList [data-del]').forEach(b => b.onclick = () => confirmBox('删除拆书卡', '确定删除？', async () => {
    const rr = await window.api.bookDelete(Number(b.dataset.del));
    if (rr.ok) { toast('已删除'); renderBookList(); }
  }));
}
$('#bkDeconstructBtn').onclick = async () => {
  const title = $('#bkTitle').value.trim(); if (!title) return toast('请填写书名', 'err');
  const author = $('#bkAuthor').value.trim(), note = $('#bkNote').value;
  const btn = $('#bkDeconstructBtn'); btn.disabled = true; btn.textContent = 'AI 拆解中…';
  const box = $('#bookDetail');
  box.innerHTML = `<div class="card panel"><div class="status loading"><span class="spinner"></span><span>AI 正在联网搜集资料并逐卷拆解（每卷都要讲透，约 30-90 秒），请稍候…</span></div></div>`;
  state.currentView = 'bookdetail'; switchView('bookdetail');
  const r = await window.api.deconstruct(title, author, note);
  btn.disabled = false; btn.textContent = '📖 开始拆解';
  if (!r.ok) { box.innerHTML = `<div class="card panel"><div class="status error">⚠ ${esc(r.error)}<br>输入已保留，可检查设置后重试。
    <button class="btn btn-ghost btn-sm" id="bkBack">返回</button></div></div>`; $('#bkBack').onclick = () => { state.currentView = 'books'; switchView('books'); }; return; }
  const d = r.data;
  renderBookDoc(d, true);
  $$('#bookDetail [data-arc]').forEach(h => h.onclick = () => h.parentElement.classList.toggle('open'));
  $('#bkBack2').onclick = () => { state.currentView = 'books'; switchView('books'); };
  $('#bkSave').onclick = async () => {
    const sv = await window.api.bookSave({ title, author, genre: '', writingIdeas: d.writingIdeas,
      worldview: d.worldview, characters: d.characters || [], arcs: d.arcs, theme: d.theme, mindmap: d.mindmap,
      coreQA: d.coreQA || [] });
    if (sv.ok) { toast('拆书卡已保存'); renderBookList(); state.currentView = 'books'; switchView('books'); }
    else toast(sv.error, 'err');
  };
};
function renderBookDoc(d, withSave, book) {
  const box = $('#bookDetail');
  const title = (book && book.title) || $('#bkTitle').value.trim() || '全书';
  const author = (book && book.author) || $('#bkAuthor').value.trim() || '';
  const demoTag = d.demo ? '<div class="demoband">◈ 演示数据 · 未配置 AI Key，以下为预置分析</div>' : '';
  const ideas = (d.writingIdeas || []).map((x,i)=>`<div class="idea-item"><span class="idea-n">${String(i+1).padStart(2,'0')}</span><span>${esc(x)}</span></div>`).join('');
  const chars = (d.characters || []).length ? `<div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>人物关系 <small>为什么能惺惺相惜 / 对立</small></div>
    <div class="char-grid">${d.characters.map(c=>`<div class="char-card"><div class="char-name">${esc(c.name)}${c.role?`<span class="char-role">${esc(c.role)}</span>`:''}</div><div class="char-note">${esc(c.note||'')}</div></div>`).join('')}</div></div>` : '';
  const arcs = (d.arcs || []).map((a,i)=>{
    const detail = a.detail || a.summary || '';
    const km = (a.keyMoments || []).length ? `<div class="arc-block"><div class="arc-block-h">关键情节 · 转折</div><ul class="arc-ul">${a.keyMoments.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    const mys = (a.mysteries || []).length ? `<div class="arc-block"><div class="arc-block-h">核心疑问 · 到底是怎么回事</div>${a.mysteries.map(m=>`<div class="arc-mys"><div class="arc-q"><span class="arc-qa">问</span>${esc(m.q)}</div><div class="arc-a"><span class="arc-qa">答</span>${esc(m.a)}</div></div>`).join('')}</div>` : '';
    const ac = (a.characters || []).length ? `<div class="arc-block"><div class="arc-block-h">本卷关键人物</div><ul class="arc-ul">${a.characters.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    return `<div class="arc-card"><div class="arc-head" data-arc="${i}">
      <span class="arc-idx">卷 ${String(i+1).padStart(2,'0')}</span><span class="arc-name">${esc(a.name)}</span><span class="arc-toggle">▾</span></div>
      <div class="arc-body">
        ${a.gist ? `<div class="arc-gist">${esc(a.gist)}</div>` : ''}
        ${detail ? `<div class="arc-block"><div class="arc-block-h">详细拆解 · 这一步是怎么写出来的</div><div class="arc-detail">${esc(detail)}</div></div>` : ''}
        ${km}${mys}${ac}
        ${a.meaning ? `<div class="arc-row"><b>表达的意思</b><span>${esc(a.meaning)}</span></div>` : ''}
        ${a.themeRelation ? `<div class="arc-row"><b>与主题的关系</b><span>${esc(a.themeRelation)}</span></div>` : ''}
      </div></div>`;
  }).join('');
  const saveBar = withSave
    ? '<div class="doc-actions"><button class="btn btn-primary" id="bkSave">◈ 存入我的拆书卡</button><button class="btn btn-ghost" id="bkBack2">返回</button></div>'
    : '<div class="doc-actions"><button class="btn btn-ghost" id="bkBack3">返回</button></div>';
  box.innerHTML = `<div class="book-doc">${demoTag}
    <div class="doc-head"><span class="doc-seal">拆</span><div><div class="doc-eyebrow">BOOK DECONSTRUCTION</div><h2>${esc(title)}</h2><div class="doc-author">${author?esc(author)+' · ':''}全书拆解</div></div></div>
    <div class="doc-theme"><span class="doc-label">全书主题 · THEME</span><p>${esc(d.theme)}</p></div>
    <div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>写作思路</div><div class="idea-list">${ideas}</div></div>
    <div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>世界观为何这样设定</div><p class="doc-prose">${esc(d.worldview)}</p></div>
    ${(d.coreQA || []).length ? `<div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>全书核心疑问 <small>逐个讲清</small></div>${d.coreQA.map(x => `<div class="arc-mys"><div class="arc-q"><span class="arc-qa">问</span>${esc(x.q)}</div><div class="arc-a"><span class="arc-qa">答</span>${esc(x.a)}</div></div>`).join('')}</div>` : ''}
    ${chars}
    <div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>副本拆解 <small>点击展开</small></div><div class="arc-list">${arcs}</div></div>
    <div class="doc-sec"><div class="doc-sec-h"><span class="doc-sec-mark">✦</span>全书思维导图</div><div class="mindmap">${mindmapHTML(d.mindmap, 0)}</div></div>
    ${saveBar}
  </div>`;
}
function mindmapHTML(node, depth) {
  if (!node) return '';
  const children = (node.children || []).map(c => mindmapHTML(c, depth + 1)).join('');
  return `<div class="mm-node" data-depth="${depth}"><div class="mm-label">${esc(node.name || '未命名')}</div>${children ? `<div class="mm-children">${children}</div>` : ''}</div>`;
}
async function openBook(id) {
  const r = await window.api.bookGet(id); if (!r.ok) return toast(r.error, 'err');
  const b = r.data;
  let ideas = [], arcs = [], mindmap = {}, characters = [], coreQA = [];
  try { ideas = JSON.parse(b.writing_ideas || '[]'); } catch (e) {}
  try { arcs = JSON.parse(b.arcs || '[]'); } catch (e) {}
  try { mindmap = JSON.parse(b.mindmap || '{}'); } catch (e) {}
  try { characters = JSON.parse(b.characters || '[]'); } catch (e) {}
  try { coreQA = JSON.parse(b.qa || '[]'); } catch (e) {}
  const box = $('#bookDetail');
  renderBookDoc({ theme:b.theme, writingIdeas:ideas, worldview:b.worldview, characters, coreQA, arcs, mindmap, demo:false }, false, b);
  $$('#bookDetail [data-arc]').forEach(h => h.onclick = () => h.parentElement.classList.toggle('open'));
  $('#bkBack3').onclick = () => { state.currentView = 'books'; switchView('books'); };
  state.currentView = 'bookdetail'; switchView('bookdetail');
}

/* ---------- 设置 ---------- */
async function loadCfg() {
  const r = await window.api.getCfg(); if (!r.ok) return;
  const c = r.data;
  $('#cfgAIEndpoint').value = c.aiEndpoint || ''; $('#cfgAIKey').value = c.aiKey || '';
  $('#cfgModel').value = c.model || ''; $('#cfgSearchEndpoint').value = c.searchEndpoint || '';
  $('#cfgSearchKey').value = c.searchKey || '';
  $('#cfgDemoSwitch').classList.toggle('on', !!c.demoMode);
  $('#cfgStatus').textContent = c.aiKey ? '已配置 AI Key' : '未配置 Key（演示模式可用）';
}
$('#cfgDemoSwitch').onclick = () => $('#cfgDemoSwitch').classList.toggle('on');
$('#cfgSaveBtn').onclick = async () => {
  const p = { aiEndpoint: $('#cfgAIEndpoint').value.trim() || 'https://api.deepseek.com/v1',
    aiKey: $('#cfgAIKey').value.trim(), model: $('#cfgModel').value.trim() || 'deepseek-chat',
    searchEndpoint: $('#cfgSearchEndpoint').value.trim() || 'https://api.tavily.com/search',
    searchKey: $('#cfgSearchKey').value.trim(), demoMode: $('#cfgDemoSwitch').classList.contains('on') };
  const r = await window.api.saveCfg(p); toast(r.ok ? '设置已保存到本机' : r.error, r.ok ? 'ok' : 'err'); loadCfg();
};
$('#cfgTestAIBtn').onclick = async () => {
  $('#cfgStatus').textContent = '测试中…'; const r = await window.api.testAI();
  if (!r.ok) return toast(r.error, 'err'); $('#cfgStatus').textContent = r.data.message; toast(r.data.message, r.data.ok ? 'ok' : 'err');
};
$('#cfgTestSearchBtn').onclick = async () => {
  $('#cfgStatus').textContent = '测试中…'; const r = await window.api.testSearch();
  if (!r.ok) return toast(r.error, 'err'); $('#cfgStatus').textContent = r.data.message; toast(r.data.message, r.data.ok ? 'ok' : 'err');
};
$('#seedBtn').onclick = async () => {
  const r = await window.api.seedLoad(); if (!r.ok) return toast(r.error, 'err');
  toast(r.data.count ? `已载入 ${r.data.count} 条素材` : '素材已存在，无需重复载入');
  await loadMaterials();
};

/* ---------- 初始化 ---------- */
(async function init() {
  renderBookWall();
  await loadMaterials();
  await renderFavs();
  await renderBookList();
  await loadCfg();
})();

/* 手机网页版：注册 Service Worker（离线缓存壳，AI 调用仍走网络） */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
