// Pure-JS Rubik's Cube face contour & grid detector (zero external CV dependencies).
// Detects the outer quadrilateral [TL, TR, BR, BL] of a 2x2 or 3x3 cube face
// from RGBA ImageData, then samples warped N x N sticker centers inside the quad.

const WORK_SIZE = 180;

function downsampleGrayAndEdges(imageData, workSize = WORK_SIZE) {
  const { width, height, data } = imageData;
  const total = workSize * workSize;
  const gray = new Float32Array(total);
  const rgb = new Uint8Array(total * 3);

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
      gray[dstIdx] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  // 3x3 box blur to suppress camera sensor noise
  const smooth = new Float32Array(total);
  for (let y = 0; y < workSize; y += 1) {
    for (let x = 0; x < workSize; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= workSize) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx < 0 || nx >= workSize) continue;
          sum += gray[ny * workSize + nx];
          count += 1;
        }
      }
      smooth[y * workSize + x] = sum / count;
    }
  }

  // Sobel gradient magnitude
  const grad = new Float32Array(total);
  let gradSum = 0;
  let gradSqSum = 0;
  for (let y = 1; y < workSize - 1; y += 1) {
    for (let x = 1; x < workSize - 1; x += 1) {
      const tl = smooth[(y - 1) * workSize + (x - 1)];
      const tc = smooth[(y - 1) * workSize + x];
      const tr = smooth[(y - 1) * workSize + (x + 1)];
      const ml = smooth[y * workSize + (x - 1)];
      const mr = smooth[y * workSize + (x + 1)];
      const bl = smooth[(y + 1) * workSize + (x - 1)];
      const bc = smooth[(y + 1) * workSize + x];
      const br = smooth[(y + 1) * workSize + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.min(255, Math.hypot(gx, gy) * 0.35);
      grad[y * workSize + x] = mag;
      gradSum += mag;
      gradSqSum += mag * mag;
    }
  }

  const mean = gradSum / total;
  const std = Math.sqrt(Math.max(0, gradSqSum / total - mean * mean));
  const edgeThreshold = Math.max(14, Math.min(60, mean + 0.85 * std));

  const edges = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    if (grad[i] >= edgeThreshold) edges[i] = 1;
  }

  return { gray, rgb, grad, edges, edgeThreshold, size: workSize };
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

function findEdgeLatticeCandidates(edges, size) {
  const dilated = dilateBinary(edges, size);
  const visited = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  const candidates = [];

  for (let y = 2; y < size - 2; y += 1) {
    for (let x = 2; x < size - 2; x += 1) {
      const start = y * size + x;
      if (!dilated[start] || visited[start]) continue;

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

        // Check if on boundary of dilated component
        const isEdge =
          !dilated[idx - 1] || !dilated[idx + 1] || !dilated[idx - size] || !dilated[idx + size];
        if (isEdge) {
          boundaryPts.push({ x: cx, y: cy });
        }

        const neighbors = [idx - 1, idx + 1, idx - size, idx + size];
        for (let k = 0; k < 4; k += 1) {
          const n = neighbors[k];
          const nx = n % size;
          const ny = (n / size) | 0;
          if (nx < 1 || nx >= size - 1 || ny < 1 || ny >= size - 1) continue;
          if (dilated[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / Math.max(1, bh);

      if (
        tail >= size * 0.9 &&
        bw >= size * 0.25 &&
        bh >= size * 0.25 &&
        bw <= size * 0.96 &&
        bh <= size * 0.96 &&
        aspect >= 0.65 &&
        aspect <= 1.5 &&
        borderTouches < tail * 0.12 &&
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

function findStickerClusterCandidates(edges, size, gridSize) {
  const visited = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  const tiles = [];

  const minTileArea = (size * size) * (gridSize === 2 ? 0.015 : 0.008);
  const maxTileArea = (size * size) * (gridSize === 2 ? 0.22 : 0.11);

  for (let y = 2; y < size - 2; y += 1) {
    for (let x = 2; x < size - 2; x += 1) {
      const start = y * size + x;
      if (edges[start] || visited[start]) continue;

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
          if (!edges[n] && !visited[n]) {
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

  // Cluster tiles with mutually consistent tile scale and grid spacing
  let bestCluster = null;
  let bestScore = -1;

  for (let i = 0; i < tiles.length; i += 1) {
    const seed = tiles[i];
    const maxDist = seed.tileSpan * (gridSize + 0.85);
    const cluster = tiles.filter((t) => {
      const spanRatio = t.tileSpan / seed.tileSpan;
      if (spanRatio < 0.62 || spanRatio > 1.6) return false;
      return Math.hypot(t.cx - seed.cx, t.cy - seed.cy) <= maxDist;
    });

    if (cluster.length >= minClusterTiles) {
      // Favor clusters close to N*N tiles and near center
      const centerDist = Math.hypot(seed.cx - size / 2, seed.cy - size / 2) / size;
      const score = cluster.length - centerDist * 2;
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
    method: "sticker-cluster",
    corners: extractExtremeQuad(allPts, avgSpan * 0.1)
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

function scoreQuadCandidate(quad, grad, size, gridSize) {
  const [tl, tr, br, bl] = quad;

  // Bounds check (allow tiny clamp margin)
  for (const p of quad) {
    if (p.x < -size * 0.05 || p.x > size * 1.05 || p.y < -size * 0.05 || p.y > size * 1.05) {
      return -1;
    }
  }

  const sTop = dist(tl, tr);
  const sRight = dist(tr, br);
  const sBottom = dist(br, bl);
  const sLeft = dist(bl, tl);
  const minSide = Math.min(sTop, sRight, sBottom, sLeft);
  const maxSide = Math.max(sTop, sRight, sBottom, sLeft);
  if (minSide < size * 0.22 || maxSide > size * 0.96) return -1;
  if (minSide / maxSide < 0.65) return -1;

  const d1 = dist(tl, br);
  const d2 = dist(tr, bl);
  if (Math.min(d1, d2) / Math.max(d1, d2) < 0.7) return -1;

  const areaFrac = quadArea(quad) / (size * size);
  if (areaFrac < 0.06 || areaFrac > 0.88) return -1;

  const sampleGradAt = (x, y) => {
    const ix = Math.max(0, Math.min(size - 1, Math.round(x)));
    const iy = Math.max(0, Math.min(size - 1, Math.round(y)));
    return grad[iy * size + ix];
  };

  // Sample outer 4 edges + (gridSize - 1) internal horizontal & vertical grid lines
  let borderGradSum = 0;
  let borderSamples = 0;
  for (let i = 1; i < 16; i += 1) {
    const t = i / 16;
    const edgesPts = [
      bilinearPoint(quad, t, 0),
      bilinearPoint(quad, t, 1),
      bilinearPoint(quad, 0, t),
      bilinearPoint(quad, 1, t)
    ];
    for (const pt of edgesPts) {
      borderGradSum += sampleGradAt(pt.x, pt.y);
      borderSamples += 1;
    }
  }
  const borderAvg = borderGradSum / borderSamples;

  let gridGradSum = 0;
  let gridSamples = 0;
  for (let k = 1; k < gridSize; k += 1) {
    const f = k / gridSize;
    for (let i = 1; i < 16; i += 1) {
      const t = i / 16;
      const pH = bilinearPoint(quad, t, f);
      const pV = bilinearPoint(quad, f, t);
      gridGradSum += sampleGradAt(pH.x, pH.y) + sampleGradAt(pV.x, pV.y);
      gridSamples += 2;
    }
  }
  const gridAvg = gridSamples > 0 ? gridGradSum / gridSamples : 0;

  // Sample sticker interiors (should be flat / low gradient)
  let interiorGradSum = 0;
  let interiorSamples = 0;
  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      for (const du of [0.38, 0.5, 0.62]) {
        for (const dv of [0.38, 0.5, 0.62]) {
          const u = (col + du) / gridSize;
          const v = (row + dv) / gridSize;
          const pt = bilinearPoint(quad, u, v);
          interiorGradSum += sampleGradAt(pt.x, pt.y);
          interiorSamples += 1;
        }
      }
    }
  }
  const interiorAvg = interiorGradSum / interiorSamples;

  // Real cube faces have strong edges/seams at borders & internal grid lines and flat cell interiors
  const contrast = (0.55 * gridAvg + 0.45 * borderAvg) - interiorAvg * 1.15;
  if (contrast < 6) return -1;

  const squareness = minSide / maxSide;
  const diagBalance = Math.min(d1, d2) / Math.max(d1, d2);
  return contrast * squareness * diagBalance;
}

/**
 * Detect a 2x2 or 3x3 Rubik's cube face quadrilateral inside ImageData.
 * Returns normalized corners in [0..1] range: [TL, TR, BR, BL].
 */
export function detectCubeContour(imageData, gridSize = 3) {
  const { grad, edges, size } = downsampleGrayAndEdges(imageData, WORK_SIZE);

  const candidates = [
    ...findStickerClusterCandidates(edges, size, gridSize),
    ...findEdgeLatticeCandidates(edges, size)
  ];

  let best = null;
  let bestScore = -1;

  for (const cand of candidates) {
    const score = scoreQuadCandidate(cand.corners, grad, size, gridSize);
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  if (!best || bestScore <= 0) {
    return { found: false, corners: null, confidence: 0, method: null };
  }

  const normalized = best.corners.map((p) => ({
    x: Math.max(0, Math.min(1, p.x / size)),
    y: Math.max(0, Math.min(1, p.y / size))
  }));

  return {
    found: true,
    corners: normalized,
    confidence: Math.min(1, bestScore / 35),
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
