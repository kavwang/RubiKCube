// Pure-JS Rubik's Cube face contour & grid detector (zero external CV dependencies).
// Combines:
//  1) Color-aware Sobel gradients (works for both black-framed & stickerless cubes)
//  2) Sealed & unsealed sticker-cluster + edge-lattice candidate extraction
//  3) Direct coarse-to-fine multi-scale grid search (resilient to fingers touching the cube)
//  4) Local coordinate-descent corner refinement + optional temporal tracking from prevCorners

const WORK_SIZE = 160;

function downsampleAndComputeColorEdges(imageData, workSize = WORK_SIZE) {
  const { width, height, data } = imageData;
  const total = workSize * workSize;
  const rgb = new Uint8Array(total * 3);
  const rCh = new Float32Array(total);
  const gCh = new Float32Array(total);
  const bCh = new Float32Array(total);

  const scaleX = width / workSize;
  const scaleY = height / workSize;

  for (let y = 0; y < workSize; y += 1) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * scaleY));
    const rowOff = sy * width;
    for (let x = 0; x < workSize; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * scaleX));
      const srcIdx = (rowOff + sx) * 4;
      const dstIdx = y * workSize + x;
      const r = data[srcIdx];
      const g = data[srcIdx + 1];
      const b = data[srcIdx + 2];
      rgb[dstIdx * 3] = r;
      rgb[dstIdx * 3 + 1] = g;
      rgb[dstIdx * 3 + 2] = b;
      rCh[dstIdx] = r;
      gCh[dstIdx] = g;
      bCh[dstIdx] = b;
    }
  }

  // 3x3 box blur per RGB channel to suppress camera sensor noise
  const rSm = new Float32Array(total);
  const gSm = new Float32Array(total);
  const bSm = new Float32Array(total);
  for (let y = 0; y < workSize; y += 1) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(workSize - 1, y + 1);
    for (let x = 0; x < workSize; x += 1) {
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(workSize - 1, x + 1);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let ny = y0; ny <= y1; ny += 1) {
        const nyOff = ny * workSize;
        for (let nx = x0; nx <= x1; nx += 1) {
          const k = nyOff + nx;
          sr += rCh[k];
          sg += gCh[k];
          sb += bCh[k];
          cnt += 1;
        }
      }
      const idx = y * workSize + x;
      rSm[idx] = sr / cnt;
      gSm[idx] = sg / cnt;
      bSm[idx] = sb / cnt;
    }
  }

  // Color-aware Sobel gradient magnitude (detects both black frames & stickerless color seams)
  const grad = new Float32Array(total);
  let gradSum = 0;
  let gradSqSum = 0;

  const sobelAt = (ch, y, x) => {
    const r0 = (y - 1) * workSize;
    const r1 = y * workSize;
    const r2 = (y + 1) * workSize;
    const gx =
      -ch[r0 + x - 1] + ch[r0 + x + 1] -
      2 * ch[r1 + x - 1] + 2 * ch[r1 + x + 1] -
      ch[r2 + x - 1] + ch[r2 + x + 1];
    const gy =
      -ch[r0 + x - 1] - 2 * ch[r0 + x] - ch[r0 + x + 1] +
      ch[r2 + x - 1] + 2 * ch[r2 + x] + ch[r2 + x + 1];
    return Math.hypot(gx, gy) * 0.35;
  };

  for (let y = 1; y < workSize - 1; y += 1) {
    for (let x = 1; x < workSize - 1; x += 1) {
      const mR = sobelAt(rSm, y, x);
      const mG = sobelAt(gSm, y, x);
      const mB = sobelAt(bSm, y, x);
      const mag = Math.min(255, Math.max(mR, mG, mB));
      grad[y * workSize + x] = mag;
      gradSum += mag;
      gradSqSum += mag * mag;
    }
  }

  const mean = gradSum / total;
  const std = Math.sqrt(Math.max(0, gradSqSum / total - mean * mean));
  // Adaptive threshold resilient to cluttered backgrounds & soft-focus phone cameras
  const edgeThreshold = Math.max(12, Math.min(48, mean + 0.7 * std));

  const edges = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    if (grad[i] >= edgeThreshold) edges[i] = 1;
  }

  return { rgb, grad, edges, edgeThreshold, size: workSize };
}

function dilateBinary(mask, size) {
  const out = new Uint8Array(size * size);
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      const idx = y * size + x;
      if (
        mask[idx] ||
        mask[idx - 1] ||
        mask[idx + 1] ||
        mask[idx - size] ||
        mask[idx + size]
      ) {
        out[idx] = 1;
      }
    }
  }
  return out;
}

function makeRotatedSquareQuad(cx, cy, span, angleRad) {
  const half = span * 0.5;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const corners = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half]
  ];
  return corners.map(([lx, ly]) => ({
    x: cx + lx * c - ly * s,
    y: cy + lx * s + ly * c
  }));
}

function extractExtremeQuad(points, padPx = 0) {
  let tl = points[0];
  let tr = points[0];
  let br = points[0];
  let bl = points[0];

  let minSum = Infinity;
  let maxSum = -Infinity;
  let maxDiff = -Infinity;
  let minDiff = Infinity;

  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const sum = p.x + p.y;
    const diff = p.x - p.y;
    if (sum < minSum) { minSum = sum; tl = p; }
    if (sum > maxSum) { maxSum = sum; br = p; }
    if (diff > maxDiff) { maxDiff = diff; tr = p; }
    if (diff < minDiff) { minDiff = diff; bl = p; }
  }

  const quad = [
    { x: tl.x, y: tl.y },
    { x: tr.x, y: tr.y },
    { x: br.x, y: br.y },
    { x: bl.x, y: bl.y }
  ];

  if (padPx > 0) {
    const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
    const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
    for (const q of quad) {
      const dx = q.x - cx;
      const dy = q.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      q.x += (dx / len) * padPx;
      q.y += (dy / len) * padPx;
    }
  }

  return quad;
}

function findEdgeLatticeCandidates(dilatedEdges, size) {
  const visited = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  const candidates = [];

  for (let y = 2; y < size - 2; y += 1) {
    for (let x = 2; x < size - 2; x += 1) {
      const start = y * size + x;
      if (!dilatedEdges[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let borderTouches = 0;
      const boundaryPts = [];

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % size;
        const cy = (idx / size) | 0;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx <= 2 || cx >= size - 3 || cy <= 2 || cy >= size - 3) {
          borderTouches += 1;
        }

        const isEdge =
          !dilatedEdges[idx - 1] || !dilatedEdges[idx + 1] ||
          !dilatedEdges[idx - size] || !dilatedEdges[idx + size];
        if (isEdge) {
          boundaryPts.push({ x: cx, y: cy });
        }

        const neighbors = [idx - 1, idx + 1, idx - size, idx + size];
        for (let k = 0; k < 4; k += 1) {
          const n = neighbors[k];
          const nx = n % size;
          const ny = (n / size) | 0;
          if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) continue;
          if (dilatedEdges[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / Math.max(1, bh);

      if (
        tail >= size * 0.8 &&
        bw >= size * 0.24 &&
        bh >= size * 0.24 &&
        bw <= size * 0.96 &&
        bh <= size * 0.96 &&
        aspect >= 0.66 &&
        aspect <= 1.5 &&
        borderTouches < tail * 0.14 &&
        boundaryPts.length >= 16
      ) {
        candidates.push({
          method: "edge-lattice",
          corners: extractExtremeQuad(boundaryPts, 0)
        });
      }
    }
  }

  return candidates;
}

function findStickerClusterCandidates(edgeMask, size, gridSize, methodName = "sticker-cluster") {
  const visited = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  const tiles = [];

  const minTileArea = (size * size) * (gridSize === 2 ? 0.012 : 0.006);
  const maxTileArea = (size * size) * (gridSize === 2 ? 0.24 : 0.12);

  for (let y = 2; y < size - 2; y += 1) {
    for (let x = 2; x < size - 2; x += 1) {
      const start = y * size + x;
      if (edgeMask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let sumX = 0;
      let sumY = 0;
      let touchesBorder = false;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % size;
        const cy = (idx / size) | 0;
        sumX += cx;
        sumY += cy;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx <= 2 || cx >= size - 3 || cy <= 2 || cy >= size - 3) {
          touchesBorder = true;
        }

        const neighbors = [idx - 1, idx + 1, idx - size, idx + size];
        for (let k = 0; k < 4; k += 1) {
          const n = neighbors[k];
          const nx = n % size;
          const ny = (n / size) | 0;
          if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) continue;
          if (!edgeMask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (touchesBorder || tail < minTileArea || tail > maxTileArea) continue;

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / Math.max(1, bh);
      const fill = tail / (bw * bh);

      if (aspect >= 0.55 && aspect <= 1.8 && fill >= 0.52) {
        tiles.push({
          cx: sumX / tail,
          cy: sumY / tail,
          tileSpan: Math.sqrt(tail),
          corners: [
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY }
          ]
        });
      }
    }
  }

  const minClusterTiles = gridSize === 2 ? 3 : 4;
  if (tiles.length < minClusterTiles) return [];

  let bestCluster = null;
  let bestScore = -1;

  for (let i = 0; i < tiles.length; i += 1) {
    const seed = tiles[i];
    const maxDist = seed.tileSpan * (gridSize + 0.9);
    const cluster = tiles.filter((t) => {
      const spanRatio = t.tileSpan / seed.tileSpan;
      if (spanRatio < 0.62 || spanRatio > 1.62) return false;
      return Math.hypot(t.cx - seed.cx, t.cy - seed.cy) <= maxDist;
    });

    if (cluster.length >= minClusterTiles) {
      const centerDist = Math.hypot(seed.cx - size / 2, seed.cy - size / 2) / size;
      const score = Math.min(cluster.length, gridSize * gridSize) - centerDist * 2;
      if (score > bestScore) {
        bestScore = score;
        bestCluster = cluster;
      }
    }
  }

  if (!bestCluster) return [];

  const allPts = [];
  let avgSpan = 0;
  for (const t of bestCluster) {
    avgSpan += t.tileSpan;
    allPts.push(...t.corners);
  }
  avgSpan /= bestCluster.length;

  return [{
    method: methodName,
    corners: extractExtremeQuad(allPts, avgSpan * 0.12)
  }];
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function bilinearPoint(corners, u, v) {
  const [tl, tr, br, bl] = corners;
  const w00 = (1 - u) * (1 - v);
  const w10 = u * (1 - v);
  const w11 = u * v;
  const w01 = (1 - u) * v;
  return {
    x: w00 * tl.x + w10 * tr.x + w11 * br.x + w01 * bl.x,
    y: w00 * tl.y + w10 * tr.y + w11 * br.y + w01 * bl.y
  };
}

function quadArea(corners) {
  const [p0, p1, p2, p3] = corners;
  return 0.5 * Math.abs(
    p0.x * p1.y - p1.x * p0.y +
    p1.x * p2.y - p2.x * p1.y +
    p2.x * p3.y - p3.x * p2.y +
    p3.x * p0.y - p0.x * p3.y
  );
}

function isCubeLikeStickerColor(r, g, b) {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const spread = maxC - minC;
  // Crisp/warm white sticker OR colorful sticker (even in dim indoor light)
  return minC >= 115 || (spread >= 32 && maxC >= 62);
}

function scoreQuadCandidate(quad, grad, rgb, size, gridSize) {
  const [tl, tr, br, bl] = quad;

  for (const p of quad) {
    if (p.x < -size * 0.04 || p.x > size * 1.04 || p.y < -size * 0.04 || p.y > size * 1.04) {
      return -1;
    }
  }

  const sTop = dist(tl, tr);
  const sRight = dist(tr, br);
  const sBottom = dist(br, bl);
  const sLeft = dist(bl, tl);
  const minSide = Math.min(sTop, sRight, sBottom, sLeft);
  const maxSide = Math.max(sTop, sRight, sBottom, sLeft);
  if (minSide < size * 0.24 || maxSide > size * 0.96) return -1;
  if (minSide / maxSide < 0.66) return -1;

  const d1 = dist(tl, br);
  const d2 = dist(tr, bl);
  if (Math.min(d1, d2) / Math.max(d1, d2) < 0.7) return -1;

  const areaFrac = quadArea(quad) / (size * size);
  if (areaFrac < 0.07 || areaFrac > 0.88) return -1;

  const sampleGradAt = (x, y) => {
    const ix = Math.max(0, Math.min(size - 1, Math.round(x)));
    const iy = Math.max(0, Math.min(size - 1, Math.round(y)));
    return grad[iy * size + ix];
  };

  // Unit normals perpendicular to quad's horizontal (U) and vertical (V) directions
  const ux = ((tr.x - tl.x) + (br.x - bl.x)) * 0.5;
  const uy = ((tr.y - tl.y) + (br.y - bl.y)) * 0.5;
  const uLen = Math.hypot(ux, uy) || 1;
  const hPerpX = -uy / uLen;
  const hPerpY = ux / uLen;

  const vx = ((bl.x - tl.x) + (br.x - tr.x)) * 0.5;
  const vy = ((bl.y - tl.y) + (br.y - tr.y)) * 0.5;
  const vLen = Math.hypot(vx, vy) || 1;
  const vPerpX = -vy / vLen;
  const vPerpY = vx / vLen;

  // 1D perpendicular max across ±3px catches both thin stickerless seams & thick 2x2 black dividers
  const samplePerpMax = (x, y, nx, ny) => {
    let best = 0;
    for (let o = -3; o <= 3; o += 1) {
      const g = sampleGradAt(x + nx * o, y + ny * o);
      if (g > best) best = g;
    }
    return best;
  };

  // Sample outer 4 edges
  let borderGradSum = 0;
  let borderSamples = 0;
  for (let i = 1; i < 12; i += 1) {
    const t = i / 12;
    const pTop = bilinearPoint(quad, t, 0);
    const pBot = bilinearPoint(quad, t, 1);
    const pLeft = bilinearPoint(quad, 0, t);
    const pRight = bilinearPoint(quad, 1, t);
    borderGradSum +=
      samplePerpMax(pTop.x, pTop.y, hPerpX, hPerpY) +
      samplePerpMax(pBot.x, pBot.y, hPerpX, hPerpY) +
      samplePerpMax(pLeft.x, pLeft.y, vPerpX, vPerpY) +
      samplePerpMax(pRight.x, pRight.y, vPerpX, vPerpY);
    borderSamples += 4;
  }
  const borderAvg = borderGradSum / borderSamples;

  // Sample internal horizontal & vertical grid seams separately
  let hGridSum = 0;
  let vGridSum = 0;
  let lineSamples = 0;
  for (let k = 1; k < gridSize; k += 1) {
    const f = k / gridSize;
    for (let i = 1; i < 12; i += 1) {
      const t = i / 12;
      const pH = bilinearPoint(quad, t, f);
      const pV = bilinearPoint(quad, f, t);
      hGridSum += samplePerpMax(pH.x, pH.y, hPerpX, hPerpY);
      vGridSum += samplePerpMax(pV.x, pV.y, vPerpX, vPerpY);
      lineSamples += 1;
    }
  }
  const hGridAvg = lineSamples > 0 ? hGridSum / lineSamples : 0;
  const vGridAvg = lineSamples > 0 ? vGridSum / lineSamples : 0;
  const gridAvg = (hGridAvg + vGridAvg) * 0.5;

  // Sample sticker interiors: flat low gradient, uniform solid color, cube-like sticker hues
  let interiorGradSum = 0;
  let interiorSamples = 0;
  let totalCellStd = 0;
  let maxCellStd = 0;
  let cubeColorCells = 0;
  const totalCells = gridSize * gridSize;

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      const cellPixels = [];
      for (const du of [0.36, 0.5, 0.64]) {
        for (const dv of [0.36, 0.5, 0.64]) {
          const u = (col + du) / gridSize;
          const v = (row + dv) / gridSize;
          const pt = bilinearPoint(quad, u, v);
          const ix = Math.max(0, Math.min(size - 1, Math.round(pt.x)));
          const iy = Math.max(0, Math.min(size - 1, Math.round(pt.y)));
          const pIdx = iy * size + ix;
          interiorGradSum += grad[pIdx];
          interiorSamples += 1;
          const r = rgb[pIdx * 3];
          const g = rgb[pIdx * 3 + 1];
          const b = rgb[pIdx * 3 + 2];
          sr += r;
          sg += g;
          sb += b;
          cellPixels.push([r, g, b]);
        }
      }

      const n = cellPixels.length;
      const mr = sr / n;
      const mg = sg / n;
      const mb = sb / n;

      if (isCubeLikeStickerColor(mr, mg, mb)) {
        cubeColorCells += 1;
      }

      let varSum = 0;
      for (let i = 0; i < n; i += 1) {
        const dr = cellPixels[i][0] - mr;
        const dg = cellPixels[i][1] - mg;
        const db = cellPixels[i][2] - mb;
        varSum += (dr * dr + dg * dg + db * db) / 3;
      }
      const cellStd = Math.sqrt(varSum / n);
      totalCellStd += cellStd;
      if (cellStd > maxCellStd) maxCellStd = cellStd;
    }
  }

  const interiorAvg = interiorGradSum / interiorSamples;
  const avgCellStd = totalCellStd / totalCells;

  // Must look like actual Rubik's cube stickers (not dark bezels, gray walls, or noisy textures)
  if (cubeColorCells < Math.ceil(totalCells * 0.72)) return -1;
  if (avgCellStd > 28 || maxCellStd > 48) return -1;

  // Both horizontal and vertical internal grid seams must stand out from cell interiors
  if (Math.min(hGridAvg, vGridAvg) < interiorAvg + 3.5) return -1;

  const seamAvg = 0.55 * gridAvg + 0.45 * borderAvg;
  const contrast = seamAvg - interiorAvg * 1.15;
  if (contrast < 8.5) return -1;
  if (seamAvg / Math.max(3.5, interiorAvg) < 1.5) return -1;

  const squareness = minSide / maxSide;
  const diagBalance = Math.min(d1, d2) / Math.max(d1, d2);
  const uniformityBonus = Math.max(0.55, 1 - avgCellStd / 55);
  return contrast * squareness * diagBalance * uniformityBonus;
}

/**
 * Coarse multi-scale/angle grid search directly over the center viewfinder.
 * Succeeds even when fingers hold the cube edges or stickerless borders break connected components.
 */
function searchCoarseGridCandidates(grad, rgb, size, gridSize) {
  const scales = [0.34, 0.44, 0.54, 0.65, 0.76];
  const offsets = [
    [0, 0],
    [-0.1, 0],
    [0.1, 0],
    [0, -0.1],
    [0, 0.1]
  ];
  const angles = [-0.22, 0, 0.22]; // ~ -12.5°, 0°, +12.5°

  let best = null;
  let bestScore = -1;

  for (const sc of scales) {
    const span = size * sc;
    for (const [ox, oy] of offsets) {
      const cx = size * (0.5 + ox);
      const cy = size * (0.5 + oy);
      for (const ang of angles) {
        const quad = makeRotatedSquareQuad(cx, cy, span, ang);
        const score = scoreQuadCandidate(quad, grad, rgb, size, gridSize);
        if (score > bestScore) {
          bestScore = score;
          best = { method: "grid-search", corners: quad, score };
        }
      }
    }
  }

  return best;
}

/**
 * Fast local coordinate-descent refinement of quad (cx, cy, span, angle) to lock tightly onto seams.
 */
function refineQuadCandidate(initialQuad, initialScore, grad, rgb, size, gridSize) {
  const [tl, tr, br, bl] = initialQuad;
  let cx = (tl.x + tr.x + br.x + bl.x) * 0.25;
  let cy = (tl.y + tr.y + br.y + bl.y) * 0.25;
  let span = (dist(tl, tr) + dist(tr, br) + dist(br, bl) + dist(bl, tl)) * 0.25;
  let angle = Math.atan2(tr.y - tl.y, tr.x - tl.x);

  let bestQuad = initialQuad;
  let bestScore = initialScore;

  // First test the parameterized square itself (only replace if better than initial perspective quad)
  const baseQuad = makeRotatedSquareQuad(cx, cy, span, angle);
  const baseScore = scoreQuadCandidate(baseQuad, grad, rgb, size, gridSize);
  if (baseScore > bestScore) {
    bestScore = baseScore;
    bestQuad = baseQuad;
  }

  const steps = [
    { pos: size * 0.04, span: size * 0.045, ang: 0.08 },
    { pos: size * 0.015, span: size * 0.018, ang: 0.03 }
  ];

  for (const st of steps) {
    let improved = true;
    let passes = 0;
    while (improved && passes < 2) {
      improved = false;
      passes += 1;

      const trials = [
        [cx + st.pos, cy, span, angle],
        [cx - st.pos, cy, span, angle],
        [cx, cy + st.pos, span, angle],
        [cx, cy - st.pos, span, angle],
        [cx, cy, span + st.span, angle],
        [cx, cy, span - st.span, angle],
        [cx, cy, span, angle + st.ang],
        [cx, cy, span, angle - st.ang]
      ];

      for (const [tcx, tcy, tspan, tang] of trials) {
        const cand = makeRotatedSquareQuad(tcx, tcy, tspan, tang);
        const s = scoreQuadCandidate(cand, grad, rgb, size, gridSize);
        if (s > bestScore) {
          bestScore = s;
          bestQuad = cand;
          cx = tcx;
          cy = tcy;
          span = tspan;
          angle = tang;
          improved = true;
        }
      }
    }
  }

  return { corners: bestQuad, score: bestScore };
}

/**
 * Detect a 2x2 or 3x3 Rubik's cube face quadrilateral inside ImageData.
 * Accepts optional prevCornersNorm from previous frame for smooth temporal tracking.
 * Returns normalized corners in [0..1] range: [TL, TR, BR, BL].
 */
export function detectCubeContour(imageData, gridSize = 3, prevCornersNorm = null) {
  const { rgb, grad, edges, size } = downsampleAndComputeColorEdges(imageData, WORK_SIZE);
  const dilated = dilateBinary(edges, size);

  const candidates = [];

  if (prevCornersNorm && prevCornersNorm.length === 4) {
    candidates.push({
      method: "temporal-track",
      corners: prevCornersNorm.map((p) => ({ x: p.x * size, y: p.y * size }))
    });
  }

  candidates.push(
    ...findStickerClusterCandidates(edges, size, gridSize, "sticker-cluster"),
    ...findStickerClusterCandidates(dilated, size, gridSize, "sealed-cluster"),
    ...findEdgeLatticeCandidates(dilated, size)
  );

  let best = null;
  let bestScore = -1;

  for (const cand of candidates) {
    const score = scoreQuadCandidate(cand.corners, grad, rgb, size, gridSize);
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  // Fallback to direct multi-scale grid search when hands/background break connected components
  if (!best || bestScore < 18) {
    const gridBest = searchCoarseGridCandidates(grad, rgb, size, gridSize);
    if (gridBest && gridBest.score > bestScore) {
      bestScore = gridBest.score;
      best = gridBest;
    }
  }

  if (!best || bestScore <= 0) {
    return { found: false, corners: null, confidence: 0, method: null };
  }

  // Refine winning quad to align tightly with cube seams
  const refined = refineQuadCandidate(best.corners, bestScore, grad, rgb, size, gridSize);
  bestScore = refined.score;

  const normalized = refined.corners.map((p) => ({
    x: Math.max(0, Math.min(1, p.x / size)),
    y: Math.max(0, Math.min(1, p.y / size))
  }));

  return {
    found: true,
    corners: normalized,
    confidence: Math.min(1, bestScore / 34),
    method: best.method
  };
}

/**
 * Sample N x N sticker RGB colors inside a normalized quadrilateral [TL, TR, BR, BL].
 * Uses central 36% of each warped cell and trimmed luminance averaging to ignore glare/borders.
 */
export function sampleQuadGridFromImageData(imageData, cornersNorm, gridSize) {
  const { width, height, data } = imageData;
  const cornersPx = cornersNorm.map((p) => ({ x: p.x * width, y: p.y * height }));
  const samples = [];
  const steps = 6;

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      const pixels = [];
      for (let sy = 0; sy < steps; sy += 1) {
        const v = (row + 0.32 + (sy / (steps - 1)) * 0.36) / gridSize;
        for (let sx = 0; sx < steps; sx += 1) {
          const u = (col + 0.32 + (sx / (steps - 1)) * 0.36) / gridSize;
          const pt = bilinearPoint(cornersPx, u, v);
          const ix = Math.max(0, Math.min(width - 1, Math.round(pt.x)));
          const iy = Math.max(0, Math.min(height - 1, Math.round(pt.y)));
          const idx = (iy * width + ix) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          pixels.push({ r, g, b, lum: 0.299 * r + 0.587 * g + 0.114 * b });
        }
      }

      pixels.sort((a, b) => a.lum - b.lum);
      const trimStart = Math.floor(pixels.length * 0.2);
      const trimEnd = Math.max(trimStart + 1, Math.ceil(pixels.length * 0.8));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      for (let i = trimStart; i < trimEnd; i += 1) {
        sumR += pixels[i].r;
        sumG += pixels[i].g;
        sumB += pixels[i].b;
        count += 1;
      }

      samples.push([
        Math.round(sumR / count),
        Math.round(sumG / count),
        Math.round(sumB / count)
      ]);
    }
  }

  return samples;
}
