// Home-made maps (De Kaartenmaker): the editable document, a compact code for links and files,
// and turning a document into a map the game can play (the same shape as generateMap's result).
import { MAP_SIZE } from './config.js';
import { WATER_Y, SHALLOW_Y } from './map.js';
import { LANDSCAPES } from './landscapes.js';
import { hash32, lerp } from './util.js';
import { hypot } from './dmath.js';

const N = MAP_SIZE, V = N + 1;
export const CAMP_KINDS = {
  bandit: { name: 'Bandieten', units: ['brute', 'bandit', 'bandit'] },
  wolf: { name: 'Wolven', units: ['wolf', 'wolf', 'wolf'] },
  frog: { name: 'Reuzenkikkers', units: ['giantfrog', 'giantfrog'] },
  boar: { name: 'Everzwijnen', units: ['boar', 'boar'] },
};
export const PAINT = { grass: 0, dirt: 1, sand: 2 };
export const MAX_PLAYERS = 4;

// a new, empty document: flat grass with a forest border
export function emptyDoc(name = 'Mijn kaart') {
  const doc = { v: 1, name, landscape: 'zomer', h: new Float32Array(V * V).fill(0.9), paint: new Uint8Array(N * N), trees: new Uint8Array(N * N),
    starts: [], mines: [], camps: [], merchants: [], wells: [], ley: [] };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.min(i, j, N - 1 - i, N - 1 - j) < 2) doc.trees[j * N + i] = 1;
  return doc;
}
// a document from one of the generated maps, to start from
export function docFromMap(map, name) {
  const doc = emptyDoc(name || `${map.name} (bewerkt)`);
  doc.landscape = map.landscape;
  doc.h.set(map.heights);
  doc.trees.fill(0);
  for (const t of map.trees) doc.trees[t.cz * N + t.cx] = 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (map.dirtAt(i + 0.5, j + 0.5) > 0.5) doc.paint[j * N + i] = PAINT.dirt;
  const pt = (p) => ({ x: Math.round(p.x * 2) / 2, z: Math.round(p.z * 2) / 2 });
  doc.starts = map.starts.map(pt);
  doc.mines = map.mines.map(pt);
  doc.camps = map.camps.filter((c) => CAMP_KINDS[c.props]).map((c) => ({ ...pt(c), kind: c.props }));
  doc.merchants = map.merchants.map(pt);
  doc.wells = (map.wells || []).map(pt);
  doc.ley = ((map.ley && map.ley.nodes) || []).map(pt);
  return doc;
}

// ---------- compact code: a small header, heights as tenths, and one byte per cell; deflated ----------
export const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64 = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
export async function pipe(bytes, stream) {
  const r = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await r.arrayBuffer());
}
export async function encodeDoc(doc) {
  const objs = (list) => list.map((p) => [p.x, p.z]);
  const head = new TextEncoder().encode(JSON.stringify({
    v: 1, n: doc.name, l: doc.landscape, s: objs(doc.starts), m: objs(doc.mines), c: doc.camps.map((c) => [c.x, c.z, c.kind]),
    me: objs(doc.merchants), w: objs(doc.wells), ly: objs(doc.ley),
  }));
  const body = new Uint8Array(2 + head.length + V * V + N * N);
  body[0] = head.length >> 8; body[1] = head.length & 255;
  body.set(head, 2);
  let o = 2 + head.length;
  for (let k = 0; k < V * V; k++) body[o++] = (Math.max(-128, Math.min(127, Math.round(doc.h[k] * 10))) + 256) & 255;
  for (let k = 0; k < N * N; k++) body[o++] = doc.paint[k] | (doc.trees[k] ? 4 : 0);
  return 'WW1.' + b64(await pipe(body, new CompressionStream('deflate-raw')));
}
export async function decodeDoc(code) {
  const m = /^\s*WW1\.([A-Za-z0-9_-]+)\s*$/.exec(code || '');
  if (!m) throw new Error('Dit is geen kaartcode van de Kaartenmaker.');
  const body = await pipe(unb64(m[1]), new DecompressionStream('deflate-raw'));
  const hl = (body[0] << 8) | body[1];
  const H = JSON.parse(new TextDecoder().decode(body.subarray(2, 2 + hl)));
  if (body.length !== 2 + hl + V * V + N * N) throw new Error('De kaartcode is beschadigd.');
  const doc = emptyDoc(H.n);
  doc.landscape = LANDSCAPES[H.l] ? H.l : 'zomer';
  let o = 2 + hl;
  for (let k = 0; k < V * V; k++) { const b = body[o++]; doc.h[k] = (b > 127 ? b - 256 : b) / 10; }
  for (let k = 0; k < N * N; k++) { const b = body[o++]; doc.paint[k] = b & 3; doc.trees[k] = b & 4 ? 1 : 0; }
  const pts = (a) => (a || []).map(([x, z]) => ({ x, z }));
  doc.starts = pts(H.s).slice(0, MAX_PLAYERS); doc.mines = pts(H.m); doc.merchants = pts(H.me); doc.wells = pts(H.w); doc.ley = pts(H.ly);
  doc.camps = (H.c || []).filter((c) => CAMP_KINDS[c[2]]).map(([x, z, kind]) => ({ x, z, kind }));
  return doc;
}

// ---------- the map the game plays ----------
export function buildCustomMap(doc, code = '') {
  const heights = Float32Array.from(doc.h);
  const seed = hash32(code.length * 7919 + (code.charCodeAt(5) || 0) * 31 + (code.charCodeAt(code.length - 1) || 0)) % 100000;
  const vh = (i, j) => heights[Math.max(0, Math.min(N, j)) * V + Math.max(0, Math.min(N, i))];
  function heightAt(x, z) {
    if (x < 0 || z < 0 || x >= N || z >= N) return H(x, z);
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    return lerp(lerp(vh(i, j), vh(i + 1, j), fx), lerp(vh(i, j + 1), vh(i + 1, j + 1), fx), fz);
  }
  // outside the map: the edge, rising into hills
  function H(x, z) {
    const cx = Math.max(0, Math.min(N, x)), cz = Math.max(0, Math.min(N, z));
    const e = Math.max(0, -x, x - N, -z, z - N);
    const i = Math.floor(Math.min(cx, N - 1e-6)), j = Math.floor(Math.min(cz, N - 1e-6)), fx = cx - i, fz = cz - j;
    const h = lerp(lerp(vh(i, j), vh(i + 1, j), fx), lerp(vh(i, j + 1), vh(i + 1, j + 1), fx), fz);
    return h + e * 0.35;
  }
  const terrain = new Uint8Array(N * N), water = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = vh(i, j), b = vh(i + 1, j), c = vh(i, j + 1), d = vh(i + 1, j + 1);
    const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d), k = j * N + i;
    if (mn < WATER_Y + 0.12) { terrain[k] = 1; water[k] = mn < SHALLOW_Y ? 2 : 1; } else if (mx - mn > 0.8) terrain[k] = 1;
  }
  // painted ground, softened over the neighbouring cells for the colours
  const layer = (v) => (x, z) => {
    let s = 0, w = 0;
    const ci = Math.floor(x - 0.5), cj = Math.floor(z - 0.5);
    for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) {
      const i = Math.max(0, Math.min(N - 1, ci + di)), j = Math.max(0, Math.min(N - 1, cj + dj));
      const wx = 1 - Math.abs(x - 0.5 - (ci + di)), wz = 1 - Math.abs(z - 0.5 - (cj + dj)), ww = Math.max(0, wx) * Math.max(0, wz);
      s += (doc.paint[j * N + i] === v ? 1 : 0) * ww; w += ww;
    }
    return w ? s / w : 0;
  };
  const dirtAt = layer(PAINT.dirt), sandAt = layer(PAINT.sand);
  const trees = [], treeIndex = new Int32Array(N * N).fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    if (!doc.trees[k] || terrain[k]) continue;
    const h = hash32(k * 31 + seed * 17);
    const r1 = (h & 0xff) / 255, r2 = ((h >> 8) & 0xff) / 255, r3 = ((h >> 16) & 0xff) / 255, r4 = ((h >> 24) & 0xff) / 255;
    treeIndex[k] = trees.length;
    trees.push({ i: trees.length, cx: i, cz: j, x: i + 0.5 + (r1 - 0.5) * 0.3, z: j + 0.5 + (r2 - 0.5) * 0.3, wood: 50, s: 0.85 + r3 * 0.4, r: r4 * Math.PI * 2, k: (hash32(k + 99) & 3) === 0 ? 1 : 0 });
  }
  const nodes = doc.ley.map((p) => ({ x: Math.round(p.x), z: Math.round(p.z) }));
  const nexus = nodes.length ? { x: nodes.reduce((s, n) => s + n.x, 0) / nodes.length, z: nodes.reduce((s, n) => s + n.z, 0) / nodes.length } : { x: N / 2, z: N / 2 };
  return {
    id: 'eigen', name: doc.name || 'Eigen kaart', players: doc.starts.length, landscape: doc.landscape, custom: true,
    seed, size: N, heights, heightAt, H, terrain, water, trees, treeIndex,
    starts: doc.starts.map((p) => ({ ...p })), mines: doc.mines.map((p) => ({ ...p })),
    camps: doc.camps.map((c) => ({ x: c.x, z: c.z, units: CAMP_KINDS[c.kind].units, props: c.kind })),
    merchants: doc.merchants.map((p) => ({ ...p })), wells: doc.wells.map((p) => ({ ...p })),
    lakes: [], lake: null, mesas: [], ridges: [], corridors: [], bridges: [], dirtAt, sandAt, ley: { nexus, nodes },
  };
}

// ---------- is it playable? ----------
// returns a list of problems (empty: fine); grid: optional blocked(i, j) test with buildings in place
export function checkDoc(doc) {
  const out = [], map = buildCustomMap(doc);
  if (doc.starts.length < 2) out.push('Zet minstens twee startplekken neer.');
  if (doc.starts.length > MAX_PLAYERS) out.push(`Hoogstens ${MAX_PLAYERS} startplekken.`);
  doc.starts.forEach((s, i) => {
    if (!doc.mines.some((m) => hypot(m.x - s.x, m.z - s.z) < 20)) out.push(`Start ${i + 1} heeft geen goudmijn binnen 20 vakjes.`);
    let bad = 0;
    for (let dz = -2; dz < 2; dz++) for (let dx = -2; dx < 2; dx++) { const k = Math.floor(s.z + dz) * N + Math.floor(s.x + dx); if (k < 0 || k >= N * N || map.terrain[k] || doc.trees[k]) bad++; }
    if (bad) out.push(`Start ${i + 1} staat niet op vlakke, droge grond.`);
  });
  // every start can walk to every other one
  if (doc.starts.length >= 2 && !out.length) {
    const seen = new Uint8Array(N * N), q = [];
    const free = (i, j) => i >= 0 && j >= 0 && i < N && j < N && !map.terrain[j * N + i] && !doc.trees[j * N + i];
    const s0 = doc.starts[0], k0 = Math.floor(s0.z) * N + Math.floor(s0.x);
    seen[k0] = 1; q.push(k0);
    while (q.length) {
      const k = q.pop(), i = k % N, j = (k / N) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (free(ni, nj) && !seen[nj * N + ni]) { seen[nj * N + ni] = 1; q.push(nj * N + ni); }
      }
    }
    doc.starts.forEach((s, i) => { if (i && !seen[Math.floor(s.z) * N + Math.floor(s.x)]) out.push(`Start ${i + 1} is te voet niet bereikbaar vanaf start 1.`); });
  }
  return out;
}
