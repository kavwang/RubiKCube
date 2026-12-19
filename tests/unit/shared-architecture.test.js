import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { invertMoveToken, isDoubleTurn, moveToText } from "../../src/core/domain/move-notation.js";
import { applyMoveTokens2x2, moveTokenToId, parseMoves2x2 } from "../../src/features/two-by-two/domain/two-by-two-moves.js";
import { decodeCubeFromStickers, makeSolvedStickerState } from "../../src/features/two-by-two/domain/two-by-two-cube-state.js";
import { solveLbl2x2 } from "../../src/features/two-by-two/domain/two-by-two-lbl-solver.js";
import { solveFastest2x2 } from "../../src/features/two-by-two/domain/two-by-two-fastest-solver.js";
import { createCubeEngine } from "../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { solveLblPlan } from "../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import { solveFastestPlan } from "../../src/features/three-by-three/domain/three-by-three-fastest-solver.js";
import { CubieCube, verifyCubieCube } from "../../src/features/three-by-three/domain/two-phase/cubie-cube.js";

test("move-description helpers: invertMoveToken and isDoubleTurn", () => {
  assert.equal(invertMoveToken("U"), "U'");
  assert.equal(invertMoveToken("R'"), "R");
  assert.equal(invertMoveToken("F2"), "F2");
  assert.equal(isDoubleTurn("F2"), true);
  assert.equal(isDoubleTurn("F'"), false);
  assert.equal(moveToText(moveTokenToId("B2")), "B2");
});

test("2x2 parseMoves2x2 & applyMoveTokens2x2 support valid and reject invalid tokens", () => {
  const parsed = parseMoves2x2("R U2 F'");
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.moves, ["R", "U2", "F'"]);

  const bad = parseMoves2x2("R X2");
  assert.equal(bad.ok, false);
  assert.equal(bad.errorCode, "INVALID_SCRAMBLE_TOKEN");
  assert.deepEqual(bad.errorParams, { token: "X2" });

  const applied = applyMoveTokens2x2(["R", "U2", "U2", "R'"]);
  assert.deepEqual(applied.cp, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(applied.co, [0, 0, 0, 0, 0, 0, 0, 0]);
});

test("Domain validators return structured errorCode and errorParams", () => {
  const engine = createCubeEngine();

  const badMove = engine.parseMoves("Z");
  assert.equal(badMove.ok, false);
  assert.equal(badMove.errorCode, "INVALID_SCRAMBLE_TOKEN");
  assert.deepEqual(badMove.errorParams, { token: "Z" });

  const empty2x2 = makeSolvedStickerState();
  empty2x2.set("URF_U", null);
  assert.equal(decodeCubeFromStickers(empty2x2).errorCode, "STICKERS_EMPTY");

  const badCount2x2 = makeSolvedStickerState();
  badCount2x2.set("URF_U", "R");
  const res2x2 = decodeCubeFromStickers(badCount2x2);
  assert.equal(res2x2.ok, false);
  assert.equal(res2x2.errorCode, "INVALID_COLOR_COUNT_2X2");
  assert.equal(res2x2.errorParams.face, "U");

  const twisted = new CubieCube();
  twisted.co[0] = 1;
  const vTwist = verifyCubieCube(twisted);
  assert.equal(vTwist.valid, false);
  assert.equal(vTwist.errorCode, "WRONG_CORNER_ORIENTATION");

  const flipped = new CubieCube();
  flipped.eo[0] = 1;
  assert.equal(verifyCubieCube(flipped).errorCode, "WRONG_EDGE_FLIP");

  const parity = new CubieCube();
  [parity.cp[0], parity.cp[1]] = [parity.cp[1], parity.cp[0]];
  assert.equal(verifyCubieCube(parity).errorCode, "PARITY_MISMATCH");
});

test("Solvers emit canonical phase.id metadata", () => {
  const { cp, co } = applyMoveTokens2x2(["R", "U2", "F'"]);
  const lbl2 = solveLbl2x2(cp, co);
  assert.equal(lbl2.ok, true);
  assert.deepEqual(lbl2.phases.map((p) => p.id), ["lbl_2x2_p1", "lbl_2x2_p2", "lbl_2x2_p3"]);

  const opt2 = solveFastest2x2(cp, co);
  assert.equal(opt2.ok, true);
  assert.equal(opt2.phases[0].id, "optimal_2x2");

  const engine = createCubeEngine();
  const state3 = engine.applyMovesToSolvedFacelets(["R", "U2", "F'"]);
  const lbl3 = solveLblPlan(state3, engine);
  assert.equal(lbl3.ok, true);
  assert.ok(lbl3.phases.every((p) => /^lbl_3x3_p[1-7]$/.test(p.id)));

  const fast3 = solveFastestPlan(state3, engine);
  assert.equal(fast3.ok, true);
  assert.equal(fast3.phases[0].id, "optimal_3x3");
});

test("i18n English fallback interpolates variables and getShortPhaseLabel uses phase.id", async () => {
  registerHooks({
    load(url, context, nextLoad) {
      if (url.endsWith(".json")) {
        return {
          format: "module",
          source: `export default ${readFileSync(fileURLToPath(url), "utf8")}`,
          shortCircuit: true
        };
      }
      return nextLoad(url, context);
    }
  });

  const { i18n } = await import("../../src/core/i18n/i18n.js");
  const { getShortPhaseLabel } = await import("../../src/core/presentation/components/PhaseProgressBar.js");

  const prevLocale = i18n.locale;
  const origStatus = i18n.locales["zh-TW"].status;
  const origScrambleApplied = origStatus.scrambleApplied;
  try {
    i18n.locale = "zh-TW";
    delete origStatus.scrambleApplied;
    assert.equal(i18n.t("status.scrambleApplied", { n: 7 }), "Scramble applied, 7 steps.");
    assert.equal(i18n.t("status.nonexistentFallbackKey", { n: 7 }), "status.nonexistentFallbackKey");
    assert.equal(getShortPhaseLabel({ id: "lbl_3x3_p1", name: "IGNORED" }), "白十字");
    assert.equal(getShortPhaseLabel({ id: "optimal_2x2", name: "IGNORED" }), "最速解");
  } finally {
    origStatus.scrambleApplied = origScrambleApplied;
    i18n.locale = prevLocale;
  }
});
