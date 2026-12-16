// Terrain mesh, water, trees (chunked instancing for culling) and decorations.
import * as THREE from '../../vendor/three.module.min.js';
import { MARGIN, WATER_Y } from '../map.js';
import { RNG, makeNoise, fbm, smoothstep, clamp } from '../util.js';
import { makeTerrainMaterial, makeWaterMaterial, makeEntityMaterial, makeLeyMaterial, lookOn } from './materials.js';
import * as M from './models.js';
import { landscapeOf } from '../landscapes.js';

const col = (h) => new THREE.Color(h);

function detailTexture() {
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#eeeeee';
  g.fillRect(0, 0, S, S);
  const rng = new RNG(99);
  for (let i = 0; i < 900; i++) {
    const v = 200 + Math.floor(rng.next() * 55);
    g.fillStyle = `rgba(${v},${v},${v},0.55)`;
    const x = rng.next() * S, y = rng.next() * S, w = 2 + rng.next() * 6;
    g.beginPath();
    g.ellipse(x, y, w, w * 0.45, rng.next() * Math.PI, 0, Math.PI * 2);
    g.fill();
    // wrap
    g.beginPath(); g.ellipse(x - S, y, w, w * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x, y - S, w, w * 0.45, 0, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + rng.next() * 0.3})`;
    g.fillRect(rng.next() * S, rng.next() * S, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildTerrain(map, scene) {
  const N = map.size, Mg = MARGIN, S = N + Mg * 2;
  const V = S + 1;
  const pos = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), colors = new Float32Array(V * V * 3);
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const x = i - Mg, z = j - Mg, k = j * V + i;
    const inside = x >= 0 && z >= 0 && x <= N && z <= N;
    pos[k * 3] = x;
    pos[k * 3 + 1] = inside ? map.heights[z * (N + 1) + x] : map.H(x, z);
    pos[k * 3 + 2] = z;
    uv[k * 2] = x / 5; uv[k * 2 + 1] = z / 5;
  }
  const idx = new Uint32Array(S * S * 6);
  let p = 0;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const a = j * V + i, b = (j + 1) * V + i, c = j * V + i + 1, d = (j + 1) * V + i + 1;
    idx[p++] = a; idx[p++] = b; idx[p++] = c;
    idx[p++] = c; idx[p++] = b; idx[p++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal.array;

  // tree density for forest floor
  const treeD = new Float32Array(N * N);
  for (const t of map.trees) {
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = t.cx + di, j = t.cz + dj;
      if (i >= 0 && j >= 0 && i < N && j < N) treeD[j * N + i] += 1 / (1 + di * di + dj * dj);
    }
  }
  const nz = makeNoise(map.seed * 11 + 4);
  const G = landscapeOf(map.landscape).ground;
  const cGrassA = col(G.grass[0]), cGrassB = col(G.grass[1]), cGrassC = col(G.grass[2]), cForest = col(G.forest);
  const cDirt = col(G.dirt[0]), cDirt2 = col(G.dirt[1]), cSand = col(G.sand), cWet = col(G.wet);
  const cRock = col(G.rock[0]), cRock2 = col(G.rock[1]), cEdge = col(G.edge);
  const c = new THREE.Color(), t2 = new THREE.Color();
  const peaks = !!(map.ridges && map.ridges.length);
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const x = i - Mg, z = j - Mg, k = j * V + i;
    const h = pos[k * 3 + 1];
    const n1 = fbm(nz, x * 0.08, z * 0.08, 3), n2 = nz(x * 0.35 + 50, z * 0.35);
    c.copy(cGrassA).lerp(cGrassB, smoothstep(0.35, 0.65, n1));
    c.lerp(cGrassC, smoothstep(0.62, 0.8, n2) * 0.5);
    const ci = clamp(Math.floor(x), 0, N - 1), cj = clamp(Math.floor(z), 0, N - 1);
    const inside = x >= 0 && z >= 0 && x <= N && z <= N;
    if (inside) c.lerp(cForest, clamp(treeD[cj * N + ci] * 0.28, 0, 0.75));
    else c.lerp(cForest, 0.6);
    if (inside) {
      const d = map.dirtAt(x, z);
      if (d > 0.01) { t2.copy(cDirt).lerp(cDirt2, n2 * 0.6); c.lerp(t2, d * 0.92); }
    }
    if (h < 0.55) c.lerp(cSand, smoothstep(0.55, 0.3, h));
    if (map.sandAt && inside) c.lerp(cSand, map.sandAt(x, z) * 0.9); // sand painted in the Kaartenmaker
    if (h < WATER_Y + 0.05) c.lerp(cWet, smoothstep(0.05, -0.5, h));
    const ny = nor[k * 3 + 1];
    const rock = smoothstep(0.86, 0.7, ny);
    if (rock > 0) { t2.copy(cRock).lerp(cRock2, n2); c.lerp(t2, rock); }
    // mountain ridges turn to bare rock towards the top
    if (peaks && h > 2.4) { t2.copy(cRock).lerp(cRock2, n1); c.lerp(t2, smoothstep(2.4, 3.6, h) * 0.75); }
    if (!inside) {
      const e = Math.max(-x, x - N, -z, z - N);
      c.lerp(cEdge, smoothstep(0, 6, e) * 0.5);
      c.multiplyScalar(1 - smoothstep(4, Mg, e) * 0.75);
    }
    colors[k * 3] = c.r * 1.06; colors[k * 3 + 1] = c.g * 1.06; colors[k * 3 + 2] = c.b * 1.06;
  }
  if (lookOn()) bakeOcclusion(map, pos, colors, V, Mg, treeD);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, makeTerrainMaterial(detailTexture()));
  mesh.receiveShadow = true;
  scene.add(mesh);

  const water = new THREE.Mesh(waterGeometry(map), makeWaterMaterial(landscapeOf(map.landscape).water));
  scene.add(water);
  return { mesh, water, bridges: buildBridges(map, scene), ley: buildLey(map, scene) };
}

// Depth without an extra pass (#137, Middel and Hoog): soft shadow baked once into the ground's vertex colours at
// load. Under and between trees, and where the ground is hemmed in (the foot of a cliff, a ravine): for each
// vertex, how high the land rises round it in eight directions. Per frame it costs nothing.
function bakeOcclusion(map, pos, colors, V, Mg, treeD) {
  const N = map.size, hAt = (i, j) => pos[(Math.max(0, Math.min(V - 1, j)) * V + Math.max(0, Math.min(V - 1, i))) * 3 + 1];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, h0 = pos[k * 3 + 1];
    let occ = 0;
    for (const [dx, dz] of DIRS) {
      let best = 0;
      for (const d of [1, 2, 3.5]) {
        const rise = (hAt(Math.round(i + dx * d), Math.round(j + dz * d)) - h0) / d;
        if (rise > best) best = rise;
      }
      occ += best / Math.sqrt(1 + best * best); // the sine of the horizon's angle
    }
    occ /= DIRS.length;
    // trees: the forest floor round the trunks
    const x = i - Mg, z = j - Mg, inside = x >= 0 && z >= 0 && x < N && z < N;
    const tr = inside ? Math.min(1, treeD[z * N + x] / 1.6) : 0.4;
    const ao = Math.max(0.55, 1 - occ * 0.9 - tr * 0.2);
    colors[k * 3] *= ao; colors[k * 3 + 1] *= ao; colors[k * 3 + 2] *= ao;
  }
}

// Ley lines: glowing, slowly pulsing veins from every ley node to the heart of the map, with a rune ring on
// each node. One additive mesh, darkened by the fog of war like everything else.
function buildLey(map, scene) {
  if (!map.ley || !map.ley.nodes.length) return null;
  const { nexus, nodes } = map.ley;
  const pos = [], along = [], idx = [];
  const ribbon = (pts, w) => {
    const base = pos.length / 3;
    let s = 0;
    pts.forEach(([x, z], i) => {
      const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      const dx = nx - px, dz = nz - pz, l = Math.hypot(dx, dz) || 1, ox = (-dz / l) * w, oz = (dx / l) * w;
      if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      for (const k of [-1, 1]) {
        const vx = x + ox * k, vz = z + oz * k;
        pos.push(vx, Math.max(WATER_Y, map.heightAt(vx, vz)) + 0.07, vz);
        along.push(s, k);
      }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
  };
  nodes.forEach((n, ni) => {
    // a gently winding line to the Nexus
    // (a map with one node has its Nexus right on it: no line, only the ring)
    const L = Math.hypot(nexus.x - n.x, nexus.z - n.z), steps = Math.ceil(L * 2), pts = [];
    const px = -(nexus.z - n.z) / (L || 1), pz = (nexus.x - n.x) / (L || 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, wob = Math.sin(t * Math.PI * 3 + ni) * 1.1 * Math.sin(t * Math.PI);
      pts.push([n.x + (nexus.x - n.x) * t + px * wob, n.z + (nexus.z - n.z) * t + pz * wob]);
    }
    if (L > 0.5) ribbon(pts, 0.22);
    // the rune ring around the node
    const ring = [];
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; ring.push([n.x + Math.cos(a) * 1.9, n.z + Math.sin(a) * 1.9]); }
    ribbon(ring, 0.12);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, makeLeyMaterial());
  mesh.renderOrder = 2;
  scene.add(mesh);
  return mesh;
}

// Water surface only where the ground dips below the water line (lakes, rivers, the sea): tiles of
// 2 x 2 cells, each split into half-cell quads; `depth` lets the shader draw shallows and foam.
function waterGeometry(map) {
  const N = map.size, Mg = MARGIN, TS = 2, SUB = 4;
  const hAt = (x, z) => (x >= 0 && z >= 0 && x < N && z < N ? map.heightAt(x, z) : map.H(x, z));
  const pos = [], depth = [], idx = [];
  for (let tz = -Mg; tz < N + Mg; tz += TS) for (let tx = -Mg; tx < N + Mg; tx += TS) {
    let low = Infinity;
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) low = Math.min(low, hAt(tx + i, tz + j));
    if (low > WATER_Y + 0.35) continue;
    const base = pos.length / 3;
    for (let j = 0; j <= SUB; j++) for (let i = 0; i <= SUB; i++) {
      const x = tx + (i * TS) / SUB, z = tz + (j * TS) / SUB;
      pos.push(x, WATER_Y - 0.06, z);
      depth.push(WATER_Y - hAt(x, z));
    }
    for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) {
      const a = base + j * (SUB + 1) + i, b = a + 1, c = a + SUB + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// wooden bridges over the rivers
function buildBridges(map, scene) {
  if (!map.bridges || !map.bridges.length) return null;
  const mat = makeEntityMaterial();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0), white = new THREE.Color(0xffffff);
  const out = [];
  for (const b of map.bridges) {
    const ch = new Chunked(scene, M.bridge(b.len + 0.6, b.w).body.geo, mat, { name: 'bridge' });
    v.set(b.x, map.heightAt(b.x, b.z) + 0.02, b.z);
    q.setFromAxisAngle(up, b.rot);
    m4.compose(v, q, s);
    ch.add(b.x, b.z, m4, white);
    ch.build();
    out.push(ch);
  }
  return out;
}

// ---- chunked static instancing ----
const CH = 16;
export class Chunked {
  constructor(scene, geo, mat, { shadow = true, receive = true, name = '' } = {}) {
    this.scene = scene; this.geo = geo; this.mat = mat; this.shadow = shadow; this.receive = receive; this.name = name;
    this.items = new Map(); // chunkKey -> [{m, c}]
    this.handles = [];
  }
  add(x, z, matrix, color) {
    const key = `${Math.floor((x + MARGIN) / CH)},${Math.floor((z + MARGIN) / CH)}`;
    if (!this.items.has(key)) this.items.set(key, []);
    const arr = this.items.get(key);
    const h = { key, i: arr.length, m: matrix.clone(), c: color.clone(), mesh: null };
    arr.push(h);
    this.handles.push(h);
    return h;
  }
  build() {
    if (!this.geo.attributes.iFlash) {
      // static instancing still needs the per-instance flash attribute; use a 1-sized default via max count
    }
    this.meshes = [];
    for (const [key, arr] of this.items) {
      const g = this.geo.clone();
      g.setAttribute('iFlash', new THREE.InstancedBufferAttribute(new Float32Array(arr.length), 1));
      const mesh = new THREE.InstancedMesh(g, this.mat, arr.length);
      arr.forEach((h, i) => { mesh.setMatrixAt(i, h.m); mesh.setColorAt(i, h.c); h.mesh = mesh; });
      mesh.castShadow = this.shadow;
      mesh.receiveShadow = this.receive;
      mesh.name = this.name;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      this.meshes.push(mesh);
    }
  }
  setMatrix(h, m) {
    h.mesh.setMatrixAt(h.i, m);
    h.mesh.instanceMatrix.needsUpdate = true;
  }
  refreshBounds(h) { h.mesh.computeBoundingSphere(); }
}

export function buildTrees(map, scene, quality) {
  const mat = makeEntityMaterial({ sway: quality !== 'low' });
  const TR = landscapeOf(map.landscape).trees;
  const [PINE_T, OAK_T] = TR.tints;
  const pineGeo = M[TR.models[0]]().body.geo, oakGeo = M[TR.models[1]]().body.geo;
  const pines = new Chunked(scene, pineGeo, mat, { shadow: quality !== 'low', name: 'pine' });
  const oaks = new Chunked(scene, oakGeo, mat, { shadow: quality !== 'low', name: 'oak' });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const handles = new Array(map.trees.length);
  const base = [];
  const addTree = (x, z, kind, sc, rot, seed) => {
    const rng = new RNG(seed);
    v.set(x, map.heightAt(x, z) - 0.05, z);
    q.setFromAxisAngle(up, rot);
    const ss = sc * (kind ? 1.05 : 1.0);
    s.set(ss, ss * (0.9 + rng.next() * 0.25), ss);
    m4.compose(v, q, s);
    const tint = new THREE.Color(kind ? OAK_T[rng.int(0, Math.min(OAK_T.length - 1, rng.chance(0.9) ? 3 : 5))] : PINE_T[rng.int(0, PINE_T.length - 1)]);
    return { h: (kind ? oaks : pines).add(x, z, m4, tint), pos: v.clone(), q: q.clone(), s: s.clone() };
  };
  for (const t of map.trees) {
    const r = addTree(t.x, t.z, t.k, t.s, t.r, t.i * 13 + 7);
    handles[t.i] = r.h;
    base[t.i] = r;
  }
  // decorative forest beyond the map edge
  const N = map.size, rng = new RNG(map.seed + 555);
  const band = quality === 'low' ? 5 : 8;
  for (let z = -band; z < N + band; z += 1.35) for (let x = -band; x < N + band; x += 1.35) {
    if (x >= 0 && z >= 0 && x < N && z < N) continue;
    if (rng.next() > (quality === 'low' ? 0.45 : 0.62)) continue;
    const jx = x + (rng.next() - 0.5) * 0.9, jz = z + (rng.next() - 0.5) * 0.9;
    addTree(jx, jz, rng.chance(0.55) ? 0 : 1, 0.9 + rng.next() * 0.5, rng.next() * 6.28, Math.floor(rng.next() * 1e6));
  }
  pines.build(); oaks.build();

  const stumpGeo = M.stump().body.geo.clone();
  const stumpCap = 1200;
  stumpGeo.setAttribute('iFlash', new THREE.InstancedBufferAttribute(new Float32Array(stumpCap), 1));
  const stumps = new THREE.InstancedMesh(stumpGeo, mat, stumpCap);
  stumps.count = 0;
  stumps.frustumCulled = false;
  stumps.receiveShadow = true;
  stumps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(stumpCap * 3).fill(1), 3);
  scene.add(stumps);

  return { pines, oaks, handles, base, stumps, mat };
}

const DECOR_MODEL = { rock: [M.rock, true], bush: [M.bush, true], flowers: [M.flowers, false], grass: [M.grassTuft, false], mushroom: [M.mushroom, false],
  reeds: [M.reeds, false], lily: [M.lilyPad, false], frog: [M.frogling, false] };
export function buildDecor(map, scene, quality, grid) {
  const mat = makeEntityMaterial();
  // grass, flowers and reeds in the wind, with the look (#137): the same shader program as the trees
  const windy = lookOn() ? makeEntityMaterial({ sway: 'grass' }) : mat;
  const WINDY = { grass: 1, flowers: 1, reeds: 1 };
  // the landscape decides what grows: flowers in summer, snowy shrubs in winter, reeds and lily pads in the swamp
  const kinds = {};
  for (const [k, D] of Object.entries(landscapeOf(map.landscape).decor)) kinds[k] = { f: DECOR_MODEL[k][0], shadow: DECOR_MODEL[k][1], ...D };
  const N0 = map.size;
  const waterNear = (x, z, r) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const i = Math.floor(x) + dx, j = Math.floor(z) + dz;
      if (i >= 0 && j >= 0 && i < N0 && j < N0 && map.water[j * N0 + i]) return true;
    }
    return false;
  };
  const mul = quality === 'low' ? 0.4 : quality === 'medium' ? 0.75 : 1;
  const rng = new RNG(map.seed * 3 + 1);
  const N = map.size;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const out = [];
  for (const key in kinds) {
    const K = kinds[key];
    const ch = new Chunked(scene, K.f().body.geo, WINDY[key] ? windy : mat, { shadow: K.shadow && quality === 'high', name: key });
    const count = Math.floor(K.n * mul);
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 20) {
      tries++;
      const x = rng.range(1, N - 1), z = rng.range(1, N - 1);
      const ci = Math.floor(x), cj = Math.floor(z);
      if (K.water) {
        // on the water, not too deep and not right against the bank
        const d = WATER_Y - map.heightAt(x, z);
        if (!map.water[cj * N + ci] || d < 0.25 || d > 1.2) continue;
        v.set(x, WATER_Y - 0.04, z);
        q.setFromAxisAngle(up, rng.next() * 6.28);
        const sc = 0.7 + rng.next() * 0.6;
        s.set(sc, 1, sc);
        m4.compose(v, q, s);
        ch.add(x, z, m4, new THREE.Color(rng.pick(K.tint)));
        placed++;
        continue;
      }
      if (K.shore && !waterNear(x, z, 2)) continue;
      if (grid.blocked(ci, cj)) {
        // rocks and bushes like forest edges, others need open ground
        if (key !== 'grass' || map.treeIndex[cj * N + ci] < 0) continue;
      }
      if (map.water[cj * N + ci]) continue;
      const dirt = map.dirtAt(x, z);
      if (key !== 'rock' && dirt > 0.4) continue;
      if (key === 'flowers' && rng.next() < 0.3) continue;
      let nearStart = false;
      for (const st of map.starts) if (Math.hypot(x - st.x, z - st.z) < 7) nearStart = true;
      for (const mn of map.mines) if (Math.hypot(x - mn.x, z - mn.z) < 2.6) nearStart = true;
      if (nearStart) continue;
      v.set(x, map.heightAt(x, z) - 0.02, z);
      q.setFromAxisAngle(up, rng.next() * 6.28);
      const sc = (key === 'rock' ? 0.6 + rng.next() * 0.9 : 0.7 + rng.next() * 0.6);
      s.set(sc, sc, sc);
      m4.compose(v, q, s);
      ch.add(x, z, m4, new THREE.Color(rng.pick(K.tint)));
      placed++;
    }
    ch.build();
    out.push(ch);
  }
  return out;
}
