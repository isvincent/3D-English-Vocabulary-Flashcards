# 🏙️ 3D 英文單字卡沉浸式學習園區

> **Urban & Heritage Vocab 3D Academy** — 在 3D 城市與古蹟園區中學習 24 個核心英文單字。
> 支援 **RWD 響應式版面**（手機／平板／桌機）、**PWA**（可安裝到主畫面、可離線使用），
> 以及 **大字級閱讀模式**（標準／大／特大三段切換）。

![Three.js](https://img.shields.io/badge/Three.js-r128-000?logo=three.js)
![PWA](https://img.shields.io/badge/PWA-ready-5A0FC8?logo=pwa)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38BDF8?logo=tailwindcss&logoColor=white)
![Version](https://img.shields.io/badge/version-2.1.0-0ea5e9)
![No Build Needed](https://img.shields.io/badge/部署-免建置-22c55e)

<p align="center">
  <img src="icons/icon-512.png" width="128" alt="App icon" />
</p>

---

## ✨ 功能特色

| 區塊 | 內容 |
| --- | --- |
| 🎡 **3D 園區** | 中央翻轉主卡、24 張環形單字卡轉盤、西側古蹟保存亭、東側都市摩天樓與單軌電車、北側行動指揮塔，以及 4 位可互動角色 |
| 📖 **教學單元** | 依單元篩選與即時搜尋，每個單字附音標、詞性、中文解釋、搭配用法與 2 個例句，全部可點擊發音 |
| 🔁 **反覆演練** | 雙面翻轉卡（同步翻轉 3D 主卡）＋間隔重複；聽音拼字與例句克漏字 |
| 📝 **學習測驗** | 字義配對、聽力辨識、語境克漏字三種題型；成績報告、錯題一鍵演練、最佳紀錄 |
| 🗣️ **語音** | Web Speech API 英語發音，可切換 1.0x／0.75x 慢速 |
| 🎵 **音效** | Tone.js 合成介面音效與環境和弦（延遲載入，不拖慢首頁） |
| 🔠 **字級切換** | 頂部「AA」按鈕或鍵盤 `A`：標準 100%／大 112.5%／特大 125%，整個介面等比放大並記住選擇 |
| 💾 **學習紀錄** | 熟練單字、語速、光照模式、字級、最後學習的單字，皆自動存在瀏覽器 |

### 操作方式

| 動作 | 桌機 | 手機／平板 |
| --- | --- | --- |
| 旋轉視角 | 左鍵拖曳 | 單指拖曳 |
| 平移 | 右鍵拖曳或 Shift + 拖曳 | 雙指拖曳 |
| 縮放 | 滑鼠滾輪 | 雙指捏合 |
| 選單字／翻卡／找角色 | 點擊 3D 物件 | 點擊 3D 物件 |

**鍵盤快捷鍵：** `←` `→` 換單字 · `F` 翻轉主卡 · `S` 播放發音 · `A` 切換字級 · `0` 回到全景 · `Esc` 關閉對話

---

## 🔠 v2.1 更新：放大文字、提升可讀性

**介面文字整體放大**（`tailwind.config.js` 重新定義字級）

| Tailwind class | v2.0 | v2.1 |
| --- | --- | --- |
| `text-[10px]`／`text-[11px]` → `text-2xs` | 10–11px | **13px** |
| `text-xs` | 12px | **14px** |
| `text-sm` | 14px | **16px** |
| `text-base` | 16px | **18px** |
| `text-lg`／`text-xl`／`text-3xl` | 18／20／30px | **20／22／34px** |

- 例句、中文解釋、角色對話、測驗題目再提高一級字級並加大行距；說明文字對比度提高（`slate-500 → slate-400`）
- 新增 **字級切換按鈕（AA）**：標準／大／特大，所有字級與間距皆為 `rem`，整體等比放大；
  在 `<head>` 先套用上次的設定，避免載入時畫面跳動
- 學習面板、左下資訊列、角色對話框的寬度改用 `rem`（並以 `vw` 設上限），放大字級時版面會一起變寬、但不會擠掉 3D 場景
- 手機（≤ 480px）自動收斂放大幅度（大 106.25%／特大 112.5%）；底部抽屜分頁在手機上隱藏圖示與「收合」字樣，三個分頁完整顯示
- **3D 場景文字放大**：主卡、24 張轉盤卡、看板、監控螢幕的字級約放大 20–30%，
  並新增 `fitFont()` 自動縮字（長單字不會超出卡片）與 `wrapLines()` 自動換行加「…」
- 提示訊息（Toast）改為依內容寬度顯示，不會在手機上被擠成直排
- `sw.js` 快取版本升為 `v2.1.0`：已安裝的使用者會看到「🆕 有新版本 → 立即更新」

---

## 🚀 v2 優化內容（相較於原始單檔版本）

**效能**
- Tailwind 改為**預先編譯**（約 30 KB），不再於瀏覽器載入約 400 KB 的 JIT 編譯器，也不會出現「不應用於正式環境」的警告
- three.js 改用 `defer` 載入；Tone.js 改為**閒置時延遲載入**，首次載入更快
- 依裝置效能自動調整像素比例、陰影解析度與反鋸齒（手機更省電）
- 24 張轉盤卡片**共用幾何與材質**；網頁字型載入完成後重繪 3D 卡片文字
- 分頁隱藏時暫停 3D 運算；角色名牌改用 GPU 加速的 `transform` 定位

**操作與相容性**
- 滑鼠、觸控、觸控筆統一改用 **Pointer Events**，捏合縮放與平移更穩定
- 修正拖曳多圈後按「回到全景」鏡頭會連轉好幾圈的問題
- 直向手機自動拉遠鏡頭並加大視角，整個園區都能入鏡
- 桌機滑過可點擊的 3D 物件會顯示手指游標
- 新增鍵盤快捷鍵、ARIA 標籤、焦點外框、`prefers-reduced-motion` 支援

**錯誤修正**
- 克漏字無法挖空 `conclude → concluded` 等 e 結尾變化形 → 已修正（24 字全數驗證）
- 洗牌與出題改用 Fisher–Yates 演算法（原寫法分佈不均）
- 測驗分數改以答對題數計算（原 24 題全對只會顯示 96 分）
- 搜尋字串改為跳脫後再輸出（避免 HTML 注入）
- `localStorage` 讀寫加上保護（無痕模式不會讓網頁中斷）
- 手機上不會再自動彈出鍵盤

**新增**
- 演練佇列會跟著單元篩選；測驗報告可「演練錯題」；最佳成績紀錄
- 3D 場景載入畫面；不支援 WebGL 時仍可使用學習面板

---

## 📱 RWD 響應式設計

| 螢幕 | 版面 |
| --- | --- |
| **桌機（≥ 1024px）** | 學習面板固定在右側（28rem，最多 46% 螢幕寬），左下為目前單字與視角／人物快捷列 |
| **平板（768–1023px）** | 同桌機版面，面板寬度為 24rem（最多 50% 螢幕寬） |
| **手機直向（< 768px）** | 學習面板變成**底部抽屜**（預設收合，點分頁展開，再點一次收合）；角色對話框移到上方；字級放大幅度自動收斂 |
| **手機橫向（高度 ≤ 520px）** | 壓縮間距、面板寬度最多佔 44%，對話框貼齊頂端 |

- 支援 iPhone 瀏海與 Home Bar 安全區域（`viewport-fit=cover` + `env(safe-area-inset-*)`）
- 使用 `100dvh` 避免手機網址列造成版面跳動
- 頂部工具列、左下資訊列、底部抽屜的實際高度由 `ResizeObserver` 量測後寫入 CSS 變數，自動避開重疊

---

## 📲 PWA（安裝與離線）

- **可安裝：** Chrome／Edge 會在工具列顯示「📲 安裝 App」按鈕；
  iPhone／iPad 請用 Safari 開啟 → 分享 → **加入主畫面**
- **可離線：** 首次開啟後，App 本體與 three.js、Tone.js 會被快取，之後沒有網路也能開啟 3D 場景與所有練習
  （語音朗讀使用作業系統內建語音，離線時依裝置而定）
- **自動更新：** 網站更新後會出現「🆕 有新版本 → 立即更新」提示
- **捷徑：** 長按 App 圖示可直接進入「反覆演練」或「學習測驗」
- **網址參數：** `?tab=practice`、`?tab=quiz`、`?word=5`

---

## 📁 專案結構

```
.
├── index.html              # 首頁（版面結構）
├── manifest.webmanifest    # PWA 設定：名稱、圖示、主題色、捷徑
├── sw.js                   # Service Worker：離線快取與更新
├── css/
│   ├── tailwind.css        # 預先編譯的 Tailwind（由 src/ 產生，請勿手動修改）
│   └── style.css           # 自訂樣式、RWD 版面與字級切換
├── js/
│   ├── data.js             # 24 個單字與 4 位角色的資料（修改教材只要改這裡）
│   └── app.js              # 主程式：3D 場景、語音、教學／演練／測驗、PWA
├── icons/                  # PWA 與網站圖示（含 maskable 與 Apple Touch Icon）
├── src/
│   └── tailwind.input.css  # Tailwind 原始檔
├── tools/
│   └── make_icons.py       # 重新產生圖示的 Python 腳本
├── tailwind.config.js      # Tailwind 設定（v2.1 放大後的字級表）
├── package.json            # 只有開發時（重新編譯 CSS）才需要
├── .nojekyll               # 讓 GitHub Pages 直接提供檔案
├── .gitignore
└── README.md
```

---

## 🌐 部署到 GitHub Pages（免建置）

1. 在 GitHub 建立新的儲存庫（例如 `vocab-3d-academy`）
2. 在專案資料夾執行：

   ```bash
   git init
   git add .
   git commit -m "3D 英文單字卡學習園區 v2.1：大字級 + RWD + PWA"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/vocab-3d-academy.git
   git push -u origin main
   ```

3. 到儲存庫 **Settings → Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，按 **Save**
4. 約 1 分鐘後即可在 `https://<你的帳號>.github.io/vocab-3d-academy/` 開啟

> 所有路徑都是相對路徑，放在子資料夾（GitHub Pages 專案網址）也能正常運作。
> PWA 需要 HTTPS，GitHub Pages 已自動提供。

---

## 🛠️ 本機開發

Service Worker 無法在 `file://` 執行，請用本機伺服器開啟：

```bash
# 擇一即可
python -m http.server 8080
npx serve -l 8080 .
```

然後開啟 <http://localhost:8080>。

### 修改樣式後重新編譯 Tailwind

只有在 `index.html` 或 `js/` 裡**新增了原本沒用過的 Tailwind class** 時才需要：

```bash
npm install
npm run build:css     # 或 npm run watch:css 自動監看
```

### 修改單字教材

編輯 `js/data.js` 的 `VOCAB_DATA`（單字、音標、中文、搭配、例句）與 `CHARACTERS_DATA`（角色台詞與相關單字）。
程式會依資料數量自動調整總數、轉盤卡片與測驗題數。

### 調整字級

- 全站字級表：`tailwind.config.js` 的 `fontSize`，修改後執行 `npm run build:css`
- 三段字級比例：`css/style.css` 開頭的 `html[data-font="lg"]`／`html[data-font="xl"]`
- 3D 卡片與看板文字：`js/app.js` 的 `createCardFrontTexture()`、`createCardBackTexture()`、`updateMainBillboard()`

### 發布新版本

修改任何檔案後，把 `sw.js` 的 `CACHE_VERSION` 加 1（例如 `v2.1.1`），
使用者下次開啟時就會看到「立即更新」提示。

### 重新產生圖示

```bash
pip install pillow
python tools/make_icons.py
```

---

## 🧩 使用技術

- [Three.js r128](https://threejs.org/) — WebGL 3D 場景
- [Tone.js 14.8](https://tonejs.github.io/) — 介面音效與環境音樂
- [Tailwind CSS 3](https://tailwindcss.com/) — 介面樣式（預先編譯）
- Web Speech API — 英語發音
- Service Worker + Web App Manifest — PWA

## 🌏 瀏覽器支援

Chrome／Edge 90+、Safari 15+（iOS 15+）、Firefox 90+。需支援 WebGL；不支援時仍可使用學習面板。

## 📄 授權

教學用途，歡迎老師與學生自由使用與修改。
