# Rubik Cube Solver & Trainer (2x2 / 3x3)

[中文說明](README.md) | [Live Demo](https://kavwang.github.io/RubiKCube/)

<!-- TODO: Add Demo Screenshot or GIF -->
<!-- ![Demo Screenshot](docs/demo-screenshot.png) -->

A client-side Rubik's Cube teaching and solving tool that runs entirely in the browser. Key features include:

- 2x2 & 3x3 **LBL (Layer-by-Layer) Tutorials & Real-Time Stage Detection**: Features a live 3D viewport LBL Stage HUD and complete 7/3-stage progress bar that tracks your exact LBL stage both while **editing, scanning, or swipe-turning** and during **step-by-step solve playback**.
- 2x2 **Optimal Solver** (Bidirectional BFS, God's Number ≤ 11 moves) with step-by-step animations.
- 3x3 **Kociemba's Two-Phase Solver** (Self-developed pure JS solver, averaging ~21 moves) with step-by-step animations.
- **Live Camera Cube Scanner**: Multi-stage contour detection with temporal tracking (robust to handheld grips, stickerless seams, and dim lighting), full 6-face physical solvability validation, and orange suspect-corner highlighting on both the live video grid and 2D preview.
- **Apple Pro Studio 3D Rendering & Skins**: `RoundedBoxGeometry` cubies, beveled `ExtrudeGeometry` tiles, neutral multi-point studio lighting (`NeutralToneMapping`), full-viewport ambient state glow, and a top-right viewport **Skin Popover** for live switching between **Classic**, **Stickerless**, and **Carbon** skins.
- **3D Move Direction Guides & Celebration FX**: Curved 3D directional arrows and layer rings showing the exact next turn (synced directly with the player's **Next Move** prompt), plus a 3D confetti & halo burst upon solving.
- **Streamlined Dual-Platform UX**: Header `[2×2 | 3×3]` quick size switcher, desktop floating frosted-glass sidebar & unified bottom player, touch-follow mobile bottom sheet (`52dvh`), live palette sticker count badges (`4/4` or `9/9`), 3x3 notation keypad, 2D Cube Net preview, auto re-solve on solver switch, and `Paint` / `Turn` modes.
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
- Features an auto-rotating 3D preview of the cube.

### 2x2 Solver
- Paint sticker colors manually.
- Generate valid random scrambles.
- Step-by-step guide with auto-play controls.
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
- **Grouped Edit Panel, Live Sticker Counts & Seamless Solve Flow**: The header includes a one-tap `[2×2 | 3×3]` size switcher. Edit controls are grouped into **Quick Input** and **Manual Edit** sections, with per-color count badges (`4/4` or `9/9`, highlighted amber when off-count) and automatic palette dimming/hints in `Turn` mode. Solver method selection sits right above `Solve`, and switching tabs or toggling between LBL and Kociemba/Optimal solvers automatically solves or re-solves from the initial scramble.
- **3x3 Mobile Notation Keypad & 2D Cube Net**: Includes a toggleable move keypad (`U R F D L B`, `'`, `2`, `⌫`) for effortless formula entry on phones, plus a collapsible 2D cross net preview showing missing-sticker counts and two-way click-to-paint synchronization with the 3D cube.
- **Studio 3D Rendering & Skin Popover**: Neutral multi-point studio lighting + `NeutralToneMapping` ensures accurate sticker color differentiation from every angle. Includes a viewport **Skin Popover** (**Classic / Stickerless / Carbon** accessible in both Edit and Solve modes), one-tap **Flip Back** / **Reset View**, and **Paint** vs. **Turn** (swipe directly on stickers to turn outer layers).
- **Visual Teaching Guides, Live LBL Stage HUD & Audio Feedback**: Top-left 3D viewport LBL Stage HUD displays the active stage, segmented progress bar, and stage goal (piece completion count in Edit/Turn/Scan mode; in-stage step counter during LBL playback). Paired with a complete 7/3-stage clickable progress bar (marking pre-solved stages with `✓`), `Next` badges in the steps list, active phase chips on the desktop floating HUD and mobile collapsed dock, 3D curved move-direction arrows, 3D solved celebration particles, and Web Audio magnetic click sounds with haptic vibration and a quick mute toggle.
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
├─ src/
│  ├─ i18n/                          # Multi-language locales (zh-TW / en)
│  ├─ shared/                        # Shared UI components, camera scanner, 3D visuals & utilities
│  │  ├─ camera/                     #   Camera stream, contour detector & color classifier
│  │  ├─ components/                 #   Panel, ColorPalette, 2D Net, Phase Bar, Keypad & UI controls
│  │  ├─ infrastructure/             #   BaseCubeView & PBR skins, lighting & move guides
│  │  └─ utils/                      #   DOM helpers, error translations, move descriptions & Web Audio FX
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
- **Controller & View Pattern**: UI update logic is extracted into `PageView` classes, separating it from state management in `PageController`.
- Decoupled from algorithm details (delegated via Domain APIs).
- Offloads solver computations to a Web Worker to avoid freezing the main UI thread.

### Domain Layer
- Role: Core business rules, rules of rotation, and solvers.
- Pure computational models, independent of DOM or rendering frameworks.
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

#### Smoke Tests
- Runs 50 random scrambles through both LBL and Kociemba solvers (for 3x3) and LBL/Optimal solvers (for 2x2).
- Verifies that all solutions successfully restore the solved state.
- Asserts that Kociemba/Optimal average move lengths are statistically shorter than LBL.
- Validates phase boundaries and move length consistency.

#### E2E Tests (Playwright)
- Covers 38 end-to-end test cases across both desktop (`chromium-desktop` 1280×800) and mobile (`chromium-mobile` 390×844) viewports (including 2x2/3x3 solver flows, header size switching, auto-re-solve on method toggle, camera scanning & orange suspect-corner highlighting, live LBL stage HUD, and non-overlap layout checks).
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
