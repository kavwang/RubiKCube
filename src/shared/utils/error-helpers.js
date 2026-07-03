import i18n from "../../i18n/i18n.js";

export function translateDomainError3x3(msg) {
  if (!msg) return "";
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
  if (msg.includes("不支援的步驟記號")) {
    const match = msg.match(/不支援的步驟記號：([^\s（]+)/);
    if (match) {
      return i18n.t("status.invalidScramble", { token: match[1] });
    }
    return i18n.t("status.pleaseScramble");
  }
  if (msg.includes("角塊朝向") || msg.includes("方向錯誤")) {
    return i18n.t("status.wrongOrientations");
  }
  return msg;
}

export function translateDomainError2x2(msg) {
  if (!msg) return "";
  if (msg.includes("角塊朝向") || msg.includes("方向錯誤")) {
    return i18n.t("status.wrongOrientations2x2");
  }
  if (msg.includes("尚未上色") || msg.includes("未填滿")) {
    return i18n.t("status.stickersEmpty");
  }
  if (msg.includes("數量不正確")) {
    return i18n.t("status.stickersEmpty");
  }
  return msg;
}
