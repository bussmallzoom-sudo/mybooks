import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Tray,
} from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import chardet from 'chardet';
import iconv from 'iconv-lite';
import JSZip from 'jszip';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let currentBossKey = 'Alt+Q';
let isQuitting = false;

const DATA_FILE = () => path.join(app.getPath('userData'), 'ink-vertical-data.json');

/** 建立極簡系統匣圖示（內嵌 16x16 PNG DataURL，免外部圖檔依賴） */
function createTrayIcon() {
  // 簡約深炭底白字「墨」意象的 SVG 轉 DataURL
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="7" fill="#2C2C2C"/>
      <rect x="3" y="3" width="26" height="26" rx="5" fill="none" stroke="#D4A373" stroke-width="1.5"/>
      <line x1="21" y1="8" x2="21" y2="24" stroke="#F4F4F4" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="15" y1="8" x2="15" y2="20" stroke="#DCDCDC" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="9" y1="8" x2="9" y2="23" stroke="#D4A373" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `.trim();
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl).resize({ width: 16, height: 16 });
}

/** 切換視窗顯示／隱藏（老闆鍵核心動作） */
function toggleBossHide() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
    // 隱藏前先通知前端立即停止 TTS 朗讀，避免聲音繼續播放
    mainWindow.webContents.send('boss-key-triggered');
    mainWindow.hide();
  } else {
    mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
}

/** 註冊全域老闆鍵 */
function registerBossKey(accelerator: string): { ok: boolean; error?: string } {
  try {
    globalShortcut.unregisterAll();
    if (!accelerator.trim()) {
      currentBossKey = '';
      return { ok: true };
    }
    const success = globalShortcut.register(accelerator, () => {
      toggleBossHide();
    });
    if (!success) {
      return { ok: false, error: `無法註冊快捷鍵「${accelerator}」，可能已被其他程式佔用` };
    }
    currentBossKey = accelerator;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `無效的快捷鍵格式：${String(err)}` };
  }
}

/** 建立系統匣 */
function setupTray() {
  if (tray) return;
  tray = new Tray(createTrayIcon());
  tray.setToolTip('墨韻直讀 — 點擊顯示／隱藏視窗');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '顯示 / 隱藏閱讀器',
      click: () => toggleBossHide(),
    },
    { type: 'separator' },
    {
      label: '結束墨韻直讀',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => toggleBossHide());
}

/** 建立主視窗 */
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 680,
    minHeight: 500,
    frame: false,
    backgroundColor: '#2C2C2C',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', () => {
    if (!isQuitting) {
      isQuitting = true;
    }
  });

  // 開發模式連 Vite dev server，打包或正式啟動載入 dist/index.html
  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  const devUrl = 'http://localhost:5173';
  const distIndex = path.join(__dirname, '../dist/index.html');

  if (isDev && !fs.existsSync(distIndex)) {
    mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex);
  } else {
    mainWindow.loadURL(devUrl);
  }
}

/** 剝離 HTML 標籤並保留段落換行（用於 EPUB 解析） */
function stripHtmlToParagraphs(html: string): string {
  const withoutHead = html
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const withBreaks = withoutHead
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  // 解碼常見 HTML 實體
  return withBreaks
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

/** 解析 EPUB 檔案為章節結構 */
async function parseEpubFile(filePath: string) {
  const buffer = await fs.promises.readFile(filePath);
  const zip = await JSZip.loadAsync(buffer);

  // 1. 尋找 OPF 路徑
  let opfPath = '';
  const containerFile = zip.file('META-INF/container.xml');
  if (containerFile) {
    const containerXml = await containerFile.async('string');
    const match = containerXml.match(/full-path="([^"]+)"/i);
    if (match) opfPath = match[1];
  }
  if (!opfPath) {
    const fallback = Object.keys(zip.files).find((f) => f.endsWith('.opf'));
    if (fallback) opfPath = fallback;
  }

  let bookTitle = path.basename(filePath, path.extname(filePath));
  const chapters: { title: string; content: string }[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async('string');
    const opfDir = path.posix.dirname(opfPath);

    // 擷取書名
    const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    if (titleMatch && titleMatch[1].trim()) {
      bookTitle = titleMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    // 建立 manifest id -> href 對照表
    const manifestMap = new Map<string, string>();
    const itemRegex = /<item\s+([^>]+)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
      const attrs = itemMatch[1];
      const idM = attrs.match(/id="([^"]+)"/i);
      const hrefM = attrs.match(/href="([^"]+)"/i);
      if (idM && hrefM) {
        manifestMap.set(idM[1], decodeURIComponent(hrefM[1]));
      }
    }

    // 依 spine 順序讀取各章節 XHTML
    const spineRegex = /<itemref\s+[^>]*idref="([^"]+)"/gi;
    let spineMatch: RegExpExecArray | null;
    let chapterIdx = 1;
    while ((spineMatch = spineRegex.exec(opfXml)) !== null) {
      const href = manifestMap.get(spineMatch[1]);
      if (!href) continue;
      const fullEntryPath =
        opfDir && opfDir !== '.' ? path.posix.join(opfDir, href) : href;
      const entry = zip.file(fullEntryPath) || zip.file(href);
      if (!entry) continue;

      const html = await entry.async('string');
      const headingMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
      const chTitle = headingMatch
        ? headingMatch[1].replace(/<[^>]+>/g, '').trim()
        : `第 ${chapterIdx} 章`;
      const plain = stripHtmlToParagraphs(html).trim();
      if (plain.length > 0) {
        chapters.push({ title: chTitle || `第 ${chapterIdx} 章`, content: plain });
        chapterIdx += 1;
      }
    }
  }

  const combined = chapters.map((c) => `${c.title}\n${c.content}`).join('\n\n');
  return {
    title: bookTitle,
    content: combined,
    encoding: 'UTF-8 (EPUB)',
    format: 'epub' as const,
    chapters,
  };
}

/** 讀取 TXT / MD 並自動偵測最佳編碼 */
async function readTextBookFile(filePath: string, ext: '.txt' | '.md') {
  const buffer = await fs.promises.readFile(filePath);
  const sample = buffer.subarray(0, Math.min(buffer.length, 65536));

  let detected = chardet.detect(sample) || 'UTF-8';
  // 標準化常見中文編碼名稱
  const upper = detected.toUpperCase();
  if (upper.includes('GB') || upper === 'ISO-8859-1') {
    // 簡體舊小說常被誤判為 ISO-8859-1，若非合法 UTF-8 則優先嘗試 GB18030
    detected = upper.includes('GB') ? 'gb18030' : 'utf8';
  } else if (upper.includes('BIG5')) {
    detected = 'big5';
  } else if (upper.includes('UTF-16LE')) {
    detected = 'utf16le';
  } else if (upper.includes('UTF-16BE')) {
    detected = 'utf16be';
  } else if (upper.includes('UTF-8') || upper === 'ASCII') {
    detected = 'utf8';
  }

  let content = iconv.decode(buffer, detected);

  // 若 UTF-8 解碼出現大量亂碼替換字元（U+FFFD），自動降級改以 Big5 或 GB18030 重新解碼
  if (detected === 'utf8') {
    const replacementCount = (content.match(/\uFFFD/g) || []).length;
    if (replacementCount > 10) {
      const big5Try = iconv.decode(buffer, 'big5');
      const gbTry = iconv.decode(buffer, 'gb18030');
      const big5Bad = (big5Try.match(/\uFFFD/g) || []).length;
      const gbBad = (gbTry.match(/\uFFFD/g) || []).length;
      if (big5Bad <= gbBad) {
        content = big5Try;
        detected = 'Big5';
      } else {
        content = gbTry;
        detected = 'GB18030';
      }
    }
  }

  return {
    title: path.basename(filePath, ext),
    content,
    encoding: detected.toUpperCase(),
    format: ext === '.md' ? ('md' as const) : ('txt' as const),
  };
}

/** 取得 Windows 系統中文字型名稱清單 */
function getWindowsSystemFonts(): Promise<string[]> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve([]);
      return;
    }
    const cmd =
      'powershell -NoProfile -Command "[System.Reflection.Assembly]::LoadWithPartialName(\'System.Drawing\') | Out-Null; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }"';
    exec(cmd, { encoding: 'utf8', maxBuffer: 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) {
        resolve([]);
        return;
      }
      const list = stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      resolve(list);
    });
  });
}

// 註冊 IPC 通訊處理器
function setupIpcHandlers() {
  ipcMain.handle('window-minimize', () => mainWindow?.minimize());
  ipcMain.handle('window-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window-close', () => {
    isQuitting = true;
    mainWindow?.close();
  });
  ipcMain.handle('window-toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });
  ipcMain.handle('window-hide-to-tray', () => {
    toggleBossHide();
  });

  ipcMain.handle('open-file-dialog', async () => {
    if (!mainWindow) return { filePath: '', canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '選擇要直式閱讀的文件',
      properties: ['openFile'],
      filters: [
        { name: '支援的文字與電子書檔案', extensions: ['txt', 'md', 'epub'] },
        { name: '純文字檔 (*.txt)', extensions: ['txt'] },
        { name: 'EPUB 電子書 (*.epub)', extensions: ['epub'] },
        { name: 'Markdown (*.md)', extensions: ['md'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { filePath: '', canceled: true };
    }
    return { filePath: result.filePaths[0], canceled: false };
  });

  ipcMain.handle('read-book-file', async (_event, filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.epub') {
      return parseEpubFile(filePath);
    }
    return readTextBookFile(filePath, ext === '.md' ? '.md' : '.txt');
  });

  ipcMain.handle('load-app-data', async () => {
    try {
      const file = DATA_FILE();
      if (!fs.existsSync(file)) {
        return { books: [], settings: {} };
      }
      const raw = await fs.promises.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed?.settings?.bossKey) {
        registerBossKey(parsed.settings.bossKey);
      }
      return {
        books: Array.isArray(parsed.books) ? parsed.books : [],
        settings: parsed.settings || {},
      };
    } catch {
      return { books: [], settings: {} };
    }
  });

  ipcMain.handle('save-app-data', async (_event, data) => {
    try {
      await fs.promises.writeFile(DATA_FILE(), JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('get-system-fonts', async () => {
    return getWindowsSystemFonts();
  });

  ipcMain.handle('set-boss-key', (_event, accelerator: string) => {
    return registerBossKey(accelerator);
  });

  ipcMain.handle('get-sample-book-path', () => {
    const devPath = path.join(app.getAppPath(), 'sample', '示範小說_蒼穹鏡影.txt');
    if (fs.existsSync(devPath)) return devPath;
    return path.join(process.resourcesPath, 'sample', '示範小說_蒼穹鏡影.txt');
  });
}

app.whenReady().then(() => {
  setupIpcHandlers();
  createMainWindow();
  setupTray();
  registerBossKey(currentBossKey);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
