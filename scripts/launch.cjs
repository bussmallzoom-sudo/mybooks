// 清除可能從編輯器繼承的 ELECTRON_RUN_AS_NODE 環境變數，確保 Electron 正常以桌面視窗模式啟動
const { spawn } = require('child_process');
const path = require('path');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const electronBin = require('electron');
const child = spawn(electronBin, [path.join(__dirname, '..')], {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
