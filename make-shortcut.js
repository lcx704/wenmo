/** 一次性脚本：用 Electron shell.writeShortcutLink 在桌面和开始菜单创建「文墨灵泉」快捷方式 */
const { app, shell } = require('electron');
const path = require('path');
const os = require('os');

app.whenReady().then(() => {
  const exe = path.join(__dirname, 'dist', 'win-unpacked', '文墨灵泉.exe');
  const cwd = path.join(__dirname, 'dist', 'win-unpacked');
  const desktop = path.join(os.homedir(), 'Desktop');
  const startMenu = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs');

  const opts = {
    target: exe,
    cwd: cwd,
    args: '--disable-gpu --no-sandbox',
    description: '文墨灵泉 - 写作素材与拆书工作台',
    icon: exe,
    iconIndex: 0,
  };

  const targets = [
    ['桌面', path.join(desktop, '文墨灵泉.lnk')],
    ['开始菜单', path.join(startMenu, '文墨灵泉.lnk')],
  ];

  for (const [label, lnk] of targets) {
    try {
      const ok = shell.writeShortcutLink(lnk, 'create', opts);
      console.log(label + '快捷方式', ok ? '创建成功 -> ' + lnk : '创建失败');
    } catch (e) {
      console.log(label + '快捷方式创建异常:', e.message);
    }
  }

  // 回读验证
  try {
    const r = shell.readShortcutLink(path.join(desktop, '文墨灵泉.lnk'));
    console.log('回读:', JSON.stringify({ target: r.target, args: r.args, cwd: r.cwd }));
  } catch (e) {
    console.log('回读失败:', e.message);
  }
  app.quit();
});
