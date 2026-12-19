const MOVE_FACE = ["U", "R", "F", "D", "L", "B"];
const MOVE_SUFFIX = ["", "2", "'"];

export function moveToText(moveId) {
  const f = Math.floor(moveId / 3);
  const s = moveId % 3;
  return MOVE_FACE[f] + MOVE_SUFFIX[s];
}

export function invertMoveToken(token) {
  if (typeof token !== "string" || !token) return token;
  if (token.endsWith("2")) return token;
  if (token.endsWith("'")) return token[0];
  return `${token[0]}'`;
}

export function isDoubleTurn(token) {
  return typeof token === "string" && token.endsWith("2");
}

function formatTurns(face, turns) {
  if (turns === 1) return face;
  if (turns === 2) return `${face}2`;
  return `${face}'`;
}

function parseTokenTurns(token) {
  if (token.endsWith("2")) return 2;
  if (token.endsWith("'")) return 3;
  return 1;
}

/**
 * Simplifies adjacent same-face move tokens (e.g. ["D", "D"] -> ["D2"],
 * ["R'", "R"] -> [], cascading through cancellations like ["R", "D", "D'", "R'"] -> []).
 * Preserves the order of distinct faces so teaching formulas stay readable.
 */
export function simplifyMoveTokens(moves) {
  const stack = [];
  for (const token of moves) {
    if (typeof token !== "string" || !token) continue;
    const face = token[0];
    const turns = parseTokenTurns(token);
    if (stack.length > 0 && stack[stack.length - 1].face === face) {
      const sum = (stack[stack.length - 1].turns + turns) % 4;
      if (sum === 0) {
        stack.pop();
      } else {
        stack[stack.length - 1].turns = sum;
      }
    } else {
      stack.push({ face, turns });
    }
  }
  return stack.map(({ face, turns }) => formatTurns(face, turns));
}

/**
 * Simplifies adjacent same-face numeric move IDs (0..17, where
 * face = Math.floor(id / 3) and turns = (id % 3) + 1).
 */
export function simplifyMoveIds(moveIds) {
  const stack = [];
  for (const id of moveIds) {
    const face = Math.floor(id / 3);
    const turns = (id % 3) + 1;
    if (stack.length > 0 && stack[stack.length - 1].face === face) {
      const sum = (stack[stack.length - 1].turns + turns) % 4;
      if (sum === 0) {
        stack.pop();
      } else {
        stack[stack.length - 1].turns = sum;
      }
    } else {
      stack.push({ face, turns });
    }
  }
  return stack.map(({ face, turns }) => face * 3 + (turns - 1));
}

export function describeMove(move, i18n) {
  const token = typeof move === "number" ? moveToText(move) : move;
  const face = token[0];
  const suffix = token.slice(1);

  const faceName = i18n.t(`faces.${face}`);
  let turnText = i18n.t("turns.cw");
  if (suffix === "2") {
    turnText = i18n.t("turns.half");
  } else if (suffix === "'") {
    turnText = i18n.t("turns.ccw");
  }

  return `${token} (${faceName} ${turnText})`;
}
