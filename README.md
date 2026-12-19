# Rubik Cube 魔術方塊教學解題器（2x2 / 3x3）

[English README](README.en.md) | [線上展示 (Demo)](https://kavwang.github.io/RubiKCube/)

<!-- TODO: 加入 Demo 截圖或 GIF -->
<!-- ![Demo Screenshot](docs/demo-screenshot.png) -->

一款純前端的魔術方塊教學解題工具，直接在瀏覽器中即可使用，主要功能包含：

- 2x2 與 3x3 **LBL（Layer-by-Layer）分層解法教學與即時階段偵測**：內建 3D 畫面即時 LBL 階段 HUD、完整 7/3 階段時間軸，無論在**編輯／掃描／滑動轉層**或**求解逐步播放**中都能即時掌握目前進度與本階段目標
- 2x2 **雙向搜尋最佳解**（雙向 BFS，God's Number ≤ 11 步），附帶逐步動畫播放
- 3x3 **Kociemba Two-Phase 速解**（自行開發的純 JavaScript 演算法，平均約 21 步），附帶逐步動畫播放
- **相機即時掃描魔方**：多階段輪廓搜尋與跨幀追蹤（相容手持遮擋、無貼紙魔方細縫與室內弱光）、6 面掃描物理可解性驗證，以及可疑扭轉角塊於視訊與 2D 預覽格的橘色高亮標記
- **Apple Pro 3D 工作室渲染與外觀切換**：`RoundedBoxGeometry` 圓角方塊、立體倒角貼紙、中性不偏色工作室打光、全畫面延伸環境光暈，於 3D 視窗右上角 Popover 隨時切換 **經典黑 (`Classic`) / 無邊框 (`Stickerless`) / 碳纖維 (`Carbon`)**，並支援可開關的 **3D 方位標記 (`U/D/F/B/R/L`)** 與 `prefers-reduced-motion` 減敏模式
- **3D 轉動方向導引與動感特效**：轉層動畫具備**磁吸過衝回彈、徑向呼吸分離、整顆扭力微震與霓虹切面能量環**；打亂支援高速連發瀑布；塗色擴散彩色震波、重設／清空觸發對角骨牌波浪；解題時保留 `180°`（如 `U2 / R2`）單步旋轉與雙層**能量彗星導引弧線**，復原完成時觸發 **360° 懸浮旋轉、三層陀螺儀震波、140 片 3D 翻滾彩帶與 90 顆星爆火花** 慶祝秀
- **雙端精簡直覺互動介面**：頂部 `[2×2 | 3×3]` 一鍵切換、桌機圓角懸浮玻璃側欄與統一底部浮動播放器、行動端跟手拖曳抽屜（`52dvh`）、**編輯 Undo/Redo**、**URL 題目分享**、色票即時貼紙計數（`4/4`、`9/9`）、2x2 與 3x3 公式鍵盤、2D 展開圖、切換解法自動重算，以及 `塗色` / `轉層` 雙模式
- **PWA 離線安裝支援**：內建 Web App Manifest 與 Network-First Service Worker（支援離線開啟 `?scramble=` / `?state=` 分享連結），可加入主畫面與離線使用
- **Web Audio 磁力音效與觸覺回饋**：純 Web Audio API 合成的磁力卡榫聲效與手機輕微震動回饋（可於頂部工具列一鍵靜音）
- **Apple 風格 Light / Dark 亮暗色主題** 與 **繁中 / 英文 (i18n)** 多語系切換

本專案的核心理念是讓使用者不只「拿到答案」，更能「跟著步驟學會怎麼還原」；同時也可切換到速解模式，看看更有效率的還原步驟。

---

## 技術架構

專案已全面升級，導入了現代化前端建置工具與樣式框架：

| 技術 | 用途 |
|---|---|
| **Vite** | 極速的模組打包與開發伺服器 (Dev Server) |
| **TailwindCSS v4** | 樣式框架，搭配自訂的 Apple 風格 Light / Dark 亮暗色主題 |
| **Three.js** v0.185.0 | 3D 魔術方塊的繪製與轉動動畫 |
| **自行開發 Kociemba 求解器** | 3x3 Kociemba Two-Phase 最速解演算法（純 JavaScript 從零實作） |
| **Web Workers** | 把解題運算放到背景執行緒，避免卡住使用者介面 (UI) |
| **Node.js `node:test`** | 內建測試框架，無需額外安裝 Jest/Mocha 等第三方測試套件 |
| **GitHub Actions** | CI 自動執行測試 ＋ GitHub Pages 自動打包與部署 |

---

## 功能總覽

### 首頁（模式選擇）
- 選擇進入 `2x2` 或 `3x3` 解題頁面
- 首頁提供自動旋轉並週期性表演真實 `90°` 轉層的 3D 方塊預覽（滑鼠懸停加速互動）

### 2x2 模式
- 支援手動點選色票上色與「轉層」滑動操作
- 支援打亂公式輸入、符號鍵盤，以及網址分享題目（`?scramble=` / `?state=`）
- 支援隨機產生可解的打亂狀態
- 支援逐步教學播放、`0.5× / 1× / 2×` 倍速與自動播放
- 支援 **LBL 分層解法** 與 **雙向搜尋最佳解**（能在極短時間內找出 God's Number，最多 11 步的最短還原路徑）
- **不合法角塊偵測與視覺提示**：若輸入的顏色導致角塊方向總和不合法（代表某顆角塊被手動扭轉過），系統會自動列出可疑的角塊，並在 3D 畫面上以橘色脈衝閃爍標示位置，幫助使用者快速找到輸入錯誤

### 3x3 模式
- 介面風格與 2x2 一致
- 支援打亂公式輸入與套用
- 支援 **LBL 分層解法**：
  1. 底層十字 (Cross)
  2. 底層角塊還原 (F2L 前置步驟)
  3. 中層邊塊還原
  4. 頂層方向 (OLL) 與位置 (PLL) 還原（依步驟分段顯示）
- 支援 **Kociemba Two-Phase 速解**：
  - 採用自行開發的 Kociemba 兩階段演算法，直接搜尋接近最佳解
  - 平均約 21 步即可還原任意打亂狀態
  - 步數遠少於 LBL 分層解法
- **魔方物理可解性驗證**：求解前自動進行嚴格群論驗證，包含角塊方向守恆（單角扭轉偵測，$\sum co \equiv 0 \pmod 3$）、稜塊方向守恆（單稜翻轉偵測，$\sum eo \equiv 0 \pmod 2$）、塊體唯一性與置換奇偶性校驗（$\operatorname{parity}(cp) = \operatorname{parity}(ep)$，防止單獨兩塊對調），確保實體魔方組裝或輸入錯誤時能精準防護並給出錯誤回報
- 可逐步播放、單步前進／後退、跳回打亂起點

### UI/UX、3D 視覺與行動裝置人體工學
- **桌機懸浮玻璃工作台與統一播放器**：桌機版採用四周留白圓角懸浮毛玻璃側欄（Floating Sidebar），讓環境光暈延伸至全畫面底層；解題播放控制統一收斂至 3D 畫面上方／下方的懸浮播放卡（按鈕順序與行動端一致），並直接顯示「**下一步**」動作提示，與 3D 導引箭頭完全同步。
- **行動優先拇指區設計與精簡視窗工具列**：行動裝置採用跟手拖曳底部抽屜（展開高度 `52dvh`），收合後於編輯模式保留單排 6 色快速塗色列、於解題模式保留「下一步」提示與拇指播放控制列；視窗右上角按鈕在手機版自動精簡為純圖示圓角鈕（FPS 計數器僅於 `?debug=1` 顯示），釋放更多 3D 操作空間。
- **編輯分區、Undo/Redo、URL 分享與無縫求解動線**：頂部導覽列內建 `[2×2 | 3×3]` 快速切換；編輯區劃分為「快速輸入」（含一鍵複製 URL 題目分享連結）與「手動調整」（含 `Ctrl+Z` / `Ctrl+Y` 復原／重做），色票顯示即時格數角標（`4/4` 或 `9/9`，數量異常轉琥珀色警示），切至「轉層」模式時自動淡化色票並提示滑動操作；求解按鈕上方即可預選解法，切至解題頁籤或切換解法皆會自動求解／重算。
- **2x2 / 3x3 公式鍵盤、`180°` 單步與倍速播放**：2x2 與 3x3 皆內建可收合的公式符號鍵盤（`U R F D L B`、`'`、`2`、`⌫`）；解法保留標準 `U2 / R2` 單步旋轉（不再拆成兩步 90°）並支援 `0.5× / 1× / 2×` 倍速切換與 LBL 常用公式標籤提示。
- **3D 工作室渲染、方位標記與外觀材質 Popover**：結合中性工作室打光與 `NeutralToneMapping` 解決色塊偏色問題；3D 視窗右上角工具列內建可開關的 `U/D/F/B/R/L` 方位標記與外觀材質 Popover（**經典黑 / 無邊框 / 碳纖維**，編輯與解題皆可切換）、一鍵「翻看背面」與「重設視角」，並支援切換「塗色」與「轉層」（直接滑動方塊轉動外層）。
- **解題視覺導引與即時 LBL 階段 HUD**：3D 視窗左上角即時顯示當前 LBL 階段、分段進度條與目標提示（編輯／掃描／轉層時顯示該階段已完成塊數，播放時顯示本階段步數進度）；搭配完整 7/3 階段可點擊進度條（含已完成階段 `✓` 標記）、步驟列表「下一步」標記、桌機懸浮卡／手機收合列階段短標籤、沿弧飛馳的 **3D 能量彗星導引箭頭**、打亂連發瀑布、貼紙震波／對角波浪、**360° 懸浮旋轉＋三層震波＋翻滾彩帶星爆** 慶祝特效，以及 Web Audio 磁力卡榫／連發節拍音效與震動回饋（可一鍵靜音）。
- **無障礙與鍵盤支援**：完整遵循 WAI-ARIA 語意（`radiogroup`、`tablist`、`role="status"` / `aria-live="polite"`）、擴充觸控熱區（$\ge 44\text{px}$），支援全域 `:focus-visible` 與方向鍵/空白鍵播放快捷操作。

---

## 專案結構

專案採用 **Clean Architecture ＋ Feature-Sliced** 四層式架構（`domain` / `application` / `infrastructure` / `presentation`），並以 `src/app/` 作為唯一的依賴注入組合根（Composition Root）：

```text
RubiKCube/
├─ index.html                        # 首頁進入點 (-> src/app/home.js)
├─ two-by-two.html                   # 2x2 頁面進入點 (-> src/app/two-by-two.js)
├─ three-by-three.html               # 3x3 頁面進入點 (-> src/app/three-by-three.js)
├─ vite.config.js                    # Vite 打包工具設定檔
├─ package.json                      # NPM 腳本與相依套件定義
├─ playwright.config.js              # Playwright E2E 測試設定檔
├─ LICENSE                           # Apache License 2.0
│
├─ .github/workflows/
│  └─ ci-deploy.yml                  # GitHub Actions CI ＋ Pages 部署
│
├─ public/
│  ├─ favicon.svg                    # 魔方 SVG 網站圖示
│  ├─ manifest.webmanifest           # PWA Web App Manifest
│  └─ sw.js                          # Network-First 離線 Service Worker
│
├─ src/
│  ├─ app/                           # Composition Root（組裝 DI、Worker、View 與 Validator）
│  │  ├─ home.js
│  │  ├─ two-by-two.js
│  │  └─ three-by-three.js
│  │
│  ├─ core/                          # 共用基礎層（嚴格禁止反向依賴 features/ 或 app/）
│  │  ├─ domain/                     #   move-notation.js（純轉法記號與反演）
│  │  ├─ application/                #   BaseSolverPageController（依賴注入版）
│  │  ├─ infrastructure/             #   BaseCubeView、PBR 視覺/燈光、音效、PWA、減敏偵測
│  │  ├─ presentation/               #   dom-helpers、錯誤翻譯與 18 個共用 UI 元件
│  │  ├─ i18n/                       #   多語系設定 (zh-TW / en)
│  │  └─ styles/                     #   TailwindCSS v4 全域樣式、環境光暈與主題
│  │
│  └─ features/                      # 獨立功能切片（彼此禁止跨 feature 直接依賴）
│     ├─ home/                       #   首頁（3D 預覽渲染與頁面初始化）
│     ├─ camera-scanner/             #   相機掃描（domain 純演算法 / infra 串流 / presentation 彈窗）
│     ├─ two-by-two/                 #   2x2 模組（domain / application / infrastructure / presentation）
│     └─ three-by-three/             #   3x3 模組（domain 含 validator 與 Kociemba / app / infra / presentation）
│
└─ tests/
   ├─ helpers/                       # 共用測試輔助（JSON module hook）
   ├─ unit/                          # 單元測試（鏡像 src/core 與 src/features，含架構邊界測試）
   ├─ smoke/                         # 冒煙測試 (2x2 / 3x3 LBL 與最速解還原驗證)
   └─ e2e/                           # E2E 測試 (Playwright 完整流程驗證)
```

---

## 架構設計（Clean Architecture ＋ Feature-Sliced）

整體採用嚴格單向依賴的四層式分離架構，並透過 [architecture-boundaries.test.js](tests/unit/core/architecture-boundaries.test.js) 在 CI 中自動驗證依賴規則：

### 組合根（Composition Root：`src/app/`）
- 唯一負責將各 Feature 的 `domain`、`infrastructure`、`presentation` 與 Web Worker 注入 `application` 控制器的位置

### 領域層（Domain Layer）
- 純運算模組（演算法、驗證器、轉法記號、LBL 階段偵測），**禁止**依賴 `three`、`presentation`、`infrastructure`、`application` 或 `i18n`
- 直接輸出結構化 `errorCode` 與標準階段 `id`；相機掃描的物理驗證器改由外部注入，消除跨 feature 耦合

### 應用層（Application Layer）
- 職責：狀態機、播放控制、Undo/Redo 與 URL 分享流程（`BaseSolverPageController` 與各尺寸控制器）
- 不直接匯入 Three.js View、UI 元件、Web Worker 或相機彈窗，全數透過注入工廠呼叫

### 基礎設施層（Infrastructure Layer）
- 職責：Three.js 3D 繪製與動畫、Web Worker、Web Audio 音效、相機串流管理與 PWA Service Worker

### 表現層（Presentation Layer）
- 職責：DOM 輔助、錯誤翻譯、共用 UI 元件、各頁面 View 與相機掃描彈窗

---

## 開發與啟動方式

專案已全面遷移至 Vite，請先確保系統已安裝 [Node.js](https://nodejs.org/) (建議使用 v24+ LTS 版)。

```bash
# 1. 安裝相依套件
npm install

# 2. 啟動開發伺服器
npm run dev

# 3. 建立正式發布版本 (會輸出至 dist/ 目錄)
npm run build
```

啟動 `npm run dev` 後，依照終端機提示的網址（通常為 `http://localhost:5173/`），在瀏覽器開啟即可。

---

## 測試

本專案使用 Node.js 內建測試框架（`node:test`）。

### 執行指令

```bash
npm run test          # 執行全部測試 (不含 E2E)
npm run test:unit     # 只執行單元測試
npm run test:smoke    # 只執行冒煙測試
npm run test:e2e      # 執行 Playwright E2E 測試
npm run test:e2e:ui   # 執行 E2E 測試並開啟 Playwright UI
```

### 測試涵蓋範圍

#### 單元測試（Unit Test）
- 轉法符號解析是否正確
- 不合法符號是否有正確攔截
- 順時針與逆時針轉動是否能互相抵消
- **Two-Phase 方塊特性測試**（旋轉運算、操作相消）
- **Two-Phase 六大座標系統測試**（Twist、Flip、UDSlice、CornerPerm、EdgePerm、UDSlicePerm 的一致性）
- **Two-Phase 魔方物理可解性與群論驗證**（角塊扭轉、稜塊翻轉守恆、置換奇偶性驗證與非法狀態攔截）
- **LBL 即時階段偵測測試**（3x3 全部 7 階段、2x2 全部 3 階段、與求解器階段推進一致性、不合法狀態過濾）
- **相機輪廓偵測與色彩分類測試**（手持遮擋、無貼紙細縫、弱光模糊、跨幀追蹤、非魔方背景過濾與可疑角塊定位）
- **共用架構與結構化契約測試**（`tests/unit/` 鏡像 `src/core` 與 `src/features`：含 `move-notation`、`i18n` 英文回退插值、`error-translator`、`three-by-three-validator`、2x2/3x3 `phase.id` 與 `errorCode`）
- **架構邊界守護測試**（`tests/unit/core/architecture-boundaries.test.js`：自動驗證 `core` 不依賴 `features/app`、`domain` 純淨無外層依賴、禁止跨 feature 引用、`application` 不直接依賴 `infrastructure/presentation`）

#### 冒煙測試（Smoke Test）
- 針對 2x2 與 3x3 的 LBL 與速解，各執行 50 輪隨機打亂測試
- 驗證每一輪最終都能完美回到還原狀態
- 斷言速解在統計上的總步數比 LBL 少（或 ≤ 最佳步數）
- 驗證各階段 (Phase) 邊界與步數的一致性

#### E2E 測試（Playwright）
- 同時涵蓋桌面版（`chromium-desktop` 1280×800）與行動版（`chromium-mobile` 390×844）共 42 項完整流程驗證（含 2x2／3x3 求解流程、Header 尺寸快切、`180°` 單步與倍速切換、Undo/Redo、URL 預載入、3D 方位標記、切換解法自動重算、`轉層` 後視角旋轉與播放邊界停用狀態、相機掃描與橘色可疑角標記、即時 LBL 階段 HUD 與防重疊排版驗證）
- 驗證首頁導航與語系/主題切換、2x2 / 3x3 求解與統一播放器操作、3x3 公式符號鍵盤、行動端底部抽屜收合與同步快速塗色列、2D 展開圖、視窗工具列外觀 Popover、翻看背面、音效切換、階段進度條與模擬相機輪廓辨識流程

---

## CI / CD

本專案已整合 GitHub Actions（`.github/workflows/ci-deploy.yml`）：

- **CI**：每次 push 或發 PR 到 `main` 分支時，自動執行 `npm test`（Node.js 24 環境）
- **CD**：push 到 `main` 且測試全數通過後，會透過 Vite 打包 (`npm run build`) 並自動部署到 GitHub Pages

---

## 瀏覽器支援

支援主流現代瀏覽器（需支援 ES Modules 與 Web Workers）：

| 瀏覽器 | 最低版本 |
|---|---|
| Chrome | 89+ |
| Edge | 89+ |
| Firefox | 108+ |
| Safari | 16.4+ |

---

## 命名與開發維護原則

1. `application` 層不放 Three.js 的底層細節
2. `infrastructure` 層不放解題演算法
3. `domain` 層盡量不操作 DOM
4. 新增演算法時，請先補上 `unit test` 或 `smoke test` 再合併程式碼

---

## 已知限制

- 目前為純前端單機版，無提供後端資料儲存功能
- LBL 模式主打教學與可讀性（解題步數較多）；若想看高效率還原，請切換至速解模式

---

## 未來規劃（Roadmap）

1. ~~整合 CI（GitHub Actions）自動執行 `unit + smoke` 測試~~ ✅ 已完成
2. ~~補上 E2E 測試（Playwright）來驗證完整的 UI 操作流程~~ ✅ 已完成
3. ~~**相機辨識色塊**：透過裝置相機鏡頭即時辨識實體魔術方塊的顏色配置~~ ✅ 已完成
4. **雙手速擰計時器與練習統計**：內建 WCA 15 秒觀察倒數與歷史成績紀錄（規劃中）

---

## 授權條款

本專案採用 [Apache License 2.0](LICENSE) 授權。
