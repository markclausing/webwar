// Building a mission's map (#32): open places and paths, a band of forest around them, and steep hills behind the
// forest, so a valley holds the whole mission. The result is a Kaartenmaker document (js/custommap.js), so the
// map is built like any home-made map.
import { MAP_SIZE } from '../config.js';
import { emptyDoc, PAINT } from '../custommap.js';
import { hash32 } from '../util.js';

const N = MAP_SIZE, V = N + 1;

// shapes: { c: [x, z], r } a round place, { a: [x, z], b: [x, z], w } a path of half-width w
function dist(s, x, z) {
  if (s.c) return Math.hypot(x - s.c[0], z - s.c[1]) - s.r;
  const [ax, az] = s.a, [bx, bz] = s.b, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t) - s.w;
}
export const sdf = (shapes, x, z) => shapes.reduce((m, s) => Math.min(m, dist(s, x, z)), Infinity);
// a soft, slow wobble (-1..1), the same for the same seed
const wobble = (x, z, seed) => 0.5 * Math.sin(x * 0.21 + seed) * Math.cos(z * 0.17 - seed * 0.5) + 0.5 * Math.sin((x - z) * 0.09 + seed * 2.1);

// opts: { name, landscape, seed, open: [shapes], dirt: [shapes], forest: width of the forest band,
//         hills: how high the hills behind it rise, plateauTrees: share of the hilltops with a tree,
//         starts, mines, camps, wells, merchants, ley }
export function valley(opts) {
  const doc = emptyDoc(opts.name || 'Missie');
  const seed = opts.seed || 1, forest = opts.forest ?? 7, rise = opts.hills ?? 3.6, plateau = opts.plateauTrees ?? 0.12;
  doc.landscape = opts.landscape || 'zomer';
  const open = opts.open, dirt = opts.dirt || [];
  // heights: a gently rolling floor; behind the forest the ground climbs steeply into hills
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const d = sdf(open, i, j) + wobble(i, j, seed) * 1.4;
    const floor = 0.9 + wobble(i * 0.6, j * 0.6, seed + 3) * 0.18;
    doc.h[j * V + i] = d < forest ? floor : floor + Math.min(rise, (d - forest) * 0.95);
  }
  // trees: the forest band, its inner edge a little ragged; on the hills here and there one
  doc.trees.fill(0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i + 0.5, z = j + 0.5, d = sdf(open, x, z) + wobble(x, z, seed) * 1.4;
    const r = (hash32(j * N + i + seed * 7919) & 0xffff) / 0xffff;
    if ((d >= 0.6 && d < forest) || (d >= forest + 4 && r < plateau)) doc.trees[j * N + i] = 1;
    if (dirt.length && sdf(dirt, x, z) < 0) doc.paint[j * N + i] = PAINT.dirt;
  }
  // no trees where something has to stand
  const clear = (p, r) => {
    for (let j = Math.floor(p.z - r); j <= Math.ceil(p.z + r); j++) for (let i = Math.floor(p.x - r); i <= Math.ceil(p.x + r); i++) {
      if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(i + 0.5 - p.x, j + 0.5 - p.z) <= r) doc.trees[j * N + i] = 0;
    }
  };
  doc.starts = opts.starts || [];
  doc.mines = opts.mines || [];
  doc.camps = opts.camps || [];
  doc.wells = opts.wells || [];
  doc.merchants = opts.merchants || [];
  doc.ley = opts.ley || [];
  for (const p of doc.starts) clear(p, 6);
  for (const p of doc.mines) clear(p, 3);
  for (const p of [...doc.camps, ...doc.wells, ...doc.merchants]) clear(p, 3);
  return doc;
}
