import { createElement } from "../utils/dom-helpers.js";
import { PALETTE_COLORS } from "./ColorPalette.js";
import { CameraStreamManager } from "../camera/CameraStreamManager.js";
import {
  FACE_SCAN_GUIDES,
  SCAN_FACE_ORDER,
  buildStickerStateFromFaces,
  classifyAll2x2Faces,
  classifyAll3x3Faces,
  classifyFaceSamples,
  countScannedColors,
  sampleGridFromImageData
} from "../camera/CubeColorClassifier.js";
import i18n from "../../i18n/i18n.js";

const STABILITY_FRAMES = 6;
const SAMPLE_INTERVAL_MS = 90;
const AUTO_CAPTURE_COOLDOWN_MS = 950;
const SAMPLE_CANVAS_SIZE = 120;

const FACE_COLOR_KEY = {
  U: "colors.white",
  R: "colors.red",
  F: "colors.green",
  D: "colors.yellow",
  L: "colors.orange",
  B: "colors.blue"
};

export class CameraScannerModal {
  constructor({ doc = document, size = 3, onApply, onClose }) {
    this.doc = doc;
    this.size = size;
    this.onApply = onApply;
    this.onClose = onClose;

    this.streamManager = new CameraStreamManager();
    this.isOpen = false;
    this.activeFace = "F";
    this.autoCapture = true;
    this.brushColor = "U";
    this.faceRgbMap = {};
    this.faceColorsMap = {};
    this.manualOverrides = {}; // { [face]: Set<cellIdx> }
    this.livePreviewColors = new Array(size * size).fill("U");
    this.lastLiveRgb = null;

    this._rafId = null;
    this._lastSampleTime = 0;
    this._stableKey = "";
    this._stableCount = 0;
    this._autoCooldownUntil = 0;

    this.sampleCanvas = this.doc.createElement("canvas");
    this.sampleCanvas.width = SAMPLE_CANVAS_SIZE;
    this.sampleCanvas.height = SAMPLE_CANVAS_SIZE;
    this.sampleCtx = this.sampleCanvas.getContext("2d", { willReadFrequently: true });

    this._onKeyDown = (e) => {
      if (e.key === "Escape" && this.isOpen) {
        this.close();
      }
    };
    this._onPageHide = () => {
      if (this.isOpen) this.close();
    };
  }

  async open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.resetState();
    this.render();
    this.doc.body.appendChild(this.overlayEl);
    this.doc.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("pagehide", this._onPageHide);

    await this.startCamera();
  }

  resetState() {
    this.activeFace = "F";
    this.faceRgbMap = {};
    this.faceColorsMap = {};
    this.manualOverrides = {};
    this.livePreviewColors = new Array(this.size * this.size).fill("U");
    this.lastLiveRgb = null;
    this._stableKey = "";
    this._stableCount = 0;
    this._autoCooldownUntil = 0;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.stopSampling();
    this.streamManager.stop();
    this.doc.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("pagehide", this._onPageHide);
    this.overlayEl?.remove();
    this.overlayEl = null;
    this.onClose?.();
  }

  async startCamera() {
    this.showError(null);
    try {
      await this.streamManager.start(this.videoEl);
      this.switchBtn.classList.toggle("hidden", !this.streamManager.canSwitchCamera());
      this.torchBtn.classList.toggle("hidden", !this.streamManager.isTorchSupported());
      this.startSampling();
    } catch (err) {
      this.stopSampling();
      let msg = "";
      if (err?.code === "INSECURE_CONTEXT") {
        msg = i18n.t("camera.errInsecure");
      } else if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        msg = i18n.t("camera.errPermission");
      } else if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
        msg = i18n.t("camera.errNotFound");
      } else {
        msg = i18n.t("camera.errGeneric", { msg: err?.message || "Unknown" });
      }
      this.showError(msg);
    }
  }

  showError(message) {
    if (!this.errorBox) return;
    if (!message) {
      this.errorBox.classList.add("hidden");
      this.errorBox.textContent = "";
    } else {
      this.errorBox.textContent = message;
      this.errorBox.classList.remove("hidden");
    }
  }

  startSampling() {
    this.stopSampling();
    this._lastSampleTime = performance.now();
    this.processFrame(this._lastSampleTime);
    const loop = (now) => {
      if (!this.isOpen) return;
      if (now - this._lastSampleTime >= SAMPLE_INTERVAL_MS) {
        this._lastSampleTime = now;
        this.processFrame(now);
      }
      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }

  stopSampling() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  processFrame(now) {
    if (!this.videoEl || !this.roiEl) return;
    const vw = this.videoEl.videoWidth;
    const vh = this.videoEl.videoHeight;
    if (!vw || !vh) return;

    const videoRect = this.videoEl.getBoundingClientRect();
    const roiRect = this.roiEl.getBoundingClientRect();
    if (!videoRect.width || !videoRect.height || !roiRect.width || !roiRect.height) return;

    // Map screen ROI box to intrinsic video pixels under CSS object-cover
    const scale = Math.max(videoRect.width / vw, videoRect.height / vh);
    const renderedW = vw * scale;
    const renderedH = vh * scale;
    const offsetX = (renderedW - videoRect.width) / 2;
    const offsetY = (renderedH - videoRect.height) / 2;

    const sx = Math.max(0, ((roiRect.left - videoRect.left) + offsetX) / scale);
    const sy = Math.max(0, ((roiRect.top - videoRect.top) + offsetY) / scale);
    const sw = Math.min(vw - sx, roiRect.width / scale);
    const sh = Math.min(vh - sy, roiRect.height / scale);
    if (sw <= 0 || sh <= 0) return;

    this.sampleCtx.drawImage(this.videoEl, sx, sy, sw, sh, 0, 0, SAMPLE_CANVAS_SIZE, SAMPLE_CANVAS_SIZE);
    const imageData = this.sampleCtx.getImageData(0, 0, SAMPLE_CANVAS_SIZE, SAMPLE_CANVAS_SIZE);
    const rgbSamples = sampleGridFromImageData(imageData, this.size);
    const detected = classifyFaceSamples(rgbSamples);

    if (this.size === 3) {
      detected[4] = this.activeFace;
    }

    this.lastLiveRgb = rgbSamples;
    this.livePreviewColors = detected;
    this.updateLiveOverlayDots();

    const key = detected.join("");
    if (key === this._stableKey) {
      this._stableCount += 1;
    } else {
      this._stableKey = key;
      this._stableCount = 1;
    }

    const isStable = this._stableCount >= STABILITY_FRAMES;
    this.updateStabilityIndicator(isStable);

    if (
      this.autoCapture &&
      isStable &&
      !this.faceColorsMap[this.activeFace] &&
      now >= this._autoCooldownUntil
    ) {
      this.captureCurrentFace(true);
    }
  }

  captureCurrentFace(fromAuto = false) {
    if (!this.lastLiveRgb) {
      this.processFrame(performance.now());
    }
    if (!this.lastLiveRgb) return;
    const face = this.activeFace;
    this.faceRgbMap[face] = this.lastLiveRgb.map((c) => [...c]);
    delete this.manualOverrides[face];

    this.reclassifyCapturedFaces();

    if (fromAuto) {
      this._autoCooldownUntil = performance.now() + AUTO_CAPTURE_COOLDOWN_MS;
    }
    this._stableCount = 0;
    this._stableKey = "";

    // Flash ROI border briefly
    this.roiEl?.classList.add("ring-4", "ring-green-400");
    setTimeout(() => this.roiEl?.classList.remove("ring-4", "ring-green-400"), 260);

    // Advance to next unscanned face automatically
    const nextUnscanned = this.findNextUnscannedFace(face);
    if (nextUnscanned) {
      this.activeFace = nextUnscanned;
    }
    this.updateReviewUI();
  }

  findNextUnscannedFace(currentFace) {
    const startIdx = SCAN_FACE_ORDER.indexOf(currentFace);
    for (let offset = 1; offset <= SCAN_FACE_ORDER.length; offset += 1) {
      const candidate = SCAN_FACE_ORDER[(startIdx + offset) % SCAN_FACE_ORDER.length];
      if (!this.faceColorsMap[candidate]) return candidate;
    }
    return null;
  }

  reclassifyCapturedFaces() {
    const reclassified = this.size === 3
      ? classifyAll3x3Faces(this.faceRgbMap)
      : classifyAll2x2Faces(this.faceRgbMap);

    for (const [face, colors] of Object.entries(reclassified)) {
      const overrides = this.manualOverrides[face];
      if (overrides && this.faceColorsMap[face]) {
        for (const idx of overrides) {
          colors[idx] = this.faceColorsMap[face][idx];
        }
      }
      this.faceColorsMap[face] = colors;
    }
  }

  selectFace(face) {
    this.activeFace = face;
    this._stableCount = 0;
    this._stableKey = "";
    this.updateReviewUI();
  }

  handleCellOverride(face, idx) {
    if (this.size === 3 && idx === 4) return;
    if (!this.faceColorsMap[face]) {
      this.faceColorsMap[face] = new Array(this.size * this.size).fill(face);
    }
    this.faceColorsMap[face][idx] = this.brushColor;
    if (!this.manualOverrides[face]) {
      this.manualOverrides[face] = new Set();
    }
    this.manualOverrides[face].add(idx);
    this.updateReviewUI();
  }

  applyResult() {
    const stickerState = buildStickerStateFromFaces(this.size, this.faceColorsMap);
    this.onApply?.(stickerState, this.faceColorsMap);
    this.close();
  }

  render() {
    this.overlayEl = createElement("div", {
      className: "fixed inset-0 z-50 flex flex-col bg-black text-white select-none",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": i18n.t("camera.title")
    });

    // Top bar
    const topBar = createElement("div", {
      className: "flex items-center justify-between px-4 py-3 bg-black/75 backdrop-blur-md border-b border-white/10 shrink-0 z-10"
    });

    const titleGroup = createElement("div", { className: "flex flex-col min-w-0" }, [
      createElement("h2", { className: "text-sm font-bold truncate" }, [i18n.t("camera.title")]),
      (this.progressEl = createElement("span", { className: "text-[11px] text-white/70" }, [
        i18n.t("camera.progress", { done: 0 })
      ]))
    ]);

    const topActions = createElement("div", { className: "flex items-center gap-2 shrink-0" });

    this.torchBtn = createElement("button", {
      type: "button",
      className: "btn-apple text-xs px-2.5 py-1.5 rounded-lg bg-white/15 text-white border border-white/20 hidden",
      title: i18n.t("camera.toggleTorch"),
      onclick: async () => {
        const on = await this.streamManager.toggleTorch();
        this.torchBtn.classList.toggle("bg-amber-400/30", on);
        this.torchBtn.classList.toggle("border-amber-300", on);
      }
    }, ["🔦"]);

    this.switchBtn = createElement("button", {
      type: "button",
      className: "btn-apple text-xs px-2.5 py-1.5 rounded-lg bg-white/15 text-white border border-white/20 hidden",
      title: i18n.t("camera.switchCamera"),
      onclick: async () => {
        await this.streamManager.switchCamera();
        this.torchBtn.classList.toggle("hidden", !this.streamManager.isTorchSupported());
      }
    }, ["🔄"]);

    const closeBtn = createElement("button", {
      type: "button",
      className: "btn-apple text-xs px-3 py-1.5 rounded-lg bg-white/15 text-white border border-white/20",
      "aria-label": i18n.t("camera.close"),
      onclick: () => this.close()
    }, ["✕"]);

    topActions.appendChild(this.torchBtn);
    topActions.appendChild(this.switchBtn);
    topActions.appendChild(closeBtn);
    topBar.appendChild(titleGroup);
    topBar.appendChild(topActions);
    this.overlayEl.appendChild(topBar);

    // Viewfinder Area
    const viewfinder = createElement("div", {
      className: "relative flex-1 min-h-0 overflow-hidden flex items-center justify-center bg-neutral-950"
    });

    this.videoEl = createElement("video", {
      className: "absolute inset-0 w-full h-full object-cover",
      autoplay: "true",
      playsinline: "true",
      muted: "true"
    });
    viewfinder.appendChild(this.videoEl);

    // Guide Pill Overlay at top of viewfinder
    this.guideBanner = createElement("div", {
      className: "absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 text-center max-w-[92%] z-10 pointer-events-none"
    });
    this.guideTitleEl = createElement("div", { className: "text-xs sm:text-sm font-bold text-white" });
    this.guideSubEl = createElement("div", { className: "text-[11px] text-white/80 mt-0.5" });
    this.guideBanner.appendChild(this.guideTitleEl);
    this.guideBanner.appendChild(this.guideSubEl);
    viewfinder.appendChild(this.guideBanner);

    // Centered Square ROI Grid
    this.roiEl = createElement("div", {
      className: `relative z-10 w-[min(68vw,44dvh,280px)] aspect-square grid ${
        this.size === 3 ? "grid-cols-3 grid-rows-3" : "grid-cols-2 grid-rows-2"
      } gap-1.5 p-1.5 rounded-2xl border-2 border-white/80 bg-black/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] transition-all duration-200 pointer-events-none`
    });

    this.roiDots = [];
    for (let i = 0; i < this.size * this.size; i += 1) {
      const dot = createElement("span", {
        className: "w-4 h-4 rounded-full border border-white/80 shadow-sm"
      });
      const cell = createElement("div", {
        className: "rounded-lg border border-white/40 flex items-center justify-center"
      }, [dot]);
      this.roiDots.push(dot);
      this.roiEl.appendChild(cell);
    }
    viewfinder.appendChild(this.roiEl);

    // Stability indicator at bottom of viewfinder
    this.stabilityEl = createElement("div", {
      className: "absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 border border-white/15 text-[11px] text-white/85 pointer-events-none"
    }, [i18n.t("camera.waitingStable")]);
    viewfinder.appendChild(this.stabilityEl);

    // Error Banner
    this.errorBox = createElement("div", {
      className: "absolute inset-x-4 top-1/2 -translate-y-1/2 p-4 rounded-2xl bg-red-950/90 border border-red-400/50 text-xs sm:text-sm text-center text-red-100 hidden z-20"
    });
    viewfinder.appendChild(this.errorBox);

    this.overlayEl.appendChild(viewfinder);

    // Bottom Controls & Review Panel
    const bottomPanel = createElement("div", {
      className: "bg-neutral-900/95 border-t border-white/10 px-4 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shrink-0"
    });

    // 6-face selector tabs
    this.faceTabsEl = createElement("div", { className: "grid grid-cols-6 gap-1.5" });
    this.faceTabBtns = {};
    for (const face of SCAN_FACE_ORDER) {
      const btn = createElement("button", {
        type: "button",
        className: "py-1.5 px-1 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer",
        onclick: () => this.selectFace(face)
      }, [face]);
      this.faceTabBtns[face] = btn;
      this.faceTabsEl.appendChild(btn);
    }
    bottomPanel.appendChild(this.faceTabsEl);

    // Face preview grid + color brush + counts row
    const reviewRow = createElement("div", {
      className: "flex items-center justify-between gap-3"
    });

    this.previewGridEl = createElement("div", {
      className: `grid ${this.size === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 shrink-0 p-1.5 rounded-xl bg-black/50 border border-white/10`
    });
    this.previewCells = [];
    for (let i = 0; i < this.size * this.size; i += 1) {
      const cellBtn = createElement("button", {
        type: "button",
        className: "w-6 h-6 rounded border border-white/25 cursor-pointer transition-transform active:scale-95",
        onclick: () => this.handleCellOverride(this.activeFace, i)
      });
      this.previewCells.push(cellBtn);
      this.previewGridEl.appendChild(cellBtn);
    }

    const rightReviewCol = createElement("div", { className: "flex-1 min-w-0 flex flex-col gap-1.5" });

    // Mini brush palette to fix any misread cell
    const brushRow = createElement("div", { className: "flex items-center gap-1.5 flex-wrap" });
    this.brushBtns = {};
    for (const face of ["U", "R", "F", "D", "L", "B"]) {
      const b = createElement("button", {
        type: "button",
        className: "w-6 h-6 rounded-full border-2 transition-transform cursor-pointer",
        style: { backgroundColor: PALETTE_COLORS[face].hex },
        title: i18n.t(FACE_COLOR_KEY[face]),
        onclick: () => {
          this.brushColor = face;
          this.updateBrushUI();
        }
      });
      this.brushBtns[face] = b;
      brushRow.appendChild(b);
    }

    const fixHint = createElement("p", { className: "text-[10px] text-white/60 m-0 leading-tight" }, [
      i18n.t("camera.tapToFix")
    ]);

    this.countsRow = createElement("div", { className: "flex items-center gap-1.5 flex-wrap text-[10px] font-mono" });

    rightReviewCol.appendChild(brushRow);
    rightReviewCol.appendChild(fixHint);
    rightReviewCol.appendChild(this.countsRow);

    reviewRow.appendChild(this.previewGridEl);
    reviewRow.appendChild(rightReviewCol);
    bottomPanel.appendChild(reviewRow);

    // Primary Actions Row
    const actionsRow = createElement("div", { className: "flex items-center gap-2" });

    const autoWrap = createElement("label", {
      className: "flex items-center gap-1.5 text-xs text-white/85 cursor-pointer shrink-0 pr-1"
    });
    const autoCheckbox = createElement("input", {
      type: "checkbox",
      className: "accent-accent-blue w-4 h-4",
      onchange: (e) => {
        this.autoCapture = e.target.checked;
      }
    });
    autoCheckbox.checked = this.autoCapture;
    autoWrap.appendChild(autoCheckbox);
    autoWrap.appendChild(createElement("span", {}, [i18n.t("camera.autoCapture")]));

    this.captureBtn = createElement("button", {
      type: "button",
      className: "btn-apple flex-1 h-10 text-xs sm:text-sm font-semibold rounded-xl bg-white/15 text-white border border-white/25",
      onclick: () => this.captureCurrentFace(false)
    }, [i18n.t("camera.captureFace")]);

    this.applyBtn = createElement("button", {
      type: "button",
      className: "btn-apple btn-apple-primary flex-1 h-10 text-xs sm:text-sm font-semibold rounded-xl",
      onclick: () => this.applyResult()
    }, [i18n.t("camera.applyToCube")]);

    actionsRow.appendChild(autoWrap);
    actionsRow.appendChild(this.captureBtn);
    actionsRow.appendChild(this.applyBtn);
    bottomPanel.appendChild(actionsRow);

    this.overlayEl.appendChild(bottomPanel);
    this.updateBrushUI();
    this.updateReviewUI();
  }

  updateLiveOverlayDots() {
    if (!this.roiDots) return;
    this.livePreviewColors.forEach((face, idx) => {
      const dot = this.roiDots[idx];
      if (dot && PALETTE_COLORS[face]) {
        dot.style.backgroundColor = PALETTE_COLORS[face].hex;
      }
    });
  }

  updateStabilityIndicator(isStable) {
    if (!this.stabilityEl || !this.roiEl) return;
    this.stabilityEl.textContent = isStable ? i18n.t("camera.stableReady") : i18n.t("camera.waitingStable");
    this.roiEl.classList.toggle("border-green-400", isStable);
    this.roiEl.classList.toggle("border-white/80", !isStable);
  }

  updateBrushUI() {
    for (const [face, btn] of Object.entries(this.brushBtns)) {
      const selected = face === this.brushColor;
      btn.classList.toggle("border-accent-blue", selected);
      btn.classList.toggle("scale-115", selected);
      btn.classList.toggle("border-white/40", !selected);
    }
  }

  updateReviewUI() {
    const doneCount = Object.keys(this.faceColorsMap).length;
    if (this.progressEl) {
      this.progressEl.textContent = i18n.t("camera.progress", { done: doneCount });
    }

    const guide = FACE_SCAN_GUIDES[this.activeFace];
    if (this.guideTitleEl && this.guideSubEl) {
      this.guideTitleEl.textContent = i18n.t("camera.guideFace", {
        face: this.activeFace,
        color: i18n.t(FACE_COLOR_KEY[this.activeFace])
      });
      this.guideSubEl.textContent = doneCount === 6
        ? i18n.t("camera.guideAllDone")
        : i18n.t("camera.guideTop", {
            top: guide.top,
            topColor: i18n.t(FACE_COLOR_KEY[guide.top])
          });
    }

    for (const face of SCAN_FACE_ORDER) {
      const btn = this.faceTabBtns[face];
      const captured = Boolean(this.faceColorsMap[face]);
      const active = face === this.activeFace;
      btn.textContent = captured ? `${face} ✓` : face;
      btn.className = [
        "py-1.5 px-1 rounded-lg text-xs font-bold border transition-all flex items-center justify-center cursor-pointer",
        active ? "bg-accent-blue text-white border-accent-blue" :
        captured ? "bg-green-500/20 text-green-300 border-green-500/40" :
        "bg-white/10 text-white/75 border-white/15"
      ].join(" ");
    }

    const activeColors = this.faceColorsMap[this.activeFace];
    this.previewCells.forEach((cellBtn, idx) => {
      const colorFace = activeColors?.[idx] || null;
      cellBtn.style.backgroundColor = colorFace ? PALETTE_COLORS[colorFace].hex : "#262626";
    });

    if (this.captureBtn) {
      this.captureBtn.textContent = activeColors ? i18n.t("camera.recapture") : i18n.t("camera.captureFace");
    }

    if (this.applyBtn) {
      this.applyBtn.disabled = doneCount === 0;
    }

    if (this.countsRow) {
      const expected = this.size * this.size;
      const counts = countScannedColors(this.faceColorsMap);
      this.countsRow.innerHTML = "";
      for (const face of ["U", "R", "F", "D", "L", "B"]) {
        const count = counts[face];
        const ok = doneCount === 6 && count === expected;
        const warn = doneCount === 6 && count !== expected;
        const badge = createElement("span", {
          className: `px-1.5 py-0.5 rounded ${
            ok ? "bg-green-500/20 text-green-300" :
            warn ? "bg-amber-500/25 text-amber-300" :
            "bg-white/10 text-white/70"
          }`
        }, [`${face}:${count}`]);
        this.countsRow.appendChild(badge);
      }
    }
  }
}
