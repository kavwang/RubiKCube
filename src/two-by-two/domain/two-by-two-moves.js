import {
  CO_MOVE,
  CP_MOVE,
  FACT,
  MOVE_FACE,
  MOVE_SUFFIX
} from "../config/two-by-two-constants.js";

export function applyMoveCP(cp, mv) {
  const out = new Array(8);
  for (let i = 0; i < 8; i += 1) out[i] = cp[CP_MOVE[mv][i]];
  return out;
}

export function applyMoveCO(co, mv) {
  const out = new Array(8);
  for (let i = 0; i < 8; i += 1) {
    const j = CP_MOVE[mv][i];
    out[i] = (co[j] + CO_MOVE[mv][i]) % 3;
  }
  return out;
}

export function applyMoveCPMulti(cp, face, turns) {
  let out = cp;
  for (let i = 0; i < turns; i += 1) out = applyMoveCP(out, face);
  return out;
}

export function applyMoveCOMulti(co, face, turns) {
  let out = co;
  for (let i = 0; i < turns; i += 1) out = applyMoveCO(out, face);
  return out;
}

export function encodeOri(co) {
  let idx = 0;
  for (let i = 0; i < 7; i += 1) idx = idx * 3 + co[i];
  return idx;
}

export function decodeOri(idx) {
  const co = new Array(8).fill(0);
  let sum = 0;
  for (let i = 6; i >= 0; i -= 1) {
    co[i] = idx % 3;
    sum += co[i];
    idx = Math.floor(idx / 3);
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}

export function encodePerm(cp) {
  let idx = 0;
  for (let i = 0; i < 7; i += 1) {
    let smaller = 0;
    for (let j = i + 1; j < 8; j += 1) {
      if (cp[j] < cp[i]) smaller += 1;
    }
    idx += smaller * FACT[7 - i];
  }
  return idx;
}

export function decodePerm(idx) {
  const arr = new Array(8).fill(0);
  const temp = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i += 1) {
    const f = FACT[7 - i];
    const pos = Math.floor(idx / f);
    idx %= f;
    arr[i] = temp.splice(pos, 1)[0];
  }
  return arr;
}

export function moveToText(moveId) {
  const face = MOVE_FACE[Math.floor(moveId / 3)];
  const suffix = MOVE_SUFFIX[moveId % 3];
  return `${face}${suffix}`;
}

export function moveTokenToId(token) {
  if (typeof token !== "string" || token.length < 1) return -1;
  const faceIdx = MOVE_FACE.indexOf(token[0]);
  if (faceIdx < 0) return -1;
  const suffix = token.slice(1);
  if (suffix !== "" && suffix !== "2" && suffix !== "'") return -1;
  const sIdx = suffix === "2" ? 1 : suffix === "'" ? 2 : 0;
  return faceIdx * 3 + sIdx;
}

export function parseMoves2x2(text = "") {
  const trimmed = String(text).trim();
  if (!trimmed) return { ok: true, moves: [], moveIds: [] };

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const moves = [];
  const moveIds = [];
  for (const token of tokens) {
    if (!/^[URFDLB](2|'|)$/.test(token)) {
      return {
        ok: false,
        errorCode: "INVALID_SCRAMBLE_TOKEN",
        errorParams: { token },
        message: `不支援的步驟記號：${token}（僅支援 U R F D L B + 2 或 '）`
      };
    }
    moves.push(token);
    moveIds.push(moveTokenToId(token));
  }
  return { ok: true, moves, moveIds };
}

export function applyMoveTokens2x2(moves) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7];
  let co = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const mv of moves) {
    const moveId = typeof mv === "number" ? mv : moveTokenToId(mv);
    if (moveId < 0) continue;
    const face = Math.floor(moveId / 3);
    const turns = (moveId % 3) + 1;
    cp = applyMoveCPMulti(cp, face, turns);
    co = applyMoveCOMulti(co, face, turns);
  }
  return { cp, co };
}
