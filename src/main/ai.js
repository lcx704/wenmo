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
folklore 至少 15 条（越多越好，每条 15-50 字；写民间怎么说、怎么讲究、各地差异、忌讳与口彩）；inspiration 至少 5 条；points 5-6 条。`;
const VALID_CATS = ['神话传说', '民俗风情', '江湖宗门', '历史制度', '异能设定', '描写素材'];

const SYS_DECONSTRUCT_MAIN = `你是一位资深网文与文学写作导师。你要为新手作者拆解一部作品：讲清楚作者是怎么一步步把它写出来的。
下面会给你联网搜索到的公开资料，请充分利用；资料未覆盖但你有把握的可以结合通识补充，拿不准的地方标注"（待核实）"。
严格输出 JSON 对象，不要多余文字、不要代码块：
{
 "theme":"全书主题（一句话）",
 "writingIdeas":["写作思路1","写作思路2","写作思路3","写作思路4"],
 "worldview":"世界观设定逻辑：世界为何这样设定；地理/势力/规则/等级与主题和冲突的关系（200-400字）",
 "characters":[{"name":"人物名（有字/别名则一并写出，如：萧驰野（字策安））","role":"身份/立场","note":"人物关系与性格弧光：为什么能惺惺相惜/对立"}],
 "mysteries":["全书最让读者想搞清楚的核心疑问1","核心疑问2","核心疑问3","核心疑问4"],
 "arcs":[{"name":"副本/卷名","gist":"一句话概括这一卷发生了什么"}],
 "mindmap":{"name":"书名","children":[{"name":"分支","children":[{"name":"子节点"}]}]}
}
要求：writingIdeas 4-6 条；characters 4-8 个；mysteries 至少 4 条（5-8 条更好）——把作品里读者最想弄明白的悬案、阴谋、伏笔、事件真相、人物关系深层原因逐条列出，**必须写出作品中的具体事件名/案件名/地点名/人物名**（如"××楼倒塌 / ××城疫病 / ××案 到底是谁的手笔""××到底为什么""A 和 B 为什么能惺惺相惜"），不要写空泛的问题；尽量覆盖不同副本；**若用户笔记里提出了具体问题，必须原样把这些提问列入 mysteries（一条都不能漏）**；arcs 按顺序给 3-8 个（长篇按卷/大副本切分）；mindmap 一级分支 3-5 个。`;

const SYS_DECONSTRUCT_ARC = `你是资深网文写作导师。现在请把这部作品的其中一个副本/卷"讲透"。
读者要能看懂：这一卷到底是怎么写的、发生了什么、有哪些谜团、答案是什么。
严格输出 JSON 对象，不要多余文字、不要代码块：
{
 "detail":"副本详细拆解：按情节推进顺序，一步步讲清发生了什么、作者怎么埋线、怎么收束（400-800字）",
 "keyMoments":["关键情节/转折1","关键情节/转折2"],
 "mysteries":[{"q":"读者会问的核心疑问（如：××案到底为什么）","a":"答案与文中线索"}],
 "characters":["本卷关键人物及其作用1"],
 "meaning":"这一段表达的意思（主题层面的解读）",
 "themeRelation":"与全书主题的关系"
}
要求：detail 要详尽（400-800字）；keyMoments 3-6 条；mysteries 2-4 对（该卷的核心疑问必须正面回答；实在没有可给 []）；characters 2-5 条。`;

const SYS_DECONSTRUCT_QA = `你是资深网文写作导师。请逐一正面回答这本书读者最想弄清的核心疑问（悬案、阴谋、伏笔、人物关系的深层原因等）。
要求：回答具体、讲清因果与作者埋的线索；人物用作品中的姓名/字/别名；拿不准的地方标注"（待核实）"，不要回避问题。
严格输出 JSON 对象，不要多余文字、不要代码块：
{"answers":[{"q":"原问题","a":"答案（80-250字，讲清因果与文中线索）"}]}
answers 必须覆盖给出的每一个问题（含用户笔记里提出的具体问题），顺序一致，不得漏答。`;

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
    theme: '在既定的秩序中，个体如何寻找并定义自己的位置。',
    writingIdeas: [
      '以层层递进的副本推进主线，每个副本解决一个阶段冲突（演示数据）',
      '用信息差制造悬念，逐步揭示世界观',
      '人物成长与世界观揭露同步，读者与主角一起认知世界',
      '每一卷都设置一个"核心疑问"，卷末给出解答，勾住读者继续读',
    ],
    worldview: '世界观围绕核心矛盾搭建：力量体系与等级秩序服务于"谁能定义正义"这一主题，使冲突具有结构性而非偶然性。地图/势力按"中央—地方—边缘"三层展开，主角的每次移动都对应一次认知升级（演示数据）。',
    characters: [
      { name: '主角', role: '破局者', note: '与搭档从互相试探到惺惺相惜：因同被体制碾压，立场相异却目标一致（演示数据）' },
      { name: '搭档/对手', role: '掌局者', note: '看似对立，实为同一棋局的另一方；惺惺相惜来自智识与处境的对等（演示数据）' },
      { name: '幕后之人', role: '执棋者', note: '操纵几大家族/势力，是许多悬案的总推手（演示数据）' },
    ],
    arcs: [
      {
        name: '第一卷：入局', gist: '主角被迫进入规则体系（演示数据）',
        detail: '开卷先抛出一起看似偶发的案件，主角被卷入其中，被迫进入规则体系。作者用这一卷交代三件事：世界的秩序、主角的能力边界、以及"有人在大局里下棋"的暗示。卷末小案告破，却牵出更大的问号（演示数据）。',
        keyMoments: ['开篇案件把主角卷进来', '主角第一次接触规则的漏洞与代价', '卷末真凶浮现，引出更大阴谋（演示数据）'],
        mysteries: [
          { q: '这一卷的案子到底是谁的手笔？', a: '看似偶发，实为幕后之人借刀试探主角（演示数据）' },
          { q: '主角与搭档为何能惺惺相惜？', a: '两人同被体制碾压，立场相异却目标一致（演示数据）' },
        ],
        characters: ['主角：破局者', '搭档：看似对立实则同路人（演示数据）'],
        meaning: '建立秩序的压迫感', themeRelation: '引出"个体与体制"的主题',
      },
      {
        name: '第二卷：破局', gist: '在规则内寻找缝隙（演示数据）',
        detail: '主角开始主动利用规则漏洞。作者用一连串小事件铺垫"旧案"的线索，并让对手的动机逐渐清晰。卷中安排一次重大的环境异变/灾祸，把各方势力逼到台前（演示数据）。',
        keyMoments: ['主角利用规则反将一军', '环境异变/灾祸爆发，各方被迫摊牌', '旧案线索浮出水面（演示数据）'],
        mysteries: [
          { q: '这场灾祸到底是谁的手笔？', a: '指向幕后的执棋者，用以清洗异己（演示数据）' },
          { q: '旧案为何迟迟不能翻案？', a: '因为牵涉到台面上的所有人（演示数据）' },
        ],
        characters: ['主角', '搭档', '幕后执棋者（隐）（演示数据）'],
        meaning: '展现规则的漏洞与代价', themeRelation: '深化主题冲突',
      },
      {
        name: '第三卷：立局', gist: '重构或推翻旧秩序（演示数据）',
        detail: '终卷收束所有线索：旧案真相、幕后之人身份、主角的选择。作者让主角在"成为体制的一部分"与"掀桌子"之间做选择，并以代价收尾，让主题落地（演示数据）。',
        keyMoments: ['幕后执棋者身份揭晓', '主角在妥协与掀桌之间抉择', '代价落地，主题收束（演示数据）'],
        mysteries: [
          { q: '幕后之人究竟是谁？', a: '竟是体系内最高的那个人——秩序本身就是阴谋（演示数据）' },
          { q: '主角最后得到的是什么？', a: '不是胜利，而是定义自己位置的权利（演示数据）' },
        ],
        characters: ['主角', '搭档', '幕后执棋者（演示数据）'],
        meaning: '回答谁来制定规则', themeRelation: '完成主题收束',
      },
    ],
    mindmap: { name: title || '全书', children: [
      { name: '世界观', children: [{ name: '力量体系' }, { name: '等级秩序' }] },
      { name: '主线副本', children: [{ name: '入局' }, { name: '破局' }, { name: '立局' }] },
      { name: '主题', children: [{ name: '个体与体制' }] },
    ] }, demo: true,
  };
}

async function webSearch(query) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.searchKey) {
    const demoTopics = [
      ['基础介绍', `关于"${query}"的基础介绍、常见说法与基本要素（离线演示数据）。`],
      ['历史渊源', `"${query}"的历史由来、典籍记载与演变脉络（离线演示数据）。`],
      ['民俗说法', `民间关于"${query}"的口耳相传、老人讲的讲究（离线演示数据）。`],
      ['地方差异', `"${query}"在不同地区的习俗差异与地方特色（离线演示数据）。`],
      ['常见讲究', `与"${query}"相关的讲究、仪式与流程细节（离线演示数据）。`],
      ['禁忌与口彩', `"${query}"相关的忌讳、禁忌与吉祥口彩（离线演示数据）。`],
      ['相关传说', `"${query}"背后流传的民间传说与故事版本（离线演示数据）。`],
      ['相关人物', `与"${query}"相关的历史人物、传说人物与典故（离线演示数据）。`],
      ['文学形象', `"${query}"在文学作品、戏曲曲艺中的描写与形象（离线演示数据）。`],
      ['写作素材', `把"${query}"化用进小说时可用的细节、道具与场景（离线演示数据）。`],
      ['常见误区', `关于"${query}"常被弄混、误传的说法（离线演示数据）。`],
      ['仪式流程', `"${query}"相关活动的时间、步骤与参与角色（离线演示数据）。`],
      ['地域分布', `"${query}"主要的流传地域与代表地点（离线演示数据）。`],
      ['现代演变', `"${query}"在当代的传承、变化与新解释（离线演示数据）。`],
      ['延伸阅读', `继续查"${query}"可关注的关键词与方向（离线演示数据）。`],
    ];
    return { demo: true, results: demoTopics.map(([k, c]) => ({ title: `${query}——${k}`, url: '', content: c })) };
  }

  const url = String(cfg.searchEndpoint || 'https://api.tavily.com/search');
  const call = async (q, max, depth) => {
    let resp;
    try {
      resp = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: cfg.searchKey, query: q, search_depth: depth, max_results: max }),
        signal: AbortSignal.timeout(25000),
      });
    } catch (e) { throw new Error('搜索请求失败，请检查网络'); }
    if (!resp.ok) throw new Error(`搜索接口返回 ${resp.status}，请检查 API Key`);
    let data; try { data = await resp.json(); } catch (e) { throw new Error('搜索结果解析失败'); }
    return (data.results || []).map((r) => ({ title: r.title || '', url: r.url || '', content: (r.content || '').slice(0, 800) }));
  };

  const results = [];
  const seen = new Set();
  const addAll = (arr) => {
    for (const r of arr) {
      const k = (r.url || r.title || '').trim() || (r.title + r.content);
      if (seen.has(k)) continue;
      seen.add(k); results.push(r);
    }
  };

  // 主查询：直接要 15 条（advanced 深度，摘要更完整）
  addAll(await call(query, 15, 'advanced'));
  // 补充一路"民俗 / 背景"方向的检索，让结果更全面
  try { addAll(await call(`${query} 民俗 传说 讲究 历史 背景`, 10, 'basic')); } catch (e) {}
  // 仍不足 15 条时再补一路
  if (results.length < 15) {
    try { addAll(await call(`${query} 由来 典故 故事`, 10, 'basic')); } catch (e) {}
  }

  return { demo: false, results };
}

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
  const resultsText = (searchData.results || []).map((r, i) => `【${i + 1}】${r.title}\n${r.content}`).join('\n\n').slice(0, 20000);
  const data = await callAI(SYS_ORGANIZE, `检索主题：${query}\n\n搜索结果：\n${resultsText}`, 4000);
  if (!data.title || !data.summary) throw new Error('整理结果缺少必要字段');
  let cat = VALID_CATS.includes(data.category) ? data.category : '其他';
  const toList = (v, max = 20) => (Array.isArray(v) ? v : []).slice(0, max).map(String).filter(Boolean);
  return {
    title: String(data.title).slice(0, 120), category: cat,
    tags: (data.tags || []).slice(0, 8).map(String),
    summary: String(data.summary).slice(0, 800),
    origin: String(data.origin || '').slice(0, 400),
    folklore: toList(data.folklore || data.customs || data.folk, 24),
    points: toList(data.points, 10),
    usage: String(data.usage || '').slice(0, 500),
    inspiration: toList(data.inspiration || data.ideas, 10),
    demo: false,
  };
}
async function deconstruct(title, author, note) {
  const cfg = config.get();
  if (cfg.demoMode || !cfg.aiKey) return demoDeconstruct(title);

  // ① 联网搜索相关资料（有搜索 Key 且未强制演示时）——世界观/地图/剧情/人物关系
  let searchText = '';
  if (cfg.searchKey && !cfg.demoMode) {
    const queries = [
      `${title} ${author || ''} 剧情解析 世界观 设定`,
      `${title} 副本 剧情 详解 人物关系`,
    ];
    const all = [];
    for (const q of queries) {
      try {
        const r = await webSearch(q);
        if (r && r.results) all.push(...r.results);
        if (all.length >= 10) break;
      } catch (e) { /* 单次搜索失败不阻塞 */ }
    }
    const seen = new Set();
    const uniq = all.filter((x) => { const k = (x.title || '') + '|' + (x.url || ''); if (seen.has(k)) return false; seen.add(k); return true; });
    searchText = uniq.slice(0, 16).map((r, i2) => `【${i2 + 1}】${r.title}\n${(r.content || '').slice(0, 600)}`).join('\n\n').slice(0, 15000);
  }

  const ctx = `书名：${title}\n作者：${author || '未知'}\n用户笔记：${(note || '').slice(0, 2000) || '（无）'}\n\n联网搜索到的公开资料：\n${searchText || '（无联网结果，请依据你已掌握的作品内容作答；不确定处标注"（待核实）"）'}`;

  // ② 整体分析
  const base = await callAI(SYS_DECONSTRUCT_MAIN, ctx, 3200, 90000);
  if (!base || !base.theme) throw new Error('拆书结果缺少必要字段');

  const coreQs = (base.mysteries || []).slice(0, 10).map(String).filter(Boolean);

  // ②b 逐个回答全书核心疑问
  let coreQA = [];
  if (coreQs.length) {
    try {
      const qaRes = await callAI(SYS_DECONSTRUCT_QA,
        `${ctx}\n\n全书分析摘要：\n主题：${base.theme}\n世界观：${String(base.worldview || '').slice(0, 1000)}\n\n请逐一回答这些核心疑问：\n${coreQs.map((x, i) => `${i + 1}. ${x}`).join('\n')}`,
        3000, 120000);
      const arr = Array.isArray(qaRes) ? qaRes : (qaRes && (qaRes.answers || qaRes.items || qaRes.qa)) || [];
      coreQA = (Array.isArray(arr) ? arr : []).slice(0, 10)
        .map((x) => ({ q: String(x.q || ''), a: String(x.a || '') })).filter((x) => x.q && x.a);
    } catch (e) { /* 问答失败不阻塞；副本里仍可能答到 */ }
  }

  const arcList = Array.isArray(base.arcs) ? base.arcs.slice(0, 8) : [];
  const chars = (base.characters || []).slice(0, 10).map((c) => ({
    name: String(c.name || ''), role: String(c.role || ''), note: String(c.note || '')
  }));

  // ③ 逐副本详解（并行）
  const arcs = await Promise.all(arcList.map(async (a) => {
    try {
      const d = await callAI(SYS_DECONSTRUCT_ARC,
        `${ctx}\n\n全书主题：${base.theme}\n世界观：${String(base.worldview || '').slice(0, 1200)}\n\n请专门拆解这个副本：${a.name}（${a.gist || ''}）`,
        2600, 120000);
      return {
        name: String(a.name || ''), gist: String(a.gist || ''),
        detail: String(d.detail || ''),
        keyMoments: (d.keyMoments || []).slice(0, 8).map(String),
        mysteries: (d.mysteries || []).slice(0, 6).map((m) => ({ q: String(m.q || ''), a: String(m.a || '') })).filter((m) => m.q),
        characters: (d.characters || []).slice(0, 6).map(String),
        meaning: String(d.meaning || ''),
        themeRelation: String(d.themeRelation || ''),
      };
    } catch (e) {
      return { name: String(a.name || ''), gist: String(a.gist || ''), detail: String(a.gist || ''), keyMoments: [], mysteries: [], characters: [], meaning: '', themeRelation: '' };
    }
  }));

  return {
    theme: String(base.theme || ''),
    writingIdeas: (base.writingIdeas || []).slice(0, 8).map(String),
    worldview: String(base.worldview || ''),
    characters: chars,
    coreQA,
    arcs,
    mindmap: base.mindmap || {},
    demo: false,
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
