# Rubik Cube Solver & Trainer (2x2 / 3x3)

[中文說明](README.md) | [Live Demo](https://kavwang.github.io/RubiKCube/)

<!-- TODO: Add Demo Screenshot or GIF -->
<!-- ![Demo Screenshot](docs/demo-screenshot.png) -->

A client-side Rubik's Cube teaching and solving tool that runs entirely in the browser. Key features include:

- 2x2 & 3x3 **LBL (Layer-by-Layer) Tutorials & Real-Time Stage Detection**: Features a live 3D viewport LBL Stage HUD and complete 7/3-stage progress bar that tracks your exact LBL stage both while **editing, scanning, or swipe-turning** and during **step-by-step solve playback**.
- 2x2 **Optimal Solver** (Bidirectional BFS, God's Number ≤ 11 moves) with step-by-step animations.
- 3x3 **Kociemba's Two-Phase Solver** (Self-developed pure JS solver, averaging ~21 moves) with step-by-step animations.
- **Live Camera Cube Scanner**: Multi-stage contour detection with temporal tracking (robust to handheld grips, stickerless seams, and dim lighting), full 6-face physical solvability validation, and orange suspect-corner highlighting on both the live video grid and 2D preview.
- **Apple Pro Studio 3D Rendering & Skins**: `RoundedBoxGeometry` cubies, beveled `ExtrudeGeometry` tiles, neutral multi-point studio lighting (`NeutralToneMapping`), full-viewport ambient state glow, a top-right **Skin Popover** (**Classic / Stickerless / Carbon**), toggleable **3D Face Orientation Labels (`U/D/F/B/R/L`)**, and `prefers-reduced-motion` support.
- **3D Move Direction Guides & Kinetic VFX**: Layer turns feature **magnetic overshoot spring physics, radial breathing lift, whole-cube torque recoil, and neon slice energy rings**; scrambles play a rapid-fire **3D scramble cascade**; sticker painting emits color shockwave rings and reset/clear triggers a diagonal domino wave; playback preserves `180°` (`U2 / R2`) single-step turns with an **orbiting energy comet guide** and **`0.5× / 1× / 2×` speed**, culminating in a **360° levitating spin, 3 gyroscopic shockwave rings, 140 tumbling 3D confetti ribbons, and 90 starburst sparks** upon solving.
- **Streamlined Dual-Platform UX**: Header `[2×2 | 3×3]` quick switcher, desktop floating frosted-glass sidebar & unified bottom player, touch-follow mobile bottom sheet (`52dvh`), **Edit Undo/Redo**, **URL puzzle sharing**, live palette sticker count badges (`4/4` or `9/9`), 2x2 & 3x3 notation keypads, 2D Cube Net preview, auto re-solve on solver switch, and `Paint` / `Turn` modes.
- **Offline PWA Support**: Includes a Web App Manifest and Network-First Service Worker (with `ignoreSearch` offline fallback for `?scramble=` / `?state=` share links) for home-screen installation and offline usage.
- **Web Audio Magnetic Sound & Haptics**: Pure Web Audio API synthesized speedcube clicks and chimes with subtle mobile vibration feedback and a header mute toggle.
- **Apple-styled Light / Dark theme** and **bilingual (`zh-TW` / `en`) i18n** support.

The core philosophy of this project is to help users not just "get the answer", but "learn how to restore it step by step". Users can also switch to the fastest solver mode to inspect more efficient solution paths.

---

## Technical Architecture

The project has been fully upgraded to a modern frontend stack:

| Technology | Purpose |
|---|---|
| **Vite** | Fast module bundler and development server |
| **TailwindCSS v4** | Style framework, customized with Apple-styled Light / Dark themes |
| **Three.js** v0.185.0 | 3D rendering and rotation animations |
| **Custom Kociemba Solver** | 3x3 Kociemba's Two-Phase algorithm (pure JavaScript implementation from scratch) |
| **Web Workers** | Performs solve computations in a background thread to prevent UI freezing |
| **Node.js `node:test`** | Native test runner, zero third-party testing dependencies (no Jest/Mocha required) |
| **GitHub Actions** | CI for auto testing + CD for auto building and deploying to GitHub Pages |

---

## Features Overview

### Home (Mode Selection)
- Select between `2x2` and `3x3` solvers.
- Features auto-rotating 3D cube previews that periodically perform live `90°` layer turns (with hover speed/tilt boost).

### 2x2 Solver
- Paint sticker colors manually or swipe-turn layers directly in 3D.
- Input scramble formulas with the toggleable notation keypad, or share puzzles via URL (`?scramble=` / `?state=`).
- Generate valid random scrambles.
- Step-by-step guide with `0.5× / 1× / 2×` speed and auto-play controls.
- LBL Layer-by-Layer method vs. Bidirectional BFS Optimal Solver (finds shortest paths under 11 moves instantly).
- **Invalid Corner Detection & Visual Indicator**: If input colors result in an invalid corner orientation sum (indicating a corner twist), the system detects candidate twisted corners and flashes them with an orange pulse on the 3D canvas.

### 3x3 Solver
- Unified UI/UX styling with the 2x2 solver.
- Input and apply scramble formulas.
- **LBL Tutorial Solver**:
  1. Bottom Cross
  2. Bottom Corners (F2L prep)
  3. Middle Layer Edges
  4. Last Layer Orientation (OLL) & Permutation (PLL) (broken down by steps)
- **Kociemba's Two-Phase Solver**:
  - Uses a self-developed Kociemba 2-phase algorithm to search for near-optimal paths.
  - Solves any scrambled state in ~21 moves on average.
  - Significantly fewer moves than the LBL method.
- **Physical Solvability & Group Theory Validation**: Validates cube states before solving using group theory invariants: corner twist conservation ($\sum co \equiv 0 \pmod 3$), edge flip conservation ($\sum eo \equiv 0 \pmod 2$), piece uniqueness, and permutation parity matching ($\operatorname{parity}(cp) = \operatorname{parity}(ep)$). Accurately detects impossible states such as single-corner twists, single-edge flips, or isolated swaps resulting from physical disassembly or manual miscoloring.
- Interactive playback controls: step forward/backward, jump to start/end, auto-play.

### UI/UX, 3D Visuals & Mobile Ergonomics
- **Desktop Floating Glass Sidebar & Unified Playback HUD**: On desktop, the left control panel floats as a rounded frosted-glass sidebar over a continuous full-screen studio aura. Playback controls converge into the unified bottom-centered `FloatingSolverCard` (matching mobile button order) and prominently display the **Next Move** instruction synced with the 3D move-direction arrow.
- **Mobile-First Thumb-Zone Sheet & Compact Viewport Toolbar**: Features a touch-follow bottom sheet (`52dvh` expanded height); when collapsed, Edit mode keeps a synced 6-color quick-paint dock while Solve mode keeps the next-move HUD and 4-button playback dock in thumb reach. Mobile viewport toolbar buttons collapse to clean icon pills (with `#fpsCounter` hidden unless `?debug=1`), giving the 3D cube generous room.
- **Grouped Edit Panel, Undo/Redo, URL Sharing & Seamless Solve Flow**: The header includes a one-tap `[2×2 | 3×3]` size switcher. Edit controls are grouped into **Quick Input** (with one-click URL puzzle sharing) and **Manual Edit** (with `Ctrl+Z` / `Ctrl+Y` Undo/Redo), per-color count badges (`4/4` or `9/9`), and automatic palette dimming/hints in `Turn` mode. Solver method selection sits right above `Solve`, and switching tabs or toggling solvers automatically solves or re-solves from the initial scramble.
- **2x2 / 3x3 Notation Keypad, `180°` Single-Step Turns & Speed Control**: Both 2x2 and 3x3 include a toggleable move keypad (`U R F D L B`, `'`, `2`, `⌫`) and 2D Cube Net preview. Solutions preserve `U2 / R2` as single HTM steps with `0.5× / 1× / 2×` playback speed cycling and LBL algorithm trigger badges.
- **Studio 3D Rendering, Face Labels & Skin Popover**: Neutral multi-point studio lighting + `NeutralToneMapping` ensures accurate sticker color differentiation. Includes toggleable `U/D/F/B/R/L` 3D face labels, a viewport **Skin Popover** (**Classic / Stickerless / Carbon** in both Edit and Solve modes), one-tap **Flip Back** / **Reset View**, and **Paint** vs. **Turn** (swipe directly on stickers to turn outer layers).
- **Visual Teaching Guides, Live LBL Stage HUD & Audio Feedback**: Top-left 3D viewport LBL Stage HUD displays the active stage, segmented progress bar, and stage goal (piece completion count in Edit/Turn/Scan mode; in-stage step counter during LBL playback). Paired with a complete 7/3-stage clickable progress bar (marking pre-solved stages with `✓`), `Next` badges in the steps list, active phase chips on the desktop floating HUD and mobile collapsed dock, an **animated 3D energy-comet move guide**, rapid scramble cascades, sticker shockwaves & diagonal wave ripples, a **360° levitating solved celebration** (3 shockwaves + 140 tumbling confetti ribbons + 90 starburst sparks), and Web Audio magnetic clicks/cascade ticks with haptic vibration and a quick mute toggle.
- **Accessibility & Keyboard Navigation**: Full WAI-ARIA semantics (`radiogroup`, `tablist`, `role="status"` / `aria-live="polite"`), expanded touch targets ($\ge 44\text{px}$), global `:focus-visible` rings, and keyboard playback shortcuts (`Space`, `←`, `→`).

---

## Project Structure

```text
RubiKCube/
├─ index.html                        # Homepage
├─ two-by-two.html                   # 2x2 Page
├─ three-by-three.html               # 3x3 Page
├─ home-page.js                      # Homepage Entry point
├─ two-by-two.js                     # 2x2 Entry point
├─ three-by-three.js                 # 3x3 Entry point
├─ vite.config.js                    # Vite configuration
├─ package.json                      # NPM script & dependencies definitions
├─ playwright.config.js              # Playwright E2E test configuration
├─ LICENSE                           # Apache License 2.0
│
├─ .github/workflows/
│  └─ ci-deploy.yml                  # GitHub Actions CI/CD (Test & Deploy)
│
├─ public/
│  ├─ favicon.svg                    # Rubik's Cube SVG favicon
│  ├─ manifest.webmanifest           # PWA Web App Manifest
│  └─ sw.js                          # Network-First offline Service Worker
│
├─ src/
│  ├─ i18n/                          # Multi-language locales (zh-TW / en)
│  ├─ shared/                        # Shared base controller, UI components, camera scanner, 3D visuals & utilities
│  │  ├─ application/                #   BaseSolverPageController (playback, Undo/Redo, URL sharing)
│  │  ├─ camera/                     #   Camera stream, contour detector & color classifier
│  │  ├─ components/                 #   Panel, ColorPalette, 2D Net, Phase Bar, Keypad & UI controls
│  │  ├─ infrastructure/             #   BaseCubeView & PBR skins, lighting, move guides & face labels
│  │  └─ utils/                      #   DOM helpers, structured error translations, move descriptions, PWA & Web Audio FX
│  ├─ styles/                        # TailwindCSS global styles, studio aura & themes
│  ├─ two-by-two/                    # 2x2 modules (Clean Architecture)
│  │  ├─ application/                #   Controller, View, solver Web Worker
│  │  ├─ domain/                     #   LBL/Optimal solvers, state management
│  │  └─ infrastructure/             #   Three.js 3D rendering
│  │
│  └─ three-by-three/                # 3x3 modules (Clean Architecture)
│     ├─ application/                #   Controller, View, solver Web Worker
│     ├─ domain/                     #   LBL solver, state management
│     │  └─ two-phase/               #   Custom Kociemba solver
│     │     ├─ cubie-cube.js         #     Cubie representation & moves
│     │     ├─ coordinates.js        #     Coordinate encoding/decoding
│     │     ├─ move-tables.js        #     Precomputed move transition tables
│     │     ├─ pruning-tables.js     #     BFS pruning heuristic tables
│     │     ├─ solver.js             #     IDA* search main solver loop
│     │     └─ facelet-parser.js     #     54-facelet map parser
│     └─ infrastructure/             #   Three.js 3D rendering & animations
│
└─ tests/
   ├─ unit/                          # Unit tests (Cube Engine, Two-Phase coordinates)
   ├─ smoke/                         # Smoke tests (solvability & verification)
   └─ e2e/                           # E2E tests (Playwright UI verification)
```

---

## Architecture Design (Clean Architecture)

Both 2x2 and 3x3 modules adhere to a unified three-tier clean architecture:

### Application Layer
- Role: Coordinates UI components, event handlers, state transitions, and playback control.
- **Controller & View Pattern**: Shared flows live in `BaseSolverPageController` and `SolverPageBaseView`, cleanly separating UI updates from state management.
- Decoupled from algorithm details (delegated via Domain APIs).
- Offloads solver computations to a Web Worker (with background table pre-warming for the 3x3 Kociemba worker) to avoid freezing the main UI thread.

### Domain Layer
- Role: Core business rules, rules of rotation, and solvers.
- Pure computational models, independent of DOM or rendering frameworks, returning structured `errorCode`s and canonical phase `id`s.
- Easily covered by unit tests.

### Infrastructure Layer
- Role: 3D rendering, animations, cameras, and user drag controls (Three.js).

This layout allows algorithms and rendering details to be updated independently, lowering maintenance costs.

---

## Development & Getting Started

Ensure you have [Node.js](https://nodejs.org/) installed (v24+ LTS recommended).

```bash
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev

# 3. Build for production (output to dist/ folder)
npm run build
```

After starting `npm run dev`, open the URL printed in the terminal (usually `http://localhost:5173/`).

---

## Testing

The project uses Node.js native test runner (`node:test`).

### Run Commands

```bash
npm run test          # Run all tests (excluding E2E)
npm run test:unit     # Run unit tests only
npm run test:smoke    # Run smoke tests only
npm run test:e2e      # Run Playwright E2E tests
npm run test:e2e:ui   # Run E2E tests with Playwright UI
```

### Test Coverage

#### Unit Tests
- Scramble formula parsing correctness.
- Rejection of invalid move notations.
- Clockwise & counterclockwise move cancellations.
- **Two-Phase cubie properties** (rotation transitions, move cancellations).
- **Two-Phase coordinate maps** (get/set consistency for Twist, Flip, UDSlice, CornerPerm, EdgePerm, UDSlicePerm).
- **Two-Phase physical solvability validation** (group theory parity checks, corner twist and edge flip conservation, invalid state rejection).
- **Real-time LBL stage detection** (all 7 stages for 3x3, all 3 stages for 2x2, monotonic solver-phase consistency, and invalid-state handling).
- **Camera contour detection & color classification** (handheld grips, stickerless seams, dim/blurry frames, temporal tracking, non-cube rejection, and suspect corner mapping).
- **Shared architecture & structured contracts** (`180°` move inversion, 2x2 formula parser/evaluator, structured `errorCode`s, canonical `phase.id` outputs, `i18n` fallback interpolation, and phase-id short labels).

#### Smoke Tests
- Runs 50 random scrambles through both LBL and Kociemba solvers (for 3x3) and LBL/Optimal solvers (for 2x2).
- Verifies that all solutions successfully restore the solved state.
- Asserts that Kociemba/Optimal average move lengths are statistically shorter than LBL.
- Validates phase boundaries and move length consistency.

#### E2E Tests (Playwright)
- Covers 42 end-to-end test cases across both desktop (`chromium-desktop` 1280×800) and mobile (`chromium-mobile` 390×844) viewports (including 2x2/3x3 solver flows, header size switching, `180°` single-step & speed cycling, Undo/Redo, URL `?scramble=` preload, 3D face labels, auto-re-solve on method toggle, `Turn`-to-`Solve` orbit freedom & playback boundary states, camera scanning & orange suspect-corner highlighting, live LBL stage HUD, and non-overlap layout checks).
- Verifies homepage navigation & language/theme toggles, 2x2 & 3x3 solving and unified playback controls, 3x3 notation keypad, mobile bottom-sheet collapse & synced quick-paint bar, 2D Cube Net, viewport skin popover, flip view, sound toggle, phase progress bar, and fake-camera contour scanning.

---

## CI / CD

The repository is integrated with GitHub Actions (`.github/workflows/ci-deploy.yml`):

- **CI**: Triggers `npm test` on every push/PR to the `main` branch.
- **CD**: Triggers Vite build (`npm run build`) and deploys output to GitHub Pages on every push to `main` when tests pass.

---

## Browser Support

Supports modern browsers with ES Modules and Web Workers support:

| Browser | Min Version |
|---|---|
| Chrome | 89+ |
| Edge | 89+ |
| Firefox | 108+ |
| Safari | 16.4+ |

---

## Maintenance Principles

1. `application` layer should not touch Three.js low-level rendering.
2. `infrastructure` layer should not implement solver algorithms.
3. `domain` layer must not access the DOM.
4. Always add unit/smoke tests before merging new algorithms.

---

## License

This project is licensed under the [Apache License 2.0](LICENSE).
