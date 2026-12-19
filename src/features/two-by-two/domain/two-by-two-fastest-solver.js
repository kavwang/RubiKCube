import {
  applyMoveCOMulti,
  applyMoveCPMulti,
  encodeOri,
  encodePerm
} from "./two-by-two-moves.js";

// Precompute composed cp/co deltas for all 18 moves
const MOVE_TABLES = Array.from({ length: 18 }, (_, mv) => {
  const face = Math.floor(mv / 3);
  const turns = (mv % 3) + 1;
  return {
    cp: applyMoveCPMulti([0, 1, 2, 3, 4, 5, 6, 7], face, turns),
    co: applyMoveCOMulti([0, 0, 0, 0, 0, 0, 0, 0], face, turns)
  };
});

function applyPrecomputedMove(cp, co, mv) {
  const m = MOVE_TABLES[mv];
  const nextCP = new Array(8);
  const nextCO = new Array(8);
  for (let i = 0; i < 8; i += 1) {
    const j = m.cp[i];
    nextCP[i] = cp[j];
    nextCO[i] = (co[j] + m.co[i]) % 3;
  }
  return { cp: nextCP, co: nextCO };
}

function stateKey(cp, co) {
  return encodePerm(cp) * 2187 + encodeOri(co);
}

function reconstructPath(node) {
  const path = [];
  let cur = node;
  while (cur && cur.mv !== -1) {
    path.push(cur.mv);
    cur = cur.parent;
  }
  path.reverse();
  return path;
}

function invertPath(path) {
  const out = new Array(path.length);
  for (let i = 0; i < path.length; i += 1) {
    const m = path[path.length - 1 - i];
    out[i] = Math.floor(m / 3) * 3 + (2 - (m % 3));
  }
  return out;
}

function solveOptimal2x2(cpStart, coStart) {
  const startKey = stateKey(cpStart, coStart);
  if (startKey === 0) return [];

  const forwardVisited = new Map();
  const backwardVisited = new Map();

  const startNode = { cp: cpStart, co: coStart, mv: -1, lastFace: -1, parent: null };
  const targetNode = {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    mv: -1,
    lastFace: -1,
    parent: null
  };

  forwardVisited.set(startKey, startNode);
  backwardVisited.set(0, targetNode);

  let forwardQueue = [startNode];
  let backwardQueue = [targetNode];

  while (forwardQueue.length > 0 && backwardQueue.length > 0) {
    if (forwardQueue.length <= backwardQueue.length) {
      const nextQueue = [];
      for (const node of forwardQueue) {
        for (let mv = 0; mv < 18; mv += 1) {
          const face = Math.floor(mv / 3);
          if (face === node.lastFace) continue;

          const { cp: nextCP, co: nextCO } = applyPrecomputedMove(node.cp, node.co, mv);
          const nextKey = stateKey(nextCP, nextCO);

          const backNode = backwardVisited.get(nextKey);
          if (backNode) {
            return [...reconstructPath(node), mv, ...invertPath(reconstructPath(backNode))];
          }

          if (!forwardVisited.has(nextKey)) {
            const child = { cp: nextCP, co: nextCO, mv, lastFace: face, parent: node };
            forwardVisited.set(nextKey, child);
            nextQueue.push(child);
          }
        }
      }
      forwardQueue = nextQueue;
    } else {
      const nextQueue = [];
      for (const node of backwardQueue) {
        for (let mv = 0; mv < 18; mv += 1) {
          const face = Math.floor(mv / 3);
          if (face === node.lastFace) continue;

          const { cp: nextCP, co: nextCO } = applyPrecomputedMove(node.cp, node.co, mv);
          const nextKey = stateKey(nextCP, nextCO);

          const forwardNode = forwardVisited.get(nextKey);
          if (forwardNode) {
            return [...reconstructPath(forwardNode), ...invertPath([...reconstructPath(node), mv])];
          }

          if (!backwardVisited.has(nextKey)) {
            const child = { cp: nextCP, co: nextCO, mv, lastFace: face, parent: node };
            backwardVisited.set(nextKey, child);
            nextQueue.push(child);
          }
        }
      }
      backwardQueue = nextQueue;
    }
  }

  return null;
}

export function solveFastest2x2(cp, co) {
  const optMoves = solveOptimal2x2(cp, co);
  if (!optMoves) {
    return { ok: false, message: "最速解求解失敗，請檢查顏色輸入。" };
  }
  return {
    ok: true,
    moves: optMoves,
    phases: [
      { id: "optimal_2x2", name: "雙向尋優最速解", startIdx: 0, endIdx: optMoves.length }
    ]
  };
}
