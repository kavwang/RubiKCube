import assert from "node:assert/strict";
import test from "node:test";

import { registerJsonModuleHook } from "../../helpers/json-module-hook.js";

registerJsonModuleHook();

const { i18n } = await import("../../../src/core/i18n/i18n.js");
const { getShortPhaseLabel } = await import("../../../src/core/presentation/components/PhaseProgressBar.js");
const {
  translateDomainError,
  translateDomainError2x2,
  translateDomainError3x3
} = await import("../../../src/core/presentation/error-translator.js");

test("i18n English fallback interpolates variables and preserves missing keys", () => {
  const prevLocale = i18n.locale;
  const origStatus = i18n.locales["zh-TW"].status;
  const origScrambleApplied = origStatus.scrambleApplied;
  try {
    i18n.locale = "zh-TW";
    delete origStatus.scrambleApplied;
    assert.equal(i18n.t("status.scrambleApplied", { n: 7 }), "Scramble applied, 7 steps.");
    assert.equal(i18n.t("status.nonexistentFallbackKey", { n: 7 }), "status.nonexistentFallbackKey");
  } finally {
    origStatus.scrambleApplied = origScrambleApplied;
    i18n.locale = prevLocale;
  }
});

test("getShortPhaseLabel resolves canonical phase.id over legacy name", () => {
  const prevLocale = i18n.locale;
  try {
    i18n.locale = "zh-TW";
    assert.equal(getShortPhaseLabel({ id: "lbl_3x3_p1", name: "IGNORED" }), "白十字");
    assert.equal(getShortPhaseLabel({ id: "optimal_2x2", name: "IGNORED" }), "最速解");
  } finally {
    i18n.locale = prevLocale;
  }
});

test("translateDomainError handles structured errorCode, twistedCorners fallback, and legacy strings", () => {
  const prevLocale = i18n.locale;
  try {
    i18n.locale = "en";
    assert.equal(translateDomainError({ errorCode: "STICKERS_EMPTY" }), i18n.t("status.stickersEmpty"));
    assert.equal(
      translateDomainError({ errorCode: "INVALID_SCRAMBLE_TOKEN", errorParams: { token: "X2" } }),
      i18n.t("status.invalidScramble", { token: "X2" })
    );
    assert.equal(
      translateDomainError2x2({ errorCode: "INVALID_COLOR_COUNT_2X2", errorParams: { face: "U", count: 5 } }),
      i18n.t("status.invalidColorCounts2x2", { face: "U", count: 5 })
    );
    assert.equal(
      translateDomainError3x3({ errorCode: "WRONG_CORNER_ORIENTATION", twistedCorners: ["URF", "UFL"] }),
      i18n.t("status.wrongOrientations", { count: 2 })
    );
    assert.equal(
      translateDomainError("不支援的步驟記號：Z2（僅支援）"),
      i18n.t("status.invalidScramble", { token: "Z2" })
    );
    assert.equal(
      translateDomainError("白色數量不是 4（目前 5）"),
      i18n.t("status.invalidColorCounts2x2", { face: "U", count: 5 })
    );
    assert.equal(translateDomainError("Custom error text"), "Custom error text");
    assert.equal(translateDomainError(""), "");
  } finally {
    i18n.locale = prevLocale;
  }
});
