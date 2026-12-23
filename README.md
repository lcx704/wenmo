# 文墨灵泉（Writing Companion）

> 在线演示（浏览器直接打开，无需安装）：https://lcx704.github.io/wenmo/
> Android 安装包：https://github.com/lcx704/wenmo/releases/download/v3.2.0/wenmo-lingquan-android-v3.2.0.apk

《数智编程技术基础及应用》个人标志性成果。面向写作人的桌面应用：把"翻书架看拆解—找设定资料—查描写替换—拆书学习"串成一个工作流。

## 界面与模块

**首页**：水墨长卷海报（黑底水墨山峦 + 行楷书法大标题「文墨灵泉」+ 竖排诗句「文从墨里生 / 笔向泉边来」+ 朱红「灵泉」印章），向下是书架（预置 8 本经典，点击直接看/拆）。

- **素材库**：神话传说 / 民俗风情 / 江湖宗门 / 历史制度 / 异能设定 / 描写素材 / 写作技法 七类，分类检索、增删改、内置语料 100 条（含 51 条写作技法 + 神话/民俗/江湖/制度/异能/描写 49 条）；卡片点开为**阅读卡**（大标题 + 标签 + 衬线正文 + 来源，可一键编辑）。
- **描写替换**：输入词条（每行一个，可一次多个），AI 对**每个词条**都按「**替换词 · 替换句 · 代入情景**」三部分给出：**替换词 40 个以上**（单字/双字/短语混排）、**替换句 15 句以上**、**代入情景 15 条以上**；每条结果可一键收藏入库。
- **联网搜资料**：接真实搜索 API（Tavily 兼容），**每次至少 15 条**结果（主查询 15 条 + 自动补一路民俗/背景检索合并去重）；结果卡片可点开放大查看；AI 整理成资料卡（重点写**民俗说法 ≥15 条** + 小说灵感点 + 写作要点），卡片同样可点开放大，入库到素材库。
- **拆书分析**：先联网搜公开资料 → AI 整体分析（主题 / 写作思路 / 世界观设定逻辑 / **人物关系** / **全书核心疑问清单** / 分卷列表 / 思维导图）→ 逐条回答核心疑问 → **逐卷详解**（每卷 400-800 字拆解 + 关键情节转折 + 本卷疑问 Q&A + 关键人物 + 表达的意思 + 与主题关系）。「我的笔记」里提出的具体问题会被逐条回答。可存为拆书卡。
- **设置**：AI 端点/Key/模型（默认 DeepSeek `deepseek-chat`）、搜索端点/Key（默认 Tavily）、离线演示开关、连接测试。

**视觉**：B 方案「水墨长卷」深色主题 —— 纸底 `#0E0E0C`、卡片 `#171614`、正文 `#E5DFCF`、朱红 `#C2453A`、描边 `#2B2822`；首页大标题用华文行楷，内页标题用宋体衬线。

## 技术栈
Electron 28 + sql.js(SQLite WASM) + 原生 HTML/CSS/JS + Node fetch(AI/搜索 API) + electron-builder(NSIS)。选型理由见 `docs/02_八项设计.md`。

## 本地运行
```bash
npm install
npm start
```
> 若宿主预设 `ELECTRON_RUN_AS_NODE`，用 `env -u ELECTRON_RUN_AS_NODE npx electron .`。

## 配置
「设置」页填 AI 端点/Key/模型（默认 DeepSeek）与搜索端点/Key（默认 Tavily），Key 仅存本机（`%APPDATA%\writing-companion\config.json`）。未配 Key 可开「离线演示模式」，用内置语料/预置分析演示全流程（界面标注演示数据）。点「载入 100 条内置素材」快速看到完整素材库（自动跳过同名，不会重复）。

## 打包与启动
- `npm run dist` → `dist/文墨灵泉 Setup 2.2.0.exe`（NSIS 安装包）与 `dist/win-unpacked/文墨灵泉.exe`（免安装版）。
- 桌面快捷方式「文墨灵泉」（开始菜单也有），带 `--disable-gpu --no-sandbox` 参数。
- `启动应用.bat`（GBK 编码，避免中文 cmd 乱码）同样带参数启动免安装版。

## 手机版（Android 独立安装包 APK）

- 产物：`dist/文墨灵泉-android-v3.2.0.apk`（约 166 KB，minSdk 23 / Android 6.0+）。
- 它**不是手机浏览器网页**：是一个自带 WebView 的独立 App，界面、100 条内置素材全部打进 APK，装好点图标即用（离线可看素材/玩演示）。
- 原理：`web/`（手机版前端，复用桌面版 `src/renderer` + `src/main/ai.js`）→ 复制进 `mobile/android/assets/www` → 用 Android build-tools 的 aapt2/d8/zipalign/apksigner 手工打包签名，**不需要 Android Studio / Gradle**。
- 重新生成：
  ```bash
  node scripts/build-web.js        # 由桌面源码生成 web/
  python scripts/build-apk.py      # 生成并签名 dist/文墨灵泉-android-v3.2.0.apk
  ```
  依赖放在工作区 `android-sdk/`（build-tools r29 + platform 33 的 android.jar）与本机 JDK（默认 Android Studio 自带 JDK 8）。
- 手机端数据存 App 本地（WebView localStorage），与电脑版不互通；AI Key 在 App 内「设置」填写，只存本机（DeepSeek/Tavily 的跨域头允许 WebView 直连）。
- 发布到 GitHub 的步骤与下载链接格式见 `docs/07_GitHub发布指南.md`；`dist/github-release/` 已放好要上传的 APK / Windows 安装包 / 校验和 / Release 说明。

## 文档索引
| 文件 | 内容 |
|---|---|
| docs/01_选题与设计一页纸.md | 一页纸 |
| docs/02_八项设计.md | 八项设计 |
| docs/03_AI使用说明.md | AI 使用说明（提交物4） |
| docs/04_演示视频脚本.md | 演示脚本（提交物3） |
| docs/05_完成度对照表.md | 完成度+自检 |
| docs/06_作品说明文档.md | 作品说明十板块（提交物5） |
| docs/07_GitHub发布指南.md | Android APK 与 GitHub Release 发布步骤 |
| docs/迭代记录/ | 四轮迭代记录 |

## 截图
`assets/screenshots/`：00 首页 / 01 素材库 / 02 描写替换 / 03 联网搜资料 / 04 拆书 / 05 设置 / 06 拆书结果 / 07 思维导图 / 08 联网搜资料(新) / 09 检索结果放大 / 10 整理资料卡 / 11 资料卡放大 / 12 素材阅读卡 / 13 替换词·替换句·代入情景 / 14 代入情景。全部为深色主题。

## Git 迭代
迭代标签：v0.1.0（素材库）→ v1.0.0（AI 核心）→ v2.2.0（拆书+思维导图）→ v3.0.0（视觉深化与 AI 加量）→ v3.1.0（素材扩到 100 条 + 阅读卡）→ v3.2.0（描写替换三段式）；`git log --oneline --decorate` 查看。
