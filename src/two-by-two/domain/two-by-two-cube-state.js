import {
  CORNERS,
  FACE_ORDER,
  FACE_STYLE,
  PIECE_COLORS,
  POS_FACES
} from "../config/two-by-two-constants.js";

export function rotateCornerColors(colors, ori) {
  if (ori === 0) return [colors[0], colors[1], colors[2]];
  if (ori === 1) return [colors[2], colors[0], colors[1]];
  return [colors[1], colors[2], colors[0]];
}

function eq3(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function makeSolvedStickerState() {
  const state = new Map();
  for (const corner of CORNERS) {
    for (const face of POS_FACES[corner]) {
      state.set(`${corner}_${face}`, face);
    }
  }
  return state;
}

export function cubieToStickerState(cp, co) {
  const state = new Map();
  for (let pos = 0; pos < 8; pos += 1) {
    const corner = CORNERS[pos];
    const faces = POS_FACES[corner];
    const colors = rotateCornerColors(PIECE_COLORS[cp[pos]], co[pos]);
    for (let i = 0; i < 3; i += 1) {
      state.set(`${corner}_${faces[i]}`, colors[i]);
    }
  }
  return state;
}

export function decodeCubeFromStickers(stickerState) {
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const value of stickerState.values()) {
    if (!value) {
      return {
        ok: false,
        errorCode: "STICKERS_EMPTY",
        message: "有貼紙尚未上色，請先填滿 24 個格子。"
      };
    }
    counts[value] += 1;
  }

  for (const f of FACE_ORDER) {
    if (counts[f] !== 4) {
      return {
        ok: false,
        errorCode: "INVALID_COLOR_COUNT_2X2",
        errorParams: { face: f, count: counts[f] },
        message: `${FACE_STYLE[f].name}色數量不是 4（目前 ${counts[f]}），請修正後再試。`
      };
    }
  }

  const cp = new Array(8).fill(-1);
  const co = new Array(8).fill(0);
  const usedPieces = new Set();

  for (let pos = 0; pos < 8; pos += 1) {
    const corner = CORNERS[pos];
    const faces = POS_FACES[corner];
    const obs = faces.map((face) => stickerState.get(`${corner}_${face}`));

    let found = false;
    for (let piece = 0; piece < 8 && !found; piece += 1) {
      for (let ori = 0; ori < 3 && !found; ori += 1) {
        if (eq3(rotateCornerColors(PIECE_COLORS[piece], ori), obs)) {
          cp[pos] = piece;
          co[pos] = ori;
          found = true;
        }
      }
    }

    if (!found) {
      return {
        ok: false,
        errorCode: "INVALID_CORNER_PIECE",
        errorParams: { corner },
        twistedCorners: [corner],
        message: `角塊 ${corner} 顏色組合不合法，請確認輸入。`
      };
    }
    if (usedPieces.has(cp[pos])) {
      return {
        ok: false,
        errorCode: "DUPLICATE_PIECES",
        message: "偵測到重複角塊，顏色配置不可能出現在正常魔方。"
      };
    }
    usedPieces.add(cp[pos]);
  }

  const twistSum = co.reduce((a, b) => a + b, 0) % 3;
  if (twistSum !== 0) {
    // 找出主面顏色（U 或 D）不在頂/底面的角塊（co !== 0），這些最可能是被手動扭轉的
    const twistedCorners = [];
    for (let pos = 0; pos < 8; pos++) {
      if (co[pos] !== 0) {
        twistedCorners.push(CORNERS[pos]);
      }
    }
    const direction = twistSum === 1 ? "順時針扭轉一格" : "逆時針扭轉一格";
    const hint = twistedCorners.length > 0
      ? `請重點檢查這些角塊（主面顏色不在頂/底面）：${twistedCorners.join("、")}`
      : "請重新檢查顏色輸入。";
    return {
      ok: false,
      errorCode: "WRONG_CORNER_ORIENTATION_2X2",
      message: `角塊方向總和不合法（總和 mod 3 = ${twistSum}，相當於某個角塊被${direction}）。${hint}`,
      twistedCorners
    };
  }

  return { ok: true, cp, co };
}
