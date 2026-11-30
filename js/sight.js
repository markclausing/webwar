// Lines of sight for the fog of war (no rendering, so it also runs in the tests).
// From each unit, cells are visited from near to far; a cell is seen when the cell before it on the
// straight line from the unit was seen and did not block the view. What blocks the view:
// - a forest: you see into the first two rows of trees, not through a thicker wood;
// - higher ground: a cliff or mesa that rises more than CLIFF above the viewer is hidden, and so is
//   everything behind it. From high ground you see further (HIGH_BONUS).
// Flyers look over everything, and are themselves seen by anyone whose sight circle reaches them.
export const CLIFF = 1.2;          // height difference that blocks the view
export const HIGH = 2.0;           // standing this high counts as high ground
export const HIGH_BONUS = 2;       // extra sight on high ground
const TREES_SEEN = 2;              // rows of trees you can look into

export class Sight {
  constructor(map) {
    this.map = map;
    this.N = map.size;
    const N = this.N;
    this.h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.h[j * N + i] = map.heightAt(i + 0.5, j + 0.5);
    this.shapes = new Map();
    this.lv = new Uint8Array(4096);   // per offset: trees passed so far (255 = not visible)
  }
  // all offsets within radius r, nearest first, each with the offset just before it on the line to the centre
  shape(r) {
    const key = Math.round(r * 2);
    let S = this.shapes.get(key);
    if (S) return S;
    const R = Math.ceil(r), list = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= r * r) list.push([dx, dz, Math.hypot(dx, dz)]);
    list.sort((a, b) => a[2] - b[2]);
    const W = 2 * R + 1, at = new Int32Array(W * W).fill(-1);
    list.forEach(([dx, dz], n) => { at[(dz + R) * W + dx + R] = n; });
    const o = new Int16Array(list.length * 2), par = new Int32Array(list.length);
    list.forEach(([dx, dz, d], n) => {
      o[n * 2] = dx; o[n * 2 + 1] = dz;
      if (n === 0) { par[n] = -1; return; }
      const k = Math.max(0, d - 1) / d;
      par[n] = at[(Math.round(dz * k) + R) * W + Math.round(dx * k) + R];
    });
    S = { n: list.length, o, par };
    this.shapes.set(key, S);
    if (S.n > this.lv.length) this.lv = new Uint8Array(S.n * 2);
    return S;
  }
  // Marks what a viewer at (x, z) with sight radius r sees: vis[] and explored ex[] follow the lines of
  // sight, air[] gets the whole circle (enemy flyers there are seen). trees(k) tells whether cell k holds a tree.
  look(x, z, r, flyer, trees, vis, ex, air) {
    const N = this.N, ci = Math.floor(x), cj = Math.floor(z);
    if (ci < 0 || cj < 0 || ci >= N || cj >= N) return;
    const h0 = flyer ? Infinity : this.h[cj * N + ci];
    if (!flyer && h0 > HIGH) r += HIGH_BONUS;
    const S = this.shape(r), o = S.o, par = S.par, lv = this.lv, H = this.h;
    for (let n = 0; n < S.n; n++) {
      const i = ci + o[n * 2], j = cj + o[n * 2 + 1];
      if (i < 0 || j < 0 || i >= N || j >= N) { lv[n] = 255; continue; }
      const k = j * N + i;
      air[k] = 1;
      if (flyer) { vis[k] = 1; ex[k] = 1; lv[n] = 0; continue; }
      const p = n ? lv[par[n]] : 0;
      if (p >= TREES_SEEN || H[k] > h0 + CLIFF) { lv[n] = 255; continue; }
      vis[k] = 1; ex[k] = 1;
      lv[n] = n && trees(k) ? p + 1 : p;
    }
  }
}
