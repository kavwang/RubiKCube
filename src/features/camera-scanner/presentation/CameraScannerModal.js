import { createElement } from "../../../core/presentation/dom-helpers.js";
import { PALETTE_COLORS } from "../../../core/presentation/components/ColorPalette.js";
import { CameraStreamManager } from "../infrastructure/CameraStreamManager.js";
import {
  FACE_SCAN_GUIDES,
  SCAN_FACE_ORDER,
  buildCenterCalibratedRefs,
  buildStickerStateFromFaces,
  check3x3CenterMatch,
  classifyAll2x2Faces,
  classifyAll3x3Faces,
  classifyFaceSamples,
  countScannedColors,
  getCornerCellsByFace,
  isSameFaceAsPrevious,
  validateScannedCube
} from "../domain/CubeColorClassifier.js";
import {
  detectCubeContour,
  sampleQuadGridFromImageData
} from "../domain/CubeContourDetector.js";
import {
  translateDomainError2x2,
  translateDomainError3x3
} from "../../../core/presentation/error-translator.js";
import i18n from "../../../core/i18n/i18n.js";

const STABILITY_FRAMES = 10;
const SAMPLE_INTERVAL_MS = 85;
const AUTO_CAPTURE_COOLDOWN_MS = 1800;
const AUTO_CAPTURE_MIN_CONFIDENCE = 0.42;
const WORK_CANVAS_SIZE = 220;
const CONTOUR_EMA_ALPHA = 0.45;
const CONTOUR_MISS_GRACE = 5;

const FACE_COLOR_KEY = {
  U: "colors.white",
  R: "colors.red",
  F: "colors.green",
  D: "colors.yellow",
  L: "colors.orange",
  B: "colors.blue"
};

function bilinear(corners, u, v) {
  const [tl, tr, br, bl] = corners;
  const w00 = (1 - u) * (1 - v);
  const w10 = u * (1 - v);
  const w11 = u * v;
  const w01 = (1 - u) * v;
  return {
    x: w00 * tl.x + w10 * tr.x + w11 * br.x + w01 * bl.x,
    y: w00 * tl.y + w10 * tr.y + w11 * br.y + w01 * bl.y
  };
}

export class CameraScannerModal {
  constructor({ doc = document, size = 3, onApply, onClose, validateStickerState }) {
    this.doc = doc;
    this.size = size;
    this.onApply = onApply;
    this.onClose = onClose;
    this.validateStickerState = validateStickerState;

    this.streamManager = new CameraStreamManager();
    this.isOpen = false;
    this.activeFace = "F";
    this.autoCapture = false; // Deliberate manual capture by default; opt-in guarded auto-capture
    this.manualGridMode = false;
    this.brushColor = "U";
    this.faceRgbMap = {};
    this.faceColorsMap = {};
    this.manualOverrides = {};
    this.livePreviewColors = new Array(size * size).fill("U");
    this.lastLiveRgb = null;

    this._rafId = null;
    this._lastSampleTime = 0;
    this._stableKey = "";
    this._stableCount = 0;
    this._autoCooldownUntil = 0;
    this._smoothedCorners = null;
    this._missCount = 0;
    this._contourFound = false;
    this._lastConfidence = 0;
    this._lastCapturedRgb = null;
    this._waitingForFaceChange = false;
    this._lostContourStreak = 0;
    this._lastValidation = { ok: false, code: "INCOMPLETE", remainingFaces: 6 };
    this._suspectCellsByFace = getCornerCellsByFace(this.size, []);

    this.sampleCanvas = this.doc.createElement("canvas");
    this.sampleCanvas.width = WORK_CANVAS_SIZE;
    this.sampleCanvas.height = WORK_CANVAS_SIZE;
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
    this._smoothedCorners = null;
    this._missCount = 0;
    this._contourFound = false;
    this._lastConfidence = 0;
    this._lastCapturedRgb = null;
    this._waitingForFaceChange = false;
    this._lostContourStreak = 0;
    this._lastValidation = { ok: false, code: "INCOMPLETE", remainingFaces: 6 };
    this._suspectCellsByFace = getCornerCellsByFace(this.size, []);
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

  smoothCorners(nextCorners) {
    if (!this._smoothedCorners) {
      this._smoothedCorners = nextCorners.map((p) => ({ ...p }));
      return this._smoothedCorners;
    }
    let jump = 0;
    for (let i = 0; i < 4; i += 1) {
      jump = Math.max(
        jump,
        Math.hypot(nextCorners[i].x - this._smoothedCorners[i].x, nextCorners[i].y - this._smoothedCorners[i].y)
      );
    }
    const alpha = jump > 0.22 ? 0.85 : CONTOUR_EMA_ALPHA;
    this._smoothedCorners = this._smoothedCorners.map((prev, i) => ({
      x: prev.x + (nextCorners[i].x - prev.x) * alpha,
      y: prev.y + (nextCorners[i].y - prev.y) * alpha
    }));
    return this._smoothedCorners;
  }

  processFrame(now) {
    if (!this.videoEl || !this.roiEl) return;
    const vw = this.videoEl.videoWidth;
    const vh = this.videoEl.videoHeight;
    if (!vw || !vh) return;

    const videoRect = this.videoEl.getBoundingClientRect();
    if (!videoRect.width || !videoRect.height) return;

    const scale = Math.min(videoRect.width / vw, videoRect.height / vh);
    const renderedW = vw * scale;
    const renderedH = vh * scale;
    const boxSize = Math.min(renderedW, renderedH) * 0.92;
    if (boxSize <= 0) return;

    this.roiEl.style.width = `${Math.round(boxSize)}px`;
    this.roiEl.style.height = `${Math.round(boxSize)}px`;

    const srcSize = Math.min(vw, vh) * 0.92;
    const sx = (vw - srcSize) / 2;
    const sy = (vh - srcSize) / 2;

    this.sampleCtx.drawImage(this.videoEl, sx, sy, srcSize, srcSize, 0, 0, WORK_CANVAS_SIZE, WORK_CANVAS_SIZE);
    const imageData = this.sampleCtx.getImageData(0, 0, WORK_CANVAS_SIZE, WORK_CANVAS_SIZE);

    let activeQuad = null;
    let rgbSamples = null;

    if (this.manualGridMode) {
      activeQuad = [
        { x: 0.16, y: 0.16 },
        { x: 0.84, y: 0.16 },
        { x: 0.84, y: 0.84 },
        { x: 0.16, y: 0.84 }
      ];
      this._contourFound = true;
      this._lastConfidence = 1;
      this._lostContourStreak = 0;
      rgbSamples = sampleQuadGridFromImageData(imageData, activeQuad, this.size);
    } else {
      const detection = detectCubeContour(imageData, this.size, this._smoothedCorners);
      if (detection.found && detection.corners) {
        this._missCount = 0;
        this._lostContourStreak = 0;
        this._contourFound = true;
        this._lastConfidence = detection.confidence;
        activeQuad = this.smoothCorners(detection.corners);
        rgbSamples = sampleQuadGridFromImageData(imageData, activeQuad, this.size);
      } else {
        this._missCount += 1;
        this._lostContourStreak += 1;
        // Losing contour briefly indicates the user is turning/moving the cube
        if (this._lostContourStreak >= 2) {
          this._waitingForFaceChange = false;
        }
        if (this._missCount <= CONTOUR_MISS_GRACE && this._smoothedCorners) {
          this._contourFound = true;
          activeQuad = this._smoothedCorners;
          rgbSamples = sampleQuadGridFromImageData(imageData, activeQuad, this.size);
        } else {
          this._contourFound = false;
          this._lastConfidence = 0;
          this._smoothedCorners = null;
          this.lastLiveRgb = null;
          this._stableCount = 0;
          this._stableKey = "";
          this.drawOverlay(null, null, false);
          this.updateStabilityIndicator({ contourFound: false, isStable: false });
          return;
        }
      }
    }

    // Check whether user has rotated away from the previously captured face
    if (this._waitingForFaceChange && this._lastCapturedRgb) {
      if (!isSameFaceAsPrevious(rgbSamples, this._lastCapturedRgb)) {
        this._waitingForFaceChange = false;
      }
    }

    const refs = this.size === 3 ? buildCenterCalibratedRefs(this.faceRgbMap) : undefined;
    const detected = classifyFaceSamples(rgbSamples, refs);
    const centerCheck = this.size === 3
      ? check3x3CenterMatch(rgbSamples, this.activeFace, this.faceRgbMap)
      : { matches: true, detectedCenter: null };

    this.lastLiveRgb = rgbSamples;
    this.livePreviewColors = detected;

    const key = detected.join("");
    if (key === this._stableKey) {
      this._stableCount += 1;
    } else {
      this._stableKey = key;
      this._stableCount = 1;
    }

    const highConfidence = this.manualGridMode || this._lastConfidence >= AUTO_CAPTURE_MIN_CONFIDENCE;
    const isStable = this._stableCount >= STABILITY_FRAMES && highConfidence;
    const canAutoNow =
      isStable &&
      !this._waitingForFaceChange &&
      centerCheck.matches &&
      !this.faceColorsMap[this.activeFace] &&
      now >= this._autoCooldownUntil;

    this.drawOverlay(activeQuad, detected, isStable && centerCheck.matches && !this._waitingForFaceChange);
    this.updateStabilityIndicator({
      contourFound: true,
      isStable,
      waitingForFaceChange: this._waitingForFaceChange,
      centerMismatch: this.size === 3 && !centerCheck.matches ? centerCheck.detectedCenter : null
    });

    if (this.autoCapture && canAutoNow) {
      this.captureCurrentFace(true);
    }
  }

  drawOverlay(quadNorm, detectedColors, isReady) {
    if (!this.overlayCanvas) return;
    const ctx = this.overlayCanvas.getContext("2d");
    const W = this.overlayCanvas.width;
    const H = this.overlayCanvas.height;
    ctx.clearRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    const bLen = 18;
    const pad = 6;
    const corners = [
      [pad, pad, 1, 1],
      [W - pad, pad, -1, 1],
      [W - pad, H - pad, -1, -1],
      [pad, H - pad, 1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * bLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * bLen);
      ctx.stroke();
    }

    if (!quadNorm) {
      // Subtle center alignment guide while searching for the cube contour
      const gx = W * 0.18;
      const gy = H * 0.18;
      const gw = W * 0.64;
      const gh = H * 0.64;
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 7]);
      ctx.strokeRect(gx, gy, gw, gh);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      for (let i = 1; i < this.size; i += 1) {
        const f = i / this.size;
        ctx.beginPath();
        ctx.moveTo(gx + gw * f, gy);
        ctx.lineTo(gx + gw * f, gy + gh);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, gy + gh * f);
        ctx.lineTo(gx + gw, gy + gh * f);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const pts = quadNorm.map((p) => ({ x: p.x * W, y: p.y * H }));
    const strokeColor = isReady ? "#22c55e" : "#38bdf8";

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isReady ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = isReady ? "rgba(34, 197, 94, 0.75)" : "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 1.5;
    for (let k = 1; k < this.size; k += 1) {
      const f = k / this.size;
      const h0 = bilinear(pts, 0, f);
      const h1 = bilinear(pts, 1, f);
      ctx.beginPath();
      ctx.moveTo(h0.x, h0.y);
      ctx.lineTo(h1.x, h1.y);
      ctx.stroke();

      const v0 = bilinear(pts, f, 0);
      const v1 = bilinear(pts, f, 1);
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.stroke();
    }

    if (detectedColors) {
      const suspectSet = this._suspectCellsByFace?.[this.activeFace];
      for (let row = 0; row < this.size; row += 1) {
        for (let col = 0; col < this.size; col += 1) {
          const idx = row * this.size + col;
          const face = detectedColors[idx];
          const hex = PALETTE_COLORS[face]?.hex || "#ffffff";
          const center = bilinear(pts, (col + 0.5) / this.size, (row + 0.5) / this.size);

          if (suspectSet?.has(idx)) {
            const p00 = bilinear(pts, (col + 0.08) / this.size, (row + 0.08) / this.size);
            const p10 = bilinear(pts, (col + 0.92) / this.size, (row + 0.08) / this.size);
            const p11 = bilinear(pts, (col + 0.92) / this.size, (row + 0.92) / this.size);
            const p01 = bilinear(pts, (col + 0.08) / this.size, (row + 0.92) / this.size);
            ctx.beginPath();
            ctx.moveTo(p00.x, p00.y);
            ctx.lineTo(p10.x, p10.y);
            ctx.lineTo(p11.x, p11.y);
            ctx.lineTo(p01.x, p01.y);
            ctx.closePath();
            ctx.fillStyle = "rgba(255, 115, 0, 0.28)";
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "#fb923c";
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(center.x, center.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = hex;
          ctx.fill();
          ctx.lineWidth = suspectSet?.has(idx) ? 2.5 : 1.5;
          ctx.strokeStyle = suspectSet?.has(idx) ? "#fb923c" : "rgba(0,0,0,0.65)";
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  captureCurrentFace(fromAuto = false) {
    if (!this.lastLiveRgb) {
      this.processFrame(performance.now());
    }
    if (!this.lastLiveRgb) return;

    const face = this.activeFace;
    this.faceRgbMap[face] = this.lastLiveRgb.map((c) => [...c]);
    this._lastCapturedRgb = this.lastLiveRgb.map((c) => [...c]);
    this._waitingForFaceChange = true;
    delete this.manualOverrides[face];

    this.reclassifyCapturedFaces();

    if (fromAuto) {
      this._autoCooldownUntil = performance.now() + AUTO_CAPTURE_COOLDOWN_MS;
    }
    this._stableCount = 0;
    this._stableKey = "";

    this.roiEl?.classList.add("ring-4", "ring-green-400");
    setTimeout(() => this.roiEl?.classList.remove("ring-4", "ring-green-400"), 260);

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
    this._waitingForFaceChange = false;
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
    const validation = validateScannedCube(this.size, this.faceColorsMap, this.validateStickerState);
    if (!validation.ok) {
      this.updateReviewUI();
      return;
    }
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
      className: "flex items-center justify-between gap-2 px-3.5 sm:px-4 pt-[calc(0.65rem+env(safe-area-inset-top))] pb-2.5 bg-black/75 backdrop-blur-md border-b border-white/10 shrink-0 z-10"
    });

    const titleGroup = createElement("div", { className: "flex flex-col min-w-0" }, [
      createElement("h2", { className: "text-sm font-bold truncate" }, [i18n.t("camera.title")]),
      (this.progressEl = createElement("span", { className: "text-[11px] text-white/70" }, [
        i18n.t("camera.progress", { done: 0 })
      ]))
    ]);

    const topActions = createElement("div", { className: "flex items-center gap-1.5 sm:gap-2 shrink-0" });

    this.manualGridBtn = createElement("button", {
      type: "button",
      className: "btn-apple touch-target-expand text-[11px] px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/15 text-white border border-white/20",
      onclick: () => {
        this.manualGridMode = !this.manualGridMode;
        this.manualGridBtn.classList.toggle("bg-accent-blue", this.manualGridMode);
        this.manualGridBtn.classList.toggle("border-accent-blue", this.manualGridMode);
        this._smoothedCorners = null;
        this._stableCount = 0;
        this._stableKey = "";
      }
    }, [i18n.t("camera.manualGrid")]);

    this.resetAllBtn = createElement("button", {
      type: "button",
      className: "btn-apple touch-target-expand text-[11px] px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/15 text-white border border-white/20",
      onclick: () => {
        this.resetState();
        this.updateReviewUI();
      }
    }, [i18n.t("camera.resetAll")]);

    this.torchBtn = createElement("button", {
      type: "button",
      className: "btn-apple touch-target-expand text-xs px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/15 text-white border border-white/20 hidden",
      title: i18n.t("camera.toggleTorch"),
      onclick: async () => {
        const on = await this.streamManager.toggleTorch();
        this.torchBtn.classList.toggle("bg-amber-400/30", on);
        this.torchBtn.classList.toggle("border-amber-300", on);
      }
    }, ["🔦"]);

    this.switchBtn = createElement("button", {
      type: "button",
      className: "btn-apple touch-target-expand text-xs px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/15 text-white border border-white/20 hidden",
      title: i18n.t("camera.switchCamera"),
      onclick: async () => {
        this.torchBtn.classList.remove("bg-amber-400/30", "border-amber-300");
        try {
          await this.streamManager.switchCamera();
          this.showError(null);
        } catch (err) {
          this.showError(i18n.t("camera.errGeneric", { msg: err?.message || "Unknown" }));
        }
        this.torchBtn.classList.toggle("hidden", !this.streamManager.isTorchSupported());
      }
    }, ["🔄"]);

    const closeBtn = createElement("button", {
      type: "button",
      className: "btn-apple touch-target-expand text-xs px-3 py-1.5 min-h-[36px] rounded-lg bg-white/15 text-white border border-white/20",
      "aria-label": i18n.t("camera.close"),
      onclick: () => this.close()
    }, ["✕"]);

    topActions.appendChild(this.manualGridBtn);
    topActions.appendChild(this.resetAllBtn);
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
      className: "absolute inset-0 w-full h-full object-contain",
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

    // Detection Area + Live Contour Canvas Overlay
    this.roiEl = createElement("div", {
      className: "relative z-10 w-[min(86vw,48dvh,360px)] aspect-square rounded-2xl pointer-events-none transition-all duration-200"
    });

    this.overlayCanvas = createElement("canvas", {
      className: "w-full h-full block rounded-2xl"
    });
    this.overlayCanvas.width = WORK_CANVAS_SIZE;
    this.overlayCanvas.height = WORK_CANVAS_SIZE;
    this.roiEl.appendChild(this.overlayCanvas);
    viewfinder.appendChild(this.roiEl);

    // Stability / contour status at bottom of viewfinder
    this.stabilityEl = createElement("div", {
      className: "absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 text-[11px] text-white/90 pointer-events-none z-10 max-w-[92%] truncate text-center"
    }, [i18n.t("camera.detectingContour")]);
    viewfinder.appendChild(this.stabilityEl);

    // Error Banner
    this.errorBox = createElement("div", {
      className: "absolute inset-x-4 top-1/2 -translate-y-1/2 p-4 rounded-2xl bg-red-950/90 border border-red-400/50 text-xs sm:text-sm text-center text-red-100 hidden z-20"
    });
    viewfinder.appendChild(this.errorBox);

    this.overlayEl.appendChild(viewfinder);

    // Bottom Controls & Review Panel
    const bottomPanel = createElement("div", {
      className: "bg-neutral-900/95 border-t border-white/10 px-3.5 sm:px-4 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-2.5 sm:gap-3 shrink-0"
    });

    // 6-face selector tabs
    this.faceTabsEl = createElement("div", { className: "grid grid-cols-6 gap-1.5" });
    this.faceTabBtns = {};
    for (const face of SCAN_FACE_ORDER) {
      const btn = createElement("button", {
        type: "button",
        className: "h-9 px-1 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation",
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
        className: "w-7 h-7 sm:w-8 sm:h-8 rounded border border-white/25 cursor-pointer transition-transform active:scale-95 touch-manipulation",
        onclick: () => this.handleCellOverride(this.activeFace, i)
      });
      this.previewCells.push(cellBtn);
      this.previewGridEl.appendChild(cellBtn);
    }

    const rightReviewCol = createElement("div", { className: "flex-1 min-w-0 flex flex-col gap-2" });

    const brushRow = createElement("div", { className: "flex items-center gap-2 flex-wrap" });
    this.brushBtns = {};
    for (const face of ["U", "R", "F", "D", "L", "B"]) {
      const b = createElement("button", {
        type: "button",
        className: "w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 transition-transform cursor-pointer touch-target-expand",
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

    // Live Solvability / Reasonableness Validation Banner
    this.validationBanner = createElement("div", {
      id: "scanValidationBanner",
      role: "status",
      "aria-live": "polite",
      className: "px-3 py-2 rounded-xl border text-[11px] font-medium leading-snug"
    });
    bottomPanel.appendChild(this.validationBanner);

    // Primary Actions Row
    const actionsRow = createElement("div", { className: "flex items-center gap-2" });

    const autoWrap = createElement("label", {
      className: "flex items-center gap-1.5 text-xs text-white/85 cursor-pointer shrink-0 pr-1 min-h-[44px]"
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
      className: "btn-apple touch-target-expand flex-1 h-11 text-xs sm:text-sm font-semibold rounded-xl bg-white/15 text-white border border-white/25",
      disabled: true,
      onclick: () => this.captureCurrentFace(false)
    }, [i18n.t("camera.captureFace")]);

    this.applyBtn = createElement("button", {
      type: "button",
      className: "btn-apple btn-apple-primary touch-target-expand flex-1 h-11 text-xs sm:text-sm font-semibold rounded-xl",
      disabled: true,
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

  updateStabilityIndicator({ contourFound, isStable, waitingForFaceChange = false, centerMismatch = null }) {
    if (!this.stabilityEl) return;
    this.stabilityEl.classList.remove(
      "border-green-400/60", "text-green-200",
      "border-amber-400/70", "text-amber-200"
    );

    if (!contourFound) {
      this.stabilityEl.textContent = i18n.t("camera.detectingContour");
    } else if (waitingForFaceChange) {
      this.stabilityEl.textContent = i18n.t("camera.turnToNextFace", {
        face: this.activeFace,
        color: i18n.t(FACE_COLOR_KEY[this.activeFace])
      });
      this.stabilityEl.classList.add("border-amber-400/70", "text-amber-200");
    } else if (centerMismatch) {
      this.stabilityEl.textContent = i18n.t("camera.wrongCenterFace", {
        detected: centerMismatch,
        detectedColor: i18n.t(FACE_COLOR_KEY[centerMismatch]),
        target: this.activeFace,
        targetColor: i18n.t(FACE_COLOR_KEY[this.activeFace])
      });
      this.stabilityEl.classList.add("border-amber-400/70", "text-amber-200");
    } else if (isStable) {
      this.stabilityEl.textContent = i18n.t("camera.stableReady");
      this.stabilityEl.classList.add("border-green-400/60", "text-green-200");
    } else {
      this.stabilityEl.textContent = i18n.t("camera.contourStabilizing");
    }

    if (this.captureBtn) {
      this.captureBtn.disabled = !contourFound;
    }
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

    // Run full physical cube reasonableness & solvability validation first so suspect corners highlight everywhere
    const validation = validateScannedCube(this.size, this.faceColorsMap, this.validateStickerState);
    this._lastValidation = validation;
    this._suspectCellsByFace = getCornerCellsByFace(this.size, validation.twistedCorners || []);

    for (const face of SCAN_FACE_ORDER) {
      const btn = this.faceTabBtns[face];
      const captured = Boolean(this.faceColorsMap[face]);
      const active = face === this.activeFace;
      const hasSuspect = this._suspectCellsByFace[face]?.size > 0;

      btn.textContent = hasSuspect ? `${face} !` : captured ? `${face} ✓` : face;
      btn.setAttribute("data-has-suspect", hasSuspect ? "true" : "false");
      btn.className = [
        "h-9 px-1 rounded-lg text-xs font-bold border transition-all flex items-center justify-center cursor-pointer touch-manipulation",
        active && hasSuspect ? "bg-accent-blue text-white border-orange-400 ring-2 ring-orange-400/80" :
        active ? "bg-accent-blue text-white border-accent-blue" :
        hasSuspect ? "bg-orange-500/25 text-orange-300 border-orange-400 animate-pulse" :
        captured ? "bg-green-500/20 text-green-300 border-green-500/40" :
        "bg-white/10 text-white/75 border-white/15"
      ].join(" ");
    }

    const activeColors = this.faceColorsMap[this.activeFace];
    const activeSuspectSet = this._suspectCellsByFace[this.activeFace];
    this.previewCells.forEach((cellBtn, idx) => {
      const colorFace = activeColors?.[idx] || null;
      const isSuspect = Boolean(activeSuspectSet?.has(idx));
      cellBtn.style.backgroundColor = colorFace ? PALETTE_COLORS[colorFace].hex : "#262626";
      cellBtn.setAttribute("data-suspect", isSuspect ? "true" : "false");
      cellBtn.className = isSuspect
        ? "w-7 h-7 sm:w-8 sm:h-8 rounded border-2 border-orange-400 ring-2 ring-orange-400 shadow-[0_0_10px_rgba(251,146,60,0.9)] animate-pulse cursor-pointer transition-transform active:scale-95 touch-manipulation"
        : "w-7 h-7 sm:w-8 sm:h-8 rounded border border-white/25 cursor-pointer transition-transform active:scale-95 touch-manipulation";
    });

    if (this.captureBtn) {
      this.captureBtn.textContent = activeColors ? i18n.t("camera.recapture") : i18n.t("camera.captureFace");
    }

    if (this.validationBanner) {
      this.validationBanner.className = "px-3 py-2 rounded-xl border text-[11px] font-medium leading-snug";
      if (validation.ok) {
        this.validationBanner.textContent = i18n.t("camera.validationOk");
        this.validationBanner.classList.add("bg-green-500/15", "border-green-400/40", "text-green-200");
      } else if (validation.code === "INCOMPLETE") {
        this.validationBanner.textContent = i18n.t("camera.validationIncomplete", { n: validation.remainingFaces });
        this.validationBanner.classList.add("bg-white/5", "border-white/15", "text-white/75");
      } else {
        const translatedReason = this.size === 3
          ? translateDomainError3x3(validation)
          : translateDomainError2x2(validation);
        this.validationBanner.textContent = i18n.t("camera.validationInvalid", { reason: translatedReason });
        this.validationBanner.classList.add("bg-red-500/15", "border-red-400/50", "text-red-200");
      }
    }

    if (this.applyBtn) {
      this.applyBtn.disabled = !validation.ok;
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
