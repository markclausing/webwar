// Grid + A* pathfinding with line-of-sight smoothing.
// Cell values: 0 free, 1 terrain (cliff), 2 tree, 3 structure, 4 shallow water, 5 deep water.
// Movement types (#56): land units are stopped by water, amphibious ones (De Getijdenkust) walk through it
// (`amph`: the same grid, so buildings and trees stop both); fliers do not use the grid at all.
export const SHALLOW = 4, DEEP = 5;
import { hypot } from './dmath.js';

export class Grid {
  constructor(N) {
    this.N = N;
    this.b = new Uint8Array(N * N);
  }
  static fromMap(map) {
    const g = new Grid(map.size);
    g.b.set(map.terrain);
    // (water: 1 shallow, 2 deep)
    if (map.water) for (let k = 0; k < g.b.length; k++) if (map.water[k]) g.b[k] = map.water[k] > 1 ? DEEP : SHALLOW;
    for (const t of map.trees) if (t.wood > 0) g.b[t.cz * map.size + t.cx] = 2;
    return g;
  }
  blocked(cx, cz, amph = false) {
    const N = this.N;
    if (cx < 0 || cz < 0 || cx >= N || cz >= N) return true;
    const v = this.b[cz * N + cx];
    return v !== 0 && !(amph && v >= SHALLOW);
  }
  blockedAt(x, z, amph = false) { return this.blocked(Math.floor(x), Math.floor(z), amph); }
  // 0 dry land (or off the map), 1 shallow water, 2 deep water
  wetAt(x, z) {
    const cx = Math.floor(x), cz = Math.floor(z), N = this.N;
    if (cx < 0 || cz < 0 || cx >= N || cz >= N) return 0;
    const v = this.b[cz * N + cx];
    return v === SHALLOW ? 1 : v === DEEP ? 2 : 0;
  }
  setRect(ox, oz, w, h, v) {
    for (let j = oz; j < oz + h; j++) for (let i = ox; i < ox + w; i++) {
      if (i >= 0 && j >= 0 && i < this.N && j < this.N) this.b[j * this.N + i] = v;
    }
  }
  // walkable straight line, sampled with a small radius
  los(x0, z0, x1, z1, r = 0.3, amph = false) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = hypot(dx, dz);
    if (len < 1e-4) return !this.blockedAt(x0, z0, amph);
    const steps = Math.ceil(len / 0.35);
    const nx = -dz / len * r, nz = dx / len * r;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = x0 + dx * t, z = z0 + dz * t;
      if (this.blockedAt(x, z, amph) || this.blockedAt(x + nx, z + nz, amph) || this.blockedAt(x - nx, z - nz, amph)) return false;
    }
    return true;
  }
  nearestFree(cx, cz, maxR = 12, fromX, fromZ, amph = false) {
    if (!this.blocked(cx, cz, amph)) return [cx, cz];
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = 1e9;
      for (let j = cz - r; j <= cz + r; j++) for (let i = cx - r; i <= cx + r; i++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue;
        if (this.blocked(i, j, amph)) continue;
        let d = (i - cx) ** 2 + (j - cz) ** 2;
        if (fromX !== undefined) d += 0.15 * ((i + 0.5 - fromX) ** 2 + (j + 0.5 - fromZ) ** 2);
        if (d < bd) { bd = d; best = [i, j]; }
      }
      if (best) return best;
    }
    return null;
  }
}

const SQ2 = Math.SQRT2;
const WADE_COST = 0.8; // an amphibious unit is faster in shallow water, so a step there costs less
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

export class PathFinder {
  // amph: for amphibious units (water is free, and shallow water is a little cheaper: they are faster there)
  constructor(grid, amph = false) {
    this.grid = grid;
    this.amph = amph;
    const n = grid.N * grid.N;
    this.g = new Float32Array(n);
    this.par = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.gen = 0;
    this.heap = new Int32Array(n * 8);
    this.hf = new Float32Array(n * 8);
    this.hn = 0;
  }
  push(k, f) {
    let i = this.hn++;
    const H = this.heap, F = this.hf;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (F[p] <= f) break;
      H[i] = H[p]; F[i] = F[p]; i = p;
    }
    H[i] = k; F[i] = f;
  }
  pop() {
    const H = this.heap, F = this.hf;
    const top = H[0];
    const lk = H[--this.hn], lf = F[this.hn];
    let i = 0;
    const n = this.hn;
    while (true) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && F[c + 1] < F[c]) c++;
      if (F[c] >= lf) break;
      H[i] = H[c]; F[i] = F[c]; i = c;
    }
    H[i] = lk; F[i] = lf;
    return top;
  }

  // rect = {ox, oz, w, h}: path to any free cell adjacent to the rect.
  find(sx, sz, tx, tz, rect = null, maxNodes = 6000) {
    const G = this.grid, N = G.N, A = this.amph, B = G.b;
    let sc = G.nearestFree(Math.floor(sx), Math.floor(sz), 4, undefined, undefined, A);
    if (!sc) return null;
    let goalX, goalZ, gcx = -1, gcz = -1;
    let isGoal;
    if (rect) {
      const x0 = rect.ox, z0 = rect.oz, x1 = rect.ox + rect.w - 1, z1 = rect.oz + rect.h - 1;
      isGoal = (i, j) => {
        const dx = i < x0 ? x0 - i : i > x1 ? i - x1 : 0;
        const dz = j < z0 ? z0 - j : j > z1 ? j - z1 : 0;
        return Math.max(dx, dz) === 1;
      };
      goalX = rect.ox + rect.w / 2; goalZ = rect.oz + rect.h / 2;
    } else {
      const gc = G.nearestFree(Math.floor(tx), Math.floor(tz), 14, sx, sz, A);
      if (!gc) return null;
      gcx = gc[0]; gcz = gc[1];
      isGoal = (i, j) => i === gcx && j === gcz;
      goalX = gcx + 0.5; goalZ = gcz + 0.5;
    }
    const exactEnd = !rect && !G.blockedAt(tx, tz, A) && Math.floor(tx) === gcx && Math.floor(tz) === gcz;
    if (isGoal(sc[0], sc[1])) {
      if (rect) return [];
      return [{ x: exactEnd ? tx : goalX, z: exactEnd ? tz : goalZ }];
    }
    // quick straight-line test
    if (!rect && G.los(sx, sz, exactEnd ? tx : goalX, exactEnd ? tz : goalZ, 0.3, A)) {
      return [{ x: exactEnd ? tx : goalX, z: exactEnd ? tz : goalZ }];
    }

    const gen = ++this.gen;
    const g = this.g, par = this.par, stamp = this.stamp, closed = this.closed;
    this.hn = 0;
    const hfun = rect
      ? (i, j) => {
        const cx = Math.max(rect.ox - 1, Math.min(i, rect.ox + rect.w));
        const cz = Math.max(rect.oz - 1, Math.min(j, rect.oz + rect.h));
        const dx = Math.abs(i - cx), dz = Math.abs(j - cz);
        return dx + dz + (SQ2 - 2) * Math.min(dx, dz);
      }
      : (i, j) => {
        const dx = Math.abs(i - gcx), dz = Math.abs(j - gcz);
        return dx + dz + (SQ2 - 2) * Math.min(dx, dz);
      };
    const s = sc[1] * N + sc[0];
    g[s] = 0; par[s] = -1; stamp[s] = gen;
    this.push(s, hfun(sc[0], sc[1]));
    let found = -1, best = s, bestH = hfun(sc[0], sc[1]);
    let count = 0;
    while (this.hn > 0) {
      const k = this.pop();
      if (closed[k] === gen) continue;
      closed[k] = gen;
      const i = k % N, j = (k / N) | 0;
      if (isGoal(i, j)) { found = k; break; }
      const h0 = hfun(i, j);
      if (h0 < bestH) { bestH = h0; best = k; }
      if (++count > maxNodes) break;
      const gk = g[k];
      for (let d = 0; d < 8; d++) {
        const di = DIRS[d][0], dj = DIRS[d][1];
        const ni = i + di, nj = j + dj;
        if (G.blocked(ni, nj, A)) continue;
        if (di !== 0 && dj !== 0 && (G.blocked(i + di, j, A) || G.blocked(i, j + dj, A))) continue;
        const nk = nj * N + ni;
        if (closed[nk] === gen) continue;
        const ng = gk + DIRS[d][2] * (A && B[nk] === SHALLOW ? WADE_COST : 1);
        if (stamp[nk] !== gen || ng < g[nk]) {
          stamp[nk] = gen; g[nk] = ng; par[nk] = k;
          this.push(nk, ng + hfun(ni, nj) * 1.001);
        }
      }
    }
    const end = found >= 0 ? found : best;
    const cells = [];
    for (let k = end; k !== -1; k = par[k]) cells.push(k);
    cells.reverse();
    // smooth
    const pts = cells.map((k) => ({ x: (k % N) + 0.5, z: ((k / N) | 0) + 0.5 }));
    if (found >= 0 && exactEnd) pts[pts.length - 1] = { x: tx, z: tz };
    const out = [];
    let ax = sx, az = sz;
    for (let i = 1; i < pts.length; i++) {
      if (i === pts.length - 1) { out.push(pts[i]); break; }
      if (!G.los(ax, az, pts[i + 1].x, pts[i + 1].z, 0.3, A)) {
        out.push(pts[i]); ax = pts[i].x; az = pts[i].z;
      }
    }
    if (pts.length === 1) out.push(pts[0]);
    return out;
  }
}
