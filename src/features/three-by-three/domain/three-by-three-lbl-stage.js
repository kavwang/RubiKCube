import { FACE_INDEX, LBL_TARGETS } from "./three-by-three-constants.js";
import { facelets54ToCubieCube } from "./two-phase/facelet-parser.js";
import { verifyCubieCube } from "./two-phase/cubie-cube.js";

const idx = (face, row, col) => FACE_INDEX[face] + row * 3 + col;

const LAST_LAYER_CORNER_PAIRS = [
  [idx("F", 2, 0), idx("L", 2, 2)],
  [idx("F", 2, 2), idx("R", 2, 0)],
  [idx("R", 2, 2), idx("B", 2, 0)],
  [idx("B", 2, 2), idx("L", 2, 0)]
];

const LAST_LAYER_EDGE_SIDES = [
  idx("F", 2, 1),
  idx("R", 2, 1),
  idx("B", 2, 1),
  idx("L", 2, 1)
];

export const LBL_3X3_STAGES = [
  {
    id: "lbl_3x3_p1",
    index: 0,
    phaseName: "第一層：白色十字",
    nameKey: "phases.lbl_3x3_p1",
    shortKey: "phases.short_lbl_3x3_p1",
    goalKey: "lblStage.goal_3x3_p1",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p2",
    index: 1,
    phaseName: "第一層：白色角塊",
    nameKey: "phases.lbl_3x3_p2",
    shortKey: "phases.short_lbl_3x3_p2",
    goalKey: "lblStage.goal_3x3_p2",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p3",
    index: 2,
    phaseName: "第二層：中層稜塊",
    nameKey: "phases.lbl_3x3_p3",
    shortKey: "phases.short_lbl_3x3_p3",
    goalKey: "lblStage.goal_3x3_p3",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p4",
    index: 3,
    phaseName: "第三層：黃十字定向",
    nameKey: "phases.lbl_3x3_p4",
    shortKey: "phases.short_lbl_3x3_p4",
    goalKey: "lblStage.goal_3x3_p4",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p5",
    index: 4,
    phaseName: "第三層：黃角定向",
    nameKey: "phases.lbl_3x3_p5",
    shortKey: "phases.short_lbl_3x3_p5",
    goalKey: "lblStage.goal_3x3_p5",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p6",
    index: 5,
    phaseName: "第三層：頂角置換",
    nameKey: "phases.lbl_3x3_p6",
    shortKey: "phases.short_lbl_3x3_p6",
    goalKey: "lblStage.goal_3x3_p6",
    subTotal: 4
  },
  {
    id: "lbl_3x3_p7",
    index: 6,
    phaseName: "第三層：頂稜置換",
    nameKey: "phases.lbl_3x3_p7",
    shortKey: "phases.short_lbl_3x3_p7",
    goalKey: "lblStage.goal_3x3_p7",
    subTotal: 4
  }
];

function countSolvedGroups(state, solved, groups) {
  let count = 0;
  for (const group of groups) {
    if (group.every((i) => state[i] === solved[i])) count += 1;
  }
  return count;
}

function countSolvedIndices(state, solved, indices) {
  let count = 0;
  for (const i of indices) {
    if (state[i] === solved[i]) count += 1;
  }
  return count;
}

/**
 * Detects which 3x3 LBL stage a cube state is currently at.
 * Accepts either a Map (stickerState from 3D view) or a 54-length facelets array.
 */
export function detectLblStage3x3(stateInput, engine) {
  let facelets = null;

  if (stateInput instanceof Map) {
    for (const val of stateInput.values()) {
      if (!val) {
        return { valid: false, status: "incomplete", totalStages: LBL_3X3_STAGES.length };
      }
    }
    const decoded = engine.decodeCubeFromStickers(stateInput);
    if (!decoded.ok) {
      return { valid: false, status: "invalid", totalStages: LBL_3X3_STAGES.length };
    }
    facelets = decoded.state;
  } else if (Array.isArray(stateInput) && stateInput.length === 54) {
    facelets = stateInput;
  } else {
    return { valid: false, status: "incomplete", totalStages: LBL_3X3_STAGES.length };
  }

  try {
    const cubieCube = facelets54ToCubieCube(facelets.join(""));
    const verification = verifyCubieCube(cubieCube);
    if (!verification.valid) {
      return { valid: false, status: "invalid", totalStages: LBL_3X3_STAGES.length };
    }
  } catch {
    return { valid: false, status: "invalid", totalStages: LBL_3X3_STAGES.length };
  }

  const solved = engine.SOLVED_FACELETS;
  const subCounts = [
    countSolvedGroups(facelets, solved, LBL_TARGETS.firstLayerEdges),
    countSolvedGroups(facelets, solved, LBL_TARGETS.firstLayerCorners),
    countSolvedGroups(facelets, solved, LBL_TARGETS.secondLayerEdges),
    countSolvedIndices(facelets, solved, LBL_TARGETS.lastLayerEdgeOrientation),
    countSolvedIndices(facelets, solved, LBL_TARGETS.lastLayerCornerOrientation),
    countSolvedGroups(facelets, solved, LAST_LAYER_CORNER_PAIRS),
    countSolvedIndices(facelets, solved, LAST_LAYER_EDGE_SIDES)
  ];

  // Cumulative LBL progress: stage k is complete only if stages 0..k are all complete
  let completedCount = 0;
  const stages = [];
  let priorAllDone = true;

  for (let i = 0; i < LBL_3X3_STAGES.length; i += 1) {
    const meta = LBL_3X3_STAGES[i];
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

  const isSolved = completedCount === LBL_3X3_STAGES.length;
  const currentStageIndex = isSolved ? LBL_3X3_STAGES.length : completedCount;
  const currentStage = isSolved ? null : stages[currentStageIndex];

  return {
    valid: true,
    status: isSolved ? "solved" : "in_progress",
    isSolved,
    totalStages: LBL_3X3_STAGES.length,
    completedCount,
    currentStageIndex,
    currentStage,
    stages
  };
}
