import assert from "node:assert/strict";
import test from "node:test";

import {
  describeMove,
  invertMoveToken,
  isDoubleTurn,
  moveToText
} from "../../../src/core/domain/move-notation.js";

test("invertMoveToken handles CW, CCW, and 180-degree turns", () => {
  assert.equal(invertMoveToken("U"), "U'");
  assert.equal(invertMoveToken("R'"), "R");
  assert.equal(invertMoveToken("F2"), "F2");
  assert.equal(invertMoveToken(""), "");
});

test("isDoubleTurn and moveToText identify and format moves", () => {
  assert.equal(isDoubleTurn("F2"), true);
  assert.equal(isDoubleTurn("F'"), false);
  assert.equal(isDoubleTurn("R"), false);
  assert.equal(moveToText(0), "U");
  assert.equal(moveToText(1), "U2");
  assert.equal(moveToText(2), "U'");
  assert.equal(moveToText(16), "B2");
});

test("describeMove formats move token with translated face and direction", () => {
  const dict = {
    "faces.U": "Up",
    "faces.R": "Right",
    "faces.F": "Front",
    "turns.cw": "CW 90°",
    "turns.half": "180°",
    "turns.ccw": "CCW 90°"
  };
  const mockI18n = { t: (k) => dict[k] ?? k };

  assert.equal(describeMove("U", mockI18n), "U (Up CW 90°)");
  assert.equal(describeMove("R2", mockI18n), "R2 (Right 180°)");
  assert.equal(describeMove("F'", mockI18n), "F' (Front CCW 90°)");
  assert.equal(describeMove(4, mockI18n), "R2 (Right 180°)");
});
