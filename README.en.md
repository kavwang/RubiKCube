# Rubik Cube Solver & Trainer (2×2 / 3×3)

[中文說明](README.md) | [Live Demo](https://kavwang.github.io/RubiKCube/)

A pure client-side 2×2 and 3×3 Rubik's Cube teaching and solving app that runs entirely in the browser. Beyond simply giving an answer, it pairs real-time stage tracking, kinetic 3D move guides, and 5.1/HRTF spatial audio to help you learn each step—or switch to fast/optimal solvers to inspect shorter paths.

---

## Core Features

### Solvers & Physical Validation
- **2×2 Dual Solvers**: **LBL Tutorial (3 stages)** and **Bidirectional BFS Optimal Solver** (God's Number ≤ 11 moves), both with per-phase redundant-move simplification.
- **3×3 Dual Solvers**:
  - **LBL Tutorial (7 stages)**: Bottom Cross → Bottom Corners → Middle Edges → OLL → PLL, with per-phase move simplification and D-layer algorithm trigger badges.
  - **Kociemba Two-Phase Solver**: Pure JavaScript implementation from scratch averaging ~21 moves (covering Distance-20 / Superflip and exact Phase 1→2 boundary pruning), executed in a Web Worker so the UI stays responsive.
- **Live LBL Stage Detection**: Top-left 3D viewport HUD and clickable 7/3-stage progress bar (with completed `✓` markers) that track your stage in real time during editing, scanning, swipe-turning, and step-by-step playback.
- **Group-Theory Solvability Validation**: Checks corner twist conservation ($\sum co \equiv 0 \pmod 3$), edge flip conservation ($\sum eo \equiv 0 \pmod 2$), piece uniqueness, and permutation parity ($\operatorname{parity}(cp) = \operatorname{parity}(ep)$) before solving. Invalid corners pulse orange directly on the 3D cube.

### 3D Studio Visuals, VFX & 180° Double-Turn Cues
- **Apple Pro Studio Rendering**: `RoundedBoxGeometry` cubies, beveled sticker tiles, neutral multi-point studio lighting (`NeutralToneMapping`), a top-right **Skin Popover** (**Classic / Stickerless / Carbon**), toggleable `U/D/F/B/R/L` 3D face labels, and `prefers-reduced-motion` support.
- **Kinetic VFX**: Magnetic overshoot springs, radial breathing lift, whole-cube torque recoil, neon slice energy rings, rapid scramble cascades, sticker-paint shockwaves, diagonal reset waves, and a **360° levitating solved celebration** (3 gyroscopic rings, 140 tumbling confetti ribbons, and 90 starburst sparks).
- **3D Orientation Stability**: Exact 90° quaternion snapping, root-local sticker coordinate mapping, and first-frame animation progress clamping prevent visual drift across rapid turns and effects.
- **180° (`×2`) Double-Turn Cues**: Keeps `U2 / R2` as single HTM steps enhanced with a **`1.95×` slower two-beat `90° + detent + 90°` curve**, twin-track amber-gold 3D guide arrow + dual chasing comets + `×2` 3D sprite, a floating banner (`↻↻ L2 ×2`), and amber `×2` badges in the player, mobile dock, and steps list.

### 5.1 Surround & 3D HRTF Spatial Audio
- **Pure Web Audio API Synthesis** (zero external audio files) paired with subtle mobile haptic feedback and a header mute toggle.
- **True 5.1 Surround Auto-Detection**: When 6-channel hardware is detected (`maxChannelCount >= 6`), routes discrete SMPTE 5.1 channels (`FL / FR / C / LFE / SL / SR`) with a dedicated **110 Hz LFE subwoofer low-pass channel**, displaying a `5.1` badge on the audio toggle.
- **3D HRTF Binaural Fallback**: On 2.0 stereo speakers or headphones, automatically falls back to `HRTF` spatial panning with a `DynamicsCompressorNode` boost for crisp, audible feedback.
- **Camera-Locked Listener & Synced Double Beats**: Listener orientation updates continuously from the 3D camera so clicks track the rotated face from your current viewpoint. `180°` turns trigger a frame-synced two-beat ascending click (`440 Hz → 660 Hz` with azimuth sweep); solving triggers a 360° orbiting fanfare with an LFE shockwave.

### Live Camera Scanner
- Multi-stage contour detection and temporal tracking, resilient to handheld occlusion, stickerless seams, and dim lighting.
- Runs 6-face physical solvability verification via an injected validator and highlights suspect twisted corners in orange on both the live video grid and 2D preview.

### Dual-Platform UX, Shortcuts & Offline PWA
- **Responsive Dual-Platform Design**: Header `[2×2 | 3×3]` quick switcher, Apple-styled Light / Dark themes, and bilingual (`zh-TW` / `en`) i18n. Desktop uses a floating frosted-glass sidebar and unified bottom `FloatingSolverCard`; mobile uses a touch-follow `52dvh` bottom sheet keeping a 6-color quick-paint bar or thumb playback dock accessible when collapsed.
- **Complete Edit & Playback Flow**: **Undo/Redo**, **URL puzzle sharing** (`?scramble=` / `?state=`), live sticker count badges (`4/4`, `9/9`), toggleable notation keypad, 2D cube net preview, `Paint` / `Turn` modes, `0.5× / 1× / 2×` speed control, and auto re-solve when switching solvers.
- **Offline PWA Support**: Web App Manifest and Network-First Service Worker (with offline support for `?scramble=` / `?state=` share links) for home-screen installation and offline play.
- **Accessibility**: WAI-ARIA semantics (`radiogroup`, `tablist`, `role="status"` / `aria-live="polite"`), $\ge 44\text{px}$ touch targets, and global `:focus-visible` outlines.

| Shortcut | Action |
|---|---|
| `Space` / `→` | Next step (stops Auto Play if active) |
| `←` | Previous step |
| `Ctrl+Z` / `⌘Z` | Undo edit |
| `Ctrl+Y` / `Ctrl+Shift+Z` / `⌘⇧Z` | Redo edit |

---

## Tech Stack

| Technology | Purpose |
|---|---|
| **Vite 8** | Fast module bundler and development server |
| **TailwindCSS v4** | Styling system and Apple-styled Light / Dark themes |
| **Three.js v0.185** | 3D rendering, PBR materials, and turn animations |
| **Custom Kociemba Solver** | Pure JS 3×3 Two-Phase solver written from scratch |
| **Web Workers** | Background solving thread to keep the UI responsive |
| **Web Audio API (5.1 / HRTF)** | Real-time synthesized 5.1 surround and 3D binaural audio |
| **Node.js `node:test`** | Built-in unit and smoke test runner (zero extra test frameworks) |
| **Playwright** | Cross-viewport desktop & mobile end-to-end (E2E) testing |
| **GitHub Actions** | Automated CI testing and GitHub Pages CD deployment |

---

## Project Structure & Clean Architecture

The codebase follows a strict one-way **Clean Architecture + Feature-Sliced** layout enforced in CI by [architecture-boundaries.test.js](tests/unit/core/architecture-boundaries.test.js):

```text
RubiKCube/
├─ index.html                        # Homepage entry (-> src/app/home.js)
├─ two-by-two.html                   # 2x2 entry (-> src/app/two-by-two.js)
├─ three-by-three.html               # 3x3 entry (-> src/app/three-by-three.js)
├─ vite.config.js                    # Vite configuration
├─ playwright.config.js              # Playwright E2E configuration
├─ package.json                      # NPM scripts & dependencies
├─ LICENSE                           # Apache License 2.0
│
├─ .github/workflows/
│  └─ ci-deploy.yml                  # GitHub Actions CI/CD
│
├─ public/
│  ├─ favicon.svg                    # Cube SVG favicon
│  ├─ manifest.webmanifest           # PWA Web App Manifest
│  └─ sw.js                          # Network-First offline Service Worker
│
├─ src/
│  ├─ app/                           # Composition Root (DI wiring, Workers & Views)
│  │  ├─ home.js
│  │  ├─ two-by-two.js
│  │  └─ three-by-three.js
│  │
│  ├─ core/                          # Shared foundation (ZERO imports from features/ or app/)
│  │  ├─ domain/                     #   move-notation.js (notation, inversion & simplification)
│  │  ├─ application/                #   BaseSolverPageController (DI-wired controller)
│  │  ├─ infrastructure/             #   BaseCubeView, PBR visuals/lighting, 5.1/HRTF audio, PWA
│  │  ├─ presentation/               #   dom-helpers, error translator & 18 shared UI components
│  │  ├─ i18n/                       #   Locales (zh-TW / en)
│  │  └─ styles/                     #   TailwindCSS v4 global styles, aura & themes
│  │
│  └─ features/                      # Isolated feature slices (ZERO cross-feature imports)
│     ├─ home/                       #   Homepage 3D preview & bootstrap
│     ├─ camera-scanner/             #   Camera scanner (pure domain / stream infra / modal UI)
│     ├─ two-by-two/                 #   2x2 (domain / application / infra / presentation)
│     └─ three-by-three/             #   3x3 (domain w/ validator & Kociemba / app / infra / presentation)
│
└─ tests/
   ├─ helpers/                       # Shared test helpers
   ├─ unit/                          # Unit tests (mirrors src/core & src/features + boundary guard)
   ├─ smoke/                         # Smoke tests (50-round random scramble checks for 2x2 & 3x3)
   └─ e2e/                           # Playwright E2E tests (desktop + mobile)
```

| Layer | Responsibility & Boundary Rule |
|---|---|
| **Composition Root (`src/app/`)** | Only place allowed to wire concrete `domain`, `infrastructure`, `presentation`, and Web Worker implementations into controllers. |
| **Domain** | Pure logic (solvers, validators, move simplification, stage detectors). Zero DOM access and zero imports from `three`, `i18n`, `infrastructure`, `application`, or `presentation`. |
| **Application** | State transitions, playback, Undo/Redo, and URL sharing driven exclusively through injected factory ports. |
| **Infrastructure** | Three.js rendering/animations, Web Workers, Web Audio 5.1/HRTF synthesis, camera streaming, and the PWA Service Worker. |
| **Presentation** | DOM helpers, error localization, shared UI components, page views, and the camera scanner modal. |

---

## Development & Testing

Requires [Node.js](https://nodejs.org/) (v24+ LTS recommended).

```bash
# Install dependencies
npm install

# Start dev server (default http://localhost:5173/)
npm run dev

# Production build (output to dist/) and local preview
npm run build
npm run preview
```

### Test Commands & Coverage

```bash
npm test              # Run all unit + smoke tests (96 tests)
npm run test:unit     # Run unit tests only
npm run test:smoke    # Run smoke tests only
npm run test:e2e      # Run Playwright E2E tests (42 tests)
npm run test:e2e:ui   # Open Playwright interactive UI
```

| Suite | Coverage Highlights |
|---|---|
| **Unit + Smoke (96 tests, `node:test`)** | Move notation & simplification, Kociemba coordinates & cubie invariants, regression tests (Distance-20 / Superflip / Phase 1→2 boundary), group-theory physical validation, 2×2 & 3×3 LBL solvers and live stage detection, 3D math (`cube-view-math`), 5.1 / HRTF spatial audio (`sound-spatial`), playback shortcuts (`playback-shortcuts`), camera contour & color classification, i18n/error contracts, architecture boundary guard, and 50-round random scramble smoke tests for both 2×2 and 3×3. |
| **E2E (42 tests, Playwright)** | Covers both `chromium-desktop` (1280×800) and `chromium-mobile` (390×844): homepage navigation & theme/locale toggles, 2×2 / 3×3 solve flows & unified player, header size switcher, `180°` single-step & speed cycling, Undo/Redo, URL preload, 3D face labels & skin popover, mobile bottom sheet, `Turn`-to-`Solve` orbit freedom, live LBL stage HUD, and fake-camera contour scanning. |

---

## CI / CD & Browser Support

Automated via [ci-deploy.yml](.github/workflows/ci-deploy.yml):
- **CI**: Runs `npm test` on Node.js 24 for every push and PR to `main`.
- **CD**: Builds with Vite (`npm run build`) and deploys to GitHub Pages on pushes to `main` once tests pass.

Supports modern browsers with ES Modules and Web Workers:

| Browser | Min Version |
|---|---|
| Chrome | 89+ |
| Edge | 89+ |
| Firefox | 108+ |
| Safari | 16.4+ |

---

## Maintenance, Limitations & Roadmap

- **Maintenance Principles**: Keep strict layer boundaries (`application` avoids Three.js internals, `infrastructure` avoids solver algorithms, `domain` avoids DOM access) and add unit/smoke tests before merging new algorithms.
- **Known Limitations**: Pure client-side app with no backend persistence. LBL prioritizes readability over move count; switch to Optimal / Kociemba mode for shorter solutions.
- **Roadmap**:
  - ~~GitHub Actions CI/CD for automated testing & deployment~~ ✅
  - ~~Playwright cross-viewport E2E test suite~~ ✅
  - ~~Live camera cube color scanning~~ ✅
  - **Speedcubing timer & session stats**: Built-in WCA 15s inspection countdown and solve history (planned)

---

## License

This project is licensed under the [Apache License 2.0](LICENSE).
