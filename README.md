# 墨韻直讀（InkVertical）

專為繁體中文打造的跨平台直式文字閱讀器，一份程式碼同時支援 **Windows 電腦桌面版（Electron）** 與 **手機離線 App（PWA，Android / iPhone 通用）**。

## 核心特色
- **經典中文直排引擎**：標準由上而下、由右至左排版（`vertical-rl`），支援直排標點最佳化、兩位數數字縱中橫、段落首行縮排、字體／字級／行距／字距／邊距自由微調。
- **護眼紙質與深色主題**：內建炭灰護眼、宣紙米白、古籍暖黃、竹韻護眼、深夜純黑 5 款配色。
- **多格式與防亂碼**：支援 `.txt`（自動偵測 UTF-8／Big5／GB18030／UTF-16）、`.epub`、`.md`。
- **簡繁一鍵轉換**：內建 OpenCC 字典，一鍵切換原文／台灣繁體／簡體。
- **免費離線語音朗讀（TTS）**：直接呼叫系統內建中文語音，免外部 API，支援段落高亮與語速切換。
- **電腦版專屬老闆鍵**：預設 `Alt + Q` 一鍵隱藏至右下角系統匣並自動靜音朗讀。
- **手機 PWA 離線使用**：支援觸控左右滑動翻頁、IndexedDB 離線書櫃，加入手機主畫面後可完全離線閱讀。

## 電腦版啟動方式
```bash
npm install
npm start
```
或直接雙擊專案資料夾中的 `啟動墨韻直讀.bat`。

## 手機 PWA 部署至 GitHub Pages
本專案已內建 `.github/workflows/deploy-pages.yml`：
1. 將本專案推送至您的 GitHub 儲存庫（`main` 分支）。
2. 在 GitHub 儲存庫頁面進入 **Settings → Pages → Build and deployment → Source**，選擇 **GitHub Actions**。
3. 等待約 1 分鐘自動建置完成後，用手機瀏覽器開啟 GitHub Pages 網址，點擊「**加入主畫面**」即可作為獨立離線 App 使用！
