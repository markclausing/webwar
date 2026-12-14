// Building a mission's map (#32): open places and paths, a band of forest around them, and steep hills behind the
// forest, so a valley holds the whole mission. The result is a Kaartenmaker document (js/custommap.js), so the
// map is built like any home-made map.
import { MAP_SIZE } from '../config.js';
import { emptyDoc, PAINT, buildCustomMap } from '../custommap.js';
import { hash32, lerp, smoothstep } from '../util.js';
import { atan2, hypot } from '../dmath.js';

const N = MAP_SIZE, V = N + 1;

// shapes: { c: [x, z], r } a round place, { a: [x, z], b: [x, z], w } a path of half-width w
function dist(s, x, z) {
  if (s.c) return Math.hypot(x - s.c[0], z - s.c[1]) - s.r;
  const [ax, az] = s.a, [bx, bz] = s.b, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t) - s.w;
}
export const sdf = (shapes, x, z) => shapes.reduce((m, s) => Math.min(m, dist(s, x, z)), Infinity);
// distance to a line through several points
const polyDist = (pts, x, z) => pts.slice(1).reduce((m, b, k) => Math.min(m, dist({ a: pts[k], b, w: 0 }, x, z)), Infinity);
// a soft, slow wobble (-1..1), the same for the same seed
const wobble = (x, z, seed) => 0.5 * Math.sin(x * 0.21 + seed) * Math.cos(z * 0.17 - seed * 0.5) + 0.5 * Math.sin((x - z) * 0.09 + seed * 2.1);

// opts: { name, landscape, seed, open: [shapes], dirt: [shapes], forest: width of the forest band,
//         hills: how high the hills behind it rise, plateauTrees: share of the hilltops with a tree,
//         starts, mines, camps, wells, merchants, ley,
//         rivers: [{ pts: [[x, z], …], w }], crossings: [{ a: [x, z], b: [x, z], w, kind: 'bridge' | 'ford' }],
//         trolls: [{ x, z, bridge }] (Grommel at bridge number `bridge`), clear: [{ x, z, r }] (no trees there),
//         sea: { deep: [shapes], shoals: [shapes], isles: [shapes], beach } (a coast: deep water, shallow water through
//         it (a reef, a sandbank), land in it, and a strip of open sand `beach` cells wide along it) }
// Rivers, bridges and trolls are not part of a Kaartenmaker document: build the map with build() below.
export function valley(opts) {
  const doc = emptyDoc(opts.name || 'Missie');
  const seed = opts.seed || 1, forest = opts.forest ?? 7, rise = opts.hills ?? 3.6, plateau = opts.plateauTrees ?? 0.12;
  doc.landscape = opts.landscape || 'zomer';
  const open = opts.open, dirt = opts.dirt || [], rivers = opts.rivers || [], crossings = opts.crossings || [];
  const S = opts.sea || null, deep = S ? S.deep : [], beach = S ? S.beach ?? 3 : 0;
  // (on a coast the beach is open too: no forest, no hills, right up to the water)
  const openAt = (x, z) => Math.min(sdf(open, x, z), S ? sdf(deep, x, z) - beach + wobble(x, z, seed + 5) * 1.2 : Infinity, S && S.isles ? sdf(S.isles, x, z) : Infinity);
  // heights: a gently rolling floor; behind the forest the ground climbs steeply into hills
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const d = openAt(i, j) + wobble(i, j, seed) * 1.4;
    const floor = 0.9 + wobble(i * 0.6, j * 0.6, seed + 3) * 0.18;
    let h = d < forest ? floor : floor + Math.min(rise, (d - forest) * 0.95);
    // rivers cut through, as on the generated maps; bridges and fords cross them
    for (const r of rivers) {
      const t = smoothstep(r.w + 2.4, r.w - 0.5, polyDist(r.pts, i, j) + wobble(i, j, seed + 9) * 0.6);
      if (t > 0) h = lerp(h, -1.4, t);
    }
    for (const c of crossings) {
      const t = smoothstep(c.w + 0.9, c.w, polyDist([c.a, c.b], i, j));
      if (t > 0) h = lerp(h, c.kind === 'bridge' ? 0.55 : 0.22, t);
    }
    // the sea: deep water, a reef or a sandbank through it you can wade, and islands
    if (S) {
      const ws = wobble(i, j, seed + 11);
      h = lerp(h, -1.6, smoothstep(1.2, -1.2, sdf(deep, i, j) + ws * 1.1));
      if (S.shoals) h = Math.max(h, lerp(-1.6, -0.3, smoothstep(0.8, -0.4, sdf(S.shoals, i, j) + ws * 0.4)));
      if (S.isles) h = Math.max(h, lerp(-1.6, 0.75, smoothstep(0.9, -0.6, sdf(S.isles, i, j) + ws * 0.4)));
    }
    doc.h[j * V + i] = h;
  }
  // trees: the forest band, its inner edge a little ragged; on the hills here and there one
  doc.trees.fill(0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i + 0.5, z = j + 0.5, d = openAt(x, z) + wobble(x, z, seed) * 1.4;
    const r = (hash32(j * N + i + seed * 7919) & 0xffff) / 0xffff;
    const wet = rivers.length ? Math.min(...rivers.map((rv) => polyDist(rv.pts, x, z) - rv.w)) : Infinity;
    if (((d >= 0.6 && d < forest) || (d >= forest + 4 && r < plateau)) && wet > 2.6) doc.trees[j * N + i] = 1;
    if (wet < 1.8) doc.paint[j * N + i] = PAINT.sand; // (the banks)
    if (S) { // (the beach; no trees in the sea)
      const sea = Math.min(sdf(deep, x, z), S.shoals ? sdf(S.shoals, x, z) : Infinity);
      if (sea < beach * 0.7) doc.paint[j * N + i] = PAINT.sand;
      if (sea < 1) doc.trees[j * N + i] = 0;
    }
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
  for (const p of [...doc.camps, ...doc.wells, ...doc.merchants, ...(opts.trolls || [])]) clear(p, 3);
  for (const c of crossings) for (const p of [c.a, c.b]) clear({ x: p[0], z: p[1] }, 2.5);
  for (const p of opts.clear || []) clear(p, p.r);
  doc.crossings = crossings;
  doc.trolls = opts.trolls || [];
  return doc;
}

// the map of a valley: a home-made map, with its bridges and their trolls
export function build(doc, code) {
  const map = buildCustomMap(doc, code);
  map.bridges = (doc.crossings || []).filter((c) => c.kind === 'bridge').map((c) => {
    const [ax, az] = c.a, [bx, bz] = c.b;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, ax, az, bx, bz, w: c.w, len: hypot(bx - ax, bz - az), rot: atan2(bx - ax, bz - az) };
  });
  for (const t of doc.trolls || []) map.camps.push({ x: t.x, z: t.z, units: ['troll'], props: 'troll', bridge: t.bridge });
  for (const c of doc.crossings || []) map.corridors.push([c.a[0], c.a[1], c.b[0], c.b[1]]);
  return map;
}
