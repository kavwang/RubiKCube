import {
  applyMoveCOMulti,
  applyMoveCPMulti,
  encodeOri,
  encodePerm
} from "./two-by-two-moves.js";
import { simplifyMoveIds } from "../../../core/domain/move-notation.js";

// Helper to parse standard move notation (e.g. "R", "D2", "F'") into move IDs (0..17)
function parseMove(m) {
  const faceMap = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };
  const face = faceMap[m[0]];
  let suffix = 0;
  if (m.endsWith("2")) suffix = 1;
  else if (m.endsWith("'")) suffix = 2;
  return face * 3 + suffix;
}

function parseFormula(formula) {
  if (!formula) return [];
  return formula.trim().split(/\s+/).map(parseMove);
}

// Precompute composed cp/co delta for any move sequence
function composeMoves(moves) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7];
  let co = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const mv of moves) {
    const face = Math.floor(mv / 3);
    const turns = (mv % 3) + 1;
    cp = applyMoveCPMulti(cp, face, turns);
    co = applyMoveCOMulti(co, face, turns);
  }
  return { cp, co };
}

function makeTransition(name, moves) {
  const { cp, co } = composeMoves(moves);
  return { name, moves, cpDelta: cp, coDelta: co };
}

function applyTransition(cp, co, trans) {
  const nextCP = new Array(8);
  const nextCO = new Array(8);
  const mcp = trans.cpDelta;
  const mco = trans.coDelta;
  for (let i = 0; i < 8; i += 1) {
    const j = mcp[i];
    nextCP[i] = cp[j];
    nextCO[i] = (co[j] + mco[i]) % 3;
  }
  return { cp: nextCP, co: nextCO };
}

const MOVE_TRANSITIONS = Array.from({ length: 18 }, (_, mv) => makeTransition("", [mv]));

const D_TURNS = [
  makeTransition("D", [9]),
  makeTransition("D2", [10]),
  makeTransition("D'", [11])
];

// 7 D-layer OLL algorithms (mirrored from standard U-layer OLLs)
const OLL_ALGS = [
  { name: "Sune (小魚 1)", formula: "R' D' R D' R' D2 R" },
  { name: "Anti-Sune (小魚 2)", formula: "R' D2 R D R' D R" },
  { name: "H (雙魚)", formula: "R2 D2 R' D2 R2" },
  { name: "Pi (十字)", formula: "R' D2 R2 D R2 D R2 D2 R'" },
  { name: "Headlights (U 字)", formula: "R' D' R D R F' R' F" },
  { name: "Chameleon (T 字)", formula: "F' R' D' R D F" },
  { name: "Bowtie (L 字)", formula: "F' R F R' D' R' D R" }
].map(alg => makeTransition(alg.name, parseFormula(alg.formula)));

// 2 D-layer PLL algorithms (mirrored from standard U-layer PLLs)
const PLL_ALGS = [
  { name: "相鄰角塊交換 (T-perm)", formula: "R' D' R D R F' R2 D R D R' D' R F" },
  { name: "對角角塊交換 (Y-perm)", formula: "F' R' D R D R' D' R F R' D' R D R F' R' F" }
].map(alg => makeTransition(alg.name, parseFormula(alg.formula)));

function reconstructMoves(node) {
  const chunks = [];
  let cur = node;
  while (cur && cur.moves) {
    chunks.push(cur.moves);
    cur = cur.parent;
  }
  chunks.reverse();
  const out = [];
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i += 1) out.push(chunk[i]);
  }
  return out;
}

// Pack U-layer corners (0..3) into a 20-bit integer key
function phase1Key(cp, co) {
  return (
    cp[0] |
    (cp[1] << 3) |
    (cp[2] << 6) |
    (cp[3] << 9) |
    (co[0] << 12) |
    (co[1] << 14) |
    (co[2] << 16) |
    (co[3] << 18)
  );
}

const PHASE1_TARGET_KEY = 0 | (1 << 3) | (2 << 6) | (3 << 9);

// Phase 1: Solve U layer (corners 0, 1, 2, 3)
function solvePhase1(cpStart, coStart) {
  const startKey = phase1Key(cpStart, coStart);
  if (startKey === PHASE1_TARGET_KEY) return [];

  const queue = [{ cp: cpStart, co: coStart, lastFace: -1, depth: 0, moves: null, parent: null }];
  const visited = new Set([startKey]);
  let head = 0;

  while (head < queue.length) {
    const node = queue[head++];
    if (node.depth >= 10) continue;

    for (let mv = 0; mv < 18; mv += 1) {
      const face = Math.floor(mv / 3);
      if (face === node.lastFace) continue;

      const nextState = applyTransition(node.cp, node.co, MOVE_TRANSITIONS[mv]);
      const key = phase1Key(nextState.cp, nextState.co);
      if (key === PHASE1_TARGET_KEY) {
        return [...reconstructMoves(node), mv];
      }

      if (!visited.has(key)) {
        visited.add(key);
        queue.push({
          cp: nextState.cp,
          co: nextState.co,
          lastFace: face,
          depth: node.depth + 1,
          moves: [mv],
          parent: node
        });
      }
    }
  }
  return null;
}

function isDTurnTransition(trans) {
  return trans.moves.length === 1 && Math.floor(trans.moves[0] / 3) === 3;
}

// Phase 2: Orient D layer (OLL) using D-turns and 7 standard D-layer OLL algorithms
function solvePhase2(cpStart, coStart) {
  if (encodeOri(coStart) === 0) return [];

  const transitions = [...D_TURNS, ...OLL_ALGS];
  const getKey = (cp, co) => encodePerm(cp) * 2187 + encodeOri(co);

  const queue = [{ cp: cpStart, co: coStart, depth: 0, moves: null, parent: null, lastWasD: false }];
  const visited = new Set([getKey(cpStart, coStart)]);
  let head = 0;

  while (head < queue.length) {
    const node = queue[head++];
    if (node.depth >= 4) continue;

    for (const trans of transitions) {
      const isD = isDTurnTransition(trans);
      if (node.lastWasD && isD) continue;

      const nextState = applyTransition(node.cp, node.co, trans);
      if (encodeOri(nextState.co) === 0) {
        return [...reconstructMoves(node), ...trans.moves];
      }

      const nextKey = getKey(nextState.cp, nextState.co);
      if (!visited.has(nextKey)) {
        visited.add(nextKey);
        queue.push({
          cp: nextState.cp,
          co: nextState.co,
          depth: node.depth + 1,
          moves: trans.moves,
          parent: node,
          lastWasD: isD
        });
      }
    }
  }
  return null;
}

// Phase 3: Permute D layer (PLL) using D-turns and 2 standard D-layer PLL algorithms
function solvePhase3(cpStart, coStart) {
  if (encodePerm(cpStart) === 0) return [];

  const transitions = [...D_TURNS, ...PLL_ALGS];
  const queue = [{ cp: cpStart, co: coStart, depth: 0, moves: null, parent: null, lastWasD: false }];
  const visited = new Set([encodePerm(cpStart)]);
  let head = 0;

  while (head < queue.length) {
    const node = queue[head++];
    if (node.depth >= 4) continue;

    for (const trans of transitions) {
      const isD = isDTurnTransition(trans);
      if (node.lastWasD && isD) continue;

      const nextState = applyTransition(node.cp, node.co, trans);
      const nextPerm = encodePerm(nextState.cp);
      if (nextPerm === 0) {
        return [...reconstructMoves(node), ...trans.moves];
      }

      if (!visited.has(nextPerm)) {
        visited.add(nextPerm);
        queue.push({
          cp: nextState.cp,
          co: nextState.co,
          depth: node.depth + 1,
          moves: trans.moves,
          parent: node,
          lastWasD: isD
        });
      }
    }
  }
  return null;
}

export function solveLbl2x2(cp, co) {
  // Run Phase 1: Solve U layer
  const phase1Moves = solvePhase1(cp, co);
  if (!phase1Moves) {
    return { ok: false, message: "第一階段（復原第一層）求解失敗，請檢查顏色輸入。" };
  }

  const stateAfterP1 = applyTransition(cp, co, makeTransition("", phase1Moves));

  // Run Phase 2: Orient D layer
  const phase2Moves = solvePhase2(stateAfterP1.cp, stateAfterP1.co);
  if (!phase2Moves) {
    return { ok: false, message: "第二階段（頂面方向對齊）求解失敗，請檢查顏色輸入。" };
  }

  const stateAfterP2 = applyTransition(stateAfterP1.cp, stateAfterP1.co, makeTransition("", phase2Moves));

  // Run Phase 3: Permute D layer
  const phase3Moves = solvePhase3(stateAfterP2.cp, stateAfterP2.co);
  if (!phase3Moves) {
    return { ok: false, message: "第三階段（頂層角塊調整）求解失敗，請檢查顏色輸入。" };
  }

  const p1 = simplifyMoveIds(phase1Moves);
  const p2 = simplifyMoveIds(phase2Moves);
  const p3 = simplifyMoveIds(phase3Moves);

  const allMoves = [...p1, ...p2, ...p3];

  // Group moves by phases for UI tutorial steps
  const phases = [
    { id: "lbl_2x2_p1", name: "第一階段：復原第一層", startIdx: 0, endIdx: p1.length },
    {
      id: "lbl_2x2_p2",
      name: "第二階段：對齊底面方向 (OLL)",
      startIdx: p1.length,
      endIdx: p1.length + p2.length
    },
    {
      id: "lbl_2x2_p3",
      name: "第三階段：調整底層位置 (PLL)",
      startIdx: p1.length + p2.length,
      endIdx: allMoves.length
    }
  ];

  return {
    ok: true,
    moves: allMoves,
    phases
  };
}
