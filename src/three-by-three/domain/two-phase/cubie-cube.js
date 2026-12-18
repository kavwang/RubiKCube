// ============================================================
// cubie-cube.js — Rubik's Cube cubie-level representation
// ============================================================
// Defines the CubieCube class (corner/edge permutation + orientation)
// and all 18 standard moves as CubieCube instances.
//
// Corner numbering:
//   0:URF  1:UFL  2:ULB  3:UBR  4:DFR  5:DLF  6:DBL  7:DRB
//
// Edge numbering:
//   0:UR  1:UF  2:UL  3:UB  4:DR  5:DF  6:DL  7:DB
//   8:FR  9:FL  10:BL  11:BR
//
// Orientation:
//   Corner orientation (co): 0, 1, 2 — twist relative to U/D axis
//   Edge orientation   (eo): 0, 1    — flip relative to F/B axis
// ============================================================

export class CubieCube {
  /**
   * @param {number[]} [cp] corner permutation (8 elements)
   * @param {number[]} [co] corner orientation (8 elements, values 0-2)
   * @param {number[]} [ep] edge permutation   (12 elements)
   * @param {number[]} [eo] edge orientation   (12 elements, values 0-1)
   */
  constructor(cp, co, ep, eo) {
    this.cp = cp ? cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = co ? co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = ep ? ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = eo ? eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new CubieCube(this.cp, this.co, this.ep, this.eo);
  }

  /**
   * Permutation multiplication: this × other.
   * Physically: first apply `this` state, then apply `other` move.
   * @param {CubieCube} other
   * @returns {CubieCube} new cube = this × other
   */
  multiply(other) {
    const rCp = new Array(8);
    const rCo = new Array(8);
    const rEp = new Array(12);
    const rEo = new Array(12);

    for (let i = 0; i < 8; i++) {
      rCp[i] = this.cp[other.cp[i]];
      rCo[i] = (this.co[other.cp[i]] + other.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      rEp[i] = this.ep[other.ep[i]];
      rEo[i] = (this.eo[other.ep[i]] + other.eo[i]) % 2;
    }

    return new CubieCube(rCp, rCo, rEp, rEo);
  }

  /**
   * In-place multiply: this = this × other.
   * @param {CubieCube} other
   */
  multiplyInPlace(other) {
    const tmp = this.multiply(other);
    this.cp = tmp.cp;
    this.co = tmp.co;
    this.ep = tmp.ep;
    this.eo = tmp.eo;
  }

  /** Check if this cube is in the solved (identity) state. */
  isIdentity() {
    for (let i = 0; i < 8; i++) {
      if (this.cp[i] !== i || this.co[i] !== 0) return false;
    }
    for (let i = 0; i < 12; i++) {
      if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    }
    return true;
  }

  /**
   * Verify physical solvability and internal consistency of this cube.
   * @returns {{ valid: boolean, error?: string }}
   */
  verify() {
    return verifyCubieCube(this);
  }
}

// ============================================================
// The 6 basic face moves (clockwise quarter turn)
// ============================================================
// Each move is defined by its effect on the SOLVED cube:
//   cp[i] = which corner PIECE is at position i after the move
//   co[i] = orientation change of the piece now at position i
//   ep[i] = which edge PIECE is at position i after the move
//   eo[i] = orientation change of the edge now at position i
// ============================================================

/** U move — clockwise rotation of the U face (viewed from above) */
const MOVE_U = new CubieCube(
  [3, 0, 1, 2, 4, 5, 6, 7],           // cp: UBR→URF, URF→UFL, UFL→ULB, ULB→UBR
  [0, 0, 0, 0, 0, 0, 0, 0],           // co: no twist
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], // ep: UB→UR, UR→UF, UF→UL, UL→UB
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]   // eo: no flip
);

/** R move — clockwise rotation of the R face (viewed from the right) */
const MOVE_R = new CubieCube(
  [4, 1, 2, 0, 7, 5, 6, 3],           // cp: DFR→URF, URF→UBR, UBR→DRB, DRB→DFR
  [2, 0, 0, 1, 1, 0, 0, 2],           // co: twisted
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], // ep: FR→UR, UR→BR, BR→DR, DR→FR
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]   // eo: no flip
);

/** F move — clockwise rotation of the F face (viewed from the front) */
const MOVE_F = new CubieCube(
  [1, 5, 2, 3, 0, 4, 6, 7],           // cp: UFL→URF, DLF→UFL, DFR→DLF, URF→DFR
  [1, 2, 0, 0, 2, 1, 0, 0],           // co: twisted
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], // ep: FL→UF, UF→FR, FR→DF, DF→FL
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]   // eo: F flips involved edges
);

/** D move — clockwise rotation of the D face (viewed from below) */
const MOVE_D = new CubieCube(
  [0, 1, 2, 3, 5, 6, 7, 4],           // cp: DLF→DFR, DBL→DLF, DRB→DBL, DFR→DRB
  [0, 0, 0, 0, 0, 0, 0, 0],           // co: no twist
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], // ep: DF→DR, DL→DF, DB→DL, DR→DB
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]   // eo: no flip
);

/** L move — clockwise rotation of the L face (viewed from the left) */
const MOVE_L = new CubieCube(
  [0, 2, 6, 3, 4, 1, 5, 7],           // cp: ULB→UFL, DBL→ULB, DLF→DBL, UFL→DLF
  [0, 1, 2, 0, 0, 2, 1, 0],           // co: twisted
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], // ep: BL→UL, UL→FL, FL→DL, DL→BL
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]   // eo: no flip
);

/** B move — clockwise rotation of the B face (viewed from the back) */
const MOVE_B = new CubieCube(
  [0, 1, 3, 7, 4, 5, 2, 6],           // cp: UBR→ULB, DRB→UBR, DBL→DRB, ULB→DBL
  [0, 0, 1, 2, 0, 0, 2, 1],           // co: twisted
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], // ep: BR→UB, UB→BL, BL→DB, DB→BR
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]   // eo: B flips involved edges
);

// ============================================================
// Generate all 18 moves: 6 faces × 3 turns (CW, 180°, CCW)
// ============================================================
// Index scheme:  face * 3 + turn
//   face: 0=U, 1=R, 2=F, 3=D, 4=L, 5=B
//   turn: 0=CW(90°), 1=180°, 2=CCW(270°)
// ============================================================

const BASIC_MOVES = [MOVE_U, MOVE_R, MOVE_F, MOVE_D, MOVE_L, MOVE_B];

/** All 18 moves as CubieCube instances. */
export const MOVE_CUBES = new Array(18);

for (let face = 0; face < 6; face++) {
  const base = BASIC_MOVES[face];
  // CW (1× base)
  MOVE_CUBES[face * 3] = base;
  // 180° (2× base = base × base)
  MOVE_CUBES[face * 3 + 1] = base.multiply(base);
  // CCW (3× base = base × base × base)
  MOVE_CUBES[face * 3 + 2] = base.multiply(base).multiply(base);
}

/** Human-readable move names indexed same as MOVE_CUBES. */
export const MOVE_NAMES = [
  "U", "U2", "U'",
  "R", "R2", "R'",
  "F", "F2", "F'",
  "D", "D2", "D'",
  "L", "L2", "L'",
  "B", "B2", "B'",
];

/**
 * Phase 2 allowed moves (indices into the 18-move array).
 * Only U, U2, U', D, D2, D', and double turns of R, L, F, B.
 */
export const PHASE2_MOVES = [
  0, 1, 2,     // U, U2, U'
  9, 10, 11,   // D, D2, D'
  4,            // R2
  13,           // L2
  7,            // F2
  16,           // B2
];

export const PHASE2_MOVE_COUNT = PHASE2_MOVES.length; // 10

// ============================================================
// Solvability & Consistency Validation
// ============================================================

/**
 * Calculate the parity of a permutation (0 for even, 1 for odd).
 * Uses inversion count mod 2.
 * @param {number[]} perm
 * @returns {number} 0 for even permutation, 1 for odd permutation
 */
export function getPermutationParity(perm) {
  let inversions = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inversions++;
    }
  }
  return inversions % 2;
}

/**
 * Verify physical solvability and internal validity of a CubieCube.
 * Checks:
 *   1. Corner uniqueness (cp contains 0-7 without duplicate or missing)
 *   2. Corner orientation validity (co elements in {0, 1, 2})
 *   3. Corner twist sum (sum(co) % 3 === 0)
 *   4. Edge uniqueness (ep contains 0-11 without duplicate or missing)
 *   5. Edge orientation validity (eo elements in {0, 1})
 *   6. Edge flip sum (sum(eo) % 2 === 0)
 *   7. Permutation parity agreement (parity(cp) === parity(ep))
 *
 * @param {CubieCube} cubieCube
 * @returns {{ valid: boolean, error?: string, twistedCorners?: string[] }}
 */
const CORNER_NAMES = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];

export function verifyCubieCube(cubieCube) {
  if (!cubieCube || !Array.isArray(cubieCube.cp) || !Array.isArray(cubieCube.co) ||
      !Array.isArray(cubieCube.ep) || !Array.isArray(cubieCube.eo)) {
    return { valid: false, errorCode: "INVALID_CUBE_STRUCT", error: "無效的方塊資料結構" };
  }

  // 1. Corner uniqueness
  if (cubieCube.cp.length !== 8) {
    return { valid: false, errorCode: "DUPLICATE_PIECES", error: "角塊數量不正確" };
  }
  const cornerCount = new Array(8).fill(0);
  for (let i = 0; i < 8; i++) {
    const p = cubieCube.cp[i];
    if (typeof p !== "number" || p < 0 || p >= 8 || !Number.isInteger(p)) {
      return { valid: false, errorCode: "DUPLICATE_PIECES", error: "角塊編號無效或重複" };
    }
    cornerCount[p]++;
  }
  if (cornerCount.some(c => c !== 1)) {
    return { valid: false, errorCode: "DUPLICATE_PIECES", error: "角塊存在重複或遺失" };
  }

  // 2. Corner orientation validity & twist sum
  if (cubieCube.co.length !== 8) {
    return { valid: false, errorCode: "INVALID_CUBE_STRUCT", error: "角塊朝向數量不正確" };
  }
  let coSum = 0;
  for (let i = 0; i < 8; i++) {
    const o = cubieCube.co[i];
    if (typeof o !== "number" || o < 0 || o >= 3 || !Number.isInteger(o)) {
      return { valid: false, errorCode: "INVALID_CUBE_STRUCT", error: "角塊方向值無效" };
    }
    coSum += o;
  }
  if (coSum % 3 !== 0) {
    const twistedCorners = [];
    for (let i = 0; i < 8; i++) {
      if (cubieCube.co[i] !== 0) {
        twistedCorners.push(CORNER_NAMES[i]);
      }
    }
    return {
      valid: false,
      errorCode: "WRONG_CORNER_ORIENTATION",
      errorParams: { count: twistedCorners.length },
      error: "角塊方向總和不合法（單角扭轉）",
      twistedCorners
    };
  }

  // 3. Edge uniqueness
  if (cubieCube.ep.length !== 12) {
    return { valid: false, errorCode: "DUPLICATE_PIECES", error: "稜塊數量不正確" };
  }
  const edgeCount = new Array(12).fill(0);
  for (let i = 0; i < 12; i++) {
    const p = cubieCube.ep[i];
    if (typeof p !== "number" || p < 0 || p >= 12 || !Number.isInteger(p)) {
      return { valid: false, errorCode: "DUPLICATE_PIECES", error: "稜塊編號無效或重複" };
    }
    edgeCount[p]++;
  }
  if (edgeCount.some(c => c !== 1)) {
    return { valid: false, errorCode: "DUPLICATE_PIECES", error: "稜塊存在重複或遺失" };
  }

  // 4. Edge orientation validity & flip sum
  if (cubieCube.eo.length !== 12) {
    return { valid: false, errorCode: "INVALID_CUBE_STRUCT", error: "稜塊朝向數量不正確" };
  }
  let eoSum = 0;
  for (let i = 0; i < 12; i++) {
    const o = cubieCube.eo[i];
    if (typeof o !== "number" || o < 0 || o >= 2 || !Number.isInteger(o)) {
      return { valid: false, errorCode: "INVALID_CUBE_STRUCT", error: "稜塊方向值無效" };
    }
    eoSum += o;
  }
  if (eoSum % 2 !== 0) {
    return { valid: false, errorCode: "WRONG_EDGE_FLIP", error: "稜塊方向總和不合法（單稜翻面）" };
  }

  // 5. Permutation parity check
  const cpParity = getPermutationParity(cubieCube.cp);
  const epParity = getPermutationParity(cubieCube.ep);
  if (cpParity !== epParity) {
    return { valid: false, errorCode: "PARITY_MISMATCH", error: "置換奇偶性不一致（單獨兩塊對調不可解）" };
  }

  return { valid: true };
}
