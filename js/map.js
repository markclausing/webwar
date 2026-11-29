// Deterministic, point-symmetric map generation (same seed -> same map on every client).
import { MAP_SIZE } from './config.js';
import { makeNoise, fbm, smoothstep, lerp, distSeg, hash32 } from './util.js';

export const WATER_Y = 0;
export const MARGIN = 14;

export function generateMap(seed = 1) {
  const N = MAP_SIZE;
  const nA = makeNoise(seed * 7 + 1), nB = makeNoise(seed * 13 + 5);
  const nC = makeNoise(seed * 31 + 9), nD = makeNoise(seed * 3 + 77), nE = makeNoise(seed * 5 + 3);
  const mir = (p) => ({ ...p, x: N - p.x, z: N - p.z });
  const both = (arr) => arr.concat(arr.map(mir));

  const starts = [{ x: 16, z: 80 }, { x: 80, z: 16 }];
  const mines = [{ x: 9.5, z: 73.5 }, { x: 86.5, z: 22.5 }, { x: 14.5, z: 21.5 }, { x: 81.5, z: 74.5 }];
  const camps = both([
    { x: 21, z: 29, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
    { x: 31, z: 50, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
    { x: 41, z: 57, units: ['giantfrog', 'giantfrog'], props: 'frog' },
    { x: 28, z: 38, units: ['boar', 'boar'], props: 'boar' },
  ]);
  const lake = { x: N / 2, z: N / 2, r: 7 };
  // the merchant stands on the diagonal, as far from one start as from the other
  const merchants = [{ x: 56.5, z: 56.5 }];
  const mesas = both([
    { x: 36, z: 31, r: 3.2, h: 2.6 },
    { x: 57, z: 79, r: 2.8, h: 2.4 },
  ]);
  const corridorsHalf = [
    [[16, 80], [17, 52], [16, 26]],
    [[16, 80], [48, 85], [80, 77]],
    [[16, 80], [29, 58], [41, 37], [61, 22], [80, 16]],
    [[17, 52], [31, 50]],
    [[16, 26], [21, 29]],
  ];
  const corridors = [];
  for (const c of corridorsHalf) {
    for (let i = 0; i < c.length - 1; i++) {
      corridors.push([c[i][0], c[i][1], c[i + 1][0], c[i + 1][1]]);
      corridors.push([N - c[i][0], N - c[i][1], N - c[i + 1][0], N - c[i + 1][1]]);
    }
  }
  const flats = [
    ...starts.map((s) => ({ x: s.x, z: s.z, r: 11, h: 0.9 })),
    ...mines.map((m) => ({ x: m.x, z: m.z, r: 4, h: 0.95 })),
    ...camps.map((c) => ({ x: c.x, z: c.z, r: 4, h: 0.85 })),
    ...merchants.map((c) => ({ x: c.x, z: c.z, r: 3.5, h: 0.85 })),
  ];

  function baseH(x, z) {
    return 1.0 + (fbm(nA, x * 0.05, z * 0.05, 4) - 0.5) * 3.2 + (fbm(nB, x * 0.16, z * 0.16, 2) - 0.5) * 0.5;
  }
  function H(x, z) {
    let h = 0.5 * (baseH(x, z) + baseH(N - x, N - z));
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      const t = smoothstep(f.r + 6, f.r, d);
      if (t > 0) h = lerp(h, f.h, t);
    }
    h = Math.max(h, 0.35);
    for (const m of mesas) {
      const d = Math.hypot(x - m.x, z - m.z) + (nC(x * 0.6, z * 0.6) - 0.5) * 1.2;
      const t = smoothstep(m.r + 1.1, m.r, d);
      if (t > 0) h += m.h * t + t * (nE(x * 0.5, z * 0.5) - 0.5) * 0.6;
    }
    const sn = 0.5 * (nC(x * 0.25, z * 0.25) + nC((N - x) * 0.25, (N - z) * 0.25));
    const dl = Math.hypot(x - lake.x, z - lake.z) + (sn - 0.5) * 4;
    const lt = smoothstep(lake.r + 3, lake.r - 1.5, dl);
    if (lt > 0) h = lerp(h, -1.5, lt);
    const e = Math.max(0, -x, x - N, -z, z - N);
    if (e > 0) h += e * 0.35 + e * (nE(x * 0.2, z * 0.2) - 0.3) * 0.5;
    return h;
  }

  // vertex heights for [0..N]
  const V = N + 1;
  const heights = new Float32Array(V * V);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) heights[j * V + i] = H(i, j);

  function heightAt(x, z) {
    if (x < 0 || z < 0 || x >= N || z >= N) return H(x, z);
    const i = Math.floor(x), j = Math.floor(z);
    const fx = x - i, fz = z - j;
    const a = heights[j * V + i], b = heights[j * V + i + 1];
    const c = heights[(j + 1) * V + i], d = heights[(j + 1) * V + i + 1];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
  }

  // terrain blocking: 1 = water / cliff
  const terrain = new Uint8Array(N * N);
  const water = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = heights[j * V + i], b = heights[j * V + i + 1], c = heights[(j + 1) * V + i], d = heights[(j + 1) * V + i + 1];
      const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
      const k = j * N + i;
      if (mn < WATER_Y + 0.12) { terrain[k] = 1; water[k] = 1; }
      else if (mx - mn > 0.8) terrain[k] = 1;
    }
  }

  // dirt (paths / base ground) amount, used for colouring and tree exclusion
  function corridorDist(x, z) {
    let best = 1e9;
    for (const c of corridors) {
      const d = distSeg(x, z, c[0], c[1], c[2], c[3]);
      if (d < best) best = d;
    }
    return best;
  }
  function dirtAt(x, z) {
    const n = 0.5 * (nE(x * 0.35, z * 0.35) + nE((N - x) * 0.35, (N - z) * 0.35));
    let v = 1 - smoothstep(0.6, 1.9, corridorDist(x, z) + (n - 0.5) * 1.6);
    for (const s of starts) v = Math.max(v, 1 - smoothstep(6, 10.5, Math.hypot(x - s.x, z - s.z) + (n - 0.5) * 4));
    for (const m of mines) v = Math.max(v, 1 - smoothstep(2.5, 4.5, Math.hypot(x - m.x, z - m.z) + (n - 0.5) * 2));
    for (const c of camps) v = Math.max(v, 1 - smoothstep(2, 4, Math.hypot(x - c.x, z - c.z) + (n - 0.5) * 2));
    return v;
  }

  // trees
  const D = (x, z) => 0.5 * (fbm(nD, x * 0.09, z * 0.09, 3) + fbm(nD, (N - x) * 0.09, (N - z) * 0.09, 3));
  const treeCell = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (terrain[k]) continue;
      const x = i + 0.5, z = j + 0.5;
      const mk = Math.min(k, (N - 1 - j) * N + (N - 1 - i));
      const r01 = hash32(mk * 7919 + seed) / 4294967295;
      const dens = D(x, z);
      const de = Math.min(x, z, N - x, N - z);
      let tree = false;
      if (de < 2) tree = r01 < 0.96;
      else if (de < 5) tree = dens > 0.4;
      else tree = dens > 0.56;
      for (const s of starts) {
        const d = Math.hypot(x - s.x, z - s.z);
        const ax = (x - s.x) / d, az = (z - s.z) / d;
        // forest towards the map corner behind each base
        const cx = s.x < N / 2 ? -1 : 1, cz = s.z < N / 2 ? -1 : 1;
        const dot = (ax * cx + az * cz) / Math.SQRT2;
        if (d > 11 && d < 17 && dot > 0.2 && dens > 0.3) tree = true;
      }
      if (!tree) continue;
      let clear = false;
      for (const s of starts) if (Math.hypot(x - s.x, z - s.z) < 10.5) clear = true;
      for (const m of mines) if (Math.hypot(x - m.x, z - m.z) < 4.8) clear = true;
      for (const c of camps) if (Math.hypot(x - c.x, z - c.z) < 4.8) clear = true;
      for (const c of merchants) if (Math.hypot(x - c.x, z - c.z) < 4.5) clear = true;
      if (Math.hypot(x - lake.x, z - lake.z) < lake.r + 2.5) clear = true;
      if (!clear && corridorDist(x, z) < 2.7 + (r01 - 0.5) * 0.8) clear = true;
      if (!clear) treeCell[k] = 1;
    }
  }

  // connectivity guarantee: carve corridors if something is unreachable from start 0
  const isFree = (i, j) => i >= 0 && j >= 0 && i < N && j < N && !terrain[j * N + i] && !treeCell[j * N + i];
  function reach() {
    const seen = new Uint8Array(N * N);
    const q = [];
    const s0 = Math.floor(starts[0].z + 3) * N + Math.floor(starts[0].x);
    seen[s0] = 1; q.push(s0);
    while (q.length) {
      const k = q.pop();
      const i = k % N, j = (k / N) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (isFree(ni, nj) && !seen[nj * N + ni]) { seen[nj * N + ni] = 1; q.push(nj * N + ni); }
      }
    }
    return seen;
  }
  const targets = [
    { x: starts[1].x, z: starts[1].z - 3 },
    ...mines.map((m) => ({ x: m.x, z: m.z + 2.5 })),
    ...camps.map((c) => ({ x: c.x, z: c.z })),
    ...merchants.map((c) => ({ x: c.x - 2.5, z: c.z - 2.5 })),
  ];
  for (let pass = 0; pass < 4; pass++) {
    const seen = reach();
    let all = true;
    for (const t of targets) {
      const k = Math.floor(t.z) * N + Math.floor(t.x);
      if (!seen[k]) {
        all = false;
        const carve = (ax, az, bx, bz) => {
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            if (distSeg(i + 0.5, j + 0.5, ax, az, bx, bz) < 1.6) treeCell[j * N + i] = 0;
          }
        };
        carve(starts[0].x, starts[0].z, t.x, t.z);
        carve(N - starts[0].x, N - starts[0].z, N - t.x, N - t.z);
      }
    }
    if (all) break;
  }

  const trees = [];
  const treeIndex = new Int32Array(N * N).fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    if (!treeCell[k]) continue;
    const h = hash32(k * 31 + seed * 17);
    const r1 = (h & 0xff) / 255, r2 = ((h >> 8) & 0xff) / 255, r3 = ((h >> 16) & 0xff) / 255, r4 = ((h >> 24) & 0xff) / 255;
    treeIndex[k] = trees.length;
    trees.push({
      i: trees.length, cx: i, cz: j,
      x: i + 0.5 + (r1 - 0.5) * 0.3, z: j + 0.5 + (r2 - 0.5) * 0.3,
      wood: 50, s: 0.85 + r3 * 0.4, r: r4 * Math.PI * 2, k: (D(i, j) * 7 + r1) % 1 < 0.62 ? 0 : 1,
    });
  }

  return {
    seed, size: N, heights, heightAt, H, terrain, water, trees, treeIndex,
    starts, mines, camps, merchants, lake, mesas, corridors, dirtAt,
  };
}
