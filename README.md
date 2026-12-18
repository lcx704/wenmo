# 文墨灵泉（Writing Companion）

《数智编程技术基础及应用》个人标志性成果。面向写作人的桌面应用：把"找设定资料—查描写替换—拆书学习"串成一个工作流。

## 四个模块
- **素材库**：神话传说 / 民俗风情 / 江湖宗门 / 历史制度 / 异能设定 / 描写素材六类，分类检索、增删改。
- **描写替换**：输入词句 + 风格，AI 给多条替换描写，可收藏入库。
- **联网搜资料**：接真实搜索 API（Tavily 兼容），AI 把结果整理成结构化资料卡入库。
- **拆书分析**：AI 讲写作思路、世界观为何这样设定、各副本含义与主题关系，并生成全书思维导图。

## 技术栈
Electron 28 + sql.js(SQLite WASM) + 原生 HTML/CSS/JS + Node fetch(AI/搜索 API) + electron-builder(NSIS)。选型理由见 `docs/02_八项设计.md`。

## 本地运行
```bash
npm install
npm start
```
> 若宿主预设 `ELECTRON_RUN_AS_NODE`，用 `env -u ELECTRON_RUN_AS_NODE npx electron .`。

## 配置
「设置」页填 AI 端点/Key/模型（默认 DeepSeek）与搜索端点/Key（默认 Tavily），Key 仅存本机。未配 Key 可开「离线演示模式」，用内置语料/预置分析演示全流程（界面标注演示数据）。点「载入 12 条内置素材」快速看到完整素材库。

## 打包
`npm run dist` → `dist/` 下 NSIS 安装包。

## 文档索引
| 文件 | 内容 |
|---|---|
| docs/01_选题与设计一页纸.md | 一页纸 |
| docs/02_八项设计.md | 八项设计 |
| docs/03_AI使用说明.md | AI 使用说明（提交物4） |
| docs/04_演示视频脚本.md | 演示脚本（提交物3） |
| docs/05_完成度对照表.md | 完成度+自检 |
| docs/06_作品说明文档.md | 作品说明十板块（提交物5） |
| docs/迭代记录/ | 三轮迭代记录 |

## Git 迭代
三轮迭代标签：v0.1.0（素材库）→ v1.0.0（AI核心）→ v2.2.0（拆书+收尾）；之后有一次首页改版提交。`git log --oneline --decorate` 查看。
