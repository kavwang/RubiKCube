import { createCubeEngine } from "./three-by-three-cube-engine.js";
import { facelets54ToCubieCube, verifyCubieCube } from "./two-phase/facelet-parser.js";

let cachedEngine = null;
function getDefaultEngine() {
  if (!cachedEngine) {
    cachedEngine = createCubeEngine();
  }
  return cachedEngine;
}

/**
 * Pure domain validator for a 3x3 sticker state Map.
 * Verifies completeness, color counts, piece validity, orientations, and permutation parity.
 */
export function validate3x3StickerState(stickerState, engine = getDefaultEngine()) {
  const decoded = engine.decodeCubeFromStickers(stickerState);
  if (!decoded.ok) {
    return {
      ok: false,
      code: "INVALID_STATE",
      errorCode: decoded.errorCode,
      errorParams: decoded.errorParams,
      message: decoded.message,
      twistedCorners: []
    };
  }

  let cubie;
  try {
    cubie = facelets54ToCubieCube(decoded.state.join(""));
  } catch (err) {
    return {
      ok: false,
      code: "INVALID_PIECE",
      errorCode: err?.errorCode,
      errorParams: err?.errorParams,
      message: err?.message || "Invalid piece",
      twistedCorners: err?.twistedCorners || []
    };
  }

  const verified = verifyCubieCube(cubie);
  if (!verified.valid) {
    return {
      ok: false,
      code: "UNSOLVABLE",
      errorCode: verified.errorCode,
      errorParams: verified.errorParams,
      message: verified.error,
      twistedCorners: verified.twistedCorners || []
    };
  }

  return { ok: true, code: "OK" };
}
