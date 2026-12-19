import assert from "node:assert/strict";
import test from "node:test";

import { bindPlaybackShortcuts } from "../../../src/core/presentation/dom-helpers.js";

function createMockDoc() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
    dispatchKey(event) {
      const fn = listeners.get("keydown");
      if (fn) fn(event);
    }
  };
}

test("bindPlaybackShortcuts maps Space to onNext (not onAutoToggle) and prevents default", () => {
  const doc = createMockDoc();
  let nextCount = 0;
  let prevCount = 0;
  let autoCount = 0;
  let prevented = false;
  let inSolve = true;

  const cleanup = bindPlaybackShortcuts(doc, {
    onNext: () => { nextCount += 1; },
    onPrev: () => { prevCount += 1; },
    onAutoToggle: () => { autoCount += 1; },
    isSolveMode: () => inSolve
  });

  doc.dispatchKey({
    code: "Space",
    key: " ",
    target: { tagName: "BODY", isContentEditable: false },
    preventDefault: () => { prevented = true; }
  });
  assert.equal(nextCount, 1);
  assert.equal(autoCount, 0);
  assert.equal(prevented, true);

  doc.dispatchKey({ code: "", key: "ArrowRight", target: { tagName: "DIV" }, preventDefault: () => {} });
  doc.dispatchKey({ code: "", key: "ArrowLeft", target: { tagName: "DIV" }, preventDefault: () => {} });
  assert.equal(nextCount, 2);
  assert.equal(prevCount, 1);

  // Ignored inside INPUT
  doc.dispatchKey({ code: "Space", key: " ", target: { tagName: "INPUT" }, preventDefault: () => {} });
  assert.equal(nextCount, 2);

  // Ignored outside solve mode
  inSolve = false;
  doc.dispatchKey({ code: "Space", key: " ", target: { tagName: "BODY" }, preventDefault: () => {} });
  assert.equal(nextCount, 2);

  cleanup();
});
