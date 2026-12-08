// Deterministic map generation: a map template plus a seed gives the same map on every client.
// Every map is symmetric, so no start position has an advantage: point-symmetric for two players,
// a four-fold rotation for four.
import { MAP_SIZE } from './config.js';
import { makeNoise, fbm, smoothstep, lerp, distSeg, hash32 } from './util.js';
import { LANDSCAPES } from './landscapes.js';
import { hypot, atan2 } from './dmath.js';

export const WATER_Y = 0;
// water is shallow (1) where a cell's lowest corner stays above this, and deep (2) below it (#56): the Getijdenkust
// walks fast through shallow water and swims through deep water; for the others both are in the way
export const SHALLOW_Y = -0.6;
export const MARGIN = 14;
const N = MAP_SIZE;

// the symmetry transforms of a map; the first is the identity, the second gives the opposite start
const SYMS = {
  point: [(x, z) => [x, z], (x, z) => [N - x, N - z]],
  rot4: [(x, z) => [x, z], (x, z) => [N - x, N - z], (x, z) => [N - z, x], (x, z) => [z, N - x]],
};
// one copy of every point per transform, ordered by transform (so starts come out in seat order);
// a direction (a mesa's ramp) turns along
function expandPts(T, list) {
  const out = [];
  for (const f of T) for (const p of list) {
    const [x, z] = f(p.x, p.z), q = { ...p, x, z };
    if (p.ramp) { const [rx, rz] = f(p.x + p.ramp[0], p.z + p.ramp[1]); q.ramp = [rx - x, rz - z]; }
    out.push(q);
  }
  return out;
}
function expandLines(T, list) {
  const out = [];
  for (const f of T) for (const l of list) out.push({ ...l, pts: l.pts.map(([x, z]) => f(x, z)) });
  return out;
}
// polylines -> segments [ax, az, bx, bz] (each segment with its symmetric copies right after it)
function expandSegs(T, polys) {
  const out = [];
  for (const c of polys) {
    for (let i = 0; i < c.length - 1; i++) {
      for (const f of T) {
        const [ax, az] = f(c[i][0], c[i][1]), [bx, bz] = f(c[i + 1][0], c[i + 1][1]);
        out.push([ax, az, bx, bz]);
      }
    }
  }
  return out;
}
function polyDist(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distSeg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}
// a crossing (bridge or ford) as a short segment through a point, at right angles to direction (dx, dz)
function across(x, z, dx, dz, half, w, kind) {
  const l = hypot(dx, dz), px = -dz / l * half, pz = dx / l * half;
  return { pts: [[x - px, z - pz], [x + px, z + pz]], w, kind };
}

// ---------- the map pool ----------
// Each template returns the layout of one map: everything a symmetric copy can be made of is given
// for the first player and expanded here. Coordinates are in cells on a 96 x 96 map.
const LAYOUTS = {
  // the first map of the game: a lake in the middle, camps along the roads
  kroonvallei(T) {
    const both = (arr) => expandPts(T, arr);
    return {
      starts: [{ x: 16, z: 80 }, { x: 80, z: 16 }],
      mines: [{ x: 9.5, z: 73.5 }, { x: 86.5, z: 22.5 }, { x: 14.5, z: 21.5 }, { x: 81.5, z: 74.5 }],
      camps: both([
        { x: 21, z: 29, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
        { x: 31, z: 50, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
        { x: 41, z: 57, units: ['giantfrog', 'giantfrog'], props: 'frog' },
        { x: 28, z: 38, units: ['boar', 'boar'], props: 'boar' },
      ]),
      lakes: [{ x: N / 2, z: N / 2, r: 7 }],
      // the merchant stands on the diagonal, as far from one start as from the other; the wishing well too
      merchants: [{ x: 56.5, z: 56.5 }],
      wells: [{ x: 39, z: 39 }],
      nest: { x: 66, z: 66 },
      ley: expandPts(T, [{ x: 29, z: 68 }, { x: 22, z: 41 }]),
      // high ground: the outer mesas have a ramp up, so they serve as lookouts. (The inner pair stays
      // closed: a ramp there, next to the merchant's flat ground on one side only, cost player 1 a
      // fair share of the mirror matches: 39% instead of 53% over 80 games.)
      mesas: both([{ x: 36, z: 31, r: 3.2, h: 2.6 }, { x: 57, z: 79, r: 2.8, h: 2.4, ramp: [0, 1] }]),
      roads: [
        [[16, 80], [17, 52], [16, 26]],
        [[16, 80], [48, 85], [80, 77]],
        [[16, 80], [29, 58], [41, 37], [61, 22], [80, 16]],
        [[17, 52], [31, 50]],
        [[16, 26], [21, 29]],
      ],
    };
  },
  // two rivers between the kingdoms: cross at a ford on the flanks or at the bridge in the middle
  rivieren(T) {
    const river = [[-8, 18], [7, 30], [19, 48], [30, 56], [43, 66], [55, 82], [70, 97], [76, 104]];
    return {
      starts: expandPts(T, [{ x: 16, z: 80 }]),
      mines: expandPts(T, [{ x: 9.5, z: 73.5 }, { x: 36.5, z: 88.5 }, { x: 34.5, z: 42.5 }]),
      camps: expandPts(T, [
        { x: 40, z: 37, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
        { x: 44, z: 82, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
        { x: 56, z: 69, units: ['giantfrog', 'giantfrog'], props: 'frog' },
        { x: 21, z: 31, units: ['boar', 'boar'], props: 'boar' },
      ]),
      lakes: [],
      // the dragon in the very middle: on (64,64) it lay among the first player's camps and woke at every one of them
      // (the dragon killed 76 of the first player's units in the first five minutes, 2 of the second's; it won 37%)
      merchants: [{ x: 56, z: 56 }],
      wells: [{ x: 40, z: 40 }],
      nest: { x: 48, z: 48 },
      ley: expandPts(T, [{ x: 28, z: 74 }, { x: 44, z: 58 }]),
      mesas: expandPts(T, [{ x: 66, z: 75, r: 2.8, h: 2.4, ramp: [-1, 0] }]),
      rivers: expandLines(T, [{ pts: river, w: 1.5 }]),
      crossings: expandLines(T, [
        across(30, 56, 1, 1, 4.6, 1.8, 'bridge'),
        across(11.5, 36.5, 0.6, 1, 4.2, 1.7, 'ford'),
        across(49, 74, 0.6, 1, 4.2, 1.7, 'ford'),
      ]),
      roads: [
        [[16, 80], [22, 66], [30, 56], [40, 50], [48, 48]],
        [[16, 80], [11, 60], [8, 46], [11.5, 36.5], [19, 29], [34.5, 42.5]],
        [[16, 80], [30, 86], [36.5, 86]],
        [[36.5, 86], [49, 74], [57, 64], [48, 48]],
        [[30, 56], [34.5, 44]],
      ],
    };
  },
  // islands joined by sandbanks; flyers are worth their weight in gold here
  eilanden(T) {
    return {
      starts: expandPts(T, [{ x: 16, z: 80 }]),
      mines: expandPts(T, [{ x: 9.5, z: 73.5 }, { x: 16.5, z: 41.5 }, { x: 56.5, z: 84.5 }]),
      camps: expandPts(T, [
        { x: 24, z: 45, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
        { x: 50, z: 83, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
        { x: 41, z: 55, units: ['giantfrog', 'giantfrog'], props: 'frog' },
      ]),
      lakes: [],
      merchants: [{ x: 48, z: 48 }],
      wells: [{ x: 43, z: 43 }],
      nest: { x: 53.5, z: 53.5 },
      ley: expandPts(T, [{ x: 24, z: 74 }, { x: 47, z: 41 }]),
      mesas: [],
      forest: 0.47,
      sea: {
        lands: expandPts(T, [{ x: 17, z: 79, r: 16 }, { x: 20, z: 44, r: 7.5 }, { x: 53, z: 81, r: 7.5 }, { x: 48, z: 48, r: 10 }]),
        bars: expandLines(T, [
          { pts: [[17, 64], [19, 51]], w: 1.7 },
          { pts: [[32, 81], [46, 81]], w: 1.7 },
          { pts: [[27, 45], [39, 47]], w: 1.7 },
          { pts: [[51, 74], [50, 57]], w: 1.7 },
          { pts: [[24, 38], [40, 22]], w: 1.7 },
        ]),
      },
      roads: [
        [[16, 80], [17, 64], [19, 51], [20, 44]],
        [[16, 80], [32, 81], [46, 81], [53, 81]],
        [[20, 44], [27, 45], [39, 47], [48, 48]],
        [[53, 81], [51, 74], [50, 57], [48, 48]],
        [[20, 44], [24, 38], [40, 22], [44, 18]],
      ],
    };
  },
  // a mountain ridge between the kingdoms, with a wide saddle in the middle and a narrow pass on each flank
  bergpas(T) {
    return {
      starts: expandPts(T, [{ x: 16, z: 80 }]),
      mines: expandPts(T, [{ x: 9.5, z: 73.5 }, { x: 13.5, z: 39.5 }, { x: 52.5, z: 87.5 }]),
      camps: expandPts(T, [
        { x: 21, z: 35, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
        { x: 58, z: 80, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
        { x: 34, z: 57, units: ['giantfrog', 'giantfrog'], props: 'frog' },
        { x: 44, z: 66, units: ['boar', 'boar'], props: 'boar' },
      ]),
      lakes: expandPts(T, [{ x: 28, z: 63, r: 3.2 }]),
      merchants: [{ x: 48, z: 48 }],
      wells: [{ x: 53, z: 53 }],
      // the dragon sleeps in a hollow at one of the flank passes (both are as far from each player)
      nest: { x: 72, z: 72 },
      ley: expandPts(T, [{ x: 26, z: 72 }, { x: 40, z: 60 }]),
      mesas: [],
      ridges: [{ pts: [[-8, -8], [104, 104]], w: 7.5, h: 3.6 }],
      passes: [{ x: 48, z: 48, r: 8 }, { x: 72, z: 72, r: 4.5 }, ...expandLines(T, [across(24, 24, 1, 1, 7, 0.9, 'pass')])],
      roads: [
        [[16, 80], [24, 66], [38, 58], [48, 48]],
        [[16, 80], [12, 60], [14, 42], [20, 30], [24, 24]],
        [[24, 24], [30, 18], [50, 12], [80, 16]],
      ],
    };
  },
  // four kingdoms in four corners, the merchant in the middle
  hoeken(T) {
    return {
      starts: expandPts(T, [{ x: 16, z: 80 }]),
      mines: expandPts(T, [{ x: 9.5, z: 73.5 }, { x: 40.5, z: 88.5 }]),
      camps: expandPts(T, [
        { x: 46, z: 80, units: ['brute', 'bandit', 'bandit'], props: 'bandit' },
        { x: 25, z: 56, units: ['wolf', 'wolf', 'wolf'], props: 'wolf' },
        { x: 54, z: 63, units: ['giantfrog', 'giantfrog'], props: 'frog' },
      ]),
      lakes: expandPts(T, [{ x: 47, z: 69, r: 3.6 }]),
      // the dragon sleeps in the middle, with a merchant on each side of it
      merchants: expandPts(T, [{ x: 48, z: 38 }]),
      nest: { x: 48, z: 48 },
      ley: expandPts(T, [{ x: 28, z: 74 }, { x: 42, z: 62 }]),
      // four wells, one on each road to the middle: none is closer to one player than its twin is to another
      wells: expandPts(T, [{ x: 35, z: 61 }]),
      mesas: [],
      roads: [
        [[16, 80], [26, 66], [38, 56], [48, 48]],
        [[16, 80], [40, 86], [64, 85], [80, 80]],
      ],
    };
  },
};

export const MAPS = {
  kroonvallei: { name: 'Kroonvallei', code: 'KROON', sym: 'point', landscape: 'zomer', desc: 'Twee rijken rond een meer, met kampen langs de wegen.' },
  rivieren: { name: 'Twee Rivieren', code: 'RIVIER', sym: 'point', landscape: 'moeras', desc: 'Twee rivieren scheiden de rijken. Steek over bij een doorwaadbare plek of over de brug in het midden.' },
  eilanden: { name: 'Eilandrijk', code: 'EILAND', sym: 'point', landscape: 'zomer', desc: 'Eilanden, verbonden door zandbanken. Vliegende eenheden zijn hier goud waard.' },
  bergpas: { name: 'Bergpas', code: 'BERG', sym: 'point', landscape: 'winter', desc: 'Een bergkam tussen de rijken: een brede pas in het midden en een smalle op elke flank.' },
  hoeken: { name: 'Vier Hoeken', code: 'HOEK', sym: 'rot4', landscape: 'zomer', desc: 'Vier rijken in vier hoeken, met de Marskramer in het midden. Voor 2 tot 4 spelers.' },
};
for (const id in MAPS) MAPS[id].players = SYMS[MAPS[id].sym].length;
export const MAP_IDS = Object.keys(MAPS);
export const DEFAULT_MAP = 'kroonvallei';
export const mapOf = (id) => (MAPS[id] ? id : DEFAULT_MAP);

// the landscape a map is played in: the map's own one unless another is chosen
export const landscapeFor = (id, landscape) => (LANDSCAPES[landscape] ? landscape : MAPS[mapOf(id)].landscape);

// shareable map codes, e.g. RIVIER-4821, or RIVIER-4821-WINTER in another landscape than the map's own
export function mapCode(id, seed, landscape) {
  const ls = landscapeFor(id, landscape);
  return `${MAPS[mapOf(id)].code}-${String(seed).padStart(4, '0')}${ls !== MAPS[mapOf(id)].landscape ? '-' + ls.toUpperCase() : ''}`;
}
export function parseMapCode(s) {
  const m = /^\s*([a-z]+)\s*[- ]?\s*(\d{1,7})\s*(?:-\s*([a-z]+))?\s*$/i.exec(s || '');
  if (!m) return null;
  const id = MAP_IDS.find((k) => MAPS[k].code === m[1].toUpperCase());
  const ls = m[3] ? m[3].toLowerCase() : null;
  if (!id || (ls && !LANDSCAPES[ls])) return null;
  return { map: id, seed: +m[2], landscape: landscapeFor(id, ls) };
}

export function generateMap(seed = 1, id = DEFAULT_MAP, landscape = null) {
  id = mapOf(id);
  const T = SYMS[MAPS[id].sym];
  const L = LAYOUTS[id](T);
  const nA = makeNoise(seed * 7 + 1), nB = makeNoise(seed * 13 + 5);
  const nC = makeNoise(seed * 31 + 9), nD = makeNoise(seed * 3 + 77), nE = makeNoise(seed * 5 + 3);
  // the average of a function over all symmetric copies of a point: symmetric noise
  const sym = T.length === 2
    ? (f, x, z) => 0.5 * (f(x, z) + f(N - x, N - z))
    : (f, x, z) => 0.25 * (f(x, z) + f(N - x, N - z) + f(N - z, x) + f(z, N - x));

  const { starts, mines, merchants, lakes, mesas } = L;
  const wells = L.wells || [];
  // ley lines: glowing veins from every node to the heart of the map (the Nexus), where a ley tower can stand
  const leyNodes = L.ley || [], nexus = { x: N / 2, z: N / 2 };
  const rivers = L.rivers || [], crossings = L.crossings || [], ridges = L.ridges || [], passes = L.passes || [];
  // Grommel de Brugtrol waits at the end of every bridge that faces the middle of the map, beside the road
  const camps = [...L.camps];
  // the dragon's nest: one per map, as far from every start
  if (L.nest) camps.push({ x: L.nest.x, z: L.nest.z, units: ['dragon'], props: 'dragon', nest: true });
  crossings.filter((c) => c.kind === 'bridge').forEach((c, bridge) => {
    const [a, b] = c.pts, da = hypot(a[0] - N / 2, a[1] - N / 2), db = hypot(b[0] - N / 2, b[1] - N / 2);
    const [far, near] = da < db ? [b, a] : [a, b], l = hypot(near[0] - far[0], near[1] - far[1]);
    const ux = (near[0] - far[0]) / l, uz = (near[1] - far[1]) / l;
    camps.push({ x: near[0] + ux * 2.2 - uz * 2.4, z: near[1] + uz * 2.2 + ux * 2.4, units: ['troll'], props: 'troll', bridge });
  });
  const sea = L.sea || null;
  const corridors = expandSegs(T, L.roads);
  // bridges and fords are roads too
  for (const c of crossings) corridors.push([c.pts[0][0], c.pts[0][1], c.pts[1][0], c.pts[1][1]]);
  const flats = [
    ...starts.map((s) => ({ x: s.x, z: s.z, r: 11, h: 0.9 })),
    ...mines.map((m) => ({ x: m.x, z: m.z, r: 4, h: 0.95 })),
    ...camps.map((c) => ({ x: c.x, z: c.z, r: 4, h: 0.85 })),
    ...merchants.map((c) => ({ x: c.x, z: c.z, r: 3.5, h: 0.85 })),
    ...wells.map((c) => ({ x: c.x, z: c.z, r: 2.5, h: 0.85 })),
    ...leyNodes.map((c) => ({ x: c.x, z: c.z, r: 2.2, h: 0.9 })),
  ];

  const n03 = (x, z) => nC(x * 0.3, z * 0.3), n035 = (x, z) => nC(x * 0.35, z * 0.35), e04 = (x, z) => nE(x * 0.4, z * 0.4);
  const baseF = (x, z) => 1.0 + (fbm(nA, x * 0.05, z * 0.05, 4) - 0.5) * 3.2 + (fbm(nB, x * 0.16, z * 0.16, 2) - 0.5) * 0.5;
  const lakeF = (x, z) => nC(x * 0.25, z * 0.25);
  function H(x, z) {
    let h = sym(baseF, x, z);
    for (const f of flats) {
      const d = hypot(x - f.x, z - f.z);
      const t = smoothstep(f.r + 6, f.r, d);
      if (t > 0) h = lerp(h, f.h, t);
    }
    h = Math.max(h, 0.35);
    for (const m of mesas) {
      const d = hypot(x - m.x, z - m.z) + (nC(x * 0.6, z * 0.6) - 0.5) * 1.2;
      let t = smoothstep(m.r + 1.1, m.r, d), rough = 1;
      if (m.ramp) {
        // a smooth ramp up the side: rising evenly over eight cells, three cells wide
        const ax = x - m.x, az = z - m.z, along = ax * m.ramp[0] + az * m.ramp[1], side = Math.abs(az * m.ramp[0] - ax * m.ramp[1]);
        if (along > m.r - 2 && side < 2.9) {
          const w = smoothstep(2.9, 2.1, side);
          t = lerp(t, Math.min(1, Math.max(0, 1 - (along - (m.r - 2)) / 8)), w);
          rough = 1 - w;
        }
      }
      if (t > 0) h += m.h * t + t * (nE(x * 0.5, z * 0.5) - 0.5) * 0.6 * rough;
    }
    // mountain ridges, cut by passes
    for (const r of ridges) {
      const d = polyDist(x, z, r.pts) + (sym(n03, x, z) - 0.5) * 3;
      let t = smoothstep(r.w, r.w * 0.45, d);
      if (t <= 0) continue;
      let open = 0;
      for (const p of passes) {
        const pd = p.pts ? polyDist(x, z, p.pts) - p.w : hypot(x - p.x, z - p.z) - p.r;
        open = Math.max(open, smoothstep(2.2, 0, pd));
      }
      t *= 1 - open;
      h += r.h * t * (0.85 + sym(e04, x, z) * 0.35);
    }
    // the sea around the islands, and sandbanks between them
    if (sea) {
      let land = 0;
      const sn = sym(n03, x, z);
      for (const l of sea.lands) land = Math.max(land, smoothstep(l.r + 2.5, l.r - 1.5, hypot(x - l.x, z - l.z) + (sn - 0.5) * 3));
      h = lerp(-1.6, h, land);
      for (const b of sea.bars) {
        const t = smoothstep(b.w + 1.4, b.w, polyDist(x, z, b.pts) + (sn - 0.5) * 0.6);
        if (t > 0) h = Math.max(h, lerp(-1.6, 0.24, t));
      }
    }
    // rivers, then the bridges and fords across them
    for (const r of rivers) {
      const d = polyDist(x, z, r.pts) + (sym(n035, x, z) - 0.5) * 1.2;
      const t = smoothstep(r.w + 2.4, r.w - 0.5, d);
      if (t > 0) h = lerp(h, -1.4, t);
    }
    for (const c of crossings) {
      const t = smoothstep(c.w + 0.9, c.w, polyDist(x, z, c.pts));
      if (t > 0) h = lerp(h, c.kind === 'bridge' ? 0.55 : 0.22, t);
    }
    const sn = sym(lakeF, x, z);
    for (const lake of lakes) {
      const dl = hypot(x - lake.x, z - lake.z) + (sn - 0.5) * 4;
      const lt = smoothstep(lake.r + 3, lake.r - 1.5, dl);
      if (lt > 0) h = lerp(h, -1.5, lt);
    }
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

  // terrain blocking: 1 = water / cliff (water: 1 shallow, 2 deep)
  const terrain = new Uint8Array(N * N);
  const water = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = heights[j * V + i], b = heights[j * V + i + 1], c = heights[(j + 1) * V + i], d = heights[(j + 1) * V + i + 1];
      const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
      const k = j * N + i;
      if (mn < WATER_Y + 0.12) { terrain[k] = 1; water[k] = mn < SHALLOW_Y ? 2 : 1; }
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
  const dirtF = (x, z) => nE(x * 0.35, z * 0.35);
  function dirtAt(x, z) {
    const n = sym(dirtF, x, z);
    let v = 1 - smoothstep(0.6, 1.9, corridorDist(x, z) + (n - 0.5) * 1.6);
    for (const s of starts) v = Math.max(v, 1 - smoothstep(6, 10.5, hypot(x - s.x, z - s.z) + (n - 0.5) * 4));
    for (const m of mines) v = Math.max(v, 1 - smoothstep(2.5, 4.5, hypot(x - m.x, z - m.z) + (n - 0.5) * 2));
    for (const c of camps) v = Math.max(v, 1 - smoothstep(2, 4, hypot(x - c.x, z - c.z) + (n - 0.5) * 2));
    return v;
  }

  // trees
  const densF = (x, z) => fbm(nD, x * 0.09, z * 0.09, 3);
  const D = (x, z) => sym(densF, x, z);
  // the same random number for a cell and all its symmetric copies
  const symCell = T.length === 2
    ? (i, j) => Math.min(j * N + i, (N - 1 - j) * N + (N - 1 - i))
    : (i, j) => Math.min(j * N + i, (N - 1 - j) * N + (N - 1 - i), i * N + (N - 1 - j), (N - 1 - i) * N + j);
  const treeCell = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (terrain[k]) continue;
      const x = i + 0.5, z = j + 0.5;
      const mk = symCell(i, j);
      const r01 = hash32(mk * 7919 + seed) / 4294967295;
      const dens = D(x, z);
      const de = Math.min(x, z, N - x, N - z);
      let tree = false;
      if (de < 2) tree = r01 < 0.96;
      else if (de < 5) tree = dens > 0.4;
      else tree = dens > (L.forest || 0.56);
      for (const s of starts) {
        const d = hypot(x - s.x, z - s.z);
        const ax = (x - s.x) / d, az = (z - s.z) / d;
        // forest towards the map corner behind each base
        const cx = s.x < N / 2 ? -1 : 1, cz = s.z < N / 2 ? -1 : 1;
        const dot = (ax * cx + az * cz) / Math.SQRT2;
        if (d > 11 && d < 17 && dot > 0.2 && dens > 0.3) tree = true;
      }
      if (!tree) continue;
      let clear = false;
      for (const s of starts) if (hypot(x - s.x, z - s.z) < 10.5) clear = true;
      for (const m of mines) if (hypot(x - m.x, z - m.z) < 4.8) clear = true;
      for (const c of camps) if (hypot(x - c.x, z - c.z) < 4.8) clear = true;
      for (const c of merchants) if (hypot(x - c.x, z - c.z) < 4.5) clear = true;
      for (const c of wells) if (hypot(x - c.x, z - c.z) < 3.5) clear = true;
      for (const c of leyNodes) if (hypot(x - c.x, z - c.z) < 3) clear = true;
      for (const lake of lakes) if (hypot(x - lake.x, z - lake.z) < lake.r + 2.5) clear = true;
      // a lookout stays open: no trees on a mesa with a ramp, nor on the ramp
      for (const m of mesas) if (m.ramp) {
        const ax = x - m.x, az = z - m.z, along = ax * m.ramp[0] + az * m.ramp[1], side = Math.abs(az * m.ramp[0] - ax * m.ramp[1]);
        if (hypot(ax, az) < m.r + 1.5 || (along > 0 && along < m.r + 7 && side < 3.2)) clear = true;
      }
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
  // just outside each keep, on the side facing away from the middle
  const doorOf = (k) => { const [x, z] = T[k](starts[0].x, starts[0].z + 3); return { x, z }; };
  const targets = [
    ...T.slice(1).map((f, k) => doorOf(k + 1)),
    ...mines.map((m) => ({ x: m.x, z: m.z + 2.5 })),
    ...camps.map((c) => ({ x: c.x, z: c.z })),
    ...merchants.map((c) => ({ x: c.x - 2.5, z: c.z - 2.5 })),
    ...wells.map((c) => ({ x: c.x - 2, z: c.z - 2 })),
    ...leyNodes.map((c) => ({ x: c.x, z: c.z - 1.8 })),
    // the foot of every lookout's ramp
    ...mesas.filter((m) => m.ramp).map((m) => ({ x: m.x + m.ramp[0] * (m.r + 6.5), z: m.z + m.ramp[1] * (m.r + 6.5) })),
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
        for (const f of T) {
          const [ax, az] = f(starts[0].x, starts[0].z), [bx, bz] = f(t.x, t.z);
          carve(ax, az, bx, bz);
        }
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

  const bridges = crossings.filter((c) => c.kind === 'bridge').map((c) => {
    const [[ax, az], [bx, bz]] = c.pts;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, ax, az, bx, bz, w: c.w, len: hypot(bx - ax, bz - az), rot: atan2(bx - ax, bz - az) };
  });

  return {
    id, name: MAPS[id].name, players: starts.length, landscape: landscapeFor(id, landscape),
    seed, size: N, heights, heightAt, H, terrain, water, trees, treeIndex,
    starts, mines, camps, merchants, wells, lakes, ley: { nexus, nodes: leyNodes.map((n) => ({ x: Math.round(n.x), z: Math.round(n.z) })) }, lake: lakes[0] || null, mesas, ridges, corridors, dirtAt, bridges,
  };
}
