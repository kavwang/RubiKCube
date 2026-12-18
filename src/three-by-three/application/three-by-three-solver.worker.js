import { createCubeEngine } from "../domain/three-by-three-cube-engine.js";
import { solveLblPlan } from "../domain/three-by-three-lbl-solver.js";
import { solveFastestPlan } from "../domain/three-by-three-fastest-solver.js";
import { initSolver } from "../domain/two-phase/solver.js";

const engine = createCubeEngine();
let prewarmed = false;

function ensurePrewarmed() {
  if (prewarmed) return;
  initSolver();
  prewarmed = true;
}

// Precompute Kociemba move and pruning tables asynchronously while user inspects/edits
setTimeout(() => {
  try {
    ensurePrewarmed();
    self.postMessage({ type: "init_done" });
  } catch {
    // Fallback to lazy init during solve
  }
}, 0);

self.onmessage = (e) => {
  const data = e.data || {};
  if (data.type === "init") {
    try {
      ensurePrewarmed();
      self.postMessage({ type: "init_done" });
    } catch (error) {
      self.postMessage({ type: "init_error", message: error?.message || "Init error" });
    }
    return;
  }

  const payload = data.type === "solve" ? data.payload : data;
  const { scrambleState, method } = payload;

  try {
    const plan = method === "lbl"
      ? solveLblPlan(scrambleState, engine)
      : solveFastestPlan(scrambleState, engine);

    if (data.type === "solve") {
      self.postMessage({ type: "solve_done", result: plan });
    } else {
      self.postMessage(plan);
    }
  } catch (error) {
    const errPlan = { ok: false, message: error.message || "解題發生錯誤" };
    if (data.type === "solve") {
      self.postMessage({ type: "solve_done", result: errPlan });
    } else {
      self.postMessage(errPlan);
    }
  }
};
