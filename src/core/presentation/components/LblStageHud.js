import { createElement } from "../dom-helpers.js";
import i18n from "../../i18n/i18n.js";

/**
 * Compact 3D viewport HUD showing the user's current LBL stage in real time
 * (works both during Edit/Turn/Scan live inspection and during Solve playback).
 */
export class LblStageHud {
  constructor(container, options = {}) {
    this.container = container;
    this.size = options.size || 3;
    this.state = null; // { mode: 'live' | 'playback', stageInfo, playbackInfo }
    this._lastStageId = null;
    this.init();
  }

  init() {
    this.el = createElement("div", {
      id: "lblStageHud",
      role: "status",
      "aria-live": "polite",
      className: [
        "hidden pointer-events-none select-none z-20",
        "absolute top-3 left-3 right-14 sm:right-auto sm:max-w-[300px]",
        "px-3 py-2 rounded-xl stage-hud-card border-l-2 border-l-sky-400 transition-all duration-300"
      ].join(" ")
    });

    const topRow = createElement("div", {
      className: "flex items-center justify-between gap-2 min-w-0"
    });

    const leftGroup = createElement("div", {
      className: "flex items-center gap-1.5 min-w-0"
    });

    this.badgeEl = createElement("span", {
      className: "px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wide shrink-0 tabular-nums bg-accent-blue/15 text-accent-blue"
    }, ["LBL"]);

    this.titleEl = createElement("span", {
      className: "text-xs font-bold text-text-primary truncate"
    }, [""]);

    leftGroup.appendChild(this.badgeEl);
    leftGroup.appendChild(this.titleEl);

    this.metaEl = createElement("span", {
      className: "text-[10.5px] font-semibold text-text-secondary tabular-nums shrink-0"
    }, [""]);

    topRow.appendChild(leftGroup);
    topRow.appendChild(this.metaEl);

    this.segmentsEl = createElement("div", {
      className: "flex items-center gap-1 mt-1.5"
    });

    this.goalEl = createElement("p", {
      className: "hidden sm:block text-[10.5px] text-text-secondary mt-1 mb-0 leading-snug truncate"
    }, [""]);

    this.el.appendChild(topRow);
    this.el.appendChild(this.segmentsEl);
    this.el.appendChild(this.goalEl);
    this.container.appendChild(this.el);

    i18n.onLanguageChange(() => this.render());
  }

  /**
   * Update HUD with live cube-state detection and optional playback stage metadata.
   * @param {object} payload
   * @param {'live'|'playback'} payload.mode
   * @param {object|null} payload.stageInfo Result from detectLblStage3x3 / detectLblStage2x2
   * @param {object|null} payload.playbackInfo Optional { activeStage, stageStep, stageTotalSteps, isSolved, isFastest }
   */
  update(payload) {
    this.state = payload;
    this.render();
  }

  render() {
    if (!this.el) return;
    const state = this.state;
    if (!state || !state.stageInfo || !state.stageInfo.valid) {
      this.el.classList.add("hidden");
      this._lastStageId = null;
      return;
    }

    const { mode, stageInfo, playbackInfo } = state;
    this.el.classList.remove("hidden");

    const total = stageInfo.totalStages;
    let isSolved = stageInfo.isSolved;
    let activeStage = stageInfo.currentStage;
    let stageIdForPulse = isSolved ? "solved" : activeStage?.id;

    if (mode === "playback" && playbackInfo && !playbackInfo.isFastest) {
      isSolved = Boolean(playbackInfo.isSolved);
      if (playbackInfo.activeStage) {
        activeStage = playbackInfo.activeStage;
        stageIdForPulse = isSolved ? "solved" : activeStage.id;
      }
    }

    // Subtle pulse cue when moving into a new LBL stage
    if (this._lastStageId && stageIdForPulse && this._lastStageId !== stageIdForPulse) {
      this.el.classList.add("ring-2", "ring-accent-blue/50");
      clearTimeout(this._pulseTimer);
      this._pulseTimer = setTimeout(() => {
        this.el?.classList.remove("ring-2", "ring-accent-blue/50");
      }, 650);
    }
    this._lastStageId = stageIdForPulse;

    if (isSolved) {
      this.el.classList.remove("border-l-sky-400");
      this.el.classList.add("border-l-emerald-400");
      this.badgeEl.className = "px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wide shrink-0 tabular-nums bg-emerald-500/15 text-emerald-500";
      this.badgeEl.textContent = `✓ ${total}/${total}`;
      this.titleEl.textContent = i18n.t("lblStage.allSolved");
      this.metaEl.textContent = i18n.t("lblStage.solvedTag");
      this.goalEl.textContent = i18n.t("lblStage.solvedHint");
    } else if (activeStage) {
      this.el.classList.remove("border-l-emerald-400");
      this.el.classList.add("border-l-sky-400");
      const stageNum = activeStage.index + 1;
      this.badgeEl.className = "px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wide shrink-0 tabular-nums bg-accent-blue/15 text-accent-blue";
      this.badgeEl.textContent = i18n.t("lblStage.badge", { current: stageNum, total });
      this.titleEl.textContent = i18n.t(activeStage.nameKey);

      if (mode === "playback" && playbackInfo && !playbackInfo.isFastest && playbackInfo.stageTotalSteps > 0) {
        this.metaEl.textContent = i18n.t("lblStage.stepInStage", {
          current: playbackInfo.stageStep,
          total: playbackInfo.stageTotalSteps
        });
      } else {
        this.metaEl.textContent = i18n.t("lblStage.pieceProgress", {
          done: activeStage.subDone ?? 0,
          total: activeStage.subTotal ?? 4
        });
      }

      this.goalEl.textContent = i18n.t(activeStage.goalKey);
    }

    // Render segmented progress bar (all 7 or 3 LBL stages)
    this.segmentsEl.innerHTML = "";
    const activeIdx = isSolved ? total : (activeStage ? activeStage.index : stageInfo.currentStageIndex);
    for (let i = 0; i < total; i += 1) {
      const seg = createElement("div", {
        className: "h-1.5 flex-1 rounded-full transition-all duration-300"
      });
      if (i < activeIdx) {
        seg.classList.add("bg-emerald-500");
      } else if (i === activeIdx && !isSolved) {
        seg.classList.add("bg-accent-blue", "shadow-[0_0_8px_rgba(59,130,246,0.55)]");
      } else {
        seg.classList.add("bg-black/10", "dark:bg-white/15");
      }
      this.segmentsEl.appendChild(seg);
    }
  }
}
