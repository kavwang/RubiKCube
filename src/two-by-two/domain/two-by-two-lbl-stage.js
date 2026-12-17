import { decodeCubeFromStickers } from "./two-by-two-cube-state.js";

export const LBL_2X2_STAGES = [
  {
    id: "lbl_2x2_p1",
    index: 0,
    phaseName: "第一階段：復原第一層",
    nameKey: "phases.lbl_2x2_p1",
    shortKey: "phases.short_lbl_2x2_p1",
    goalKey: "lblStage.goal_2x2_p1",
    subTotal: 4
  },
  {
    id: "lbl_2x2_p2",
    index: 1,
    phaseName: "第二階段：對齊底面方向 (OLL)",
    nameKey: "phases.lbl_2x2_p2",
    shortKey: "phases.short_lbl_2x2_p2",
    goalKey: "lblStage.goal_2x2_p2",
    subTotal: 4
  },
  {
    id: "lbl_2x2_p3",
    index: 2,
    phaseName: "第三階段：調整底層位置 (PLL)",
    nameKey: "phases.lbl_2x2_p3",
    shortKey: "phases.short_lbl_2x2_p3",
    goalKey: "lblStage.goal_2x2_p3",
    subTotal: 4
  }
];

/**
 * Detects which 2x2 LBL stage a cube state is currently at.
 * Accepts either a Map (stickerState from 3D view) or { cp, co }.
 */
export function detectLblStage2x2(stateInput) {
  let cp = null;
  let co = null;

  if (stateInput instanceof Map) {
    for (const val of stateInput.values()) {
      if (!val) {
        return { valid: false, status: "incomplete", totalStages: LBL_2X2_STAGES.length };
      }
    }
    const decoded = decodeCubeFromStickers(stateInput);
    if (!decoded.ok) {
      return { valid: false, status: "invalid", totalStages: LBL_2X2_STAGES.length };
    }
    cp = decoded.cp;
    co = decoded.co;
  } else if (stateInput && Array.isArray(stateInput.cp) && Array.isArray(stateInput.co)) {
    cp = stateInput.cp;
    co = stateInput.co;
  } else {
    return { valid: false, status: "incomplete", totalStages: LBL_2X2_STAGES.length };
  }

  let p1Done = 0;
  for (let i = 0; i < 4; i += 1) {
    if (cp[i] === i && co[i] === 0) p1Done += 1;
  }

  let p2Done = 0;
  for (let i = 4; i < 8; i += 1) {
    if (co[i] === 0) p2Done += 1;
  }

  let p3Done = 0;
  for (let i = 4; i < 8; i += 1) {
    if (cp[i] === i) p3Done += 1;
  }

  const subCounts = [p1Done, p2Done, p3Done];

  let completedCount = 0;
  const stages = [];
  let priorAllDone = true;

  for (let i = 0; i < LBL_2X2_STAGES.length; i += 1) {
    const meta = LBL_2X2_STAGES[i];
    const subDone = subCounts[i];
    const rawDone = subDone === meta.subTotal;
    const done = priorAllDone && rawDone;
    const active = priorAllDone && !rawDone;

    if (done) {
      completedCount += 1;
    } else {
      priorAllDone = false;
    }

    stages.push({
      ...meta,
      done,
      active,
      subDone: priorAllDone || active ? subDone : 0
    });
  }

  const isSolved = completedCount === LBL_2X2_STAGES.length;
  const currentStageIndex = isSolved ? LBL_2X2_STAGES.length : completedCount;
  const currentStage = isSolved ? null : stages[currentStageIndex];

  return {
    valid: true,
    status: isSolved ? "solved" : "in_progress",
    isSolved,
    totalStages: LBL_2X2_STAGES.length,
    completedCount,
    currentStageIndex,
    currentStage,
    stages
  };
}
