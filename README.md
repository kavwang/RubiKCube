# Rubik Cube 魔術方塊教學解題器（2×2 / 3×3）

[English README](README.en.md) | [線上展示 (Demo)](https://kavwang.github.io/RubiKCube/)

一款純前端、直接在瀏覽器執行的 2×2 與 3×3 魔術方塊教學與解題工具。核心目標是不只「給出答案」，更透過即時階段追蹤、3D 動態導引與 5.1 環繞空間音效，幫助使用者跟著步驟學會還原，也能一鍵切換至速解／最佳解比較最短路徑。

---

## 核心功能

### 解題演算法與物理驗證
- **2×2 雙模式求解**：支援 **LBL 分層教學（3 階段）** 與 **雙向 BFS 最佳解**（God's Number ≤ 11 步），並進行各階段冗餘步數化簡。
- **3×3 雙模式求解**：
  - **LBL 分層教學（7 階段）**：底層十字 → 底層角塊 → 中層邊塊 → 頂層方向 (OLL) → 頂層位置 (PLL)，內建各階段步數化簡與 D 層常用公式標籤提示。
  - **Kociemba Two-Phase 速解**：純 JavaScript 從零實作，平均約 21 步（涵蓋 Distance-20 / Superflip 與精確 Phase 1→2 邊界剪枝），透過 Web Worker 在背景執行緒運算不卡介面。
- **即時 LBL 階段偵測**：3D 視窗左上角 HUD 與可點擊的 7/3 階段進度條（含已完成 `✓` 標記），無論在編輯、掃描、滑動轉層或逐步播放時皆即時同步進度。
- **群論可解性驗證**：求解前自動檢查角塊方向守恆（$\sum co \equiv 0 \pmod 3$）、稜塊方向守恆（$\sum eo \equiv 0 \pmod 2$）、塊體唯一性與置換奇偶性（$\operatorname{parity}(cp) = \operatorname{parity}(ep)$）；若偵測到不合法角塊，會於 3D 畫面以橘色脈衝高亮提示可疑位置。

### 3D 工作室視覺、特效與 180° 兩步強化導引
- **Apple Pro 工作室渲染**：採用 `RoundedBoxGeometry` 圓角方塊、立體倒角貼紙與中性多點工作室打光（`NeutralToneMapping`）；右上角 Popover 隨時切換 **經典黑 (`Classic`) / 無邊框 (`Stickerless`) / 碳纖維 (`Carbon`)** 外觀，並支援可開關的 `U/D/F/B/R/L` 3D 方位標記與 `prefers-reduced-motion` 減敏模式。
- **動感回饋特效**：轉層具備磁吸過衝回彈、徑向呼吸分離、整顆扭力微震與霓虹切面能量環；打亂播放高速連發瀑布；塗色擴散彩色震波、重設觸發對角波浪；復原完成時觸發 **360° 懸浮旋轉、三層陀螺儀震波、140 片 3D 翻滾彩帶與 90 顆星爆火花** 慶祝秀。
- **3D 幾何穩定性**：透過精確 90° 四元數吸附、root-local 貼紙座標映射與首幀動畫進度鉗制，確保高速連播與特效期間方塊顏色與朝向不飄移。
- **180°（`×2`）兩步強化導引**：保留標準 `U2 / R2` 單步 HTM 記號，搭配 **`1.95×` 慢速兩段式卡點動畫（`90° + detent + 90°`）**、雙軌琥珀金 3D 導引箭頭＋雙彗星＋`×2` 3D 標記、浮動橫幅（`↻↻ L2 轉兩次 180° ×2`），以及播放器／手機底欄／步驟列表的琥珀色 `×2` 徽章。

### 5.1 環繞聲道與 3D HRTF 空間音訊
- **純 Web Audio API 即時合成**（零外部音檔），搭配手機微震動回饋與頂部一鍵靜音切換。
- **真 5.1 環繞自動偵測**：偵測到 6 聲道輸出設備（`maxChannelCount >= 6`）時，自動啟用 SMPTE 離散 6 聲道（`FL / FR / C / LFE / SL / SR`）與獨立 **110 Hz LFE 重低音通道**，音效按鈕同步顯示 `5.1` 徽章。
- **3D HRTF 雙耳回退**：在 2.0 雙聲道或耳機環境下，自動切換至 `HRTF` 空間化定位並透過 `DynamicsCompressorNode` 提升清晰度與音量。
- **視角連動與兩拍同步音效**：聽者朝向隨 3D 攝影機即時旋轉，音效精準貼合當下視角中轉動的面；`180°` 轉層依動畫幀同步觸發兩拍升音卡榫（`440 Hz → 660 Hz` 搭配方位角掃掠）；復原慶祝搭配 360° 環繞音效與 LFE 重低音衝擊波。

### 相機即時掃描
- 多階段輪廓搜尋與跨幀追蹤，兼容手持遮擋、無貼紙魔方細縫與室內弱光環境。
- 6 面掃描完成後透過外部注入的物理驗證器即時檢查可解性，並於視訊格線與 2D 預覽圖上以橘色標記可疑扭轉角塊。

### 跨裝置介面、快捷鍵與離線 PWA
- **雙端最佳化排版**：頂部 `[2×2 | 3×3]` 一鍵切換、Apple 風格 Light / Dark 主題與繁中／英文（`zh-TW` / `en`）多語系。桌機版採用圓角懸浮玻璃側欄與統一底部 `FloatingSolverCard`；行動版採用跟手拖曳抽屜（`52dvh`），收合後保留 6 色快速塗色列或「下一步」拇指播放控制列。
- **完整編輯與播放工作流**：編輯區支援 **Undo/Redo**、**URL 題目分享**（`?scramble=` / `?state=`）、色票即時貼紙計數（`4/4`、`9/9`）、可收合公式鍵盤、2D 展開圖、`塗色 / 轉層` 雙模式、`0.5× / 1× / 2×` 倍速播放，以及切換解法自動重算。
- **離線 PWA 支援**：內建 Web App Manifest 與 Network-First Service Worker（支援離線開啟 `?scramble=` / `?state=` 分享連結），可安裝至主畫面離線使用。
- **無障礙設計**：遵循 WAI-ARIA 語意（`radiogroup`、`tablist`、`role="status"` / `aria-live="polite"`）、$\ge 44\text{px}$ 觸控熱區與全域 `:focus-visible` 焦點樣式。

| 快捷鍵 | 功能 |
|---|---|
| `Space` / `→` | 下一步（若正在自動播放會先停止） |
| `←` | 上一步 |
| `Ctrl+Z` / `⌘Z` | 復原編輯（Undo） |
| `Ctrl+Y` / `Ctrl+Shift+Z` / `⌘⇧Z` | 重做編輯（Redo） |

---

## 技術架構

| 技術 | 用途 |
|---|---|
| **Vite 8** | 模組打包與高速開發伺服器 |
| **TailwindCSS v4** | 樣式系統與 Apple 風格 Light / Dark 主題 |
| **Three.js v0.185** | 3D 渲染、PBR 材質與轉動動畫 |
| **Custom Kociemba Solver** | 純 JS 從零實作的 3×3 兩階段速解演算法 |
| **Web Workers** | 背景執行緒解題運算，避免阻塞 UI |
| **Web Audio API (5.1 / HRTF)** | 即時合成 5.1 環繞與 3D 雙耳空間音效 |
| **Node.js `node:test`** | 內建單元與冒煙測試框架（零額外測試套件） |
| **Playwright** | 桌面版與行動版跨瀏覽器端對端（E2E）測試 |
| **GitHub Actions** | CI 自動測試與 GitHub Pages 自動部署 |

---

## 專案結構與 Clean Architecture

採用 **Clean Architecture ＋ Feature-Sliced** 四層單向依賴架構，所有邊界規則由 [architecture-boundaries.test.js](tests/unit/core/architecture-boundaries.test.js) 在 CI 中自動守護：

```text
RubiKCube/
├─ index.html                        # 首頁進入點 (-> src/app/home.js)
├─ two-by-two.html                   # 2x2 頁面進入點 (-> src/app/two-by-two.js)
├─ three-by-three.html               # 3x3 頁面進入點 (-> src/app/three-by-three.js)
├─ vite.config.js                    # Vite 設定檔
├─ playwright.config.js              # Playwright E2E 設定檔
├─ package.json                      # NPM 腳本與相依套件
├─ LICENSE                           # Apache License 2.0
│
├─ .github/workflows/
│  └─ ci-deploy.yml                  # GitHub Actions CI/CD
│
├─ public/
│  ├─ favicon.svg                    # 魔方 SVG 圖示
│  ├─ manifest.webmanifest           # PWA Web App Manifest
│  └─ sw.js                          # Network-First 離線 Service Worker
│
├─ src/
│  ├─ app/                           # Composition Root（DI 組裝、Worker 與 View 注入）
│  │  ├─ home.js
│  │  ├─ two-by-two.js
│  │  └─ three-by-three.js
│  │
│  ├─ core/                          # 共用基礎層（嚴禁反向依賴 features/ 或 app/）
│  │  ├─ domain/                     #   move-notation.js（轉法記號、反演與化簡）
│  │  ├─ application/                #   BaseSolverPageController（依賴注入控制器）
│  │  ├─ infrastructure/             #   BaseCubeView、PBR 視覺/燈光、5.1/HRTF 音效、PWA
│  │  ├─ presentation/               #   dom-helpers、錯誤翻譯與 18 個共用 UI 元件
│  │  ├─ i18n/                       #   多語系語料 (zh-TW / en)
│  │  └─ styles/                     #   TailwindCSS v4 全域樣式、環境光暈與主題
│  │
│  └─ features/                      # 獨立功能切片（禁止跨 feature 直接依賴）
│     ├─ home/                       #   首頁 3D 預覽與初始化
│     ├─ camera-scanner/             #   相機掃描（domain 純演算法 / infra 串流 / UI 彈窗）
│     ├─ two-by-two/                 #   2x2（domain / application / infra / presentation）
│     └─ three-by-three/             #   3x3（domain 含 validator & Kociemba / app / infra / presentation）
│
└─ tests/
   ├─ helpers/                       # 共用測試輔助
   ├─ unit/                          # 單元測試（鏡像 src/core 與 src/features，含邊界測試）
   ├─ smoke/                         # 冒煙測試（2x2 / 3x3 50 輪隨機打亂還原驗證）
   └─ e2e/                           # Playwright E2E 測試（桌面 + 行動版）
```

| 分層 | 職責與依賴約束 |
|---|---|
| **Composition Root (`src/app/`)** | 唯一負責組裝並注入各 Feature 的 `domain`、`infrastructure`、`presentation` 與 Web Worker。 |
| **Domain** | 純運算模組（演算法、驗證器、轉法化簡、階段偵測），禁止操作 DOM 或依賴 `three`、`i18n`、`infrastructure`、`application`、`presentation`。 |
| **Application** | 狀態機、播放控制、Undo/Redo 與 URL 分享流程，僅透過注入工廠呼叫外層。 |
| **Infrastructure** | Three.js 3D 繪製與動畫、Web Workers、Web Audio 5.1/HRTF 合成、相機串流與 PWA Service Worker。 |
| **Presentation** | DOM 輔助、錯誤本地化、共用 UI 元件、頁面 View 與相機掃描彈窗。 |

---

## 開發與測試

需安裝 [Node.js](https://nodejs.org/)（建議 v24+ LTS）。

```bash
# 安裝相依套件
npm install

# 啟動開發伺服器（預設 http://localhost:5173/）
npm run dev

# 建置正式版（輸出至 dist/）與本機預覽
npm run build
npm run preview
```

### 測試指令與涵蓋範圍

```bash
npm test              # 執行全部單元與冒煙測試（96 項）
npm run test:unit     # 僅執行單元測試
npm run test:smoke    # 僅執行冒煙測試
npm run test:e2e      # 執行 Playwright E2E 測試（42 項）
npm run test:e2e:ui   # 開啟 Playwright 互動式測試 UI
```

| 測試類型 | 涵蓋重點 |
|---|---|
| **單元與冒煙測試（96 項，`node:test`）** | 轉法記號與化簡、Kociemba 六大座標與方塊不變量、回歸測試（Distance-20 / Superflip / Phase 1→2 邊界）、群論物理可解性驗證、2×2 / 3×3 LBL 求解與即時階段偵測、3D 數學（`cube-view-math`）、5.1 / HRTF 空間音訊（`sound-spatial`）、播放快捷鍵（`playback-shortcuts`）、相機輪廓與色彩分類、i18n／錯誤契約、架構邊界守護，以及 2×2 與 3×3 各 50 輪隨機打亂還原冒煙測試。 |
| **E2E 測試（42 項，Playwright）** | 同時驗證 `chromium-desktop`（1280×800）與 `chromium-mobile`（390×844）：首頁導航與主題／語系切換、2×2 / 3×3 求解與統一播放器、Header 尺寸快切、`180°` 單步與倍速切換、Undo/Redo、URL 預載入、3D 方位標記與外觀 Popover、手機底部抽屜、`轉層` 後視角旋轉、即時 LBL 階段 HUD 與相機輪廓掃描流程。 |

---

## CI / CD 與瀏覽器支援

透過 [ci-deploy.yml](.github/workflows/ci-deploy.yml) 自動化流程：
- **CI**：每次 push 或 PR 至 `main` 分支時，於 Node.js 24 環境自動執行 `npm test`。
- **CD**：push 至 `main` 且測試通過後，自動執行 `npm run build` 並部署至 GitHub Pages。

支援具備 ES Modules 與 Web Workers 的現代瀏覽器：

| 瀏覽器 | 最低版本 |
|---|---|
| Chrome | 89+ |
| Edge | 89+ |
| Firefox | 108+ |
| Safari | 16.4+ |

---

## 維護原則、限制與規劃

- **維護原則**：嚴格遵守 Clean Architecture 分層（`application` 不碰 Three.js、`infrastructure` 不放解題演算法、`domain` 不碰 DOM）；新增演算法前先補上對應的單元或冒煙測試。
- **已知限制**：目前為純前端單機工具，無後端儲存功能；LBL 主打教學可讀性，步數較多，追求高效率請切換至速解模式。
- **未來規劃**：
  - ~~GitHub Actions CI/CD 自動測試與部署~~ ✅
  - ~~Playwright 跨端 E2E 測試~~ ✅
  - ~~相機即時辨識魔方色塊~~ ✅
  - **雙手速擰計時器與練習統計**：內建 WCA 15 秒觀察倒數與歷史成績紀錄（規劃中）

---

## 授權條款

本專案採用 [Apache License 2.0](LICENSE) 授權。
