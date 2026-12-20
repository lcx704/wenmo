/**
 * ai.js —— 三类核心 AI 能力 + 联网搜索整理
 * 1) 描写替换  2) 搜索结果→结构化资料卡  3) 拆书分析（含思维导图）
 * 模型负责内容与结构，代码负责控制流、校验与降级。
 */
const config = require('./config');

const SYS_REPLACE = `你是中文写作教练。针对给定的词句，给出多条更生动、可直接使用且语义贴近原意的替换描写，全部写成指定的目标风格。
严格输出 JSON 对象，不要多余文字、不要代码块：
{"items":[{"style":"风格名","text":"替换后的描写","note":"一句用法说明"}]}
items 至少给出 10 条（10-12 条佳），style 统一填指定的目标风格；每条 text 20-60 字，彼此措辞与意象要有明显差异，不要重复；note 用一句话说明这条例子的特点。`;

const SYS_ORGANIZE = `你是写作资料整理助手，服务对象是小说作者（尤其同人文与网文作者）。把给定的搜索结果整理成一张有启发的写作素材卡。
写作要求：
1) 不要只讲典籍出处、学术考据；重点是**民俗上的说法**：民间传闻、地方风俗、老人讲的讲究、忌讳、俗语、口彩、仪式细节等，要具体、有画面感、能直接拿去写。
2) 再给几条可直接用在小说里的**灵感点**（能发展成设定、情节、人物、冲突的点子）。
严格输出 JSON，不要多余文字、不要代码块：
{"title":"资料卡标题","category":"从[神话传说,民俗风情,江湖宗门,历史制度,异能设定,描写素材]中选一个","tags":["标签1","标签2"],"summary":"2-3句概述","origin":"典籍出处/文献记载（一句话，简短，可留空）","folklore":["民俗说法1","民俗说法2","民俗说法3"],"points":["写作要点1","写作要点2","写作要点3"],"usage":"写作用法建议","inspiration":["小说灵感点1","小说灵感点2"]}
folklore 至少 3 条（每条 20-60 字，写民间怎么说、怎么讲究）；inspiration 至少 2 条；points 3-5 条。`;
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

async function callAI(system, user, maxTokens = 1200, timeoutMs = 40000) {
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
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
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
    '古风': [
      `${original}，只见他眉心微蹙，指尖在袖中轻轻一顿，半晌方抬眼。`,
      `${original}，他怔了片刻，目光沉沉落向案上那盏冷茶。`,
      `${original}，那人立时收了笑，垂眸不语，袖底手指却缓缓攥紧。`,
      `${original}，他似被这句话定在原地，半晌才低声道了句"知道了"。`,
      `${original}，他脚步一顿，凝眸望向来人，眸底掠过一丝不易察觉的惊色。`,
      `${original}，周遭仿佛静了一瞬，连灯花也似顿了顿。`,
      `${original}，他抬手将茶盏搁下，动作慢得近乎郑重。`,
      `${original}，他眉峰微动，旋即敛了神色，仿佛方才那一瞬只是错觉。`,
      `${original}，他背过身去，半晌方长吁一口气。`,
      `${original}，他沉默良久，终是撩袍落座，未置一词。`,
    ],
    '细腻': [
      `${original}——那一瞬像有细小的针扎在心口，呼吸不由得慢了半拍。`,
      `${original}，他愣在那里，思绪像被什么轻轻拽住，久久没能收回。`,
      `${original}，脑子里嗡的一声，周遭的声音都退得很远。`,
      `${original}，他下意识地屏住了呼吸，连指尖都微微发凉。`,
      `${original}，心头像被人轻轻按了一下，说不清是惊是涩。`,
      `${original}，他的目光空了一瞬，像有句话到了嘴边又咽了回去。`,
      `${original}，那一瞬他的心跳漏了一拍，耳畔只剩自己的呼吸声。`,
      `${original}，他眨了眨眼，仿佛在确认自己没有听错。`,
      `${original}，他攥着衣角的手不自觉地收紧，喉咙有些发干。`,
      `${original}，他垂下头，睫毛轻颤，把那点慌乱悄悄藏好了。`,
    ],
    '克制': [
      `${original}。他没有立刻开口，只是安静地垂下眼。`,
      `${original}，短暂的停顿后，他恢复了神色，仿佛什么都没发生。`,
      `${original}。他顿了一下，没有立刻接话，视线仍落在方才那处。`,
      `${original}，他沉默了一息，才淡淡地说"嗯"。`,
      `${original}，他面色未改，只把手中的杯盏放回了原处。`,
      `${original}，他没有追问，只是简单点了点头。`,
      `${original}，他收拾好情绪，像整理了一下衣襟那样自然。`,
      `${original}，他看了那人一眼，什么也没说。`,
      `${original}，他把所有的话压回了喉咙里。`,
      `${original}，半晌，他才不紧不慢地吐出两个字："继续。"`,
    ],
    '现代': [
      `${original}，脑子当场卡壳，半天没接上话。`,
      `${original}，随即干笑一声，把话题岔了过去。`,
      `${original}，他整个人都定住了，脑子里"嗡"地一声。`,
      `${original}，他愣了两秒才反应过来，脱口而出一句"啊？"。`,
      `${original}，手一抖，差点把手机摔了。`,
      `${original}，空气突然安静下来，谁也没先开口。`,
      `${original}，他下意识地揉了揉眼睛，怀疑自己看错了。`,
      `${original}，他张了张嘴，最后只憋出一句"不是吧"。`,
      `${original}，他站在原地，脑子里的进度条转了半天。`,
      `${original}，他眨眨眼，慢慢消化了一下这句话的意思。`,
    ],
  };
  const styles = style && style !== '全部' ? [style] : Object.keys(map);
  const out = [];
  for (const st of styles) (map[st] || []).forEach((text) => out.push({ style: st, text, note: `用于表现"${original}"的${st}笔法（演示数据）`, demo: true }));
  return out;
}
function demoOrganize(query) {
  return {
    title: `${query} · 写作资料卡（演示）`, category: '民俗风情',
    tags: ['演示数据', '民俗说法', '写作灵感'],
    summary: `围绕"${query}"整理的写作参考（离线演示数据）：既有零星典籍出处，也重点收了些民间口耳相传的说法，供小说作者取用。`,
    origin: `古籍中对"${query}"有零星记载，多与岁时节令、地方风物有关（演示数据）。`,
    folklore: [
      `老人常说"${query}"里藏着讲究：遇到时要顺势而为，不能贸然冲撞，否则不吉利（演示数据）。`,
      `不少地方把它和节气、婚丧嫁娶连在一起，形成固定的口彩与忌讳，细节因地域而异（演示数据）。`,
      `手艺人和行商之间流传着老规矩，讲究"照例行事、话留三分"，外人一时摸不着门道（演示数据）。`,
      `乡间传闻说，心诚者夜间能见到异象，因此当地人多在固定的日子避讳、焚香或挂符（演示数据）。`,
    ],
    points: ['民俗讲究常因地域而异，正好用来制造人物间的冲突与误会', '忌讳与口彩细节可直接当伏笔、笑点或反转', '把民俗写得具体，能给读者真实感与代入感'],
    usage: '可作为民俗/志怪/玄幻类小说的设定骨架，按作品主题取舍（演示数据）',
    inspiration: ['让主角无意间触犯一条民俗忌讳，由此引出主线冲突（演示数据）', '安排一位熟知旧俗的老人作解说者或引路人，推动世界观展开（演示数据）', '把一则民间传闻写成"半真半假"，让读者猜不透（演示数据）'],
    demo: true,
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
const REPLACE_STYLES = ['古风', '细腻', '克制', '现代'];

function pickReplaceItems(raw) {
  // 兼容数组 [{...}] 与对象 {"items":[{...}]}
  const list = Array.isArray(raw) ? raw : (raw && (raw.items || raw.list || raw.results || raw.replacements)) || null;
  if (!Array.isArray(list)) return [];
  return list.map((x) => ({ style: String(x.style || ''), text: String(x.text || ''), note: String(x.note || '') })).filter((x) => x.text);
}

async function replaceForStyle(original, st) {
  let best = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const tip = attempt === 0 ? '' : '\n注意：上一次条数不足，这次必须给足至少 10 条，且彼此不重复。';
    const raw = await callAI(SYS_REPLACE, `原句：${original}\n目标风格：${st}${tip}`, 3000, 90000);
    const list = pickReplaceItems(raw);
    if (list.length > best.length) best = list;
    if (best.length >= 10) break;
  }
  return best.slice(0, 14).map((x) => ({ style: x.style || st, text: x.text, note: x.note }));
}

async function replace(original, style) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoReplace(original, style);
  const wantAll = !style || style === '全部';
  const styles = wantAll ? REPLACE_STYLES : [style];
  const arrays = await Promise.all(styles.map((st) => replaceForStyle(original, st)));
  const out = [].concat(...arrays);
  if (!out.length) throw new Error('替换结果格式异常，请重试');
  return out;
}
async function organize(query, searchData) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoOrganize(query);
  const resultsText = (searchData.results || []).map((r, i) => `【${i + 1}】${r.title}\n${r.content}`).join('\n\n').slice(0, 8000);
  const data = await callAI(SYS_ORGANIZE, `检索主题：${query}\n\n搜索结果：\n${resultsText}`, 2400);
  if (!data.title || !data.summary) throw new Error('整理结果缺少必要字段');
  let cat = VALID_CATS.includes(data.category) ? data.category : '其他';
  const toList = (v) => (Array.isArray(v) ? v : []).slice(0, 12).map(String).filter(Boolean);
  return {
    title: String(data.title).slice(0, 120), category: cat,
    tags: (data.tags || []).slice(0, 8).map(String),
    summary: String(data.summary).slice(0, 800),
    origin: String(data.origin || '').slice(0, 400),
    folklore: toList(data.folklore || data.customs || data.folk),
    points: toList(data.points),
    usage: String(data.usage || '').slice(0, 500),
    inspiration: toList(data.inspiration || data.ideas),
    demo: false,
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
