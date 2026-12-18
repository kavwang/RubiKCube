import { initSolver, solve } from "./two-phase/solver.js";
import { facelets54ToCubieCube } from "./two-phase/facelet-parser.js";
import { verifyCubieCube } from "./two-phase/cubie-cube.js";

export function solveFastestPlan(scrambleState, engine) {
  try {
    const stateString = scrambleState.join("");
    const cubieCube = facelets54ToCubieCube(stateString);

    const verification = verifyCubieCube(cubieCube);
    if (!verification.valid) {
      return {
        ok: false,
        errorCode: verification.errorCode,
        errorParams: verification.errorParams,
        message: `方塊狀態不合法：${verification.error}`,
        twistedCorners: verification.twistedCorners
      };
    }

    if (cubieCube.isIdentity()) {
      return { ok: true, moves: [], phases: [{ id: "optimal_3x3", name: "雙向最速解還原步驟", startIdx: 0, endIdx: 0 }] };
    }

    initSolver();
    const solution = solve(cubieCube);
    if (solution === null) {
      return { ok: false, message: "最速解未能找到解法，請檢查方塊顏色配置是否合法。" };
    }

    const moves = solution.split(" ").filter(Boolean);
    const phases = [{ id: "optimal_3x3", name: "雙向最速解還原步驟", startIdx: 0, endIdx: moves.length }];
    return { ok: true, moves, phases };
  } catch (error) {
    return {
      ok: false,
      errorCode: error?.errorCode,
      twistedCorners: error?.twistedCorners,
      message: `最速解求解失敗：${error.message || error}`
    };
  }
}
