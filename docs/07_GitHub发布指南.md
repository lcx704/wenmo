# 发布到 GitHub（生成下载链接）

> **当前状态（已发布）**：仓库 https://github.com/lcx704/wenmo 已推送 `main` + 全部标签；Release **v3.2.0** 已发布（APK + Windows 安装包 + SHA256SUMS）；在线演示 **https://lcx704.github.io/wenmo/** 已上线（GitHub Pages，`gh-pages` 分支）。下文留作以后更新版本的步骤参考。
> 目标：让别人（包括手机）能通过一个公开链接下载安装包。
> 本仓库已准备好 **Release 文件包**：`dist/github-release/`
> ```
> dist/github-release/
>   wenmo-lingquan-android-v3.2.0.apk        ← Android 独立安装包（166 KB）
>   wenmo-lingquan-windows-setup-2.2.0.exe   ← Windows 安装包（79 MB）
>   SHA256SUMS.txt
>   README.md                                ← 可直接粘到 Release 说明里
> ```

## 方式一：网页操作（最简单，不需要命令行）

1. 打开 https://github.com/new 新建仓库，名称例如 `wenmo-lingquan`，选 **Public**，不要勾 Add README，点 **Create repository**。
2. 在本仓库目录执行下面命令，把源码推上去（`<你的用户名>` 换成你的 GitHub 用户名）：

   ```bash
   cd writing-companion
   git remote add origin https://github.com/<你的用户名>/wenmo-lingquan.git
   git branch -M main
   git push -u origin main --tags
   ```

   > `.gitignore` 已排除 `dist/`（安装包不进源码历史），安装包走 Releases 上传。
3. 打开仓库的 **Releases → Draft a new release**：
   - **Choose a tag**：输入 `v3.2.0` → 选 *Create new tag: v3.2.0 on publish*
   - **Release title**：`文墨灵泉 v3.2.0`
   - **Describe this release**：把 `dist/github-release/README.md` 的内容粘进去
   - **Attach binaries**：把 `dist/github-release/` 里除 README 外的 4 个文件拖进去
   - 点 **Publish release**
4. 发布后得到下载链接（把 `<用户名>` 换成你的）：

   - Android：`https://github.com/<用户名>/wenmo-lingquan/releases/download/v3.2.0/wenmo-lingquan-android-v3.2.0.apk`
   - Windows：`https://github.com/<用户名>/wenmo-lingquan/releases/download/v3.2.0/wenmo-lingquan-windows-setup-2.2.0.exe`
   - 仓库主页（别人先看这里）：`https://github.com/<用户名>/wenmo-lingquan`

   手机扫码或直接打开 Android 链接即可下载安装。可以把 Android 链接做成二维码贴到 README/PPT。

## 方式二：命令行（装了 GitHub CLI `gh` 并已登录）

```bash
cd writing-companion
gh release create v3.2.0 dist/github-release/wenmo-lingquan-android-v3.2.0.apk \
  dist/github-release/wenmo-lingquan-windows-setup-2.2.0.exe \
  dist/github-release/SHA256SUMS.txt \
  --title "文墨灵泉 v3.2.0" --notes-file dist/github-release/README.md
```

## 方式三：只上传 APK（不发布源码）

如果不想公开源码，也可以新建一个空仓库 → Releases → 直接上传 `dist/github-release/wenmo-lingquan-android-v3.2.0.apk`，链接格式同上。

## 注意

- GitHub Releases 单文件上限 2 GB，这里 79 MB 完全没问题。
- 资源名已用英文（`wenmo-lingquan-...`），下载链接不会有中文百分号编码，二维码更稳。
- 仓库里有 `mobile/android/keystore/`（APK 签名证书）已加入 `.gitignore`，**不要删、不要公开**：以后升级 App 必须用同一个证书签名，才能覆盖安装旧版本。
- 安卓安装包与电脑版共用同一份前端源码：改完代码后 `node scripts/build-web.js` → `python scripts/build-apk.py` 即可重新生成 APK（详见 README「手机版」一节）。
