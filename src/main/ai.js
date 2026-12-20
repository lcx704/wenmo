/**
 * ai.js —— 三类核心 AI 能力 + 联网搜索整理
 * 1) 描写替换  2) 搜索结果→结构化资料卡  3) 拆书分析（含思维导图）
 * 模型负责内容与结构，代码负责控制流、校验与降级。
 */
const config = require('./config');

const SYS_REPLACE = `你是中文写作教练。针对给定的词句，给出多条更生动、可直接使用且语义贴近原意的替换描写。
严格输出 JSON 对象，不要多余文字、不要代码块：
{"items":[{"style":"风格名","text":"替换后的描写","note":"一句用法说明"}]}
items 给 4 条，风格覆盖：古风、细腻、克制、现代（若已指定具体风格，则只给该风格 2-3 条）。每条 text 20-60 字。`;

const SYS_ORGANIZE = `你是写作资料整理助手。把给定的搜索结果整理成一张可入库的写作素材卡。
严格输出 JSON，不要多余文字、不要代码块：
{"title":"资料卡标题","category":"从[神话传说,民俗风情,江湖宗门,历史制度,异能设定,描写素材]中选一个","tags":["标签1","标签2"],"summary":"2-3句概述","points":["要点1","要点2","要点3"],"usage":"写作用法建议"}`;
const VALID_CATS = ['神话传说', '民俗风情', '江湖宗门', '历史制度', '异能设定', '描写素材'];

const SYS_DECONSTRUCT = `你是一位资深网文与文学写作导师。请拆解这本书/作品的写作方法，输出原创的分析讲解（不要复制原文）。
严格输出 JSON，不要多余文字、不要代码块：
{
  "writingIdeas": ["写作思路1","写作思路2","写作思路3"],
  "worldview": "世界观为什么这样设定：设定逻辑、服务于什么主题、对情节的推动",
  "arcs": [{"name":"副本/卷名","summary":"讲了什么","meaning":"表达的意思","themeRelation":"与全书主题的关系"}],
  "theme": "全书主题一句话",
  "mindmap": {"name":"书名","children":[{"name":"分支1","children":[{"name":"子节点"}]},{"name":"分支2","children":[]}]}
}
要求：arcs 给 3-6 个；mindmap 是对全书结构的树状概括，根节点为书名，3-5 个一级分支。`;

function stripFence(s) {
  return String(s || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
}
function extractJson(raw) {
  const s = stripFence(raw);
  // 找到第一个 { 或 [（取更靠前者），再按括号配对扫描到完整 JSON 结束
  // 这样数组 [{...},{...}] 和对象 {...} 都能正确截取，字符串里的括号也不会误切
  let start = -1;
  for (let i = 0; i < s.length; i++) { if (s[i] === '{' || s[i] === '[') { start = i; break; } }
  if (start < 0) throw new Error('AI 返回结果格式异常，请重试');
  const stack = []; let inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{' || ch === '[') { stack.push(ch === '{' ? '}' : ']'); continue; }
    if (ch === '}' || ch === ']') {
      const want = stack.pop();
      if (want !== ch) throw new Error('AI 返回结果格式异常，请重试');
      if (stack.length === 0) {
        try { return JSON.parse(s.slice(start, i + 1)); }
        catch (e) { throw new Error('AI 返回结果格式异常，请重试'); }
      }
    }
  }
  throw new Error('AI 返回结果格式异常，请重试');
}

async function callAI(system, user, maxTokens = 1200) {
  const cfg = config.get();
  const url = String(cfg.aiEndpoint || '').replace(/\/+$/, '') + '/chat/completions';
  const body = {
    model: cfg.model || 'deepseek-chat',
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.6, max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  };
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.aiKey}` },
      body: JSON.stringify(body), signal: AbortSignal.timeout(40000),
    });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' || e.name === 'AbortError'
      ? 'AI 请求超时，请检查网络后重试' : '连接 AI 失败，请检查网络与端点');
  }
  if (resp.status === 401 || resp.status === 403) throw new Error('API Key 无效，请在设置中检查');
  if (resp.status === 429) throw new Error('请求过于频繁，请稍后重试');
  if (!resp.ok) throw new Error(`AI 接口返回错误 ${resp.status}`);
  let json; try { json = await resp.json(); } catch (e) { throw new Error('AI 返回内容无法解析'); }
  const c = json && json.choices && json.choices[0] && json.choices[0].message ? json.choices[0].message.content : '';
  return extractJson(c);
}

/* ---------- 演示数据（无 Key / 断网时保证可演示） ---------- */
function demoReplace(original, style) {
  const map = {
    '古风': [`${original}，只见他眉心微蹙，指尖在袖中轻轻一顿，半晌方抬眼。`,
      `闻言，他怔了片刻，目光沉沉落向案上那盏冷茶。`],
    '细腻': [`${original}——那一瞬像有细小的针扎在心口，呼吸不由得慢了半拍。`,
      `他愣在那里，思绪像被什么轻轻拽住，久久没能收回。`],
    '克制': [`${original}。他没有立刻开口，只是安静地垂下眼。`,
      `短暂的停顿后，他恢复了神色，仿佛什么都没发生。`],
    '现代': [`${original}，脑子当场卡壳，半天没接上话。`,
      `他愣了一下，随即干笑一声，把话题岔了过去。`],
  };
  const styles = style && style !== '全部' ? [style] : Object.keys(map);
  const out = [];
  for (const s of styles) (map[s] || []).forEach((text, i) => out.push({ style: s, text, note: `用于表现"${original}"的${s}笔法（演示数据）`, demo: true }));
  return out.length ? out : map['细腻'].map((text) => ({ style: '细腻', text, note: '演示数据', demo: true }));
}
function demoOrganize(query) {
  return {
    title: `${query} · 写作参考资料`, category: '历史制度',
    tags: ['演示数据', '世界观设定', '可参照'],
    summary: `围绕"${query}"整理的写作参考要点（离线演示数据）。包含可用于世界观搭建的基本框架、常见矛盾与设计建议。`,
    points: ['设定应与主题服务，避免为设定而设定', '从真实制度中提炼矛盾冲突点', '给细节留白，方便二创延展'],
    usage: '可作为权谋/架空世界观的参考骨架，按自己作品主题取舍（演示数据）', demo: true,
  };
}
function demoDeconstruct(title) {
  return {
    writingIdeas: ['以层层递进的副本推进主线，每个副本解决一个阶段冲突（演示数据）',
      '用信息差制造悬念，逐步揭示世界观',
      '人物成长与世界观揭露同步，读者与主角一同认知世界'],
    worldview: '世界观围绕核心矛盾搭建，力量体系与等级秩序服务于"谁能定义正义"这一主题，使冲突具有结构性而非偶然性。',
    arcs: [
      { name: '第一卷：入局', summary: '主角被迫进入规则体系', meaning: '建立秩序的压迫感', themeRelation: '引出"个体与体制"的主题' },
      { name: '第二卷：破局', summary: '在规则内寻找缝隙', meaning: '展现规则的漏洞与代价', themeRelation: '深化主题冲突' },
      { name: '第三卷：立局', summary: '重构或推翻旧秩序', meaning: '回答谁来制定规则', themeRelation: '完成主题收束' },
    ],
    theme: '在既定的秩序中，个体如何寻找并定义自己的位置。',
    mindmap: { name: title || '全书', children: [
      { name: '世界观', children: [{ name: '力量体系' }, { name: '等级秩序' }] },
      { name: '主线副本', children: [{ name: '入局' }, { name: '破局' }, { name: '立局' }] },
      { name: '主题', children: [{ name: '个体与体制' }] },
    ] }, demo: true,
  };
}

/* ---------- 联网搜索（Tavily 兼容） ---------- */
async function webSearch(query) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.searchKey) {
    return { demo: true, results: [
      { title: `${query}——资料条目一`, url: '', content: `关于"${query}"的基础介绍与常见设定要素（离线演示数据）。` },
      { title: `${query}——应用与案例`, url: '', content: `在创作中如何化用"${query}"的思路与示例（离线演示数据）。` },
      { title: `${query}——延伸阅读`, url: '', content: `可进一步查阅的方向与关键词（离线演示数据）。` },
    ] };
  }
  const url = String(cfg.searchEndpoint || 'https://api.tavily.com/search');
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: cfg.searchKey, query, search_depth: 'basic', max_results: 5 }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) { throw new Error('搜索请求失败，请检查网络'); }
  if (!resp.ok) throw new Error(`搜索接口返回 ${resp.status}，请检查 API Key`);
  let data; try { data = await resp.json(); } catch (e) { throw new Error('搜索结果解析失败'); }
  const results = (data.results || []).map((r) => ({ title: r.title || '', url: r.url || '', content: (r.content || '').slice(0, 800) }));
  return { demo: false, results };
}

/* ---------- 对外能力 ---------- */
async function replace(original, style) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoReplace(original, style);
  const raw = await callAI(SYS_REPLACE, `原句：${original}\n目标风格：${style || '全部'}`, 1000);
  // 兼容两种返回：数组 [{...}] 或对象 {"items":[{...}]}
  const list = Array.isArray(raw) ? raw : (raw && (raw.items || raw.list || raw.results || raw.replacements)) || null;
  if (!Array.isArray(list)) throw new Error('替换结果格式异常，请重试');
  return list.slice(0, 8).map((x) => ({ style: String(x.style || ''), text: String(x.text || ''), note: String(x.note || '') })).filter((x) => x.text);
}
async function organize(query, searchData) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoOrganize(query);
  const resultsText = (searchData.results || []).map((r, i) => `【${i + 1}】${r.title}\n${r.content}`).join('\n\n').slice(0, 8000);
  const data = await callAI(SYS_ORGANIZE, `检索主题：${query}\n\n搜索结果：\n${resultsText}`, 1200);
  if (!data.title || !data.summary) throw new Error('整理结果缺少必要字段');
  let cat = VALID_CATS.includes(data.category) ? data.category : '其他';
  return {
    title: String(data.title).slice(0, 120), category: cat,
    tags: (data.tags || []).slice(0, 8).map(String),
    summary: String(data.summary).slice(0, 800),
    points: (data.points || []).slice(0, 10).map(String),
    usage: String(data.usage || '').slice(0, 500), demo: false,
  };
}
async function deconstruct(title, author, note) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoDeconstruct(title);
  const data = await callAI(SYS_DECONSTRUCT,
    `书名/作品：${title}\n作者：${author || '未知'}\n我的笔记或已知的设定片段：\n${(note || '').slice(0, 4000) || '（无，请基于通识做结构化分析框架）'}`, 2000);
  if (!data.arcs || !data.mindmap) throw new Error('拆书结果缺少必要字段');
  return {
    writingIdeas: (data.writingIdeas || []).slice(0, 10).map(String),
    worldview: String(data.worldview || ''),
    arcs: (data.arcs || []).slice(0, 12).map((a) => ({ name: String(a.name || ''), summary: String(a.summary || ''), meaning: String(a.meaning || ''), themeRelation: String(a.themeRelation || '') })),
    theme: String(data.theme || ''), mindmap: data.mindmap, demo: false,
  };
}
async function testAI() {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return { ok: true, demo: true, message: '离线演示模式，无需连接 AI' };
  try {
    const r = await fetch(String(cfg.aiEndpoint).replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.aiKey}` },
      body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: '回复ok' }], max_tokens: 10 }),
      signal: AbortSignal.timeout(12000),
    });
    if (r.ok) return { ok: true, message: 'AI 连接成功' };
    return { ok: false, message: r.status === 401 ? 'API Key 无效' : `接口返回 ${r.status}` };
  } catch (e) { return { ok: false, message: 'AI 连接失败：' + (e.message || '网络不可达') }; }
}
async function testSearch() {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.searchKey) return { ok: true, demo: true, message: '未配置搜索 Key，使用内置语料演示' };
  try {
    const r = await webSearch('测试');
    return { ok: true, message: `搜索接口可用，返回 ${r.results.length} 条` };
  } catch (e) { return { ok: false, message: e.message }; }
}

module.exports = { webSearch, replace, organize, deconstruct, testAI, testSearch };
