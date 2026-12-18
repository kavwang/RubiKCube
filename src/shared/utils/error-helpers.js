import i18n from "../../i18n/i18n.js";

const COLOR_NAME_TO_FACE = { 白: "U", 紅: "R", 綠: "F", 黃: "D", 橘: "L", 藍: "B" };

const ERROR_CODE_KEYS = {
  STICKERS_EMPTY: "status.stickersEmpty",
  INVALID_COLOR_COUNT_3X3: "status.invalidColorCounts",
  INVALID_COLOR_COUNT_2X2: "status.invalidColorCounts2x2",
  INVALID_SCRAMBLE_TOKEN: "status.invalidScramble",
  WRONG_CORNER_ORIENTATION: "status.wrongOrientations",
  WRONG_CORNER_ORIENTATION_2X2: "status.wrongOrientations2x2",
  WRONG_EDGE_FLIP: "status.wrongEdgeFlips",
  PARITY_MISMATCH: "status.parityMismatch",
  DUPLICATE_PIECES: "status.duplicatePieces",
  INVALID_CORNER_PIECE: "status.invalidCornerPiece",
  INVALID_EDGE_PIECE: "status.invalidEdgePiece"
};

export function translateDomainError(errOrMsg, meta = {}) {
  const isObj = errOrMsg && typeof errOrMsg === "object";
  const mergedMeta = isObj ? { ...errOrMsg, ...meta } : meta;
  const errorCode = mergedMeta.errorCode;

  if (errorCode && ERROR_CODE_KEYS[errorCode]) {
    const vars = { ...(mergedMeta.errorParams || {}) };
    if (errorCode === "WRONG_CORNER_ORIENTATION" && vars.count === undefined) {
      vars.count = mergedMeta.twistedCorners?.length ?? 1;
    }
    return i18n.t(ERROR_CODE_KEYS[errorCode], vars);
  }

  const msg = isObj ? (errOrMsg.message || errOrMsg.error || "") : String(errOrMsg || "");
  if (!msg) return "";

  // Legacy string fallback for callers passing raw strings
  if (msg.includes("尚未上色") || msg.includes("未填滿")) {
    return i18n.t("status.stickersEmpty");
  }
  if (msg.includes("顏色數量不正確")) {
    const match = msg.match(/([UDFRBL])\s*面顏色數量不是\s*\d+\s*（目前為\s*(\d+)）/);
    if (match) {
      return i18n.t("status.invalidColorCounts", { face: match[1], count: match[2] });
    }
    return i18n.t("status.stickersEmpty");
  }
  const colorCountMatch = msg.match(/([白紅綠黃橘藍])色數量不是\s*4（目前\s*(\d+)）/);
  if (colorCountMatch) {
    const face = COLOR_NAME_TO_FACE[colorCountMatch[1]] || colorCountMatch[1];
    return i18n.t("status.invalidColorCounts2x2", { face, count: colorCountMatch[2] });
  }
  if (msg.includes("數量不正確")) {
    return i18n.t("status.stickersEmpty");
  }
  if (msg.includes("不支援的步驟記號")) {
    const match = msg.match(/不支援的步驟記號：([^\s（]+)/);
    if (match) {
      return i18n.t("status.invalidScramble", { token: match[1] });
    }
    return i18n.t("status.pleaseScramble");
  }
  if (msg.includes("角塊方向總和不合法") || msg.includes("角塊朝向") || msg.includes("方向錯誤")) {
    if (mergedMeta.size === 2 || msg.includes("扭轉過")) {
      return i18n.t("status.wrongOrientations2x2");
    }
    const count = mergedMeta.twistedCorners?.length ?? 1;
    return i18n.t("status.wrongOrientations", { count });
  }
  if (msg.includes("稜塊方向總和不合法")) {
    return i18n.t("status.wrongEdgeFlips");
  }
  if (msg.includes("置換奇偶性不一致")) {
    return i18n.t("status.parityMismatch");
  }
  if (msg.includes("重複或遺失") || msg.includes("重複角塊")) {
    return i18n.t("status.duplicatePieces");
  }
  if (msg.includes("Invalid corner") || msg.includes("顏色組合不合法")) {
    return i18n.t("status.invalidCornerPiece");
  }
  if (msg.includes("Invalid edge")) {
    return i18n.t("status.invalidEdgePiece");
  }
  return msg;
}

export function translateDomainError3x3(errOrMsg, meta = {}) {
  return translateDomainError(errOrMsg, { ...meta, size: 3 });
}

export function translateDomainError2x2(errOrMsg, meta = {}) {
  return translateDomainError(errOrMsg, { ...meta, size: 2 });
}
