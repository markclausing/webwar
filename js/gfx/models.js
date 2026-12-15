// Procedural low-poly cartoon models built from primitives.
// Each model is a set of channels (separately animated parts) with a pivot.
import * as THREE from '../../vendor/three.module.min.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _c = new THREE.Color(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const PI = Math.PI;
// metal colours: these parts shine brighter with smithing upgrades (weapons glint, armour turns golden)
const METALS = new Set([0xc4ccd8, 0x7d8796, 0xd8dce8, 0x9aa0b4]);

export class MB {
  constructor() { this.ch = {}; this.pivots = {}; this.glows = []; }
  pivot(ch, x, y, z) { this.pivots[ch] = [x, y, z]; return this; }
  part(geo, color, o = {}) {
    const ch = o.ch || 'body';
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    _q.setFromEuler(_e);
    const s = o.s ?? 1;
    _s.set((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s);
    _v.set(o.x || 0, o.y || 0, o.z || 0);
    _m.compose(_v, _q, _s);
    g.applyMatrix4(_m);
    const C = this.ch[ch] || (this.ch[ch] = { p: [], n: [], c: [], t: [], m: [] });
    const metal = o.metal ?? (typeof color === 'number' && METALS.has(color)) ? 1 : 0;
    const pos = g.attributes.position.array, nor = g.attributes.normal.array;
    _c.set(color);
    const team = o.team ? 1 : 0;
    const shade = o.shade ?? 0.18;
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] < minX) minX = pos[i]; if (pos[i] > maxX) maxX = pos[i];
      if (pos[i + 1] < minY) minY = pos[i + 1]; if (pos[i + 1] > maxY) maxY = pos[i + 1];
      if (pos[i + 2] < minZ) minZ = pos[i + 2]; if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
    }
    // glowing parts get a soft halo in the game (fake bloom): remember where they are
    if (ch === 'flame' || ch.startsWith('glow')) {
      this.glows.push({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2, r: Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2, color });
    }
    const hy = Math.max(1e-3, maxY - minY);
    for (let i = 0; i < pos.length; i += 3) {
      C.p.push(pos[i], pos[i + 1], pos[i + 2]);
      C.n.push(nor[i], nor[i + 1], nor[i + 2]);
      // subtle vertical gradient for a hand-painted feel
      const k = 1 - shade + shade * ((pos[i + 1] - minY) / hy);
      C.c.push(_c.r * k, _c.g * k, _c.b * k);
      C.t.push(team);
      C.m.push(metal);
    }
    g.dispose();
    return this;
  }
  box(w, h, d, color, o) { return this.part(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, color, o, seg = 8) { return this.part(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cone(r, h, color, o, seg = 8) { return this.part(new THREE.ConeGeometry(r, h, seg), color, o); }
  sph(r, color, o, ws = 9, hs = 7) { return this.part(new THREE.SphereGeometry(r, ws, hs), color, o); }
  ico(r, color, o, det = 0) { return this.part(new THREE.IcosahedronGeometry(r, det), color, o); }
  dod(r, color, o) { return this.part(new THREE.DodecahedronGeometry(r, 0), color, o); }
  tor(r, t, color, o, arc = PI * 2, rs = 5, ts = 12) { return this.part(new THREE.TorusGeometry(r, t, rs, ts, arc), color, o); }
  roof(len, wid, h, color, o) { return this.part(roofGeo(len, wid, h), color, o); }
  build() {
    const out = {};
    for (const k in this.ch) {
      const C = this.ch[k];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(C.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(C.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C.c, 3));
      g.setAttribute('teamMask', new THREE.Float32BufferAttribute(C.t, 1));
      g.setAttribute('metalMask', new THREE.Float32BufferAttribute(C.m, 1));
      g.computeBoundingSphere();
      out[k] = { geo: g, pivot: this.pivots[k] || [0, 0, 0] };
    }
    Object.defineProperty(out, 'glows', { value: this.glows, enumerable: false });
    return out;
  }
}

// triangular prism roof along X, ridge at y=h
function roofGeo(len, wid, h) {
  const L = len / 2, W = wid / 2;
  const P = [
    // front slope (+z)
    -L, 0, W, L, 0, W, L, h, 0, -L, 0, W, L, h, 0, -L, h, 0,
    // back slope (-z)
    L, 0, -W, -L, 0, -W, -L, h, 0, L, 0, -W, -L, h, 0, L, h, 0,
    // gables
    -L, 0, -W, -L, 0, W, -L, h, 0,
    L, 0, W, L, 0, -W, L, h, 0,
    // bottom
    -L, 0, -W, L, 0, -W, L, 0, W, -L, 0, -W, L, 0, W, -L, 0, W,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- palette ----------
const C = {
  skin: 0xf2c48d, skinD: 0xd99a64, hair: 0x6b3f1d, pants: 0x6e5636, boot: 0x3e2a1a, leather: 0x8a5a2e,
  tan: 0xcfae78, cloth: 0xeeeeee, metal: 0xc4ccd8, metalD: 0x7d8796, gold: 0xf0c23a, wood: 0x8f5d2f,
  woodD: 0x5e3b1c, stone: 0xc9c1ae, stoneD: 0x948b78, straw: 0xe5bf5a, plaster: 0xf1e6cc, eye: 0x1c1c22,
  green: 0x5f8a34, red: 0xc23b2b, white: 0xffffff, horse: 0xf3ede2, horseB: 0x8b5a2b, rock: 0x9a958b, rockD: 0x77736b,
};

function eyes(b, y, z, sep = 0.07, ch = 'body') {
  b.sph(0.028, C.eye, { x: -sep, y, z, ch }, 5, 4);
  b.sph(0.028, C.eye, { x: sep, y, z, ch }, 5, 4);
}
function legs(b, { col, boot, hip = 0.46, sep = 0.11, r = 0.085 }) {
  b.pivot('legL', -sep, hip, 0).pivot('legR', sep, hip, 0);
  for (const [ch, x] of [['legL', -sep], ['legR', sep]]) {
    b.cyl(r, r * 0.85, hip - 0.06, col, { ch, x, y: (hip - 0.06) / 2 + 0.08 });
    b.box(r * 1.9, 0.12, r * 2.8, boot, { ch, x, y: 0.06, z: 0.03 });
  }
}

// ---------- units ----------
export function peasant() {
  const b = new MB();
  legs(b, { col: C.pants, boot: C.boot });
  b.cyl(0.2, 0.26, 0.44, C.cloth, { y: 0.66, team: true });
  b.cyl(0.265, 0.265, 0.06, C.leather, { y: 0.5 });
  b.box(0.05, 0.05, 0.02, C.gold, { y: 0.5, z: 0.265 });
  b.sph(0.1, C.cloth, { x: -0.22, y: 0.84, team: true }, 6, 5);
  b.sph(0.1, C.cloth, { x: 0.22, y: 0.84, team: true }, 6, 5);
  b.sph(0.2, C.skin, { y: 1.04 }, 10, 8);
  b.sph(0.055, C.skinD, { y: 1.0, z: 0.2 }, 6, 5);
  eyes(b, 1.07, 0.17);
  b.cyl(0.33, 0.33, 0.03, C.straw, { y: 1.17 }, 10);
  b.cone(0.19, 0.2, C.straw, { y: 1.28 }, 10);
  b.cyl(0.195, 0.195, 0.04, C.red, { y: 1.2 }, 10);
  // right arm + mattock
  b.pivot('armR', 0.25, 0.84, 0);
  b.cyl(0.065, 0.06, 0.32, C.tan, { ch: 'armR', x: 0.27, y: 0.68 });
  b.sph(0.07, C.skin, { ch: 'armR', x: 0.27, y: 0.5 }, 6, 5);
  b.cyl(0.024, 0.024, 0.6, C.wood, { ch: 'armR', x: 0.27, y: 0.5, z: 0.16, rx: PI / 2 });
  b.box(0.05, 0.34, 0.06, C.metalD, { ch: 'armR', x: 0.27, y: 0.52, z: 0.44 });
  // left arm
  b.pivot('armL', -0.25, 0.84, 0);
  b.cyl(0.065, 0.06, 0.32, C.tan, { ch: 'armL', x: -0.27, y: 0.68 });
  b.sph(0.07, C.skin, { ch: 'armL', x: -0.27, y: 0.5 }, 6, 5);
  // carried resources
  b.sph(0.18, 0xa98252, { ch: 'carryGold', y: 0.82, z: -0.27, sy: 1.1 }, 7, 6);
  b.ico(0.08, C.gold, { ch: 'carryGold', x: 0.04, y: 1.0, z: -0.24 });
  b.ico(0.06, C.gold, { ch: 'carryGold', x: -0.06, y: 0.98, z: -0.2 });
  for (let i = 0; i < 3; i++) {
    b.cyl(0.065, 0.065, 0.62, i === 1 ? 0x9a6a3a : C.wood, { ch: 'carryWood', x: 0, y: 0.92 + (i % 2) * 0.1, z: -0.26 + (i - 1) * 0.11, rz: PI / 2 }, 6);
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.4 };
}

function sword(b, ch, hx, hy, hz, ang, len = 0.7) {
  // blade pointing up/forward from the hand, rotated around x by ang
  const cy = Math.cos(ang), sz = Math.sin(ang);
  b.box(0.07, len, 0.025, 0xe6edf5, { ch, x: hx, y: hy + cy * (len / 2 + 0.08), z: hz + sz * (len / 2 + 0.08), rx: ang });
  b.box(0.24, 0.045, 0.06, C.gold, { ch, x: hx, y: hy + cy * 0.07, z: hz + sz * 0.07, rx: ang });
  b.sph(0.04, C.gold, { ch, x: hx, y: hy - cy * 0.08, z: hz - sz * 0.08 }, 5, 4);
}
function roundShield(b, ch, x, y, z, r = 0.3) {
  b.cyl(r + 0.03, r + 0.03, 0.04, C.metalD, { ch, x: x + 0.01, y, z, rz: PI / 2 }, 12);
  b.cyl(r, r, 0.05, C.cloth, { ch, x: x - 0.01, y, z, rz: PI / 2, team: true, shade: 0 }, 12);
  b.box(0.02, r * 1.6, 0.08, C.gold, { ch, x: x - 0.04, y, z });
  b.sph(0.07, C.metal, { ch, x: x - 0.04, y, z }, 6, 5);
}

export function swordsman() {
  const b = new MB();
  legs(b, { col: C.metalD, boot: C.boot, hip: 0.5 });
  b.cyl(0.24, 0.28, 0.5, C.metal, { y: 0.76 });
  b.box(0.34, 0.52, 0.04, C.cloth, { y: 0.68, z: 0.26, team: true });
  b.box(0.34, 0.52, 0.04, C.cloth, { y: 0.68, z: -0.26, team: true });
  b.cyl(0.285, 0.285, 0.07, C.leather, { y: 0.54 });
  b.sph(0.14, C.metal, { x: -0.3, y: 0.98, sy: 0.75 }, 7, 5);
  b.sph(0.14, C.metal, { x: 0.3, y: 0.98, sy: 0.75 }, 7, 5);
  b.sph(0.19, C.skin, { y: 1.16 }, 9, 7);
  eyes(b, 1.17, 0.17, 0.065);
  b.cyl(0.215, 0.225, 0.2, C.metal, { y: 1.27 }, 10);
  b.sph(0.215, C.metal, { y: 1.36, sy: 0.6 }, 10, 6);
  b.box(0.04, 0.16, 0.05, C.metal, { y: 1.18, z: 0.21 });
  b.box(0.06, 0.12, 0.34, C.cloth, { y: 1.5, team: true });
  b.pivot('armR', 0.31, 0.95, 0);
  b.cyl(0.075, 0.065, 0.34, C.metal, { ch: 'armR', x: 0.32, y: 0.78 });
  b.sph(0.075, C.leather, { ch: 'armR', x: 0.32, y: 0.58 }, 6, 5);
  sword(b, 'armR', 0.32, 0.58, 0.04, 0.9);
  b.pivot('armL', -0.31, 0.95, 0);
  b.cyl(0.075, 0.065, 0.34, C.metal, { ch: 'armL', x: -0.32, y: 0.78 });
  roundShield(b, 'armL', -0.42, 0.7, 0.08, 0.3);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.6 };
}

export function bowman() {
  const b = new MB();
  legs(b, { col: 0x5a4a32, boot: C.boot, hip: 0.48 });
  b.cyl(0.2, 0.25, 0.46, C.green, { y: 0.72 });
  b.cyl(0.255, 0.255, 0.06, C.leather, { y: 0.52 });
  b.box(0.42, 0.62, 0.04, C.cloth, { y: 0.78, z: -0.25, rx: 0.12, team: true });
  b.sph(0.2, C.skin, { y: 1.1, z: 0.02 }, 9, 7);
  eyes(b, 1.12, 0.18, 0.065);
  b.sph(0.235, C.cloth, { y: 1.15, z: -0.04, team: true }, 9, 7);
  b.cone(0.13, 0.26, C.cloth, { y: 1.3, z: -0.2, rx: -1.1, team: true }, 7);
  b.cyl(0.075, 0.075, 0.46, C.leather, { x: 0.12, y: 0.95, z: -0.22, rz: 0.35 }, 7);
  for (let i = 0; i < 3; i++) b.box(0.03, 0.09, 0.05, i === 1 ? C.red : C.white, { x: 0.05 + i * 0.04, y: 1.22, z: -0.22 + (i - 1) * 0.03, rz: 0.35 });
  b.pivot('armL', -0.25, 0.92, 0);
  b.cyl(0.062, 0.055, 0.36, C.green, { ch: 'armL', x: -0.24, y: 0.9, z: 0.17, rx: PI / 2 });
  b.sph(0.065, C.skin, { ch: 'armL', x: -0.24, y: 0.9, z: 0.36 }, 6, 5);
  b.tor(0.4, 0.028, C.woodD, { ch: 'armL', x: -0.24, y: 0.9, z: -0.04, rz: -PI / 2, ry: -PI / 2, order: 'YXZ' }, PI, 4, 12);
  b.box(0.012, 0.8, 0.012, 0xf5f0e0, { ch: 'armL', x: -0.24, y: 0.9, z: -0.04 });
  b.pivot('armR', 0.25, 0.92, 0);
  b.cyl(0.062, 0.055, 0.32, C.green, { ch: 'armR', x: 0.24, y: 0.88, z: 0.08, rx: 1.2 });
  b.sph(0.065, C.skin, { ch: 'armR', x: 0.2, y: 0.82, z: 0.22 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.55 };
}

// Priester: white and gold robes, a staff with a sun disc.
export function priest() {
  const b = new MB();
  b.cone(0.36, 1.0, C.cloth, { y: 0.5, shade: 0.3 }, 10);
  b.cone(0.3, 0.75, C.cloth, { y: 0.5, z: 0.06, team: true, shade: 0.3 }, 10);
  b.box(0.1, 0.8, 0.02, C.gold, { y: 0.55, z: 0.29, rx: -0.3 });
  b.cyl(0.15, 0.19, 0.32, C.cloth, { y: 1.06 });
  b.cyl(0.25, 0.25, 0.04, C.gold, { y: 1.0 });
  b.sph(0.18, C.skin, { y: 1.33 }, 9, 7);
  eyes(b, 1.35, 0.16, 0.06);
  b.sph(0.2, C.cloth, { y: 1.38, z: -0.05, sy: 1.05 }, 9, 7); // hood
  b.box(0.18, 0.12, 0.06, 0xdcdcdc, { y: 1.2, z: 0.14 }); // beard
  b.pivot('armR', 0.2, 1.12, 0);
  b.cyl(0.06, 0.05, 0.34, C.cloth, { ch: 'armR', x: 0.24, y: 0.96 });
  b.sph(0.06, C.skin, { ch: 'armR', x: 0.25, y: 0.78 }, 6, 5);
  b.cyl(0.025, 0.025, 1.45, C.wood, { ch: 'armR', x: 0.27, y: 0.95, z: 0.06 }, 5);
  b.tor(0.11, 0.025, C.gold, { ch: 'armR', x: 0.27, y: 1.72, z: 0.06 }, PI * 2, 4, 10);
  b.pivot('flame', 0.27, 1.72, 0.06);
  b.sph(0.07, 0xfff3a0, { ch: 'flame', x: 0.27, y: 1.72, z: 0.06 }, 7, 5);
  b.pivot('armL', -0.2, 1.12, 0);
  b.cyl(0.06, 0.05, 0.34, C.cloth, { ch: 'armL', x: -0.24, y: 0.96 });
  b.box(0.16, 0.2, 0.05, 0x8a2a2a, { ch: 'armL', x: -0.25, y: 0.8, z: 0.1 }); // prayer book
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.6 };
}

// Tovenaarsleerling: young mage in a starry robe and a floppy pointed hat.
export function apprentice() {
  const b = new MB();
  b.cone(0.34, 0.95, 0x3a4fa8, { y: 0.48, shade: 0.35 }, 10);
  for (let i = 0; i < 5; i++) b.sph(0.025, 0xfff3a0, { x: Math.cos(i * 1.7) * 0.22, y: 0.3 + i * 0.1, z: Math.sin(i * 1.7) * 0.22 }, 4, 3);
  b.cyl(0.14, 0.18, 0.3, 0x3a4fa8, { y: 1.0 });
  b.box(0.32, 0.5, 0.04, C.cloth, { y: 0.8, z: -0.2, rx: 0.15, team: true });
  b.sph(0.18, C.skin, { y: 1.27 }, 9, 7);
  eyes(b, 1.29, 0.16, 0.06);
  b.cyl(0.32, 0.32, 0.03, 0x3a4fa8, { y: 1.38 }, 12);
  b.cone(0.19, 0.55, 0x3a4fa8, { y: 1.66, z: -0.04, rx: -0.25 }, 10);
  b.cyl(0.2, 0.2, 0.05, C.cloth, { y: 1.42, team: true }, 10);
  b.sph(0.04, 0xfff3a0, { y: 1.9, z: -0.14 }, 5, 4);
  b.pivot('armR', 0.19, 1.08, 0);
  b.cyl(0.055, 0.05, 0.32, 0x3a4fa8, { ch: 'armR', x: 0.22, y: 0.93 });
  b.sph(0.055, C.skin, { ch: 'armR', x: 0.23, y: 0.76 }, 6, 5);
  b.cyl(0.02, 0.025, 0.7, C.woodD, { ch: 'armR', x: 0.24, y: 0.8, z: 0.14, rx: 0.5 }, 5);
  b.pivot('flame', 0.24, 1.08, 0.33);
  b.ico(0.07, 0x9fe8ff, { ch: 'flame', x: 0.24, y: 1.1, z: 0.32 });
  b.pivot('armL', -0.19, 1.08, 0);
  b.cyl(0.055, 0.05, 0.32, 0x3a4fa8, { ch: 'armL', x: -0.22, y: 0.93 });
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.6 };
}

export function knight() {
  const b = new MB();
  const hc = C.horse;
  b.sph(0.4, hc, { y: 1.0, sx: 0.78, sy: 0.78, sz: 1.5 }, 10, 8);
  b.box(0.66, 0.36, 1.1, C.cloth, { y: 0.86, team: true, shade: 0.3 });
  b.box(0.68, 0.06, 1.12, C.gold, { y: 1.05 });
  b.box(0.27, 0.62, 0.32, hc, { y: 1.38, z: 0.56, rx: -0.55 });
  b.box(0.25, 0.27, 0.52, hc, { y: 1.68, z: 0.82, rx: 0.45 });
  b.box(0.2, 0.18, 0.2, 0xd8cfc0, { y: 1.58, z: 1.04, rx: 0.45 });
  b.box(0.07, 0.5, 0.26, 0x4a3420, { y: 1.5, z: 0.48, rx: -0.55 });
  b.cone(0.05, 0.16, hc, { x: -0.08, y: 1.9, z: 0.7 }, 4);
  b.cone(0.05, 0.16, hc, { x: 0.08, y: 1.9, z: 0.7 }, 4);
  eyes(b, 1.76, 0.92, 0.13);
  b.cone(0.1, 0.62, 0x4a3420, { y: 0.98, z: -0.78, rx: -2.4 }, 6);
  const legPos = [['legFL', -0.18, 0.5], ['legFR', 0.18, 0.5], ['legBL', -0.18, -0.48], ['legBR', 0.18, -0.48]];
  for (const [ch, x, z] of legPos) {
    b.pivot(ch, x, 0.78, z);
    b.cyl(0.075, 0.06, 0.7, hc, { ch, x, y: 0.43, z }, 6);
    b.cyl(0.075, 0.09, 0.12, 0x3a2a1a, { ch, x, y: 0.06, z }, 6);
  }
  // rider
  b.box(0.12, 0.42, 0.34, C.metalD, { x: -0.3, y: 1.12, z: 0.06 });
  b.box(0.12, 0.42, 0.34, C.metalD, { x: 0.3, y: 1.12, z: 0.06 });
  b.cyl(0.22, 0.26, 0.5, C.metal, { y: 1.55 });
  b.box(0.32, 0.4, 0.04, C.cloth, { y: 1.5, z: 0.24, team: true });
  b.sph(0.14, C.metal, { x: -0.28, y: 1.78, sy: 0.75 }, 7, 5);
  b.sph(0.14, C.metal, { x: 0.28, y: 1.78, sy: 0.75 }, 7, 5);
  b.sph(0.18, C.skin, { y: 1.95 }, 9, 7);
  b.cyl(0.2, 0.21, 0.26, C.metal, { y: 2.02 }, 10);
  b.sph(0.2, C.metal, { y: 2.14, sy: 0.55 }, 10, 6);
  b.box(0.3, 0.035, 0.04, C.eye, { y: 2.0, z: 0.2 });
  b.cone(0.08, 0.36, C.cloth, { y: 2.38, z: -0.06, rx: -0.4, team: true }, 6);
  b.pivot('armR', 0.3, 1.74, 0);
  b.cyl(0.07, 0.06, 0.32, C.metal, { ch: 'armR', x: 0.32, y: 1.58 });
  sword(b, 'armR', 0.32, 1.4, 0.06, 1.0, 0.8);
  b.pivot('armL', -0.3, 1.74, 0);
  b.cyl(0.07, 0.06, 0.32, C.metal, { ch: 'armL', x: -0.32, y: 1.58 });
  roundShield(b, 'armL', -0.42, 1.48, 0.1, 0.27);
  return { ch: b.build(), rig: 'rider', scale: 1.0, height: 2.4 };
}

export function champion() {
  const b = new MB();
  legs(b, { col: C.metal, boot: C.metalD, hip: 0.52, sep: 0.13, r: 0.1 });
  b.cyl(0.27, 0.31, 0.54, C.metal, { y: 0.8 });
  b.cyl(0.29, 0.29, 0.06, C.gold, { y: 1.04 });
  b.box(0.36, 0.5, 0.04, C.cloth, { y: 0.7, z: 0.29, team: true });
  b.sph(0.08, C.gold, { y: 0.86, z: 0.31 }, 6, 5);
  b.cyl(0.32, 0.32, 0.08, C.leather, { y: 0.56 });
  b.box(0.44, 0.7, 0.04, 0x8c8c8c, { y: 0.72, z: -0.31, rx: 0.18, team: true, shade: 0.5 });
  b.sph(0.18, C.metal, { x: -0.34, y: 1.07, sy: 0.8 }, 8, 6);
  b.sph(0.18, C.metal, { x: 0.34, y: 1.07, sy: 0.8 }, 8, 6);
  b.cyl(0.19, 0.19, 0.04, C.gold, { x: -0.34, y: 1.04 }, 8);
  b.cyl(0.19, 0.19, 0.04, C.gold, { x: 0.34, y: 1.04 }, 8);
  b.sph(0.2, C.skin, { y: 1.27 }, 10, 8);
  eyes(b, 1.29, 0.18, 0.07);
  b.box(0.2, 0.1, 0.08, 0xcfa36a, { y: 1.16, z: 0.15 });
  b.cyl(0.23, 0.23, 0.12, C.gold, { y: 1.42 }, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    b.cone(0.05, 0.14, C.gold, { x: Math.sin(a) * 0.2, y: 1.54, z: Math.cos(a) * 0.2 }, 4);
  }
  b.pivot('armR', 0.36, 1.05, 0);
  b.cyl(0.09, 0.08, 0.38, C.metal, { ch: 'armR', x: 0.38, y: 0.85 });
  b.sph(0.09, C.metalD, { ch: 'armR', x: 0.38, y: 0.63 }, 6, 5);
  // warhammer
  b.cyl(0.035, 0.035, 1.0, C.woodD, { ch: 'armR', x: 0.38, y: 0.63 + 0.22, z: 0.22, rx: 0.75 }, 6);
  b.box(0.22, 0.24, 0.42, C.metalD, { ch: 'armR', x: 0.38, y: 0.63 + 0.58, z: 0.56, rx: 0.75 });
  b.box(0.24, 0.07, 0.44, C.gold, { ch: 'armR', x: 0.38, y: 0.63 + 0.58, z: 0.56, rx: 0.75 });
  b.pivot('armL', -0.36, 1.05, 0);
  b.cyl(0.09, 0.08, 0.38, C.metal, { ch: 'armL', x: -0.38, y: 0.85 });
  b.sph(0.09, C.metalD, { ch: 'armL', x: -0.38, y: 0.63 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: 1.3, height: 2.2, hero: true };
}

// Hofmagiër: a court wizard in a red and gold robe with a long beard and a flaming staff.
export function archmage() {
  const b = new MB();
  b.cone(0.42, 1.15, 0x9a2a2a, { y: 0.58, shade: 0.35 }, 12);
  b.cone(0.36, 0.85, C.cloth, { y: 0.6, z: 0.07, team: true, shade: 0.3 }, 10);
  for (let i = 0; i < 6; i++) b.sph(0.03, C.gold, { x: Math.cos(i * 1.1) * 0.3, y: 0.25 + i * 0.12, z: Math.sin(i * 1.1) * 0.3 }, 4, 3);
  b.cyl(0.17, 0.22, 0.4, 0x9a2a2a, { y: 1.25 });
  b.cyl(0.3, 0.3, 0.05, C.gold, { y: 1.08 }, 12);
  b.sph(0.19, C.skin, { y: 1.58 }, 9, 7);
  eyes(b, 1.6, 0.17, 0.065);
  b.cone(0.17, 0.5, 0xececec, { y: 1.32, z: 0.12, rx: PI, shade: 0.1 }, 8); // long beard
  b.cyl(0.36, 0.36, 0.04, 0x9a2a2a, { y: 1.72 }, 12);
  b.cone(0.22, 0.7, 0x9a2a2a, { y: 2.08, z: -0.05, rx: -0.15 }, 10);
  b.cyl(0.23, 0.23, 0.06, C.gold, { y: 1.76 }, 10);
  b.pivot('armR', 0.24, 1.38, 0);
  b.cyl(0.07, 0.06, 0.4, 0x9a2a2a, { ch: 'armR', x: 0.28, y: 1.18 });
  b.sph(0.07, C.skin, { ch: 'armR', x: 0.29, y: 0.97 }, 6, 5);
  b.cyl(0.03, 0.035, 1.8, C.woodD, { ch: 'armR', x: 0.31, y: 1.15, z: 0.08 }, 6);
  b.tor(0.1, 0.03, C.gold, { ch: 'armR', x: 0.31, y: 2.08, z: 0.08 }, PI * 2, 4, 10);
  b.pivot('flame', 0.31, 2.12, 0.08);
  b.sph(0.11, 0xff8a2a, { ch: 'flame', x: 0.31, y: 2.12, z: 0.08, sy: 1.4 }, 7, 6);
  b.sph(0.06, 0xfff0a0, { ch: 'flame', x: 0.31, y: 2.1, z: 0.12 }, 6, 4);
  b.pivot('armL', -0.24, 1.38, 0);
  b.cyl(0.07, 0.06, 0.4, 0x9a2a2a, { ch: 'armL', x: -0.28, y: 1.18 });
  b.sph(0.07, C.skin, { ch: 'armL', x: -0.29, y: 0.97 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.15, height: 2.3, hero: true };
}

// Sterrenzieneres: a stargazer in a midnight-blue gown full of stars, with a brass telescope staff.
export function stargazer() {
  const b = new MB();
  b.cone(0.42, 1.1, 0x1e2a6a, { y: 0.55, shade: 0.35 }, 12);
  for (let i = 0; i < 9; i++) b.sph(0.025, 0xfff3a0, { x: Math.cos(i * 2.3) * (0.2 + (i % 3) * 0.05), y: 0.2 + i * 0.09, z: Math.sin(i * 2.3) * (0.2 + (i % 3) * 0.05) + 0.05 }, 4, 3);
  b.box(0.36, 0.7, 0.04, C.cloth, { y: 0.75, z: 0.26, rx: -0.25, team: true });
  b.cyl(0.15, 0.2, 0.4, 0x1e2a6a, { y: 1.22 });
  b.sph(0.11, 0x2a3a8a, { x: -0.19, y: 1.36, sy: 0.7 }, 7, 5);
  b.sph(0.11, 0x2a3a8a, { x: 0.19, y: 1.36, sy: 0.7 }, 7, 5);
  b.sph(0.17, C.skin, { y: 1.56 }, 9, 7);
  eyes(b, 1.58, 0.16, 0.06);
  b.sph(0.2, 0xe8b04a, { y: 1.62, z: -0.06, sy: 0.95 }, 9, 7); // golden hair
  b.cone(0.1, 0.4, 0xe8b04a, { y: 1.35, z: -0.18, rx: PI + 0.2 }, 7);
  b.tor(0.15, 0.025, C.gold, { y: 1.74, rx: PI / 2 }, PI * 2, 4, 12);
  b.pivot('glow', 0, 1.86, 0.02);
  b.ico(0.06, 0xfff3a0, { ch: 'glow', y: 1.86, z: 0.02 });
  b.pivot('armR', 0.2, 1.36, 0);
  b.cyl(0.05, 0.045, 0.36, 0x1e2a6a, { ch: 'armR', x: 0.24, y: 1.18 });
  b.cyl(0.025, 0.025, 1.6, C.gold, { ch: 'armR', x: 0.27, y: 1.0, z: 0.08 }, 6);
  b.cyl(0.06, 0.045, 0.4, C.gold, { ch: 'armR', x: 0.27, y: 1.85, z: 0.2, rx: 0.9 }, 8); // telescope
  b.pivot('flame', 0.27, 1.98, 0.36);
  b.sph(0.045, 0x9fe8ff, { ch: 'flame', x: 0.27, y: 1.98, z: 0.36 }, 6, 4);
  b.pivot('armL', -0.2, 1.36, 0);
  b.cyl(0.05, 0.045, 0.36, 0x1e2a6a, { ch: 'armL', x: -0.24, y: 1.18 });
  return { ch: b.build(), rig: 'archer', scale: 1.15, height: 2.2, hero: true };
}

// Levende vogelverschrikker: straw stuffed in old clothes, a sack head with glowing eyes and a pitchfork.
export function scarecrow() {
  const b = new MB();
  b.cyl(0.05, 0.05, 0.6, C.woodD, { y: 0.3 }, 5); // the pole it stands on
  b.cyl(0.04, 0.03, 0.18, C.straw, { x: -0.08, y: 0.12 }, 4);
  b.cyl(0.04, 0.03, 0.18, C.straw, { x: 0.08, y: 0.12, rz: 0.3 }, 4);
  b.cyl(0.24, 0.28, 0.62, 0x7a5a8a, { y: 0.9 }); // patched coat
  b.box(0.12, 0.12, 0.02, 0xc23b2b, { x: 0.1, y: 0.95, z: 0.27 });
  b.box(0.1, 0.08, 0.02, C.green, { x: -0.12, y: 0.78, z: 0.27 });
  b.cyl(0.29, 0.29, 0.06, C.straw, { y: 0.6 }, 8);
  for (let i = 0; i < 6; i++) b.cone(0.03, 0.14, C.straw, { x: Math.cos(i) * 0.26, y: 0.53, z: Math.sin(i) * 0.26, rx: PI }, 3);
  b.sph(0.22, 0xcfae78, { y: 1.42, sy: 1.05 }, 9, 7); // sack head
  b.box(0.18, 0.02, 0.02, 0x3e2a1a, { y: 1.34, z: 0.21 }); // stitched mouth
  b.pivot('glow', 0, 1.47, 0.2);
  b.sph(0.04, 0xffb02a, { ch: 'glow', x: -0.08, y: 1.47, z: 0.2 }, 5, 4);
  b.sph(0.04, 0xffb02a, { ch: 'glow', x: 0.08, y: 1.47, z: 0.2 }, 5, 4);
  b.cyl(0.36, 0.36, 0.03, 0x6a4a2a, { y: 1.6 }, 10);
  b.cone(0.2, 0.32, 0x6a4a2a, { y: 1.76, rz: 0.2 }, 8);
  b.box(0.4, 0.06, 0.06, C.cloth, { y: 1.62, team: true });
  b.pivot('armR', 0.26, 1.1, 0);
  b.cyl(0.06, 0.05, 0.4, 0x7a5a8a, { ch: 'armR', x: 0.3, y: 0.92 });
  b.cone(0.05, 0.12, C.straw, { ch: 'armR', x: 0.31, y: 0.68, rx: PI }, 4);
  b.cyl(0.025, 0.025, 1.3, C.wood, { ch: 'armR', x: 0.32, y: 0.75, z: 0.12, rx: 0.3 }, 5);
  for (const dx of [-0.06, 0, 0.06]) b.cyl(0.012, 0.012, 0.25, C.metalD, { ch: 'armR', x: 0.32 + dx, y: 1.45, z: 0.33, rx: 0.3 }, 3);
  b.pivot('armL', -0.26, 1.1, 0);
  b.cyl(0.06, 0.05, 0.4, 0x7a5a8a, { ch: 'armL', x: -0.3, y: 0.92 });
  b.cone(0.05, 0.12, C.straw, { ch: 'armL', x: -0.31, y: 0.68, rx: PI }, 4);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.8 };
}

// Runenwachter: a blocky stone golem with glowing blue runes.
export function runeGuardian() {
  const b = new MB();
  const st = 0x8a8f96, stD = 0x60656c, rune = 0x6fd8ff;
  b.pivot('legL', -0.22, 0.6, 0).pivot('legR', 0.22, 0.6, 0);
  for (const [ch, x] of [['legL', -0.22], ['legR', 0.22]]) {
    b.box(0.3, 0.55, 0.34, stD, { ch, x, y: 0.32 });
    b.box(0.36, 0.14, 0.44, st, { ch, x, y: 0.07, z: 0.04 });
  }
  b.box(0.9, 0.8, 0.6, st, { y: 1.05 });
  b.box(0.72, 0.3, 0.5, stD, { y: 0.62 });
  b.dod(0.24, st, { y: 1.62, z: 0.05 });
  b.box(0.5, 0.06, 0.03, C.cloth, { y: 1.42, z: 0.31, team: true });
  b.pivot('glow', 0, 1.1, 0.31);
  for (const [x, y, w, h] of [[0, 1.15, 0.06, 0.4], [-0.15, 1.2, 0.18, 0.05], [0.15, 1.0, 0.18, 0.05], [-0.25, 0.95, 0.05, 0.2]]) b.box(w, h, 0.02, rune, { ch: 'glow', x, y, z: 0.31 });
  b.box(0.08, 0.04, 0.02, rune, { ch: 'glow', x: -0.07, y: 1.66, z: 0.25 });
  b.box(0.08, 0.04, 0.02, rune, { ch: 'glow', x: 0.07, y: 1.66, z: 0.25 });
  for (const [ch, s] of [['armL', -1], ['armR', 1]]) {
    b.pivot(ch, s * 0.55, 1.35, 0);
    b.dod(0.22, stD, { ch, x: s * 0.6, y: 1.35 });
    b.box(0.26, 0.6, 0.26, st, { ch, x: s * 0.62, y: 0.95 });
    b.box(0.34, 0.3, 0.34, stD, { ch, x: s * 0.62, y: 0.55 });
    b.box(0.04, 0.2, 0.02, rune, { ch, x: s * 0.62, y: 0.98, z: 0.14 });
  }
  return { ch: b.build(), rig: 'human', scale: 1.15, height: 2.4 };
}

export function bandit(big = false) {
  const b = new MB();
  const cloak = 0x6b5a46;
  legs(b, { col: 0x4b3c2c, boot: C.boot, hip: 0.48, sep: big ? 0.14 : 0.11, r: big ? 0.11 : 0.085 });
  if (big) {
    b.sph(0.36, C.skin, { y: 0.82, sy: 0.9 }, 9, 7);
    b.cyl(0.37, 0.37, 0.1, C.leather, { y: 0.6 });
    b.box(0.5, 0.06, 0.06, C.leather, { y: 0.9, z: 0.3, rz: 0.6 });
    b.sph(0.16, C.skin, { x: -0.4, y: 1.06 }, 7, 6);
    b.sph(0.16, C.skin, { x: 0.4, y: 1.06 }, 7, 6);
    b.sph(0.2, C.skin, { y: 1.3 }, 9, 7);
    eyes(b, 1.33, 0.18, 0.07);
    b.sph(0.22, C.cloth, { y: 1.36, sy: 0.75, team: true }, 9, 6);
    b.box(0.34, 0.08, 0.05, C.eye, { y: 1.31, z: 0.17 });
    b.cone(0.06, 0.2, 0xe8e0d0, { x: -0.18, y: 1.52, rz: 0.6 }, 5);
    b.cone(0.06, 0.2, 0xe8e0d0, { x: 0.18, y: 1.52, rz: -0.6 }, 5);
  } else {
    b.cyl(0.21, 0.26, 0.46, C.leather, { y: 0.71 });
    b.box(0.46, 0.6, 0.04, C.cloth, { y: 0.72, z: -0.25, rx: 0.12, team: true });
    b.sph(0.19, C.skin, { y: 1.08 }, 9, 7);
    eyes(b, 1.1, 0.17, 0.065);
    b.box(0.3, 0.1, 0.06, cloak, { y: 1.01, z: 0.15 });
    b.sph(0.225, C.cloth, { y: 1.13, z: -0.03, team: true }, 9, 7);
    b.cone(0.16, 0.3, C.cloth, { y: 1.34, z: -0.08, rx: -0.3, team: true }, 7);
  }
  const ax = big ? 0.44 : 0.27, ay = big ? 1.06 : 0.86;
  b.pivot('armR', ax, ay, 0);
  b.cyl(big ? 0.1 : 0.06, big ? 0.09 : 0.055, 0.34, big ? C.skin : C.leather, { ch: 'armR', x: ax, y: ay - 0.17 });
  b.sph(big ? 0.1 : 0.065, C.skin, { ch: 'armR', x: ax, y: ay - 0.36 }, 6, 5);
  if (big) {
    b.cyl(0.035, 0.035, 0.95, C.woodD, { ch: 'armR', x: ax, y: ay - 0.15, z: 0.2, rx: 0.7 }, 6);
    b.cyl(0.26, 0.26, 0.05, C.metal, { ch: 'armR', x: ax, y: ay + 0.18, z: 0.55, rz: PI / 2, sz: 0.6 }, 10);
  } else {
    b.cyl(0.05, 0.08, 0.55, C.wood, { ch: 'armR', x: ax, y: ay - 0.15, z: 0.16, rx: 0.9 }, 6);
  }
  b.pivot('armL', -ax, ay, 0);
  b.cyl(big ? 0.1 : 0.06, big ? 0.09 : 0.055, 0.34, big ? C.skin : C.leather, { ch: 'armL', x: -ax, y: ay - 0.17 });
  b.sph(big ? 0.1 : 0.065, C.skin, { ch: 'armL', x: -ax, y: ay - 0.36 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: big ? 1.3 : 1.0, height: big ? 2.1 : 1.5 };
}

// The old dragon of the nest (and, smaller and green, the young dragon that hatches from its egg).
// Four legs, a long neck, horns, a tail and two wings on their own channels so they can flap.
function dragonBody(young, pal = null) {
  const b = new MB();
  const s = young ? 0.55 : 1;
  const sc = pal ? pal.sc : young ? 0x4fa04a : 0xa8452c, scD = pal ? pal.scD : young ? 0x2f6e34 : 0x6e2a1c, belly = pal ? pal.belly : young ? 0xd8d08a : 0xe0b060, horn = 0xf0e6c8;
  b.sph(0.62 * s, sc, { y: 1.0 * s, sx: 0.95, sy: 0.85, sz: 1.5 }, 10, 8);                 // body
  b.sph(0.46 * s, belly, { y: 0.82 * s, z: 0.15 * s, sx: 0.9, sy: 0.6, sz: 1.3 }, 9, 6);   // belly
  for (let i = 0; i < 6; i++) b.cone(0.1 * s, 0.26 * s, scD, { y: (1.5 - i * 0.04) * s, z: (0.5 - i * 0.28) * s, rx: -0.3 }, 4); // spines
  b.cyl(0.18 * s, 0.26 * s, 0.9 * s, sc, { y: 1.45 * s, z: 0.85 * s, rx: 0.75 }, 8);       // neck
  b.sph(0.27 * s, sc, { y: 1.85 * s, z: 1.22 * s, sz: 1.35 }, 9, 7);                       // head
  b.box(0.3 * s, 0.16 * s, 0.4 * s, sc, { y: 1.76 * s, z: 1.5 * s });                      // snout
  b.box(0.26 * s, 0.05 * s, 0.3 * s, 0xf2efe4, { y: 1.67 * s, z: 1.52 * s });              // teeth
  for (const x of [-0.12, 0.12]) {
    b.cone(0.05 * s, 0.38 * s, horn, { x: x * s, y: 2.08 * s, z: 1.05 * s, rx: -0.8, rz: x * 2 }, 5);
    b.sph(0.05 * s, 0xffc23a, { ch: 'glowEye' + (x < 0 ? 'L' : 'R'), x: x * s, y: 1.92 * s, z: 1.42 * s }, 5, 4);
  }
  b.cone(0.22 * s, 1.6 * s, sc, { y: 0.95 * s, z: -1.5 * s, rx: -1.75 }, 7);               // tail
  b.cone(0.12 * s, 0.3 * s, scD, { y: 0.92 * s, z: -2.3 * s, rx: -1.75 }, 4);
  const L = [['legFL', -0.36, 0.5], ['legFR', 0.36, 0.5], ['legBL', -0.38, -0.45], ['legBR', 0.38, -0.45]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x * s, 0.8 * s, z * s);
    b.cyl(0.13 * s, 0.1 * s, 0.8 * s, scD, { ch, x: x * s, y: 0.4 * s, z: z * s }, 6);
    b.box(0.24 * s, 0.08 * s, 0.3 * s, scD, { ch, x: x * s, y: 0.04 * s, z: (z + 0.08) * s });
  }
  for (const [ch, side] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, side * 0.45 * s, 1.35 * s, 0.1 * s);
    b.box(1.2 * s, 0.06 * s, 0.9 * s, scD, { ch, x: side * 1.05 * s, y: 1.42 * s, z: 0, rz: side * 0.15 });
    b.box(0.9 * s, 0.05 * s, 0.7 * s, sc, { ch, x: side * 1.95 * s, y: 1.55 * s, z: -0.15 * s, rz: side * 0.15 });
    b.cyl(0.04 * s, 0.03 * s, 2.2 * s, scD, { ch, x: side * 1.45 * s, y: 1.5 * s, z: 0.42 * s, rz: Math.PI / 2 - side * 0.15 }, 5);
  }
  return b.build();
}
export function dragon() { return { ch: dragonBody(false), rig: 'quad', scale: 1.15, height: 3.2 }; }
export function dragonSky() { return { ch: dragonBody(false), rig: 'flyer', scale: 1.15, height: 3.2 }; }
export function youngDragon() { return { ch: dragonBody(true), rig: 'flyer', scale: 1.1, height: 2.0 }; }
// Asvleugel (missie 8): the oldest dragon of Ember, grey as ash, with embers still glowing in her belly
export function ashwing() { return { ch: dragonBody(false, { sc: 0x4c4744, scD: 0x2a2523, belly: 0xff7a26 }), rig: 'quad', scale: 1.25, height: 3.4 }; }
// Sibrand's ash vulture (missie 8): a bald, pale neck, ragged grey wings and a hooked beak
export function asgier() {
  const b = new MB();
  const gr = 0x5e5a58, grD = 0x3a3634, pale = 0xd8cfc4;
  b.sph(0.26, gr, { sz: 1.4, sy: 0.85 }, 8, 6);                                      // body
  b.sph(0.2, grD, { y: 0.06, z: 0.12, sx: 1.25, sy: 0.6 }, 7, 5);                    // ruff
  b.cyl(0.05, 0.07, 0.26, pale, { y: 0.12, z: 0.3, rx: 1.0 }, 6);                    // bald neck
  b.sph(0.09, pale, { y: 0.2, z: 0.44 }, 7, 5);                                      // head
  b.cone(0.04, 0.14, 0xe0b040, { y: 0.17, z: 0.56, rx: PI / 2 + 0.5 }, 4);           // hooked beak
  b.sph(0.022, 0xd8f0ff, { ch: 'glowEyeL', x: -0.05, y: 0.24, z: 0.5 }, 4, 3);       // pale, moonlit eyes
  b.sph(0.022, 0xd8f0ff, { ch: 'glowEyeR', x: 0.05, y: 0.24, z: 0.5 }, 4, 3);
  b.box(0.28, 0.03, 0.26, grD, { y: 0.0, z: -0.42 });                                // tail
  for (const [ch, side] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, side * 0.18, 0.04, 0);
    b.box(0.6, 0.03, 0.34, gr, { ch, x: side * 0.46, y: 0.05, z: 0.0, rz: side * 0.1 });
    b.box(0.42, 0.025, 0.26, grD, { ch, x: side * 0.95, y: 0.09, z: -0.06, rz: side * 0.1 });
    for (let k = 0; k < 3; k++) b.box(0.08, 0.02, 0.16, grD, { ch, x: side * (1.1 + k * 0.06), y: 0.1, z: -0.2 - k * 0.05, rz: side * 0.1 }); // ragged ends
  }
  b.box(0.12, 0.04, 0.06, C.cloth, { y: -0.14, z: 0.04, team: true });             // a band of the Vale Wacht
  return { ch: b.build(), rig: 'flyer', scale: 1.3, height: 1.4 };
}
// the Vale Banier (missie 8): a tall pale banner with a crown on it, on a cairn of ash-grey stones
export function valeBanner() {
  const b = new MB();
  for (let i = 0; i < 7; i++) { const a = i * 0.9; b.dod(0.35 + (i % 3) * 0.1, i % 2 ? 0x8a8680 : 0x6e6a66, { x: Math.sin(a) * 0.6, y: 0.2, z: Math.cos(a) * 0.6, ry: i }); }
  b.cyl(0.07, 0.09, 4.2, 0x4a3a2a, { y: 2.1 }, 6);
  b.box(1.5, 0.06, 0.06, 0x4a3a2a, { y: 3.95 });
  b.pivot('flag', 0, 3.9, 0);
  b.box(1.4, 1.9, 0.04, 0xd8dde2, { ch: 'flag', y: 2.95, z: 0.05 });
  b.box(1.4, 0.18, 0.05, C.cloth, { ch: 'flag', y: 2.05, z: 0.05, team: true });
  for (const x of [-0.35, 0, 0.35]) b.cone(0.12, 0.34, 0x9aa4ae, { ch: 'flag', x, y: 3.25, z: 0.09 }, 4); // the pale crown
  b.box(0.85, 0.16, 0.03, 0x9aa4ae, { ch: 'flag', y: 3.0, z: 0.09 });
  b.sph(0.07, 0xe8f4ff, { ch: 'glow', y: 3.0, z: 0.12 }, 5, 4);                       // the empty spot, glowing pale
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.2 };
}
// ---------- Campaign, missie 9: Kroning ----------
// Meester Sibrand, the court astronomer: tall and thin in a robe of pale grey and night blue, a cloak full of stars,
// a long silver beard, and on his head the Vale Kroon with the Hart van de Ember in front, glowing warm. His staff
// ends in a ring with a spyglass through it: the mark on the splinter (missie 6). `bare`: after the crowning, the
// crown is off (and smashed): only his thin grey hair is left
export function sibrand(bare = false) {
  const b = new MB(), robe = 0x8e8aa8, robeD = 0x5e5a7a, night = 0x232848, pale = 0xd8dde2, heart = 0xffd98a;
  b.cone(0.44, 1.3, night, { y: 0.66, z: -0.06, shade: 0.4 }, 12);                     // the starry cloak behind
  for (let i = 0; i < 9; i++) b.sph(0.022, 0xe8eeff, { ch: 'glowStar', x: Math.sin(i * 2.4) * 0.28, y: 0.25 + (i % 5) * 0.2, z: -0.2 - Math.cos(i * 2.4) * 0.12 }, 4, 3);
  b.cone(0.36, 1.2, robe, { y: 0.62, z: 0.06, shade: 0.3 }, 10);                         // the robe
  b.cone(0.3, 0.9, C.cloth, { y: 0.5, z: 0.1, team: true, shade: 0.3 }, 10);               // (his colour, low on the robe)
  b.cyl(0.15, 0.2, 0.45, robeD, { y: 1.35 });
  b.tor(0.2, 0.035, pale, { y: 1.15, rx: PI / 2 }, PI * 2, 4, 12);                       // a pale sash
  b.sph(0.18, C.skin, { y: 1.72 }, 9, 7);
  eyes(b, 1.74, 0.16, 0.06);
  b.box(0.13, 0.03, 0.02, 0x9aa4ae, { y: 1.82, z: 0.16 });                                // stern brows
  b.cone(0.16, 0.62, 0xdfe4ea, { y: 1.42, z: 0.12, rx: PI, shade: 0.1 }, 8);             // the long silver beard
  if (bare) b.sph(0.17, 0xc4c8ce, { y: 1.78, z: -0.04, sy: 0.7 }, 8, 6);                 // thin grey hair
  else {
    // the Vale Kroon: a ring of pale points, the Hart van de Ember in front
    b.cyl(0.19, 0.19, 0.08, pale, { y: 1.92 }, 12);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; b.cone(0.04, 0.2, pale, { x: Math.sin(a) * 0.17, y: 2.04, z: Math.cos(a) * 0.17 }, 4); }
    b.dod(0.075, heart, { ch: 'glowHeart', y: 1.98, z: 0.2 });
  }
  b.pivot('armR', 0.22, 1.5, 0);
  b.cyl(0.07, 0.06, 0.44, robe, { ch: 'armR', x: 0.27, y: 1.28 });
  b.sph(0.065, C.skin, { ch: 'armR', x: 0.28, y: 1.05 }, 6, 5);
  b.cyl(0.03, 0.035, 2.0, 0x3a3450, { ch: 'armR', x: 0.3, y: 1.25, z: 0.08 }, 6);           // the staff
  b.tor(0.13, 0.025, pale, { ch: 'armR', x: 0.3, y: 2.3, z: 0.08 }, PI * 2, 4, 12);         // the ring,
  b.cyl(0.03, 0.04, 0.34, 0xb89a5a, { ch: 'armR', x: 0.3, y: 2.3, z: 0.08, rz: PI / 4 }, 6); // a spyglass through it
  b.sph(0.05, 0xcfe6ff, { ch: 'glowStar', x: 0.3, y: 2.3, z: 0.08 }, 5, 4);
  b.pivot('armL', -0.22, 1.5, 0);
  b.cyl(0.07, 0.06, 0.44, robe, { ch: 'armL', x: -0.27, y: 1.28 });
  b.sph(0.065, C.skin, { ch: 'armL', x: -0.28, y: 1.05 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.3, height: 2.9, hero: true };
}
// Sibrand's citadel over het Spiegelmeer: a rock torn out of the ground, hanging upside down in the air with pale
// crystals under it, and on top a pale keep with a tall tower and a star of light at its tip
export function citadel() {
  const b = new MB(), pale = 0xd8dce6, paleD = 0xa8aec0, slate = 0x4a4a6a, rock = 0x5a5550, rockD = 0x3e3a36;
  b.cone(2.6, 4.2, rock, { y: 3.6, rx: PI, shade: 0.5 }, 9);                              // the torn-out rock, upside down
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.dod(0.7 + (i % 3) * 0.2, i % 2 ? rock : rockD, { x: Math.sin(a) * 2.2, y: 5.4, z: Math.cos(a) * 2.2, ry: i }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.1; b.cone(0.16, 0.9 + (i % 3) * 0.4, 0xcfe6ff, { ch: 'glowCrystal', x: Math.sin(a) * 0.9, y: 1.5 - (i % 3) * 0.2, z: Math.cos(a) * 0.9, rx: PI }, 5); }
  b.cyl(2.5, 2.6, 0.5, rockD, { y: 5.8 }, 10);
  // the keep: walls, four turrets, a gate to the south
  b.box(3.0, 1.6, 3.0, pale, { y: 6.85 });
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
    b.cyl(0.42, 0.48, 2.3, pale, { x, y: 7.2, z }, 8);
    b.cone(0.55, 0.9, slate, { x, y: 8.8, z }, 8);
  }
  b.box(0.8, 1.1, 0.1, 0x2a2838, { y: 6.6, z: 1.52 });
  for (const x of [-0.8, 0.8]) b.box(0.25, 0.4, 0.06, 0xcfe6ff, { ch: 'glowWin', x, y: 7.2, z: 1.53 });
  // the tower, and the star of light at its tip, where the stolen stardust goes
  b.cyl(0.75, 0.9, 4.4, paleD, { y: 9.6 }, 10);
  for (let i = 0; i < 4; i++) b.box(0.18, 0.5, 0.06, 0xcfe6ff, { ch: 'glowWin', x: Math.sin(i * PI / 2) * 0.82, y: 9.2 + (i % 2) * 1.1, z: Math.cos(i * PI / 2) * 0.82, ry: i * PI / 2 });
  b.cone(1.0, 1.6, slate, { y: 12.6 }, 10);
  b.tor(0.4, 0.06, pale, { y: 13.7, rx: PI / 2 }, PI * 2, 4, 14);
  b.dod(0.3, 0xe8f2ff, { ch: 'glowStar', y: 13.7 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 14 };
}
// Koning Otto as Sibrand left him (missie 7): a round white teapot with blue flowers and a tiny gold crown on the lid
export function teapot() {
  const b = new MB(), por = 0xf4f2ec, blue = 0x3a62b8;
  b.sph(0.42, por, { y: 0.4, sy: 0.85, shade: 0.25 }, 12, 9);
  b.cyl(0.26, 0.3, 0.06, por, { y: 0.03 }, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.sph(0.05, blue, { x: Math.sin(a) * 0.41, y: 0.42, z: Math.cos(a) * 0.41, sy: 0.6 }, 5, 4); }
  b.cyl(0.08, 0.13, 0.5, por, { x: 0.45, y: 0.5, rz: -0.9 }, 8);                       // the spout
  b.tor(0.17, 0.04, por, { x: -0.44, y: 0.45, rz: PI / 2 }, PI * 1.4, 4, 10);            // the handle
  b.cyl(0.2, 0.26, 0.08, por, { y: 0.77 }, 12);
  b.sph(0.06, por, { y: 0.85 }, 6, 5);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; b.cone(0.03, 0.1, C.gold, { x: Math.sin(a) * 0.08, y: 0.9, z: Math.cos(a) * 0.08 }, 4); }
  b.cyl(0.09, 0.09, 0.04, C.gold, { y: 0.86 }, 10);
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.0 };
}
// Koning Otto, himself again: round, rosy and pleased, in a red mantle with an ermine collar, a big crown and a sceptre
export function otto() {
  const b = new MB(), red = 0xb8282a, erm = 0xf6f2ea;
  legs(b, { col: 0x6a2a2a, boot: 0x3a2418 });
  b.sph(0.4, red, { y: 0.9, sy: 0.95, shade: 0.3 }, 12, 9);                               // a round king
  b.cone(0.5, 1.1, red, { y: 0.62, z: -0.1, shade: 0.4 }, 12);                            // the mantle
  b.tor(0.3, 0.09, erm, { y: 1.22, rx: PI / 2 }, PI * 2, 5, 12);                         // ermine
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.sph(0.022, 0x1c1c22, { x: Math.sin(a) * 0.34, y: 1.25, z: Math.cos(a) * 0.34 }, 4, 3); }
  b.sph(0.21, C.skin, { y: 1.52 }, 9, 7);
  b.sph(0.06, 0xf0a090, { x: 0.12, y: 1.5, z: 0.16 }, 5, 4); b.sph(0.06, 0xf0a090, { x: -0.12, y: 1.5, z: 0.16 }, 5, 4); // rosy cheeks
  eyes(b, 1.56, 0.18, 0.07);
  b.sph(0.17, 0xf2f2f2, { y: 1.38, z: 0.1, sy: 0.8 }, 8, 6);                              // a round white beard
  b.cyl(0.2, 0.2, 0.14, C.gold, { y: 1.74 }, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.cone(0.05, 0.16, C.gold, { x: Math.sin(a) * 0.18, y: 1.88, z: Math.cos(a) * 0.18 }, 4); }
  b.sph(0.04, C.red, { y: 1.76, z: 0.2 }, 5, 4);
  b.pivot('armR', 0.32, 1.15, 0);
  b.cyl(0.08, 0.07, 0.4, red, { ch: 'armR', x: 0.38, y: 0.98 });
  b.sph(0.07, C.skin, { ch: 'armR', x: 0.39, y: 0.76 }, 6, 5);
  b.cyl(0.025, 0.025, 0.8, C.gold, { ch: 'armR', x: 0.4, y: 1.0, z: 0.06 }, 6);           // the sceptre
  b.sph(0.07, C.gold, { ch: 'armR', x: 0.4, y: 1.42, z: 0.06 }, 6, 5);
  b.pivot('armL', -0.32, 1.15, 0);
  b.cyl(0.08, 0.07, 0.4, red, { ch: 'armL', x: -0.38, y: 0.98 });
  b.sph(0.07, C.skin, { ch: 'armL', x: -0.39, y: 0.76 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.1, height: 2.1, hero: true };
}
// the ward across the ford to Sibrand's island: two pale pillars, and between them a curtain of shimmering light
export function valeWard() {
  const b = new MB(), pale = 0xd8dce6;
  for (const x of [-1.1, 1.1]) {
    b.cyl(0.26, 0.34, 2.8, pale, { x, y: 1.4 }, 8);
    b.cone(0.3, 0.5, 0x6a6a9a, { x, y: 3.05 }, 8);
    b.dod(0.16, 0xe8f2ff, { ch: 'glowStar', x, y: 3.45 });
  }
  for (let i = 0; i < 5; i++) b.box(0.32, 2.3, 0.05, 0xc9b8ff, { ch: 'glowWard', x: -0.75 + i * 0.37, y: 1.3 + (i % 2) * 0.1 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.6 };
}
// the Vale Kroon, fallen in the grass: a ring of pale points, and the Hart van de Ember still glowing in it
export function valeCrown() {
  const b = new MB(), pale = 0xd8dde2;
  b.cyl(0.32, 0.32, 0.12, pale, { y: 0.1, rz: 0.25 }, 14);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; b.cone(0.06, 0.3, pale, { x: Math.sin(a) * 0.29, y: 0.28 + Math.sin(a) * 0.07, z: Math.cos(a) * 0.29, rz: 0.25 }, 4); }
  b.dod(0.13, 0xffd98a, { ch: 'glowHeart', y: 0.2, z: 0.32 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 0.6 };
}
// het Hart van de Ember: the heart of the fallen star, a warm gem as big as a head, floating over a scorched stone
export function emberHeart() {
  const b = new MB();
  b.dod(0.5, 0x4a3e36, { y: 0.2, sy: 0.5 });
  b.dod(0.42, 0xffd98a, { ch: 'glowHeart', y: 1.2 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.cone(0.07, 0.4, 0xffe9b0, { ch: 'glowHeart', x: Math.sin(a) * 0.42, y: 1.2, z: Math.cos(a) * 0.42, rz: -Math.sin(a) * 1.3, rx: Math.cos(a) * 1.3 }, 4); }
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.8 };
}
// the stone on which the five peoples sign their pact: a round table of stone, a long scroll, five quills
export function pactStone() {
  const b = new MB();
  b.cyl(0.45, 0.6, 0.8, C.stoneD, { y: 0.4 }, 10);
  b.cyl(1.0, 1.0, 0.18, C.stone, { y: 0.88 }, 14);
  b.box(1.3, 0.03, 0.6, 0xf1e6cc, { y: 0.99 });
  for (const x of [-0.5, 0.5]) b.cyl(0.07, 0.07, 0.7, 0xe0d2b0, { x: x * 1.3, y: 1.02, rx: PI / 2 }, 8);
  const ink = [0x2f6bff, 0x3fd25a, 0xb06cf2, 0x2fd0d6, 0xff9a2e];
  ink.forEach((c, i) => b.cone(0.035, 0.5, c, { x: -0.55 + i * 0.27, y: 1.2, z: 0.15, rx: -0.5 }, 4));
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.3 };
}
// the dragon's nest: a ring of scorched rocks around a heap of gold and old bones
export function dragonNest() {
  const b = new MB();
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, r = 2.6 + (i % 3) * 0.2;
    b.dod(0.45 + (i % 3) * 0.15, i % 2 ? C.rockD : 0x5a504a, { x: Math.sin(a) * r, y: 0.25, z: Math.cos(a) * r, ry: i });
  }
  b.cyl(1.4, 1.7, 0.2, 0x4a3a2a, { y: 0.05 }, 12);
  for (let i = 0; i < 14; i++) { const a = i * 2.3, r = 0.3 + (i % 5) * 0.22; b.cyl(0.09, 0.09, 0.03, C.gold, { x: Math.sin(a) * r, y: 0.18 + (i % 3) * 0.04, z: Math.cos(a) * r, rx: i * 0.4 }, 6); }
  b.cyl(0.05, 0.05, 0.9, 0xeee6d2, { x: 0.9, y: 0.12, z: -0.6, rz: Math.PI / 2, ry: 0.6 }, 5);
  b.sph(0.18, 0xeee6d2, { x: -1.0, y: 0.18, z: 0.7 }, 6, 5);
  return { ch: b.build(), rig: 'static', scale: 1, height: 0.8 };
}
// the dragon egg lying on the ground (an item a hero can pick up)
export function dragonEgg() {
  const b = new MB();
  b.sph(0.22, 0x6e9a5a, { y: 0.28, sy: 1.3 }, 9, 7);
  for (let i = 0; i < 6; i++) b.sph(0.06, 0x4a7a3e, { x: Math.sin(i) * 0.18, y: 0.18 + (i % 3) * 0.12, z: Math.cos(i) * 0.18, sy: 0.5 }, 5, 4);
  b.pivot('glow', 0, 0.62, 0);
  b.ico(0.06, 0xffc23a, { ch: 'glow', y: 0.62 });
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.6 };
}

// Grommel de Brugtrol: big, hunched and mossy, with tusks, a huge nose and a club made from a bridge post
export function troll() {
  const b = new MB();
  const skin = 0x7d9468, skinD = 0x5c7050, moss = 0x4f6f34;
  legs(b, { col: skinD, boot: 0x4a3a2a, hip: 0.5, sep: 0.2, r: 0.14 });
  b.sph(0.52, skin, { y: 1.0, sy: 0.95, sz: 0.85, rx: 0.35 }, 10, 8);     // big hunched body
  b.sph(0.34, 0x8a6a46, { y: 0.66, sy: 0.6 }, 9, 6);                      // ragged loincloth
  b.sph(0.22, moss, { x: -0.2, y: 1.38, z: -0.2, sy: 0.6 }, 7, 5);       // moss on the back
  b.sph(0.18, moss, { x: 0.22, y: 1.3, z: -0.28, sy: 0.6 }, 7, 5);
  b.sph(0.27, skin, { y: 1.42, z: 0.36 }, 9, 7);                          // head, thrust forward
  b.sph(0.13, 0x8fa676, { y: 1.38, z: 0.64, sx: 0.8 }, 7, 6);             // the famous nose
  eyes(b, 1.52, 0.56, 0.11);
  b.box(0.26, 0.04, 0.06, 0x2a2a20, { y: 1.58, z: 0.56, rx: 0.2 });       // a permanent frown
  b.cone(0.035, 0.15, 0xf0ead8, { x: -0.1, y: 1.3, z: 0.56, rx: -0.3 }, 5); // tusks
  b.cone(0.035, 0.15, 0xf0ead8, { x: 0.1, y: 1.3, z: 0.56, rx: -0.3 }, 5);
  b.cone(0.07, 0.2, skinD, { x: -0.26, y: 1.6, z: 0.3, rz: 0.9 }, 5);     // ears
  b.cone(0.07, 0.2, skinD, { x: 0.26, y: 1.6, z: 0.3, rz: -0.9 }, 5);
  const ax = 0.56, ay = 1.25;
  b.pivot('armR', ax, ay, 0.1);
  b.cyl(0.13, 0.11, 0.6, skin, { ch: 'armR', x: ax, y: ay - 0.3, z: 0.1 });
  b.sph(0.14, skin, { ch: 'armR', x: ax, y: ay - 0.62, z: 0.1 }, 7, 6);
  b.cyl(0.07, 0.13, 1.0, 0x6e4b2a, { ch: 'armR', x: ax, y: ay - 0.5, z: 0.5, rx: 1.1 }, 7); // club
  b.box(0.06, 0.06, 0.14, 0x8a8a8a, { ch: 'armR', x: ax, y: ay - 0.25, z: 0.9, rx: 1.1 });  // an old nail
  b.pivot('armL', -ax, ay, 0.1);
  b.cyl(0.13, 0.11, 0.6, skin, { ch: 'armL', x: -ax, y: ay - 0.3, z: 0.1 });
  b.sph(0.14, skin, { ch: 'armL', x: -ax, y: ay - 0.62, z: 0.1 }, 7, 6);
  return { ch: b.build(), rig: 'human', scale: 1.45, height: 2.7 };
}
// the troll's toll chest, full of gold
export function tollChest() {
  const b = new MB();
  b.box(0.5, 0.3, 0.34, 0x8a5a2e, { y: 0.15 });
  b.box(0.52, 0.06, 0.36, 0x5e3b1c, { y: 0.05 });
  b.box(0.52, 0.12, 0.36, 0x9a6a3a, { y: 0.36, rx: -0.5, z: -0.08 });
  b.box(0.06, 0.32, 0.36, C.metalD, { x: -0.18, y: 0.16 });
  b.box(0.06, 0.32, 0.36, C.metalD, { x: 0.18, y: 0.16 });
  for (const [x, z] of [[-0.12, 0.02], [0.05, 0.06], [0.12, -0.04], [-0.02, -0.06]]) b.cyl(0.06, 0.06, 0.03, C.gold, { x, y: 0.32, z, rx: 0.3 }, 7);
  b.pivot('glow', 0, 0.45, 0);
  b.ico(0.08, 0xfff3a0, { ch: 'glow', y: 0.45 });
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.6 };
}

export function wolf() {
  const b = new MB();
  const fur = 0x80838c, furL = 0xb9bcc4, furD = 0x55585f;
  b.sph(0.3, fur, { y: 0.62, sx: 0.85, sy: 0.8, sz: 1.6 }, 9, 7);
  b.sph(0.26, furL, { y: 0.66, z: 0.3, sx: 0.95, sy: 0.95 }, 8, 6);
  b.sph(0.2, fur, { y: 0.84, z: 0.6 }, 8, 6);
  b.box(0.16, 0.13, 0.26, furL, { y: 0.78, z: 0.8 });
  b.sph(0.045, 0x222222, { y: 0.82, z: 0.93 }, 5, 4);
  b.cone(0.07, 0.17, furD, { x: -0.1, y: 1.03, z: 0.56 }, 4);
  b.cone(0.07, 0.17, furD, { x: 0.1, y: 1.03, z: 0.56 }, 4);
  b.sph(0.03, 0xffd23a, { x: -0.08, y: 0.9, z: 0.76 }, 5, 4);
  b.sph(0.03, 0xffd23a, { x: 0.08, y: 0.9, z: 0.76 }, 5, 4);
  b.cone(0.09, 0.5, fur, { y: 0.72, z: -0.62, rx: -2.1 }, 6);
  b.tor(0.17, 0.035, C.cloth, { y: 0.76, z: 0.48, rx: 1.2, team: true, shade: 0 }, PI * 2, 4, 10); // collar: team colour once tamed
  const L = [['legFL', -0.14, 0.3], ['legFR', 0.14, 0.3], ['legBL', -0.14, -0.3], ['legBR', 0.14, -0.3]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.5, z);
    b.cyl(0.06, 0.045, 0.48, furD, { ch, x, y: 0.26, z }, 5);
  }
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.1 };
}

// Weerwolf: a wolf under the full moon, bigger and darker, with a bristling mane and glowing eyes.
export function werewolf() {
  const b = new MB();
  const fur = 0x4d4a55, furL = 0x77737f, furD = 0x2e2c33;
  b.sph(0.34, fur, { y: 0.72, sx: 0.9, sy: 0.9, sz: 1.55, rx: -0.12 }, 9, 7);
  b.sph(0.3, furL, { y: 0.8, z: 0.32, sx: 1.0, sy: 1.0 }, 8, 6);
  // mane: spiky tufts over the shoulders
  for (let i = 0; i < 7; i++) b.cone(0.08, 0.3, furD, { x: (i - 3) * 0.07, y: 1.02 - Math.abs(i - 3) * 0.04, z: 0.18 - Math.abs(i - 3) * 0.03, rx: -0.5, rz: (i - 3) * 0.18 }, 4);
  b.sph(0.22, fur, { y: 1.0, z: 0.66 }, 8, 6);
  b.box(0.17, 0.15, 0.34, furL, { y: 0.93, z: 0.9, rx: 0.1 });
  b.box(0.12, 0.03, 0.24, 0xf2efe4, { y: 0.85, z: 0.93 }); // teeth
  b.sph(0.05, 0x222222, { y: 0.97, z: 1.07 }, 5, 4);
  b.cone(0.08, 0.24, furD, { x: -0.11, y: 1.24, z: 0.6, rz: 0.2 }, 4);
  b.cone(0.08, 0.24, furD, { x: 0.11, y: 1.24, z: 0.6, rz: -0.2 }, 4);
  b.sph(0.035, 0xff5a2a, { ch: 'glowEyeL', x: -0.09, y: 1.06, z: 0.84 }, 5, 4);
  b.sph(0.035, 0xff5a2a, { ch: 'glowEyeR', x: 0.09, y: 1.06, z: 0.84 }, 5, 4);
  b.cone(0.11, 0.6, fur, { y: 0.84, z: -0.7, rx: -2.2 }, 6);
  const L = [['legFL', -0.17, 0.34], ['legFR', 0.17, 0.34], ['legBL', -0.17, -0.34], ['legBR', 0.17, -0.34]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.6, z);
    b.cyl(0.075, 0.055, 0.58, furD, { ch, x, y: 0.31, z }, 5);
    b.box(0.13, 0.05, 0.16, 0x1e1c22, { ch, x, y: 0.03, z: z + 0.04 });
  }
  return { ch: b.build(), rig: 'quad', scale: 1.1, height: 1.6 };
}

// Reuzenkikker: a big green frog with a pale belly and golden eyes.
export function giantFrog() {
  const b = new MB();
  const g = 0x5f9a3a, gD = 0x3f6b2a, belly = 0xe6e0a8;
  b.sph(0.42, g, { y: 0.48, sx: 1.05, sy: 0.75, sz: 1.15 }, 10, 8);
  b.sph(0.32, belly, { y: 0.4, z: 0.18, sx: 0.95, sy: 0.6 }, 9, 7);
  for (let i = 0; i < 5; i++) b.sph(0.06, gD, { x: Math.cos(i * 1.3) * 0.25, y: 0.78, z: -0.1 + Math.sin(i * 1.3) * 0.25, sy: 0.5 }, 5, 4);
  b.sph(0.28, g, { y: 0.66, z: 0.36, sx: 1.25, sy: 0.7 }, 9, 7);
  b.box(0.42, 0.03, 0.12, 0x8a2a3a, { y: 0.56, z: 0.6 }); // mouth
  for (const x of [-0.17, 0.17]) {
    b.sph(0.1, g, { x, y: 0.86, z: 0.42 }, 7, 6);
    b.sph(0.065, 0xffd23a, { x, y: 0.89, z: 0.48 }, 6, 5);
    b.sph(0.03, 0x111111, { x, y: 0.9, z: 0.53 }, 5, 4);
  }
  b.tor(0.24, 0.035, C.cloth, { y: 0.56, z: 0.26, rx: 1.3, team: true, shade: 0 }, PI * 2, 4, 10);
  const L = [['legFL', -0.24, 0.32, 0.4], ['legFR', 0.24, 0.32, 0.4], ['legBL', -0.32, -0.28, 0.5], ['legBR', 0.32, -0.28, 0.5]];
  for (const [ch, x, z, l] of L) {
    b.pivot(ch, x, 0.4, z);
    b.cyl(0.07, 0.05, l, gD, { ch, x, y: 0.4 - l / 2, z: z + 0.05, rx: 0.4 }, 5);
    b.sph(0.09, gD, { ch, x, y: 0.05, z: z + 0.15, sy: 0.3, sz: 1.4 }, 6, 4);
  }
  return { ch: b.build(), rig: 'quad', scale: 1.1, height: 1.0 };
}

// Everzwijn: a stocky wild boar with a bristly ridge and white tusks.
export function boar() {
  const b = new MB();
  const fur = 0x6a4a32, furD = 0x4a3020, snout = 0xc9907a;
  b.sph(0.36, fur, { y: 0.62, sx: 0.9, sy: 0.85, sz: 1.45 }, 9, 7);
  for (let i = 0; i < 6; i++) b.cone(0.05, 0.18, furD, { y: 0.98, z: 0.35 - i * 0.13, rx: -0.3 }, 4);
  b.sph(0.26, fur, { y: 0.66, z: 0.5, sx: 0.95 }, 8, 6);
  b.cyl(0.1, 0.13, 0.2, snout, { y: 0.6, z: 0.78, rx: PI / 2 }, 8);
  b.cyl(0.09, 0.09, 0.02, 0x8a5a4a, { y: 0.6, z: 0.89, rx: PI / 2 }, 8);
  for (const x of [-0.1, 0.1]) {
    b.cone(0.03, 0.18, 0xf3eedc, { x, y: 0.62, z: 0.78, rx: -0.6, rz: x > 0 ? -0.5 : 0.5 }, 5);
    b.sph(0.03, 0x111111, { x: x * 1.4, y: 0.78, z: 0.68 }, 5, 4);
    b.cone(0.07, 0.14, furD, { x: x * 1.6, y: 0.9, z: 0.5, rz: x > 0 ? -0.4 : 0.4 }, 4);
  }
  b.cyl(0.015, 0.015, 0.22, furD, { y: 0.64, z: -0.55, rx: -1.0 }, 4);
  b.tor(0.2, 0.035, C.cloth, { y: 0.66, z: 0.38, rx: 1.3, team: true, shade: 0 }, PI * 2, 4, 10);
  const L = [['legFL', -0.16, 0.3], ['legFR', 0.16, 0.3], ['legBL', -0.16, -0.32], ['legBR', 0.16, -0.32]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.45, z);
    b.cyl(0.07, 0.05, 0.42, furD, { ch, x, y: 0.23, z }, 5);
  }
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.1 };
}

// ---------- buildings ----------
export function keep() {
  const b = new MB();
  b.box(3.9, 0.9, 3.9, C.stoneD, { y: 0.0 });
  b.box(2.9, 1.9, 2.5, C.stone, { y: 1.35 });
  b.roof(3.1, 2.8, 1.25, C.cloth, { y: 2.3, team: true, shade: 0.35 });
  b.box(3.15, 0.08, 0.12, C.gold, { y: 3.55 });
  // corner towers
  for (const [x, z] of [[-1.55, -1.45], [1.55, -1.45], [-1.55, 1.45], [1.55, 1.45]]) {
    b.cyl(0.5, 0.58, 3.0, C.stone, { x, y: 1.5, z }, 10);
    b.cyl(0.62, 0.62, 0.22, C.stoneD, { x, y: 3.05, z }, 10);
    b.cone(0.68, 1.25, C.cloth, { x, y: 3.78, z, team: true, shade: 0.35 }, 10);
    b.sph(0.08, C.gold, { x, y: 4.45, z }, 6, 5);
    b.box(0.1, 0.32, 0.06, 0x2c2638, { x, y: 2.2, z: z + Math.sign(z) * 0.55 });
  }
  // central keep tower
  b.box(1.3, 1.7, 1.3, C.stone, { y: 3.2, z: -0.3 });
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) b.box(0.24, 0.26, 0.24, C.stoneD, { x: i * 0.55, y: 4.15, z: -0.3 + j * 0.55 });
  b.cone(1.05, 1.2, C.cloth, { y: 4.85, z: -0.3, ry: PI / 4, team: true, shade: 0.35 }, 4);
  b.cyl(0.03, 0.03, 1.0, C.woodD, { y: 5.9, z: -0.3 }, 5);
  b.box(0.04, 0.32, 0.5, C.cloth, { ch: 'flag', y: 6.22, z: -0.06, team: true, shade: 0 });
  b.pivot('flag', 0, 6.22, -0.3);
  // door and windows
  b.box(0.9, 1.15, 0.12, C.woodD, { y: 0.95, z: 1.27 });
  b.cyl(0.45, 0.45, 0.12, C.woodD, { y: 1.5, z: 1.27, rx: PI / 2 }, 10);
  b.box(1.1, 0.12, 0.16, C.stoneD, { y: 0.4, z: 1.35 });
  for (const x of [-0.95, 0.95]) {
    b.box(0.26, 0.42, 0.06, 0x2c2638, { x, y: 1.75, z: 1.26 });
    b.box(0.36, 0.95, 0.04, C.cloth, { x, y: 1.0, z: 1.29, team: true, shade: 0.2 });
    b.box(0.4, 0.06, 0.06, C.gold, { x, y: 1.48, z: 1.3 });
  }
  b.box(0.32, 0.4, 0.06, 0x2c2638, { y: 3.3, z: 0.37 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.8 };
}

// Kasteel: the upgraded Burcht. Taller towers, a curtain wall and golden spires.
export function castle() {
  const b = new MB();
  b.box(4.0, 0.7, 4.0, C.stoneD, { y: 0.0 });
  // curtain wall with crenellations
  for (const [x, z, w, d] of [[0, -1.75, 3.6, 0.4], [-1.75, 0, 0.4, 3.6], [1.75, 0, 0.4, 3.6]]) {
    b.box(w, 1.3, d, C.stone, { x, y: 0.95, z });
    const n = 5;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * (Math.max(w, d) - 0.4);
      b.box(0.26, 0.26, 0.26, C.stoneD, { x: w > d ? t : x, y: 1.7, z: w > d ? z : t });
    }
  }
  b.box(3.0, 2.3, 2.4, C.stone, { y: 1.75, z: -0.15 });
  b.roof(3.2, 2.7, 1.3, C.cloth, { y: 2.9, z: -0.15, team: true, shade: 0.35 });
  b.box(3.25, 0.09, 0.14, C.gold, { y: 4.2, z: -0.15 });
  // tall corner towers with golden spires
  for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.5], [1.6, 1.5]]) {
    b.cyl(0.55, 0.64, 3.9, C.stone, { x, y: 1.95, z }, 10);
    b.cyl(0.68, 0.68, 0.24, C.stoneD, { x, y: 3.95, z }, 10);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      b.box(0.18, 0.22, 0.18, C.stoneD, { x: x + Math.cos(a) * 0.58, y: 4.17, z: z + Math.sin(a) * 0.58 });
    }
    b.cone(0.7, 1.5, C.cloth, { x, y: 4.85, z, team: true, shade: 0.35 }, 10);
    b.cone(0.07, 0.45, C.gold, { x, y: 5.8, z }, 6);
    b.box(0.1, 0.34, 0.06, 0x2c2638, { x, y: 2.7, z: z + Math.sign(z) * 0.6 });
  }
  // great keep tower
  b.box(1.5, 2.5, 1.5, C.stone, { y: 4.1, z: -0.4 });
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) b.box(0.28, 0.3, 0.28, C.stoneD, { x: i * 0.62, y: 5.45, z: -0.4 + j * 0.62 });
  b.cone(1.2, 1.4, C.cloth, { y: 6.25, z: -0.4, ry: PI / 4, team: true, shade: 0.35 }, 4);
  b.sph(0.12, C.gold, { y: 7.0, z: -0.4 }, 6, 5);
  b.cyl(0.03, 0.03, 0.9, C.woodD, { y: 7.4, z: -0.4 }, 5);
  b.box(0.04, 0.36, 0.6, C.cloth, { ch: 'flag', y: 7.68, z: -0.1, team: true, shade: 0 });
  b.pivot('flag', 0, 7.68, -0.4);
  b.box(0.36, 0.5, 0.06, 0x2c2638, { y: 4.3, z: 0.37 });
  b.box(0.5, 0.5, 0.05, C.gold, { y: 3.4, z: 0.36, rz: PI / 4 });
  // gatehouse
  b.box(1.5, 1.9, 0.6, C.stone, { y: 0.95, z: 1.75 });
  b.box(0.9, 1.25, 0.12, C.woodD, { y: 0.95, z: 2.06 });
  b.cyl(0.45, 0.45, 0.12, C.woodD, { y: 1.55, z: 2.06, rx: PI / 2 }, 10);
  for (const x of [-0.55, 0, 0.55]) b.box(0.26, 0.26, 0.26, C.stoneD, { x, y: 2.03, z: 1.75 });
  for (const x of [-0.6, 0.6]) {
    b.box(0.38, 1.0, 0.04, C.cloth, { x, y: 1.05, z: 2.07, team: true, shade: 0.2 });
    b.box(0.42, 0.06, 0.06, C.gold, { x, y: 1.56, z: 2.08 });
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 7.4 };
}

// Smidse: open workshop with a glowing forge, an anvil and a smoking chimney.
export function blacksmith() {
  const b = new MB();
  b.box(2.9, 0.3, 2.9, C.stoneD, { y: 0.0 });
  b.box(2.2, 1.3, 1.5, C.stone, { y: 0.8, z: -0.6 });
  b.roof(2.5, 1.9, 0.9, C.cloth, { y: 1.45, z: -0.6, team: true, shade: 0.35 });
  // lean-to roof over the work area on wooden posts
  for (const x of [-1.2, 1.2]) b.cyl(0.07, 0.07, 1.4, C.woodD, { x, y: 0.85, z: 0.9 }, 6);
  b.box(2.7, 0.08, 1.6, C.wood, { y: 1.58, z: 0.4, rx: -0.18 });
  // chimney with forge
  b.box(0.7, 2.6, 0.7, C.stoneD, { x: -0.8, y: 1.45, z: -0.85 });
  b.box(0.8, 0.14, 0.8, C.stone, { x: -0.8, y: 2.8, z: -0.85 });
  b.box(0.8, 0.6, 0.55, C.stoneD, { x: -0.8, y: 0.5, z: 0.05 });
  b.pivot('flame', -0.8, 0.82, 0.12);
  b.sph(0.22, 0xff8a2a, { ch: 'flame', x: -0.8, y: 0.84, z: 0.12, sy: 0.6 }, 8, 5);
  // anvil and hammer
  b.box(0.22, 0.32, 0.22, C.woodD, { x: 0.45, y: 0.4, z: 0.45 });
  b.box(0.55, 0.16, 0.24, C.metalD, { x: 0.45, y: 0.64, z: 0.45 });
  b.cone(0.12, 0.22, C.metalD, { x: 0.82, y: 0.64, z: 0.45, rz: PI / 2 }, 6);
  b.cyl(0.02, 0.02, 0.4, C.wood, { x: 0.35, y: 0.78, z: 0.6, rz: 1.2 }, 4);
  b.box(0.1, 0.08, 0.12, C.metal, { x: 0.18, y: 0.86, z: 0.6 });
  // weapon rack and a shield on the wall
  b.box(0.9, 0.06, 0.08, C.wood, { x: 0.6, y: 1.0, z: -0.12 });
  for (let i = 0; i < 3; i++) b.box(0.04, 0.6, 0.02, C.metal, { x: 0.32 + i * 0.28, y: 0.95, z: -0.1, rz: 0.12 });
  b.cyl(0.24, 0.24, 0.05, C.cloth, { x: 0.7, y: 1.55, z: 0.17, rx: PI / 2, team: true }, 10);
  b.cyl(0.08, 0.08, 0.06, C.gold, { x: 0.7, y: 1.55, z: 0.19, rx: PI / 2 }, 8);
  // water barrel
  b.cyl(0.2, 0.18, 0.4, C.wood, { x: 1.05, y: 0.35, z: 1.05 }, 8);
  b.cyl(0.18, 0.18, 0.02, 0x3a7ab8, { x: 1.05, y: 0.56, z: 1.05 }, 8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// Klokkentoren: a stone tower with an open belfry and a golden bell.
export function bellTower() {
  const b = new MB();
  b.box(1.9, 0.3, 1.9, C.stoneD, { y: 0.05 });
  b.box(1.3, 3.6, 1.3, C.stone, { y: 2.0 });
  for (const y of [1.2, 2.6]) b.box(0.18, 0.4, 0.06, 0x2c2638, { y, z: 0.66 });
  b.box(0.6, 0.9, 0.08, C.woodD, { y: 0.55, z: 0.66 });
  // belfry: four pillars
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) b.box(0.2, 1.2, 0.2, C.stone, { x, y: 4.4, z });
  b.box(1.5, 0.15, 1.5, C.stoneD, { y: 3.85 });
  b.box(1.5, 0.15, 1.5, C.stoneD, { y: 5.05 });
  b.cone(1.15, 1.2, C.cloth, { y: 5.7, ry: PI / 4, team: true, shade: 0.35 }, 4);
  b.sph(0.08, C.gold, { y: 6.35 }, 6, 5);
  b.cyl(0.04, 0.04, 1.2, C.woodD, { y: 4.85, rz: PI / 2 }, 5);
  b.pivot('bell', 0, 4.85, 0);
  b.cone(0.38, 0.62, C.gold, { ch: 'bell', y: 4.45 }, 12);
  b.sph(0.18, C.gold, { ch: 'bell', y: 4.75 }, 8, 6);
  b.sph(0.08, C.metalD, { ch: 'bell', y: 4.1 }, 6, 5);
  b.box(0.04, 0.3, 0.6, C.cloth, { ch: 'flag', y: 6.5, z: 0.32, team: true, shade: 0 });
  b.pivot('flag', 0, 6.5, 0);
  return { ch: b.build(), rig: 'building', scale: 1, height: 6.4 };
}

export function farm() {
  const b = new MB();
  b.box(1.95, 0.2, 1.95, 0x9b7a48, { y: 0.0 });
  b.box(1.25, 0.85, 1.0, C.plaster, { x: 0.15, y: 0.5, z: 0.2 });
  for (const x of [-0.45, 0.15, 0.75]) b.box(0.07, 0.85, 1.04, C.woodD, { x, y: 0.5, z: 0.2 });
  b.box(1.29, 0.07, 1.04, C.woodD, { x: 0.15, y: 0.9, z: 0.2 });
  b.roof(1.5, 1.3, 0.75, C.straw, { x: 0.15, y: 0.92, z: 0.2, shade: 0.3 });
  b.box(1.52, 0.08, 0.1, C.cloth, { x: 0.15, y: 1.67, z: 0.2, team: true });
  b.box(0.3, 0.5, 0.06, C.woodD, { x: 0.15, y: 0.33, z: 0.72 });
  b.box(0.22, 0.22, 0.04, 0x2c2638, { x: 0.6, y: 0.6, z: 0.72 });
  b.box(0.2, 0.55, 0.2, C.stoneD, { x: 0.55, y: 1.4, z: -0.05 });
  // windmill tower
  b.cyl(0.24, 0.32, 1.5, C.plaster, { x: -0.62, y: 0.8, z: -0.45 }, 8);
  b.cone(0.36, 0.5, C.cloth, { x: -0.62, y: 1.8, z: -0.45, team: true }, 8);
  b.pivot('spin', -0.62, 1.4, -0.12);
  b.cyl(0.06, 0.06, 0.16, C.woodD, { ch: 'spin', x: -0.62, y: 1.4, z: -0.18, rx: PI / 2 }, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.3;
    b.box(0.13, 0.62, 0.02, i % 2 ? C.cloth : 0xf6efe0, { ch: 'spin', x: -0.62 + Math.sin(a) * 0.32, y: 1.4 + Math.cos(a) * 0.32, z: -0.1, rz: -a });
  }
  // fence + hay
  for (let i = 0; i < 5; i++) b.box(0.06, 0.3, 0.06, C.wood, { x: -0.9 + i * 0.22, y: 0.2, z: 0.88 });
  b.box(0.95, 0.04, 0.04, C.wood, { x: -0.46, y: 0.28, z: 0.88 });
  b.cyl(0.18, 0.18, 0.32, C.straw, { x: -0.6, y: 0.24, z: 0.35, rz: PI / 2 }, 8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.6 };
}

// A knight on a giant swan. The swan's origin is at its belly; the view lifts fliers to their height.
export function swanKnight() {
  const b = new MB();
  const W = 0xf7f5ef, WD = 0xdedad0;
  // swan body, tail and neck
  b.sph(0.46, W, { y: 0, sx: 0.85, sy: 0.62, sz: 1.35, shade: 0.25 }, 12, 9);
  b.cone(0.26, 0.5, W, { y: 0.12, z: -0.68, rx: -2.0, sy: 0.6 }, 7);
  b.cyl(0.1, 0.14, 0.62, W, { y: 0.42, z: 0.5, rx: 0.55 }, 8);
  b.cyl(0.085, 0.1, 0.42, W, { y: 0.86, z: 0.66, rx: -0.25 }, 8);
  b.sph(0.14, W, { y: 1.08, z: 0.68, sz: 1.2 }, 9, 7);
  b.cone(0.06, 0.26, 0xf09a2a, { y: 1.04, z: 0.9, rx: PI / 2 + 0.25 }, 6);
  b.box(0.05, 0.05, 0.05, 0x1c1c22, { x: 0.09, y: 1.12, z: 0.74 });
  b.box(0.05, 0.05, 0.05, 0x1c1c22, { x: -0.09, y: 1.12, z: 0.74 });
  // feet tucked in
  for (const x of [-0.16, 0.16]) b.box(0.12, 0.05, 0.2, 0xf09a2a, { x, y: -0.3, z: -0.2 });
  // saddle cloth in team colour
  b.box(0.62, 0.08, 0.6, C.cloth, { y: 0.3, z: 0.02, team: true, shade: 0.3 });
  b.box(0.64, 0.04, 0.62, C.gold, { y: 0.35, z: 0.02 });
  // wings: separate channels so they can flap
  for (const [ch, side] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, side * 0.34, 0.16, 0);
    b.box(0.95, 0.07, 0.62, W, { ch, x: side * 0.8, y: 0.2, z: -0.02, rz: side * 0.12 });
    b.box(0.6, 0.06, 0.42, WD, { ch, x: side * 1.4, y: 0.27, z: -0.12, rz: side * 0.12 });
    b.box(0.4, 0.05, 0.3, WD, { ch, x: side * 1.78, y: 0.32, z: -0.2, rz: side * 0.12 });
  }
  // rider
  b.box(0.11, 0.36, 0.3, C.metalD, { x: -0.26, y: 0.48, z: 0.0 });
  b.box(0.11, 0.36, 0.3, C.metalD, { x: 0.26, y: 0.48, z: 0.0 });
  b.cyl(0.2, 0.24, 0.46, C.metal, { y: 0.86, z: -0.04 });
  b.box(0.3, 0.36, 0.04, C.cloth, { y: 0.82, z: 0.18, team: true });
  b.sph(0.13, C.metal, { x: -0.26, y: 1.07, z: -0.04, sy: 0.75 }, 7, 5);
  b.sph(0.13, C.metal, { x: 0.26, y: 1.07, z: -0.04, sy: 0.75 }, 7, 5);
  b.sph(0.17, C.skin, { y: 1.24, z: -0.04 }, 9, 7);
  b.cyl(0.19, 0.2, 0.24, C.metal, { y: 1.31, z: -0.04 }, 10);
  b.sph(0.19, C.metal, { y: 1.42, z: -0.04, sy: 0.55 }, 10, 6);
  b.box(0.28, 0.035, 0.04, C.eye, { y: 1.29, z: 0.15 });
  // a white plume
  b.cone(0.07, 0.34, W, { y: 1.64, z: -0.1, rx: -0.5 }, 6);
  b.cone(0.06, 0.3, C.cloth, { y: 1.62, z: -0.16, rx: -0.7, team: true }, 6);
  // lance in the right arm
  b.pivot('armR', 0.28, 1.02, -0.04);
  b.cyl(0.065, 0.055, 0.3, C.metal, { ch: 'armR', x: 0.3, y: 0.88, z: 0.02 });
  b.cyl(0.035, 0.035, 1.7, C.wood, { ch: 'armR', x: 0.34, y: 0.8, z: 0.55, rx: PI / 2 - 0.15 });
  b.cone(0.07, 0.36, C.metal, { ch: 'armR', x: 0.34, y: 0.93, z: 1.48, rx: PI / 2 - 0.15 }, 6);
  b.box(0.02, 0.18, 0.24, C.cloth, { ch: 'armR', x: 0.34, y: 0.98, z: 1.08, team: true, shade: 0 });
  b.pivot('armL', -0.28, 1.02, -0.04);
  b.cyl(0.065, 0.055, 0.3, C.metal, { ch: 'armL', x: -0.3, y: 0.88, z: 0.04 });
  return { ch: b.build(), rig: 'flyer', scale: 1.0, height: 1.9 };
}

// A pond with a little swan house, a jetty and reeds.
export function swanPond() {
  const b = new MB();
  b.cyl(1.45, 1.5, 0.14, C.stoneD, { y: 0.04 }, 18);
  b.cyl(1.25, 1.25, 0.12, 0x3f86c9, { y: 0.1, shade: 0 }, 18);
  b.cyl(0.8, 0.8, 0.125, 0x67a8e0, { x: -0.2, y: 0.105, z: 0.15, shade: 0 }, 14);
  // swan house on stilts at the back
  for (const [x, z] of [[-0.5, -0.95], [0.5, -0.95], [-0.5, -0.35], [0.5, -0.35]]) b.cyl(0.05, 0.05, 0.7, C.woodD, { x, y: 0.4, z }, 5);
  b.box(1.2, 0.08, 0.8, C.wood, { y: 0.76, z: -0.65 });
  b.box(1.0, 0.62, 0.66, C.plaster, { y: 1.1, z: -0.68 });
  b.roof(1.2, 0.95, 0.6, C.cloth, { y: 1.41, z: -0.68, team: true, shade: 0.35 });
  b.box(0.36, 0.4, 0.06, 0x2c2638, { y: 1.0, z: -0.33 });
  b.box(1.22, 0.06, 0.08, C.gold, { y: 2.0, z: -0.68 });
  // jetty
  b.box(0.36, 0.06, 1.0, C.wood, { x: 0.85, y: 0.22, z: 0.55 });
  for (const z of [0.15, 0.95]) b.cyl(0.04, 0.04, 0.3, C.woodD, { x: 0.85, y: 0.12, z }, 5);
  // a swan on the water
  b.sph(0.2, 0xf7f5ef, { x: -0.35, y: 0.22, z: 0.35, sx: 0.8, sy: 0.55, sz: 1.3 }, 9, 7);
  b.cyl(0.04, 0.05, 0.28, 0xf7f5ef, { x: -0.35, y: 0.36, z: 0.55, rx: 0.3 }, 6);
  b.sph(0.065, 0xf7f5ef, { x: -0.35, y: 0.5, z: 0.6 }, 7, 5);
  b.cone(0.025, 0.1, 0xf09a2a, { x: -0.35, y: 0.49, z: 0.68, rx: PI / 2 }, 5);
  // reeds
  for (const [x, z] of [[1.1, -0.6], [1.2, -0.35], [-1.15, 0.5], [-1.0, 0.75], [-1.2, -0.2], [0.2, 1.15]]) {
    b.cyl(0.015, 0.02, 0.6, 0x6f9a3a, { x, y: 0.35, z }, 4);
    b.cyl(0.03, 0.03, 0.14, 0x7a5230, { x, y: 0.62, z }, 5);
  }
  // banner
  b.cyl(0.03, 0.03, 1.4, C.woodD, { x: 1.2, y: 0.8, z: 0.95 }, 5);
  b.box(0.04, 0.3, 0.45, C.cloth, { ch: 'flag', x: 1.2, y: 1.3, z: 1.19, team: true, shade: 0 });
  b.pivot('flag', 1.2, 1.3, 0.95);
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.6 };
}

// ---------- Het Maanhof: purple, silver, moth wings and moonlight ----------
const M = { capT: 0xe6d2ff, purple: 0x7b4fb5, purpleD: 0x4b2f73, lilac: 0xb99ae0, silver: 0xd8dce8, silverD: 0x9aa0b4, moth: 0xd9c9a6,
  mothD: 0x9c8664, cap: 0xa85ad0, stem: 0xf1e6cc, glow: 0xfff0a8, moon: 0xd8ecff, thorn: 0x3f6b3a, skin: 0xe9e2f5 };

// moth wings as two channels (flapped by the 'hover'/'flyer' rigs)
function mothWings(b, y, z, span, col = M.moth, pat = M.purple) {
  for (const [ch, s] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, s * 0.06, y, z);
    b.sph(span * 0.5, col, { ch, x: s * span * 0.5, y: y + span * 0.12, z: z - 0.02, sy: 0.08, sz: 0.62, shade: 0.1 }, 9, 5);
    b.sph(span * 0.32, col, { ch, x: s * span * 0.38, y: y - span * 0.18, z: z - 0.02, sy: 0.08, sz: 0.5, shade: 0.1 }, 8, 5);
    b.sph(span * 0.13, pat, { ch, x: s * span * 0.62, y: y + span * 0.16, z: z + 0.02, sy: 0.1, sz: 0.7, team: true, shade: 0 }, 7, 4);
  }
}

export function wisp() {
  const b = new MB();
  b.pivot('glow', 0, 0.75, 0);
  b.sph(0.2, M.glow, { ch: 'glow', y: 0.75 }, 9, 7);
  b.sph(0.27, M.lilac, { y: 0.75, sy: 1.1, shade: 0.35 }, 10, 8);
  b.cone(0.16, 0.3, M.lilac, { y: 1.02, z: -0.04, rx: -0.3 }, 7);
  b.box(0.05, 0.06, 0.04, C.eye, { x: -0.07, y: 0.8, z: 0.24 });
  b.box(0.05, 0.06, 0.04, C.eye, { x: 0.07, y: 0.8, z: 0.24 });
  b.cyl(0.15, 0.2, 0.08, M.purple, { y: 0.52, team: true }, 9);
  b.cone(0.09, 0.28, M.lilac, { y: 0.36, rx: PI }, 7);
  b.cone(0.012, 0.24, M.silverD, { x: -0.06, y: 1.08, z: 0.05, rz: 0.4 }, 4);
  b.cone(0.012, 0.24, M.silverD, { x: 0.06, y: 1.08, z: 0.05, rz: -0.4 }, 4);
  mothWings(b, 0.82, -0.18, 0.5);
  b.ico(0.11, C.gold, { ch: 'carryGold', x: 0.05, y: 0.42, z: 0.22 }, 0);
  b.cyl(0.05, 0.05, 0.42, C.wood, { ch: 'carryWood', y: 0.42, z: 0.2, rz: PI / 2 }, 6);
  return { ch: b.build(), rig: 'hover', scale: 1.0, height: 1.2 };
}

export function thornKnight() {
  const b = new MB();
  legs(b, { col: M.purpleD, boot: M.silverD, hip: 0.5, r: 0.075 });
  b.cyl(0.21, 0.25, 0.52, M.purpleD, { y: 0.76 });
  b.box(0.3, 0.5, 0.04, C.cloth, { y: 0.7, z: 0.24, team: true });
  for (const [x, y, z, rz] of [[-0.26, 0.9, 0, 0.9], [0.26, 0.9, 0, -0.9], [-0.18, 0.62, 0.18, 0.6], [0.18, 0.62, 0.18, -0.6]]) b.cone(0.035, 0.16, M.thorn, { x, y, z, rz }, 4);
  b.sph(0.13, M.silver, { x: -0.28, y: 0.98, sy: 0.7 }, 7, 5);
  b.sph(0.13, M.silver, { x: 0.28, y: 0.98, sy: 0.7 }, 7, 5);
  b.sph(0.17, M.skin, { y: 1.17 }, 9, 7);
  eyes(b, 1.18, 0.16, 0.06);
  b.sph(0.2, M.silver, { y: 1.27, sy: 0.75, sz: 1.05 }, 10, 7);
  b.cone(0.02, 0.32, M.silverD, { x: -0.08, y: 1.48, z: 0.06, rz: 0.35, rx: 0.3 }, 4);
  b.cone(0.02, 0.32, M.silverD, { x: 0.08, y: 1.48, z: 0.06, rz: -0.35, rx: 0.3 }, 4);
  // moth-wing cape
  b.box(0.5, 0.64, 0.03, M.moth, { y: 0.78, z: -0.26, rx: 0.16, shade: 0.4 });
  b.box(0.3, 0.2, 0.035, M.purple, { y: 0.92, z: -0.28, rx: 0.16, team: true });
  b.pivot('armR', 0.29, 0.95, 0);
  b.cyl(0.065, 0.055, 0.34, M.silver, { ch: 'armR', x: 0.3, y: 0.78 });
  sword(b, 'armR', 0.3, 0.58, 0.04, 0.95, 0.85);
  b.pivot('armL', -0.29, 0.95, 0);
  b.cyl(0.065, 0.055, 0.34, M.silver, { ch: 'armL', x: -0.3, y: 0.78 });
  b.cone(0.05, 0.26, M.thorn, { ch: 'armL', x: -0.36, y: 0.6, z: 0.12, rx: PI / 2 }, 5);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.6 };
}

export function mirrorDancer() {
  const b = new MB();
  legs(b, { col: M.skin, boot: M.silverD, hip: 0.46, r: 0.065, sep: 0.09 });
  b.cone(0.34, 0.6, M.purple, { y: 0.62, team: true, shade: 0.35 }, 10);
  b.cyl(0.14, 0.17, 0.36, M.lilac, { y: 0.98 });
  b.sph(0.17, M.skin, { y: 1.28 }, 9, 7);
  eyes(b, 1.29, 0.16, 0.06);
  b.sph(0.19, 0x2b1d40, { y: 1.33, z: -0.04, sy: 0.9 }, 9, 7);
  b.sph(0.1, 0x2b1d40, { y: 1.42, z: -0.2 }, 7, 5);
  b.tor(0.13, 0.02, M.silver, { y: 1.46, rx: PI / 2 }, PI * 2, 4, 12);
  mothWings(b, 1.05, -0.16, 0.62, M.lilac, M.purple);
  b.pivot('armR', 0.17, 1.12, 0);
  b.cyl(0.05, 0.045, 0.34, M.skin, { ch: 'armR', x: 0.2, y: 0.96 });
  // the mirror: a silver disc with a moonlit face
  b.cyl(0.17, 0.17, 0.04, M.silver, { ch: 'armR', x: 0.22, y: 0.76, z: 0.12, rx: PI / 2 });
  b.pivot('flame', 0.22, 0.76, 0.15);
  b.cyl(0.13, 0.13, 0.02, M.moon, { ch: 'flame', x: 0.22, y: 0.76, z: 0.15, rx: PI / 2 });
  b.pivot('armL', -0.17, 1.12, 0);
  b.cyl(0.05, 0.045, 0.34, M.skin, { ch: 'armL', x: -0.2, y: 0.96 });
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.6 };
}

// Dauwfee: a tiny fairy riding on a big dewdrop, with dragonfly wings.
export function dewFairy() {
  const b = new MB();
  b.pivot('glow', 0, 0.55, 0);
  b.sph(0.26, 0xbfe9ff, { ch: 'glow', y: 0.55, sy: 1.15 }, 10, 8);
  b.cone(0.22, 0.5, M.lilac, { y: 0.95, team: true, shade: 0.3 }, 10);
  b.cyl(0.1, 0.13, 0.25, M.capT, { y: 1.18 });
  b.sph(0.14, M.skin, { y: 1.38 }, 8, 6);
  eyes(b, 1.39, 0.13, 0.05);
  b.sph(0.15, 0xb6e3ff, { y: 1.42, z: -0.04, sy: 0.9 }, 8, 6);
  b.cone(0.05, 0.16, 0x6cc86a, { y: 1.58, z: -0.02 }, 6); // leaf cap
  mothWings(b, 1.25, -0.1, 0.5, 0xdff4ff, 0x7fc8ff);
  b.pivot('armR', 0.13, 1.25, 0);
  b.cyl(0.035, 0.03, 0.26, M.skin, { ch: 'armR', x: 0.16, y: 1.12 });
  b.sph(0.05, 0xbfe9ff, { ch: 'armR', x: 0.17, y: 0.98, z: 0.06 }, 6, 5);
  b.pivot('armL', -0.13, 1.25, 0);
  b.cyl(0.035, 0.03, 0.26, M.skin, { ch: 'armL', x: -0.16, y: 1.12 });
  return { ch: b.build(), rig: 'hover', scale: 1.0, height: 1.5 };
}

// Droomweefster: a veiled fairy with a spindle of glowing dream thread.
export function dreamWeaver() {
  const b = new MB();
  legs(b, { col: M.skin, boot: M.purpleD, hip: 0.44, r: 0.06, sep: 0.09 });
  b.cone(0.36, 0.7, M.purpleD, { y: 0.6, shade: 0.4 }, 10);
  b.cone(0.3, 0.55, M.lilac, { y: 0.66, z: 0.05, team: true, shade: 0.3 }, 10);
  b.cyl(0.13, 0.16, 0.34, M.purple, { y: 1.0 });
  b.sph(0.16, M.skin, { y: 1.29 }, 9, 7);
  eyes(b, 1.3, 0.15, 0.055);
  b.cone(0.24, 0.62, 0xe8e0ff, { y: 1.3, z: -0.05, shade: 0.2 }, 10); // veil
  b.tor(0.16, 0.02, M.silver, { y: 1.42, rx: PI / 2 }, PI * 2, 4, 12);
  mothWings(b, 1.08, -0.16, 0.58, M.mothD, M.purple);
  b.pivot('armR', 0.17, 1.12, 0);
  b.cyl(0.05, 0.045, 0.32, M.purple, { ch: 'armR', x: 0.2, y: 0.96 });
  b.cyl(0.015, 0.015, 0.4, M.silverD, { ch: 'armR', x: 0.22, y: 0.82, z: 0.12, rx: PI / 2 }, 4);
  b.pivot('flame', 0.22, 0.82, 0.12);
  b.sph(0.08, 0xffd6f5, { ch: 'flame', x: 0.22, y: 0.82, z: 0.12, sz: 1.4 }, 7, 5);
  b.pivot('armL', -0.17, 1.12, 0);
  b.cyl(0.05, 0.045, 0.32, M.purple, { ch: 'armL', x: -0.2, y: 0.96 });
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.55 };
}

export function mothRider() {
  const b = new MB();
  // giant moth
  b.sph(0.3, M.mothD, { y: 0, sz: 1.6, sy: 0.85, shade: 0.3 }, 10, 8);
  b.sph(0.26, M.moth, { y: 0.06, z: 0.36, shade: 0.2 }, 9, 7);
  for (let i = 0; i < 3; i++) b.tor(0.27 - i * 0.03, 0.025, M.moth, { y: 0, z: -0.15 - i * 0.16, s: 1 }, PI * 2, 4, 10);
  b.sph(0.18, M.mothD, { y: 0.1, z: 0.62 }, 9, 7);
  b.sph(0.07, 0x1c1c22, { x: -0.1, y: 0.16, z: 0.74 }, 6, 5);
  b.sph(0.07, 0x1c1c22, { x: 0.1, y: 0.16, z: 0.74 }, 6, 5);
  b.cone(0.03, 0.42, M.mothD, { x: -0.1, y: 0.42, z: 0.78, rx: 0.5, rz: 0.4 }, 4);
  b.cone(0.03, 0.42, M.mothD, { x: 0.1, y: 0.42, z: 0.78, rx: 0.5, rz: -0.4 }, 4);
  mothWings(b, 0.12, 0, 1.7, M.moth, M.purple);
  // rider
  b.box(0.42, 0.06, 0.4, C.cloth, { y: 0.27, z: 0.05, team: true });
  b.cyl(0.13, 0.16, 0.36, M.lilac, { y: 0.48, z: 0.05 });
  b.sph(0.14, M.skin, { y: 0.74, z: 0.05 }, 9, 7);
  b.box(0.04, 0.04, 0.03, C.eye, { x: -0.05, y: 0.75, z: 0.18 });
  b.box(0.04, 0.04, 0.03, C.eye, { x: 0.05, y: 0.75, z: 0.18 });
  b.sph(0.15, M.silver, { y: 0.8, z: 0.03, sy: 0.6 }, 9, 6);
  b.pivot('armR', 0.14, 0.6, 0.05);
  b.cyl(0.04, 0.035, 0.28, M.lilac, { ch: 'armR', x: 0.17, y: 0.48, z: 0.1 });
  b.cyl(0.025, 0.025, 1.0, M.silverD, { ch: 'armR', x: 0.18, y: 0.4, z: 0.4, rx: PI / 2 - 0.3 });
  b.cone(0.05, 0.2, M.silver, { ch: 'armR', x: 0.18, y: 0.54, z: 0.92, rx: PI / 2 - 0.3 }, 5);
  b.pivot('armL', -0.14, 0.6, 0.05);
  b.cyl(0.04, 0.035, 0.28, M.lilac, { ch: 'armL', x: -0.17, y: 0.48, z: 0.1 });
  return { ch: b.build(), rig: 'flyer', scale: 1.0, height: 1.6 };
}

export function twilightQueen() {
  const b = new MB();
  b.cone(0.42, 1.1, M.purpleD, { y: 0.55, shade: 0.4 }, 12);
  b.cone(0.36, 0.7, C.cloth, { y: 0.62, z: 0.06, team: true, shade: 0.3 }, 10);
  b.cyl(0.15, 0.2, 0.42, M.purple, { y: 1.24 });
  b.sph(0.1, M.silver, { x: -0.18, y: 1.4, sy: 0.7 }, 7, 5);
  b.sph(0.1, M.silver, { x: 0.18, y: 1.4, sy: 0.7 }, 7, 5);
  b.sph(0.17, M.skin, { y: 1.62 }, 9, 7);
  eyes(b, 1.63, 0.16, 0.06);
  b.sph(0.19, 0xe8e8f4, { y: 1.67, z: -0.05, sy: 0.9 }, 9, 7);
  b.box(0.3, 0.5, 0.04, 0xe8e8f4, { y: 1.42, z: -0.16, rx: 0.12 });
  // crescent crown
  b.tor(0.15, 0.03, M.silver, { y: 1.8, rx: PI / 2 }, PI * 2, 4, 12);
  b.tor(0.1, 0.028, M.glow, { y: 1.95, z: -0.02 }, PI * 1.2, 4, 10);
  mothWings(b, 1.35, -0.2, 0.95, M.lilac, M.purple);
  b.pivot('armR', 0.2, 1.42, 0);
  b.cyl(0.05, 0.045, 0.36, M.purple, { ch: 'armR', x: 0.24, y: 1.25 });
  b.cyl(0.03, 0.03, 1.5, M.silverD, { ch: 'armR', x: 0.27, y: 1.05, z: 0.08 });
  b.tor(0.1, 0.02, M.silver, { ch: 'armR', x: 0.27, y: 1.84, z: 0.08 }, PI * 2, 4, 10);
  b.pivot('flame', 0.27, 1.84, 0.08);
  b.sph(0.08, M.moon, { ch: 'flame', x: 0.27, y: 1.84, z: 0.08 }, 8, 6);
  b.pivot('armL', -0.2, 1.42, 0);
  b.cyl(0.05, 0.045, 0.36, M.purple, { ch: 'armL', x: -0.24, y: 1.25 });
  return { ch: b.build(), rig: 'human', scale: 1.15, height: 2.2, hero: true };
}

// Doornenvorst: a fairy prince in armour of bark and thorns, with a thorny crown and a long blade.
export function thornPrince() {
  const b = new MB();
  legs(b, { col: 0x4a3a22, boot: M.thorn, hip: 0.52, sep: 0.13, r: 0.1 });
  b.cyl(0.26, 0.3, 0.56, 0x5a4428, { y: 0.82 });
  for (let i = 0; i < 6; i++) b.cone(0.04, 0.16, 0x2c4a28, { x: Math.cos(i) * 0.28, y: 0.7 + (i % 2) * 0.2, z: Math.sin(i) * 0.28, rz: Math.cos(i) * 1.4, rx: Math.sin(i) * 1.4 }, 4);
  b.box(0.34, 0.5, 0.04, C.cloth, { y: 0.75, z: 0.29, team: true });
  b.box(0.48, 0.8, 0.04, M.purpleD, { y: 0.8, z: -0.3, rx: 0.15, team: true, shade: 0.5 });
  b.sph(0.17, M.thorn, { x: -0.33, y: 1.1, sy: 0.8 }, 8, 6);
  b.sph(0.17, M.thorn, { x: 0.33, y: 1.1, sy: 0.8 }, 8, 6);
  b.cone(0.05, 0.2, 0x2c4a28, { x: -0.38, y: 1.25, rz: 0.6 }, 4);
  b.cone(0.05, 0.2, 0x2c4a28, { x: 0.38, y: 1.25, rz: -0.6 }, 4);
  b.sph(0.19, M.skin, { y: 1.32 }, 10, 8);
  eyes(b, 1.34, 0.17, 0.065);
  b.sph(0.2, 0x3a2a1a, { y: 1.38, z: -0.05, sy: 0.9 }, 9, 7);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.cone(0.035, 0.16, M.thorn, { x: Math.sin(a) * 0.17, y: 1.55, z: Math.cos(a) * 0.17 }, 4);
  }
  b.tor(0.17, 0.03, M.thorn, { y: 1.48, rx: PI / 2 }, PI * 2, 4, 12);
  mothWings(b, 1.15, -0.25, 0.7, M.mothD, M.purple);
  b.pivot('armR', 0.36, 1.08, 0);
  b.cyl(0.09, 0.08, 0.38, 0x5a4428, { ch: 'armR', x: 0.38, y: 0.88 });
  b.sph(0.08, M.skin, { ch: 'armR', x: 0.38, y: 0.67 }, 6, 5);
  b.box(0.06, 0.06, 0.22, C.gold, { ch: 'armR', x: 0.38, y: 0.67, z: 0.08 });
  b.box(0.06, 1.0, 0.12, M.silver, { ch: 'armR', x: 0.38, y: 0.67, z: 0.65, rx: PI / 2 });
  b.pivot('armL', -0.36, 1.08, 0);
  b.cyl(0.09, 0.08, 0.38, 0x5a4428, { ch: 'armL', x: -0.38, y: 0.88 });
  b.sph(0.08, M.skin, { ch: 'armL', x: -0.38, y: 0.67 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: 1.25, height: 2.3, hero: true };
}

// Uilenwichelaar: an old seer in a feathered cloak with a white owl on his shoulder.
export function owlSeer() {
  const b = new MB();
  b.cone(0.42, 1.1, 0x6a5a48, { y: 0.55, shade: 0.4 }, 12);
  for (let i = 0; i < 8; i++) b.cone(0.08, 0.22, 0x8a7a64, { x: Math.cos(i * 0.8) * 0.33, y: 0.85 - (i % 2) * 0.15, z: Math.sin(i * 0.8) * 0.33, rx: PI, shade: 0.3 }, 4);
  b.cone(0.34, 0.75, C.cloth, { y: 0.6, z: 0.07, team: true, shade: 0.3 }, 10);
  b.cyl(0.16, 0.21, 0.4, 0x6a5a48, { y: 1.22 });
  b.sph(0.18, M.skin, { y: 1.55 }, 9, 7);
  eyes(b, 1.57, 0.16, 0.06);
  b.cone(0.14, 0.35, 0xdcdcdc, { y: 1.36, z: 0.12, rx: PI, shade: 0.1 }, 8);
  b.sph(0.21, 0x6a5a48, { y: 1.6, z: -0.06, sy: 1.05 }, 9, 7); // hood
  // the owl on his left shoulder
  b.sph(0.13, 0xf4f1ea, { x: -0.24, y: 1.55, z: -0.02, sy: 1.2 }, 8, 6);
  b.sph(0.1, 0xf4f1ea, { x: -0.24, y: 1.72, z: 0.02 }, 8, 6);
  b.sph(0.03, 0xffb02a, { x: -0.28, y: 1.74, z: 0.1 }, 5, 4);
  b.sph(0.03, 0xffb02a, { x: -0.2, y: 1.74, z: 0.1 }, 5, 4);
  b.cone(0.02, 0.05, 0x8a6a2a, { x: -0.24, y: 1.7, z: 0.12, rx: PI / 2 }, 4);
  b.pivot('armR', 0.22, 1.36, 0);
  b.cyl(0.06, 0.055, 0.38, 0x6a5a48, { ch: 'armR', x: 0.26, y: 1.17 });
  b.sph(0.06, M.skin, { ch: 'armR', x: 0.27, y: 0.97 }, 6, 5);
  b.cyl(0.03, 0.035, 1.7, C.woodD, { ch: 'armR', x: 0.29, y: 1.05, z: 0.08 }, 6);
  b.tor(0.12, 0.02, M.silver, { ch: 'armR', x: 0.29, y: 1.95, z: 0.08, ry: PI / 2 }, PI * 1.3, 4, 10);
  b.pivot('flame', 0.29, 1.95, 0.08);
  b.sph(0.08, M.moon, { ch: 'flame', x: 0.29, y: 1.95, z: 0.08 }, 7, 5);
  b.pivot('armL', -0.22, 1.36, 0);
  b.cyl(0.06, 0.055, 0.38, 0x6a5a48, { ch: 'armL', x: -0.26, y: 1.17 });
  return { ch: b.build(), rig: 'archer', scale: 1.15, height: 2.2, hero: true };
}

// Maanaltaar: standing stones in a ring around a moonlit altar stone.
export function moonAltar() {
  const b = new MB();
  b.cyl(1.45, 1.5, 0.12, 0x4e6b34, { y: 0.04 }, 16);
  b.cyl(1.0, 1.1, 0.2, M.silverD, { y: 0.16 }, 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.box(0.28, 1.4 + (i % 2) * 0.4, 0.2, 0x9a958b, { x: Math.cos(a) * 1.15, y: 0.75 + (i % 2) * 0.2, z: Math.sin(a) * 1.15, ry: -a });
    b.box(0.06, 0.4, 0.02, 0xd8b8ff, { ch: 'glowRunes', x: Math.cos(a) * 1.04, y: 1.0, z: Math.sin(a) * 1.04, ry: -a });
  }
  b.box(0.9, 0.5, 0.6, 0xb8b2a6, { y: 0.5 });
  b.box(1.0, 0.08, 0.7, M.silver, { y: 0.78 });
  b.cyl(0.03, 0.03, 0.9, M.silverD, { y: 1.25 }, 5);
  b.tor(0.32, 0.04, M.silver, { y: 1.75 }, PI * 2, 4, 14);
  b.pivot('glowSpin', 0, 1.75, 0);
  b.part(new THREE.SphereGeometry(0.22, 10, 8), M.moon, { ch: 'glowSpin', y: 1.75, sz: 0.4 });
  toadstool(b, 0.9, 0.9, 0.35, 0.22, M.cap, { team: true });
  toadstool(b, -0.95, 0.85, 0.28, 0.18, M.lilac);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2 };
}

// a mushroom with white spots
function toadstool(b, x, z, h, r, cap = M.cap, o = {}) {
  b.cyl(r * 0.32, r * 0.42, h, M.stem, { x, y: (o.y || 0) + h / 2, z }, 6);
  b.sph(r, o.team ? M.capT : cap, { x, y: (o.y || 0) + h, z, sy: 0.6, team: !!o.team, shade: 0.3 }, 8, 5);
  if (r < 0.2) return; // tiny ones: no spots
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + x;
    b.sph(r * 0.17, 0xffffff, { x: x + Math.cos(a) * r * 0.55, y: (o.y || 0) + h + r * 0.38, z: z + Math.sin(a) * r * 0.55, sy: 0.5 }, 4, 3);
  }
}

export function mushroomRing() {
  const b = new MB();
  b.cyl(2.0, 2.1, 0.14, 0x5d7a3a, { y: 0.04 }, 18);
  // ring of small mushrooms
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.2;
    toadstool(b, Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.35 + (i % 3) * 0.12, 0.19, i % 2 ? M.cap : M.lilac);
  }
  // great mushroom house in the middle, floating a little
  b.cyl(0.55, 0.7, 2.1, M.stem, { y: 1.15 }, 12);
  b.box(0.46, 0.7, 0.1, 0x5a3a7a, { y: 0.55, z: 0.64 });
  b.cyl(0.24, 0.24, 0.1, 0x5a3a7a, { y: 0.9, z: 0.64, rx: PI / 2 }, 10);
  for (const [x, y] of [[-0.4, 1.4], [0.42, 1.2]]) b.cyl(0.11, 0.11, 0.06, 0x2c2638, { x, y, z: 0.6, rx: PI / 2 }, 8);
  b.sph(1.55, M.capT, { y: 2.2, sy: 0.55, team: true, shade: 0.35 }, 14, 9);
  b.sph(1.2, M.purpleD, { y: 2.05, sy: 0.25 }, 12, 6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    b.sph(0.18, 0xffffff, { x: Math.cos(a) * 0.95, y: 2.62, z: Math.sin(a) * 0.95, sy: 0.45 }, 5, 3);
  }
  // hanging lanterns
  b.pivot('flame', 0, 1.65, 1.05);
  for (const [x, z] of [[-1.0, 0.6], [1.0, 0.6], [0, 1.05]]) {
    b.cyl(0.01, 0.01, 0.3, M.silverD, { x, y: 1.9, z }, 4);
    b.sph(0.12, M.glow, { ch: 'flame', x, y: 1.68, z, sy: 1.3 }, 7, 6);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.8 };
}

// Paddenstoelenpaleis: the upgraded ring. Three towering mushrooms joined by silver bridges.
export function mushroomPalace() {
  const b = new MB();
  b.cyl(2.05, 2.15, 0.16, 0x5d7a3a, { y: 0.04 }, 18);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2 + 0.1;
    toadstool(b, Math.cos(a) * 1.8, Math.sin(a) * 1.8, 0.3 + (i % 3) * 0.12, 0.17, i % 2 ? M.cap : M.lilac);
  }
  // great central mushroom tower
  b.cyl(0.6, 0.78, 3.4, M.stem, { y: 1.75 }, 12);
  b.box(0.5, 0.8, 0.1, 0x5a3a7a, { y: 0.6, z: 0.72 });
  b.cyl(0.25, 0.25, 0.1, 0x5a3a7a, { y: 1.0, z: 0.72, rx: PI / 2 }, 10);
  for (const [x, y] of [[-0.38, 1.7], [0.4, 2.3], [-0.3, 2.9]]) b.cyl(0.11, 0.11, 0.06, 0x2c2638, { x, y, z: 0.62, rx: PI / 2 }, 8);
  b.sph(1.45, M.capT, { y: 3.55, sy: 0.6, team: true, shade: 0.35 }, 14, 9);
  b.sph(1.1, M.purpleD, { y: 3.38, sy: 0.25 }, 12, 6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    b.sph(0.17, 0xffffff, { x: Math.cos(a) * 0.9, y: 4.03, z: Math.sin(a) * 0.9, sy: 0.45 }, 5, 3);
  }
  // a small crown mushroom on top
  b.cyl(0.12, 0.16, 0.6, M.stem, { y: 4.4 }, 8);
  b.sph(0.38, M.lilac, { y: 4.72, sy: 0.6, shade: 0.3 }, 10, 6);
  // two side towers
  for (const [x, z, h, r] of [[-1.35, -0.6, 2.2, 0.85], [1.3, -0.75, 2.6, 0.95]]) {
    b.cyl(0.32, 0.42, h, M.stem, { x, y: h / 2, z }, 10);
    b.sph(r, M.capT, { x, y: h + 0.05, z, sy: 0.55, team: true, shade: 0.35 }, 12, 8);
    b.sph(r * 0.75, M.purpleD, { x, y: h - 0.05, z, sy: 0.25 }, 10, 5);
    b.cyl(0.08, 0.08, 0.05, 0x2c2638, { x, y: h * 0.55, z: z + 0.38, rx: PI / 2 }, 8);
  }
  // silver bridges
  b.cyl(0.04, 0.04, 1.0, M.silver, { x: -0.85, y: 1.9, z: -0.3, rz: PI / 2 - 0.25 }, 5);
  b.cyl(0.04, 0.04, 0.9, M.silver, { x: 0.85, y: 2.2, z: -0.4, rz: PI / 2 + 0.2 }, 5);
  // hanging lanterns
  b.pivot('flame', 0, 2.6, 1.0);
  for (const [x, y, z] of [[-1.0, 2.6, 0.6], [1.0, 2.7, 0.6], [0, 2.8, 1.1], [-1.35, 1.55, 0.1], [1.3, 1.85, 0.05]]) {
    b.cyl(0.01, 0.01, 0.3, M.silverD, { x, y: y + 0.22, z }, 4);
    b.sph(0.12, M.glow, { ch: 'flame', x, y, z, sy: 1.3 }, 7, 6);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 6.4 };
}

// Zilverweverij: a silk pavilion where moon spiders spin silver thread.
export function silverWeave() {
  const b = new MB();
  b.cyl(1.4, 1.45, 0.12, 0x4e6b34, { y: 0.04 }, 16);
  // silk tent on curved silver poles
  b.cone(1.25, 2.1, 0xf2efe6, { y: 1.25, shade: 0.3 }, 8);
  b.cone(0.75, 0.6, M.capT, { y: 2.45, team: true, shade: 0.3 }, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    b.cyl(0.04, 0.05, 2.5, M.silver, { x: Math.cos(a) * 1.1, y: 1.1, z: Math.sin(a) * 1.1, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35 }, 5);
  }
  b.box(0.5, 0.7, 0.08, 0x5a3a7a, { y: 0.4, z: 1.0, rx: -0.5 });
  // a big web between two poles with a moon spider
  b.cyl(0.04, 0.04, 2.0, C.woodD, { x: -1.15, y: 1.0, z: 0.75 }, 5);
  for (let r = 0.18; r < 0.7; r += 0.17) b.tor(r, 0.008, 0xffffff, { x: -1.15, y: 1.35, z: 0.78, ry: 0.6 }, PI * 2, 3, 10);
  b.sph(0.1, M.purpleD, { x: -1.08, y: 1.45, z: 0.86, sy: 0.8 }, 7, 5);
  b.sph(0.06, M.lilac, { x: -1.03, y: 1.52, z: 0.9 }, 6, 4);
  // spinning wheel with a glowing silver spool
  b.tor(0.32, 0.03, C.wood, { x: 0.85, y: 0.6, z: 0.7, ry: PI / 2 }, PI * 2, 4, 12);
  b.cyl(0.03, 0.03, 0.6, C.woodD, { x: 0.85, y: 0.3, z: 0.7 }, 4);
  b.pivot('flame', 0.55, 0.62, 0.9);
  b.cyl(0.1, 0.1, 0.18, M.moon, { ch: 'flame', x: 0.55, y: 0.62, z: 0.9, rz: PI / 2 }, 8);
  // bolts of silver cloth
  for (const [x, z] of [[0.3, -0.95], [0.6, -0.8]]) b.cyl(0.12, 0.12, 0.5, M.silver, { x, y: 0.2, z, rz: PI / 2 }, 8);
  toadstool(b, -0.7, -0.9, 0.35, 0.22, M.cap, { team: true });
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// Droomtuin: moonflowers around a little pond, under a silver arch.
export function dreamGarden() {
  const b = new MB();
  b.cyl(1.45, 1.5, 0.12, 0x4e6b34, { y: 0.04 }, 16);
  b.cyl(0.7, 0.75, 0.06, 0x6fb5e8, { x: 0.2, y: 0.12, z: 0.2 }, 14);
  b.tor(0.72, 0.06, M.silverD, { x: 0.2, y: 0.12, z: 0.2, rx: PI / 2 }, PI * 2, 4, 16);
  // silver arch with a dream catcher
  for (const x of [-0.9, 0.9]) b.cyl(0.07, 0.08, 2.0, M.silver, { x, y: 1.0, z: -0.9 }, 8);
  b.tor(0.9, 0.06, M.silver, { y: 2.0, z: -0.9 }, PI, 4, 16);
  b.tor(0.32, 0.025, M.silverD, { y: 1.85, z: -0.9 }, PI * 2, 4, 14);
  for (let i = 0; i < 4; i++) b.cyl(0.008, 0.008, 0.6, 0xffffff, { y: 1.85, z: -0.9, rz: i * PI / 4 }, 3);
  b.pivot('flame', 0, 1.85, -0.9);
  b.sph(0.08, 0xffd6f5, { ch: 'flame', y: 1.85, z: -0.9 }, 7, 5);
  b.pivot('glowSpin', 0, 2.75, -0.9);
  b.ico(0.18, 0xffb8ee, { ch: 'glowSpin', y: 2.75, z: -0.9, sy: 1.6 });
  // moonflowers
  for (const [x, z, h] of [[-1.0, 0.4, 0.7], [-0.7, 0.95, 0.55], [1.05, -0.2, 0.65], [0.95, 0.9, 0.5], [-1.1, -0.3, 0.6]]) {
    b.cyl(0.02, 0.02, h, 0x3f6b3a, { x, y: h / 2, z }, 4);
    b.cone(0.16, 0.2, 0xf4eeff, { x, y: h + 0.05, z, rx: PI }, 6);
    b.sph(0.05, M.glow, { x, y: h + 0.06, z }, 5, 4);
  }
  toadstool(b, 0.3, -0.4, 0.5, 0.3, M.cap, { team: true });
  toadstool(b, -0.45, -0.1, 0.32, 0.2, M.lilac);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2 };
}

export function lanternHouse() {
  const b = new MB();
  b.cyl(0.95, 1.0, 0.1, 0x5d7a3a, { y: 0.03 }, 14);
  b.cyl(0.42, 0.5, 1.1, M.stem, { y: 0.6 }, 10);
  b.box(0.3, 0.5, 0.08, 0x5a3a7a, { y: 0.35, z: 0.46 });
  b.cyl(0.08, 0.08, 0.05, 0x2c2638, { x: 0.3, y: 0.8, z: 0.4, rx: PI / 2 }, 8);
  b.sph(0.85, M.capT, { y: 1.18, sy: 0.55, team: true, shade: 0.35 }, 12, 8);
  for (let i = 0; i < 5; i++) b.sph(0.12, 0xffffff, { x: Math.cos(i * 1.3) * 0.5, y: 1.52, z: Math.sin(i * 1.3) * 0.5, sy: 0.45 }, 5, 4);
  toadstool(b, -0.7, 0.5, 0.3, 0.2, M.lilac);
  // lantern on a curved pole
  b.cyl(0.025, 0.025, 1.3, M.silverD, { x: 0.75, y: 0.65, z: 0.45 }, 5);
  b.cyl(0.02, 0.02, 0.3, M.silverD, { x: 0.65, y: 1.3, z: 0.45, rz: PI / 2 }, 4);
  b.pivot('flame', 0.52, 1.12, 0.45);
  b.sph(0.13, M.glow, { ch: 'flame', x: 0.52, y: 1.12, z: 0.45, sy: 1.3 }, 8, 6);
  b.cone(0.12, 0.1, M.silver, { x: 0.52, y: 1.3, z: 0.45 }, 6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.6 };
}

export function thornCourt() {
  const b = new MB();
  b.cyl(1.45, 1.5, 0.12, 0x4e6b34, { y: 0.04 }, 16);
  // hedge walls of thorns with purple flowers
  for (const [x, z, ry, w] of [[-1.0, -0.2, PI / 2, 2.0], [1.0, -0.2, PI / 2, 2.0], [0, -1.15, 0, 1.9]]) {
    b.box(w, 0.9, 0.32, M.thorn, { x, y: 0.5, z, ry, shade: 0.3 });
    for (let i = 0; i < 4; i++) {
      const t = (i - 1.5) / 4 * w;
      const px = ry ? x : x + t, pz = ry ? z + t : z;
      b.sph(0.08, M.cap, { x: px, y: 0.98, z: pz, team: true }, 6, 4);
      b.cone(0.03, 0.16, 0x2c4a28, { x: px + 0.05, y: 0.7, z: pz + 0.16, rx: 1.2 }, 4);
    }
  }
  // silver arch with a moth emblem
  for (const x of [-0.6, 0.6]) b.cyl(0.07, 0.08, 1.6, M.silver, { x, y: 0.8, z: 0.95 }, 8);
  b.tor(0.6, 0.06, M.silver, { y: 1.6, z: 0.95 }, PI, 4, 14);
  b.sph(0.16, M.purple, { y: 2.15, z: 0.95, sx: 1.6, sy: 0.6, sz: 0.3, team: true }, 8, 5);
  // a training post with thorny vines
  b.cyl(0.08, 0.08, 1.2, C.woodD, { x: 0.35, y: 0.6, z: -0.2 }, 6);
  b.tor(0.11, 0.03, M.thorn, { x: 0.35, y: 0.7, z: -0.2, rx: PI / 2 }, PI * 2, 4, 8);
  b.tor(0.11, 0.03, M.thorn, { x: 0.35, y: 1.0, z: -0.2, rx: PI / 2 }, PI * 2, 4, 8);
  b.cyl(0.03, 0.03, 1.4, M.silverD, { x: -1.1, y: 1.3, z: 0.8 }, 5);
  b.box(0.04, 0.3, 0.45, C.cloth, { ch: 'flag', x: -1.1, y: 1.85, z: 1.04, team: true, shade: 0 });
  b.pivot('flag', -1.1, 1.85, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2 };
}

export function cocoonNursery() {
  const b = new MB();
  b.cyl(1.4, 1.45, 0.12, 0x4e6b34, { y: 0.04 }, 16);
  // a frame of twisted branches
  for (const x of [-1.1, 1.1]) b.cyl(0.1, 0.14, 2.4, C.woodD, { x, y: 1.2, z: -0.3, rz: x > 0 ? 0.08 : -0.08 }, 7);
  b.cyl(0.08, 0.08, 2.4, C.woodD, { y: 2.3, z: -0.3, rz: PI / 2 }, 7);
  // silky cocoons hanging from the beam
  for (const [x, h] of [[-0.6, 0.9], [0, 1.1], [0.6, 0.8]]) {
    b.cyl(0.01, 0.01, 2.3 - h - 0.4, 0xf2efe6, { x, y: (2.3 + h + 0.4) / 2, z: -0.3 }, 3);
    b.sph(0.26, 0xf2efe6, { x, y: h, z: -0.3, sy: 1.6, shade: 0.3 }, 9, 7);
    b.tor(0.2, 0.02, M.lilac, { x, y: h, z: -0.3, rx: PI / 2 }, PI * 2, 3, 10);
  }
  // a small moth resting on the beam
  b.sph(0.1, M.mothD, { x: 0.9, y: 2.42, z: -0.3, sz: 1.5 }, 7, 5);
  b.sph(0.2, M.moth, { x: 0.78, y: 2.46, z: -0.3, sy: 0.1, sz: 0.6 }, 7, 4);
  b.sph(0.2, M.moth, { x: 1.02, y: 2.46, z: -0.3, sy: 0.1, sz: 0.6 }, 7, 4);
  toadstool(b, 0.8, 0.8, 0.45, 0.3, M.cap, { team: true });
  toadstool(b, -0.8, 0.7, 0.35, 0.24, M.lilac);
  b.pivot('flame', 0, 0.3, 0.8);
  b.sph(0.12, M.glow, { ch: 'flame', y: 0.3, z: 0.8 }, 7, 5);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.4 };
}

export function fairyRing() {
  const b = new MB();
  b.cyl(0.95, 1.0, 0.06, 0x6c8f42, { y: 0.02 }, 16);
  b.tor(0.72, 0.05, M.lilac, { y: 0.06, rx: PI / 2 }, PI * 2, 4, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    toadstool(b, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.18 + (i % 2) * 0.1, 0.13, i % 2 ? M.cap : M.lilac, { team: i % 4 === 0 });
  }
  b.pivot('flame', 0, 0.35, 0);
  b.sph(0.12, M.moon, { ch: 'flame', y: 0.35 }, 8, 6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.2 };
}

export function moonTower() {
  const b = new MB();
  b.cyl(0.8, 0.9, 0.2, M.silverD, { y: 0.08 }, 10);
  b.cyl(0.34, 0.5, 3.4, M.silver, { y: 1.85 }, 10);
  for (const y of [0.9, 2.0, 3.1]) b.tor(0.44 - y * 0.03, 0.04, M.thorn, { y, rx: PI / 2 }, PI * 2, 4, 10);
  b.box(0.12, 0.4, 0.06, 0x2c2638, { y: 2.6, z: 0.4 });
  b.cyl(0.55, 0.42, 0.3, M.purple, { y: 3.7, team: true }, 10);
  // the moon mirror on top
  b.tor(0.46, 0.06, M.silver, { y: 4.5, z: 0.02 }, PI * 2, 4, 16);
  b.pivot('flame', 0, 4.5, 0);
  b.cyl(0.4, 0.4, 0.05, M.moon, { ch: 'flame', y: 4.5, rx: PI / 2 }, 16);
  b.cone(0.1, 0.4, M.silver, { y: 5.0 }, 6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.0 };
}

// a glowing bolt of moonlight (projectile)
export function moonBolt() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.sph(0.12, M.moon, { ch: 'flame', sz: 1.8 }, 7, 5);
  b.sph(0.07, 0xffffff, { ch: 'flame', z: 0.1 }, 6, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.2 };
}

export function spark() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.sph(0.11, 0xfff3a0, { ch: 'flame', sz: 1.6 }, 7, 5);
  b.sph(0.06, 0xffffff, { ch: 'flame', z: 0.08 }, 6, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.2 };
}

// Magiërstoren: a slender stone tower with a blue roof and a floating crystal.
export function mageTower() {
  const b = new MB();
  b.box(2.8, 0.35, 2.8, C.stoneD, { y: 0.05 });
  b.cyl(0.95, 1.1, 2.6, C.stone, { y: 1.5 }, 12);
  b.cyl(0.8, 0.95, 1.4, C.stone, { y: 3.4 }, 12);
  b.cyl(1.02, 1.02, 0.12, C.stoneD, { y: 2.8 }, 12);
  for (const y of [1.3, 2.2, 3.4]) b.box(0.14, 0.34, 0.06, 0x2c2638, { y, z: y > 3 ? 0.88 : 1.02 });
  b.cone(1.15, 1.6, 0x3a4fa8, { y: 4.85, shade: 0.35 }, 12);
  b.cyl(1.0, 1.0, 0.1, C.cloth, { y: 4.1, team: true }, 12);
  for (let i = 0; i < 6; i++) b.sph(0.05, 0xfff3a0, { x: Math.cos(i) * 0.6, y: 4.5 + (i % 3) * 0.3, z: Math.sin(i) * 0.6 + 0.15 }, 4, 3);
  b.box(0.7, 1.0, 0.1, C.woodD, { y: 0.75, z: 1.08 });
  b.cyl(0.35, 0.35, 0.1, C.woodD, { y: 1.25, z: 1.08, rx: PI / 2 }, 10);
  // a little annex with books
  b.box(1.0, 1.0, 0.9, C.plaster, { x: 1.0, y: 0.7, z: -0.6 });
  b.roof(1.15, 1.05, 0.5, 0x3a4fa8, { x: 1.0, y: 1.2, z: -0.6 });
  for (let i = 0; i < 3; i++) b.box(0.1, 0.24, 0.16, [0x8a2a2a, 0x2a5a8a, 0x4a7a2a][i], { x: -1.0 + i * 0.13, y: 0.38, z: 1.0 });
  // a band of glowing runes around the tower
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(0.08, 0.26, 0.03, 0x7fe0ff, { ch: 'glowRunes', x: Math.sin(a) * 1.04, y: 2.2 + (i % 2) * 0.12, z: Math.cos(a) * 1.04, ry: a });
  }
  // floating crystal over the spire
  b.pivot('glowSpin', 0, 6.05, 0);
  b.ico(0.28, 0x9fe8ff, { ch: 'glowSpin', y: 6.05, sy: 1.6 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.6 };
}

export function fireBolt() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.sph(0.2, 0xff7a1a, { ch: 'flame', sz: 1.5 }, 8, 6);
  b.sph(0.12, 0xfff0a0, { ch: 'flame', z: 0.08 }, 7, 5);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.3 };
}
// things that fall from the sky (spell effects)
export function bigHammer() {
  const b = new MB();
  b.pivot('glow', 0, 2.2, 0);
  b.cyl(0.12, 0.12, 3.4, C.woodD, { y: 2.6 }, 8);
  b.box(1.5, 1.0, 1.0, 0xffd34d, { ch: 'glow', y: 0.5 });
  b.box(1.6, 0.18, 1.1, 0xfff6c0, { ch: 'glow', y: 0.5 });
  return { ch: b.build(), rig: 'none', scale: 1, height: 4 };
}
export function meteorRock() {
  const b = new MB();
  b.dod(0.9, 0x6a3a1a, {});
  b.pivot('flame', 0, 0.6, 0);
  b.sph(0.8, 0xff7a1a, { ch: 'flame', y: 0.7, sy: 1.6 }, 8, 6);
  b.sph(0.5, 0xfff0a0, { ch: 'flame', y: 0.4 }, 7, 5);
  return { ch: b.build(), rig: 'none', scale: 1, height: 2 };
}
export function starRock() {
  const b = new MB();
  b.pivot('glow', 0, 0, 0);
  b.ico(0.45, 0xfff3a0, { ch: 'glow' });
  b.sph(0.3, 0xcfe6ff, { ch: 'glow', y: 0.6, sy: 2.2 }, 7, 5);
  return { ch: b.build(), rig: 'none', scale: 1, height: 1 };
}

// Altaar der Helden: a stone altar under a pillared canopy with a golden statue.
export function altar() {
  const b = new MB();
  b.box(2.9, 0.3, 2.9, C.stoneD, { y: 0.05 });
  b.box(2.3, 0.2, 2.3, C.stone, { y: 0.3 });
  for (const [x, z] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
    b.cyl(0.14, 0.17, 2.0, C.plaster, { x, y: 1.4, z }, 10);
    b.box(0.36, 0.14, 0.36, C.stone, { x, y: 2.45, z });
  }
  b.box(2.4, 0.2, 2.4, C.stone, { y: 2.6 });
  b.roof(2.6, 2.5, 0.8, C.cloth, { y: 2.7, team: true, shade: 0.35 });
  b.box(2.65, 0.06, 0.1, C.gold, { y: 3.5 });
  b.box(0.8, 0.6, 0.5, C.stone, { y: 0.7 });
  b.box(0.9, 0.08, 0.6, C.gold, { y: 1.02 });
  for (const x of [-0.25, 0, 0.25]) b.box(0.1, 0.26, 0.02, 0xffd86a, { ch: 'glowRunes', x, y: 0.72, z: 0.26 });
  b.pivot('glowSpin', 0, 4.15, 0);
  b.ico(0.22, 0xffe58a, { ch: 'glowSpin', y: 4.15, sy: 1.7 });
  // golden statue of a hero raising a sword
  b.sph(0.16, C.gold, { y: 1.65 }, 8, 6);
  b.cyl(0.13, 0.17, 0.5, C.gold, { y: 1.3 });
  b.box(0.05, 0.7, 0.05, C.gold, { x: 0.18, y: 1.9, z: 0.05, rz: -0.2 });
  b.pivot('flame', -0.6, 1.3, 0.5);
  for (const x of [-0.6, 0.6]) {
    b.cyl(0.06, 0.08, 0.7, C.metalD, { x, y: 0.75, z: 0.55 }, 6);
    b.sph(0.1, 0xff9a2a, { ch: 'flame', x, y: 1.18, z: 0.55, sy: 1.4 }, 6, 5);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.6 };
}

// De Marskramer: a cart with a striped canopy, full of wares, and a cheerful merchant.
export function merchant() {
  const b = new MB();
  b.cyl(1.55, 1.6, 0.06, 0xb59a6a, { y: 0.02 }, 16);
  // cart body on two wheels
  b.box(1.9, 0.5, 1.1, C.wood, { y: 0.75, z: -0.2 });
  b.box(2.0, 0.08, 1.2, C.woodD, { y: 1.02, z: -0.2 });
  for (const x of [-0.75, 0.75]) {
    b.tor(0.38, 0.06, C.woodD, { x, y: 0.42, z: 0.38 }, PI * 2, 4, 12);
    b.cyl(0.05, 0.05, 0.1, C.metalD, { x, y: 0.42, z: 0.38, rx: PI / 2 }, 6);
    for (let i = 0; i < 4; i++) b.box(0.04, 0.72, 0.04, C.woodD, { x, y: 0.42, z: 0.38, rx: (i * PI) / 4 });
  }
  b.cyl(0.04, 0.04, 1.6, C.woodD, { x: 0.3, y: 0.6, z: 0.9, rx: PI / 2 + 0.15 }, 5);
  // striped canopy on four poles
  for (const [x, z] of [[-0.9, -0.7], [0.9, -0.7], [-0.9, 0.3], [0.9, 0.3]]) b.cyl(0.035, 0.035, 1.3, C.woodD, { x, y: 1.6, z }, 5);
  for (let i = 0; i < 6; i++) b.box(0.34, 0.06, 1.3, i % 2 ? 0xf3e6c8 : 0xd8642a, { x: -0.85 + i * 0.34, y: 2.3, z: -0.2, rx: 0.12 });
  b.box(2.1, 0.12, 0.06, 0xd8642a, { y: 2.2, z: 0.46 });
  // wares: crates, a barrel, sacks, pots and a rolled carpet
  b.box(0.4, 0.35, 0.4, C.wood, { x: -0.55, y: 1.25, z: -0.35 });
  b.box(0.3, 0.28, 0.3, 0x9a6a3a, { x: -0.5, y: 1.55, z: -0.35, ry: 0.4 });
  b.cyl(0.18, 0.16, 0.4, C.woodD, { x: 0.05, y: 1.25, z: -0.45 }, 8);
  b.sph(0.2, C.tan, { x: 0.5, y: 1.2, z: -0.3, sy: 0.8 }, 7, 5);
  b.sph(0.12, 0x3aa83a, { x: 0.15, y: 1.17, z: 0.05 }, 6, 5);
  b.sph(0.1, 0xc23b2b, { x: 0.32, y: 1.15, z: 0.12 }, 6, 5);
  b.cyl(0.1, 0.13, 0.22, 0x4a7ab8, { x: 0.65, y: 1.17, z: 0.05 }, 7);
  b.cyl(0.1, 0.1, 0.9, 0x8a2a4a, { x: -0.1, y: 1.14, z: 0.1, rz: PI / 2 }, 8);
  // hanging lantern
  b.pivot('flame', 0.9, 1.75, 0.35);
  b.sph(0.09, 0xffc85a, { ch: 'flame', x: 0.9, y: 1.75, z: 0.35, sy: 1.3 }, 6, 5);
  // the merchant: round belly, big hat, a moustache and a coin purse
  b.cyl(0.09, 0.08, 0.4, 0x5a4a32, { x: -1.15, y: 0.22, z: 0.75 }, 6);
  b.cyl(0.09, 0.08, 0.4, 0x5a4a32, { x: -0.95, y: 0.22, z: 0.75 }, 6);
  b.sph(0.32, 0x2a7a6a, { x: -1.05, y: 0.75, z: 0.75, sy: 1.05 }, 9, 7);
  b.cyl(0.33, 0.33, 0.06, C.leather, { x: -1.05, y: 0.62, z: 0.75 }, 10);
  b.sph(0.08, C.gold, { x: -0.8, y: 0.6, z: 0.9 }, 6, 5);
  b.sph(0.2, C.skin, { x: -1.05, y: 1.2, z: 0.75 }, 9, 7);
  b.sph(0.03, C.eye, { x: -1.12, y: 1.24, z: 0.93 }, 5, 4);
  b.sph(0.03, C.eye, { x: -0.98, y: 1.24, z: 0.93 }, 5, 4);
  b.sph(0.05, 0xe8907a, { x: -1.05, y: 1.18, z: 0.95 }, 5, 4);
  b.box(0.2, 0.04, 0.04, C.hair, { x: -1.05, y: 1.12, z: 0.94 });
  b.cyl(0.36, 0.36, 0.04, 0x6a3a8a, { x: -1.05, y: 1.36, z: 0.75 }, 12);
  b.cyl(0.18, 0.2, 0.25, 0x6a3a8a, { x: -1.05, y: 1.5, z: 0.75 }, 10);
  b.cone(0.05, 0.25, 0xd8642a, { x: -0.9, y: 1.62, z: 0.7, rz: -0.8 }, 4); // feather
  b.pivot('armR', -0.8, 0.95, 0.75);
  b.cyl(0.07, 0.06, 0.34, 0x2a7a6a, { ch: 'armR', x: -0.78, y: 1.05, z: 0.85, rz: -2.4 }, 6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// an item lying on the ground: a small leather pouch with a glint
export function lootBag() {
  const b = new MB();
  b.sph(0.22, 0x9a6a3a, { y: 0.2, sy: 0.9 }, 8, 6);
  b.cyl(0.08, 0.12, 0.1, 0x9a6a3a, { y: 0.42 }, 7);
  b.tor(0.08, 0.02, C.gold, { y: 0.4, rx: PI / 2 }, PI * 2, 3, 8);
  b.pivot('glow', 0, 0.55, 0);
  b.ico(0.07, 0xfff3a0, { ch: 'glow', y: 0.55 });
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.6 };
}

export function barracks() {
  const b = new MB();
  b.box(2.95, 0.5, 2.6, C.stoneD, { y: 0.05 });
  b.box(2.6, 1.35, 1.9, C.plaster, { y: 0.95, z: -0.2 });
  for (const x of [-1.25, -0.42, 0.42, 1.25]) b.box(0.1, 1.35, 1.96, C.woodD, { x, y: 0.95, z: -0.2 });
  b.box(2.66, 0.1, 1.96, C.woodD, { y: 1.6, z: -0.2 });
  b.roof(2.95, 2.3, 1.1, C.cloth, { y: 1.62, z: -0.2, team: true, shade: 0.35 });
  b.box(2.98, 0.07, 0.12, C.gold, { y: 2.72, z: -0.2 });
  b.box(0.8, 1.0, 0.1, C.woodD, { y: 0.8, z: 0.76 });
  b.box(0.04, 1.0, 0.12, C.metalD, { y: 0.8, z: 0.8 });
  for (const x of [-0.85, 0.85]) b.box(0.3, 0.32, 0.06, 0x2c2638, { x, y: 1.1, z: 0.76 });
  // side tower
  b.box(0.8, 2.2, 0.8, C.stone, { x: 1.05, y: 1.4, z: -0.75 });
  b.cone(0.68, 0.9, C.cloth, { x: 1.05, y: 2.95, z: -0.75, ry: PI / 4, team: true, shade: 0.35 }, 4);
  // training dummy + weapon rack
  b.cyl(0.04, 0.04, 0.9, C.wood, { x: -1.0, y: 0.6, z: 1.0 }, 5);
  b.box(0.6, 0.06, 0.06, C.wood, { x: -1.0, y: 0.85, z: 1.0 });
  b.sph(0.18, C.straw, { x: -1.0, y: 0.75, z: 1.0, sy: 1.3 }, 7, 6);
  b.sph(0.12, C.straw, { x: -1.0, y: 1.1, z: 1.0 }, 6, 5);
  b.box(0.7, 0.05, 0.08, C.wood, { x: 0.95, y: 0.7, z: 1.0 });
  for (let i = 0; i < 3; i++) b.box(0.04, 0.6, 0.02, C.metal, { x: 0.7 + i * 0.25, y: 0.62, z: 1.04, rz: 0.15 });
  // banner pole
  b.cyl(0.03, 0.03, 1.4, C.woodD, { x: -1.3, y: 2.6, z: -0.2 }, 5);
  b.box(0.04, 0.3, 0.45, C.cloth, { ch: 'flag', x: -1.3, y: 3.1, z: 0.04, team: true, shade: 0 });
  b.pivot('flag', -1.3, 3.1, -0.2);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.4 };
}

export function tower() {
  const b = new MB();
  b.cyl(0.9, 0.98, 0.7, C.stoneD, { y: 0.15 }, 10);
  b.cyl(0.6, 0.74, 3.3, C.stone, { y: 2.1 }, 10);
  for (const y of [1.3, 2.5]) b.box(0.1, 0.35, 0.06, 0x2c2638, { y, z: 0.7 });
  b.cyl(0.95, 0.8, 0.3, C.wood, { y: 3.85 }, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(0.08, 0.4, 0.08, C.woodD, { x: Math.sin(a) * 0.85, y: 4.2, z: Math.cos(a) * 0.85 });
  }
  b.cyl(0.88, 0.88, 0.06, C.woodD, { y: 4.38 }, 10);
  b.cyl(0.06, 0.06, 0.6, C.woodD, { y: 4.6 }, 5);
  b.cone(0.98, 1.2, C.cloth, { y: 5.0, team: true, shade: 0.35 }, 10);
  b.sph(0.08, C.gold, { y: 5.65 }, 6, 5);
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.6 };
}

export function goldMine() {
  const b = new MB();
  b.dod(1.35, C.rock, { y: 0.55, sy: 0.75, sx: 1.05 });
  b.dod(0.8, C.rockD, { x: -0.9, y: 0.45, z: -0.6 });
  b.dod(0.75, C.rock, { x: 0.95, y: 0.5, z: -0.45, ry: 1 });
  b.dod(0.6, C.rockD, { x: 0.2, y: 1.35, z: -0.5, ry: 2 });
  b.dod(0.45, C.rock, { x: -1.15, y: 0.3, z: 0.6 });
  // entrance
  b.box(0.95, 0.85, 0.4, 0x1b130d, { y: 0.48, z: 1.0 });
  b.box(0.12, 1.05, 0.12, C.wood, { x: -0.52, y: 0.52, z: 1.15 });
  b.box(0.12, 1.05, 0.12, C.wood, { x: 0.52, y: 0.52, z: 1.15 });
  b.box(1.3, 0.14, 0.16, C.wood, { y: 1.08, z: 1.15 });
  // gold veins and pile
  const golds = [[-0.4, 1.0, 0.75], [0.6, 0.9, 0.6], [0.1, 1.5, 0.15], [-0.8, 0.7, 0.1], [0.95, 0.75, -0.1], [-0.2, 1.65, -0.4]];
  for (const [x, y, z] of golds) b.ico(0.14, C.gold, { x, y, z, ry: x * 3 });
  b.cyl(0.32, 0.4, 0.2, C.gold, { x: 0.85, y: 0.1, z: 1.05 }, 7);
  b.ico(0.15, C.gold, { x: 0.8, y: 0.25, z: 1.05 });
  // cart + rails
  b.box(0.06, 0.04, 1.1, C.metalD, { x: -0.22, y: 0.03, z: 1.55 });
  b.box(0.06, 0.04, 1.1, C.metalD, { x: 0.22, y: 0.03, z: 1.55 });
  b.box(0.5, 0.3, 0.42, C.woodD, { x: -0.62, y: 0.28, z: 1.2 });
  b.ico(0.15, C.gold, { x: -0.62, y: 0.45, z: 1.2 });
  return { ch: b.build(), rig: 'static', scale: 1, height: 2.4 };
}

// Leytoren (Koninkrijk): a stone obelisk with a band of runes, a crystal on top drawing on the ley line
export function leyTower() {
  const b = new MB();
  b.cyl(0.95, 1.05, 0.3, C.stoneD, { y: 0.15 }, 8);
  b.cyl(0.55, 0.75, 2.6, C.stone, { y: 1.6 }, 6);
  b.cyl(0.62, 0.62, 0.22, 0x2f4aa8, { y: 1.4, team: true }, 6);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.box(0.12, 0.3, 0.04, 0x9fe8ff, { ch: 'glowRune', x: Math.sin(a) * 0.66, y: 2.15, z: Math.cos(a) * 0.66, ry: a }); }
  b.cone(0.6, 0.5, C.stoneD, { y: 3.1 }, 6);
  b.pivot('glowSpin', 0, 3.75, 0);
  b.ico(0.32, 0xb8a8ff, { ch: 'glowSpin', y: 3.75, sy: 1.5 }, 0);
  return { ch: b.build(), rig: 'static', scale: 1, height: 4.2 };
}
// Sterrenkelk (Maanhof): a crystal chalice on a toadstool stem, brimming with stardust
export function leyChalice() {
  const b = new MB();
  b.cyl(0.8, 0.95, 0.25, 0x5a4a6e, { y: 0.12 }, 10);
  b.cyl(0.22, 0.32, 1.7, 0xe8e0f0, { y: 1.1 }, 8);
  b.cone(0.95, 0.9, 0x8f7ad8, { y: 2.4, rx: Math.PI }, 10);
  b.cyl(0.95, 0.95, 0.12, 0xd8ccff, { y: 2.88, team: true }, 12);
  b.pivot('glow', 0, 3.0, 0);
  b.sph(0.62, 0xc9b6ff, { ch: 'glow', y: 3.0, sy: 0.35 }, 10, 5);
  b.pivot('glowSpin', 0, 3.4, 0);
  b.ico(0.18, 0xfff6d0, { ch: 'glowSpin', y: 3.4 }, 0);
  return { ch: b.build(), rig: 'static', scale: 1, height: 3.6 };
}

// De Wensput: a round stone well under a little roof, with a bucket and glinting coins in the water
export function wishingWell() {
  const b = new MB();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.box(0.42, 0.62, 0.22, i % 2 ? C.stone : C.stoneD, { x: Math.sin(a) * 0.72, y: 0.31, z: Math.cos(a) * 0.72, ry: a });
  }
  b.cyl(0.66, 0.66, 0.06, 0x2a6fa8, { y: 0.48 }, 14);               // the water
  for (const [x, z] of [[0.2, 0.1], [-0.25, 0.2], [0.05, -0.3], [-0.1, -0.05]]) b.cyl(0.06, 0.06, 0.02, C.gold, { x, y: 0.52, z }, 7);
  b.pivot('glow', 0, 0.56, 0);
  b.ico(0.1, 0x9fe8ff, { ch: 'glow', y: 0.56 });
  for (const s of [-1, 1]) b.box(0.1, 1.5, 0.1, C.woodD, { x: s * 0.72, y: 1.05 });
  b.cyl(0.05, 0.05, 1.5, C.wood, { y: 1.45, rz: Math.PI / 2 }, 6);   // the winch
  b.roof(1.9, 1.3, 0.55, 0x8a4a2e, { y: 1.75 });
  b.cyl(0.13, 0.11, 0.18, C.wood, { x: 0.25, y: 1.05 }, 8);          // the bucket on its rope
  b.cyl(0.01, 0.01, 0.35, 0x8a7a5a, { x: 0.25, y: 1.3 }, 3);
  return { ch: b.build(), rig: 'static', scale: 1, height: 2.4 };
}
// a hero under the wishing well's curse: a large, indignant frog with a tiny crown
export function cursedFrog() {
  const b = new MB();
  b.sph(0.3, 0x6aa33a, { y: 0.24, sx: 1.1, sy: 0.75, sz: 1.2 }, 9, 7);
  b.sph(0.22, 0xe6e0a8, { y: 0.18, z: 0.12, sx: 0.9, sy: 0.6 }, 8, 6);
  for (const s of [-1, 1]) {
    b.sph(0.1, 0xf2f2e0, { x: s * 0.15, y: 0.46, z: 0.18 }, 7, 5);
    b.sph(0.045, 0x111111, { x: s * 0.15, y: 0.48, z: 0.27 }, 5, 4);
    b.box(0.16, 0.06, 0.3, 0x55882e, { x: s * 0.26, y: 0.03, z: -0.14 });
  }
  b.cyl(0.09, 0.1, 0.08, C.gold, { y: 0.56, z: 0.05 }, 6);             // what is left of the hero's glory
  for (let i = 0; i < 5; i++) b.cone(0.022, 0.07, C.gold, { x: Math.sin(i * 1.26) * 0.08, y: 0.63, z: 0.05 + Math.cos(i * 1.26) * 0.08 }, 4);
  return { ch: b.build(), rig: 'none', scale: 1.4, height: 0.8 };
}
// a wooden bridge over a river: deck along z, from -len/2 to len/2, with railings on both sides
export function bridge(len, w) {
  const b = new MB();
  const half = len / 2, n = Math.max(4, Math.round(len / 0.42));
  for (let i = 0; i < n; i++) {
    const z = -half + (i + 0.5) * (len / n);
    b.box(w * 2 + 0.2, 0.1, len / n - 0.05, i % 3 ? C.wood : 0x9a6a38, { y: 0.05, z, ry: (i % 2 ? 0.02 : -0.02) });
  }
  for (const s of [-1, 1]) {
    const x = s * (w + 0.05);
    b.box(0.14, 0.14, len, C.woodD, { x, y: -0.02 });
    // railing: posts and a rail on top
    const posts = Math.max(3, Math.round(len / 1.4));
    for (let i = 0; i <= posts; i++) b.box(0.12, 0.62, 0.12, C.woodD, { x, y: 0.36, z: -half + (i * len) / posts });
    b.box(0.1, 0.09, len + 0.1, C.wood, { x, y: 0.66 });
    b.box(0.07, 0.07, len, C.wood, { x, y: 0.38 });
  }
  // stone abutments where the bridge meets the bank
  for (const z of [-half, half]) b.box(w * 2 + 0.6, 0.5, 0.5, C.stoneD, { y: -0.15, z });
  return b.build();
}

export function scaffold(size) {
  const b = new MB();
  const s = size * 0.48, h = size * 0.55 + 0.6;
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) b.cyl(0.05, 0.05, h, C.wood, { x, y: h / 2, z }, 5);
  for (const y of [h * 0.35, h * 0.7, h]) {
    b.box(s * 2, 0.06, 0.08, C.wood, { y, z: s });
    b.box(s * 2, 0.06, 0.08, C.wood, { y, z: -s });
    b.box(0.08, 0.06, s * 2, C.wood, { x: s, y });
    b.box(0.08, 0.06, s * 2, C.wood, { x: -s, y });
  }
  b.box(s * 2.0, 0.05, 0.4, 0xb08050, { y: h * 0.35 + 0.05, z: s + 0.2 });
  b.box(0.06, Math.hypot(s * 2, h * 0.35) * 0.95, 0.06, C.woodD, { x: 0, y: h * 0.18, z: s + 0.02, rz: Math.atan2(s * 2, h * 0.35) });
  return { ch: b.build(), rig: 'static', scale: 1, height: h };
}

export function banditCamp() {
  const b = new MB();
  const cloth = 0xa88a5e, cloth2 = 0x8a6d48;
  b.cone(1.0, 1.4, cloth, { x: -1.7, y: 0.7, z: -1.2 }, 6);
  b.cone(0.8, 1.15, cloth2, { x: 1.6, y: 0.58, z: -1.5, ry: 0.5 }, 6);
  b.cyl(0.04, 0.04, 0.5, C.woodD, { x: -1.7, y: 1.5, z: -1.2 }, 4);
  b.box(0.6, 0.5, 0.5, C.wood, { x: 1.8, y: 0.25, z: 1.2 });
  b.box(0.45, 0.4, 0.4, C.woodD, { x: 1.5, y: 0.2, z: 1.7, ry: 0.4 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    b.dod(0.14, C.rockD, { x: Math.sin(a) * 0.42, y: 0.06, z: Math.cos(a) * 0.42 });
  }
  b.cyl(0.06, 0.06, 0.7, C.woodD, { y: 0.1, rz: PI / 2, ry: 0.5 }, 5);
  b.cyl(0.06, 0.06, 0.7, C.woodD, { y: 0.12, rz: PI / 2, ry: -0.7 }, 5);
  b.cone(0.26, 0.55, 0xff9a2a, { ch: 'flame', y: 0.35 }, 6);
  b.cone(0.15, 0.45, 0xffe27a, { ch: 'flame', y: 0.33, x: 0.05 }, 5);
  b.pivot('flame', 0, 0.1, 0);
  return { ch: b.build(), rig: 'camp', scale: 1, height: 1.4 };
}

export function wolfDen() {
  const b = new MB();
  b.dod(0.9, C.rockD, { x: -1.4, y: 0.4, z: -1.0, sy: 0.7 });
  b.dod(0.6, C.rock, { x: 1.5, y: 0.3, z: -1.2 });
  b.dod(0.5, C.rock, { x: -1.6, y: 0.25, z: 1.0 });
  for (let i = 0; i < 4; i++) b.cyl(0.03, 0.03, 0.35, 0xeee6d6, { x: 0.4 + i * 0.15, y: 0.03, z: 0.8 - i * 0.1, rz: PI / 2, ry: i }, 4);
  b.sph(0.08, 0xeee6d6, { x: 0.3, y: 0.06, z: 0.9 }, 5, 4);
  return { ch: b.build(), rig: 'static', scale: 1, height: 1 };
}

export function frogPond() {
  const b = new MB();
  b.cyl(1.3, 1.4, 0.04, 0x4a8ab8, { y: 0.02 }, 16);
  for (const [x, z, r] of [[-0.6, 0.3, 0.3], [0.5, -0.4, 0.26], [0.2, 0.7, 0.22]]) b.cyl(r, r, 0.02, 0x5f9a3a, { x, y: 0.06, z }, 8);
  b.sph(0.06, 0xf4a6c8, { x: -0.55, y: 0.1, z: 0.25 }, 5, 4);
  for (let i = 0; i < 7; i++) b.cyl(0.02, 0.02, 0.6 + (i % 3) * 0.2, 0x6a8a3a, { x: 1.3 + (i % 2) * 0.15, y: 0.35, z: -0.6 + i * 0.2 }, 3);
  b.cyl(0.04, 0.04, 0.16, 0x6a4a2a, { x: 1.36, y: 0.75, z: -0.2 }, 5);
  return { ch: b.build(), rig: 'static', scale: 1, height: 1 };
}
export function boarWallow() {
  const b = new MB();
  b.cyl(1.1, 1.2, 0.04, 0x6a4a2a, { y: 0.02 }, 14);
  b.cyl(0.45, 0.5, 0.35, C.woodD, { x: -1.3, y: 0.18, z: -0.6 }, 8);
  b.cyl(0.4, 0.4, 0.02, 0xb59a6a, { x: -1.3, y: 0.36, z: -0.6 }, 8);
  b.cyl(0.12, 0.12, 1.2, C.wood, { x: 1.2, y: 0.12, z: 0.8, rz: PI / 2, ry: 0.5 }, 6);
  for (let i = 0; i < 5; i++) b.sph(0.06, 0x8a6a3a, { x: 0.3 + i * 0.12, y: 0.05, z: -0.9 + (i % 2) * 0.1 }, 5, 4);
  return { ch: b.build(), rig: 'static', scale: 1, height: 1 };
}

export function arrow() {
  const b = new MB();
  b.cyl(0.02, 0.02, 0.7, C.wood, { rx: PI / 2 }, 4);
  b.cone(0.045, 0.12, C.metal, { z: 0.38, rx: PI / 2 }, 4);
  b.box(0.01, 0.08, 0.12, C.white, { z: -0.3 });
  b.box(0.08, 0.01, 0.12, C.white, { z: -0.3 });
  return { ch: b.build(), rig: 'static', scale: 1.2, height: 0.1 };
}

export function rallyFlag() {
  const b = new MB();
  b.cyl(0.03, 0.03, 1.3, C.woodD, { y: 0.65 }, 5);
  b.box(0.03, 0.32, 0.5, C.cloth, { ch: 'flag', y: 1.12, z: 0.25, team: true, shade: 0 });
  b.pivot('flag', 0, 1.12, 0);
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.3 };
}

// ---------- nature ----------
export function pine() {
  const b = new MB();
  b.cyl(0.11, 0.16, 0.8, 0x7a5230, { y: 0.4 }, 6);
  b.cone(0.95, 1.15, 0xffffff, { y: 1.15, team: true, shade: 0.35 }, 7);
  b.cone(0.75, 1.0, 0xffffff, { y: 1.72, ry: 0.4, team: true, shade: 0.3 }, 7);
  b.cone(0.5, 0.85, 0xffffff, { y: 2.25, ry: 0.9, team: true, shade: 0.25 }, 7);
  return b.build();
}
// winter: a fir with snow on every layer of branches
export function pineSnow() {
  const b = new MB();
  b.cyl(0.11, 0.16, 0.8, 0x6e4a2c, { y: 0.4 }, 6);
  const layers = [[0.95, 1.15, 1.15], [0.75, 1.0, 1.72], [0.5, 0.85, 2.25]];
  layers.forEach(([r, h, y], i) => {
    b.cone(r, h, 0xffffff, { y, ry: i * 0.45, team: true, shade: 0.35 }, 7);
    // snow: a flatter white cone resting on the upper part of the layer
    b.cone(r * 0.72, h * 0.46, 0xf6faff, { y: y + h * 0.2, ry: i * 0.45 + 0.2, shade: 0.12 }, 7);
  });
  b.sph(0.13, 0xffffff, { y: 2.7, sy: 0.8, shade: 0.1 }, 6, 4);
  return b.build();
}
// swamp: a weeping willow, its branches hanging down to the water
export function willow() {
  const b = new MB();
  b.cyl(0.14, 0.24, 1.3, 0x5e4a30, { y: 0.65, rz: 0.06 }, 6);
  b.cyl(0.07, 0.1, 0.6, 0x5e4a30, { x: -0.2, y: 1.25, rz: 0.6 }, 5);
  b.ico(0.66, 0xffffff, { y: 1.75, sy: 0.7, team: true, shade: 0.3 }, 1);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, r = 0.62;
    // drooping strands: long thin cones pointing down
    b.cone(0.2, 1.15, 0xffffff, { x: Math.sin(a) * r, y: 1.15, z: Math.cos(a) * r, rx: Math.PI + Math.cos(a) * 0.18, rz: -Math.sin(a) * 0.18, team: true, shade: 0.45 }, 5);
  }
  return b.build();
}
// swamp decoration: reeds and cattails at the water's edge, lily pads on the water, a little frog
export function reeds() {
  const b = new MB();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1, r = 0.05 + (i % 3) * 0.07, h = 0.45 + (i % 4) * 0.12;
    b.cyl(0.012, 0.018, h, 0x6f8a3a, { x: Math.sin(a) * r, y: h / 2, z: Math.cos(a) * r, rz: Math.sin(a) * 0.12 }, 3);
    if (i % 2 === 0) b.cyl(0.035, 0.035, 0.12, 0x5a3a22, { x: Math.sin(a) * r, y: h - 0.04, z: Math.cos(a) * r }, 5);
  }
  for (let i = 0; i < 3; i++) b.cone(0.03, 0.4, 0x7d9a44, { x: (i - 1) * 0.09, y: 0.2, z: 0.06, rz: (i - 1) * 0.3 }, 3);
  return b.build();
}
export function lilyPad() {
  const b = new MB();
  b.cyl(0.22, 0.22, 0.02, 0x4f8a3a, { y: 0.01 }, 9);
  b.cyl(0.14, 0.14, 0.02, 0x5c9a40, { x: 0.3, y: 0.01, z: 0.12 }, 8);
  b.sph(0.06, 0xf6d0e4, { x: 0.02, y: 0.06, z: 0.02, sy: 0.8 }, 6, 4);
  b.sph(0.035, 0xffe680, { x: 0.02, y: 0.1, z: 0.02 }, 5, 3);
  return b.build();
}
export function frogling() {
  const b = new MB();
  b.sph(0.09, 0x6aa33a, { y: 0.07, sx: 1.1, sy: 0.75, sz: 1.2 }, 7, 5);
  b.sph(0.03, 0xf2f2e0, { x: -0.045, y: 0.13, z: 0.06 }, 5, 4);
  b.sph(0.03, 0xf2f2e0, { x: 0.045, y: 0.13, z: 0.06 }, 5, 4);
  b.sph(0.014, 0x111111, { x: -0.045, y: 0.14, z: 0.085 }, 4, 3);
  b.sph(0.014, 0x111111, { x: 0.045, y: 0.14, z: 0.085 }, 4, 3);
  b.box(0.05, 0.02, 0.1, 0x55882e, { x: -0.08, y: 0.01, z: -0.05 });
  b.box(0.05, 0.02, 0.1, 0x55882e, { x: 0.08, y: 0.01, z: -0.05 });
  return b.build();
}
export function oak() {
  const b = new MB();
  b.cyl(0.13, 0.2, 1.1, 0x7d5533, { y: 0.55 }, 6);
  b.cyl(0.06, 0.08, 0.5, 0x7d5533, { x: 0.22, y: 1.05, rz: -0.7 }, 5);
  // the big crown stays round; the smaller blobs are low-poly (half the triangles, same silhouette)
  b.ico(0.72, 0xffffff, { y: 1.65, team: true, shade: 0.35 }, 1);
  b.ico(0.56, 0xffffff, { x: 0.48, y: 1.4, z: 0.1, team: true, shade: 0.3 }, 0);
  b.ico(0.54, 0xffffff, { x: -0.42, y: 1.48, z: 0.22, team: true, shade: 0.3 }, 0);
  b.ico(0.5, 0xffffff, { x: 0.05, y: 2.15, z: -0.1, team: true, shade: 0.2 }, 0);
  return b.build();
}
// the Askam (missie 7): charred trees, bare and black, a few glowing embers left in the bark (the tint is the soot)
export function deadPine() {
  const b = new MB();
  b.cyl(0.07, 0.17, 2.3, 0xffffff, { y: 1.15, team: true, shade: 0.4 }, 6);
  for (const [y, a, l] of [[1.0, 0.3, 0.7], [1.45, 2.4, 0.6], [1.85, 4.3, 0.5], [2.15, 1.3, 0.35]]) {
    b.cyl(0.025, 0.05, l, 0xffffff, { x: Math.sin(a) * l * 0.4, y: y + 0.1, z: Math.cos(a) * l * 0.4, rz: Math.sin(a) * 1.1, rx: -Math.cos(a) * 1.1, team: true }, 4);
  }
  b.box(0.05, 0.12, 0.03, 0xff7a1a, { y: 0.55, z: 0.13 });
  return b.build();
}
export function deadOak() {
  const b = new MB();
  b.cyl(0.11, 0.22, 1.3, 0xffffff, { y: 0.65, team: true, shade: 0.4 }, 6);
  for (const [a, l, t] of [[0.4, 0.9, 0.9], [2.3, 0.8, 0.8], [4.2, 0.85, 1.0], [5.5, 0.6, 0.6]]) {
    const x = Math.sin(a) * l * 0.45, z = Math.cos(a) * l * 0.45;
    b.cyl(0.04, 0.08, l, 0xffffff, { x, y: 1.5, z, rz: Math.sin(a) * t, rx: -Math.cos(a) * t, team: true }, 4);
    b.cyl(0.02, 0.035, l * 0.55, 0xffffff, { x: x * 2, y: 1.95, z: z * 2, rz: -Math.sin(a) * 0.3, rx: Math.cos(a) * 0.3, team: true }, 4);
  }
  b.box(0.06, 0.1, 0.03, 0xff7a1a, { x: 0.05, y: 0.4, z: 0.2 });
  return b.build();
}
export function stump() {
  const b = new MB();
  b.cyl(0.17, 0.21, 0.22, 0x7a5230, { y: 0.11 }, 7);
  b.cyl(0.15, 0.15, 0.02, 0xd8b98a, { y: 0.225 }, 7);
  return b.build();
}
export function rock() {
  const b = new MB();
  b.dod(0.42, C.rock, { y: 0.15, sy: 0.7 });
  b.dod(0.24, C.rockD, { x: 0.35, y: 0.08, z: 0.1 });
  return b.build();
}
export function bush() {
  const b = new MB();
  b.ico(0.34, 0xffffff, { y: 0.22, team: true, sy: 0.8 }, 1);
  b.ico(0.24, 0xffffff, { x: 0.28, y: 0.16, z: 0.08, team: true }, 0);
  return b.build();
}
export function flowers() {
  const b = new MB();
  const cols = [0xff5fa0, 0xfff36a, 0xffffff, 0xb07aff, 0xff8a3d];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, r = 0.12 + (i % 3) * 0.1;
    b.cyl(0.012, 0.012, 0.18, 0x4f8f2e, { x: Math.sin(a) * r, y: 0.09, z: Math.cos(a) * r }, 3);
    b.ico(0.05, cols[i], { x: Math.sin(a) * r, y: 0.2, z: Math.cos(a) * r });
  }
  return b.build();
}
export function grassTuft() {
  const b = new MB();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    b.cone(0.05, 0.3, 0xffffff, { x: Math.sin(a) * 0.08, y: 0.13, z: Math.cos(a) * 0.08, rz: Math.sin(a) * 0.3, rx: Math.cos(a) * 0.3, team: true, shade: 0.5 }, 3);
  }
  return b.build();
}
export function mushroom() {
  const b = new MB();
  b.cyl(0.03, 0.04, 0.14, 0xf3ead8, { y: 0.07 }, 5);
  b.sph(0.08, 0xd83a2c, { y: 0.15, sy: 0.6 }, 6, 4);
  b.cyl(0.025, 0.035, 0.1, 0xf3ead8, { x: 0.1, y: 0.05, z: 0.04 }, 5);
  b.sph(0.055, 0xd83a2c, { x: 0.1, y: 0.11, z: 0.04, sy: 0.6 }, 6, 4);
  return b.build();
}

// ---------- De Woudclans: moss, bark, fur, antlers and boars ----------
const W = { moss: 0x5d7a3a, mossD: 0x3f5a2a, bark: 0x6b4a2e, barkD: 0x4a3220, ochre: 0xc9a14a, berry: 0xb8343a, amber: 0xe8a830,
  fur: 0x8a6a48, furD: 0x5e4630, furL: 0xc4ab86, antler: 0xeadfc4, leaf: 0x7fae4a, skin: 0xe6ad7c, paint: 0x3f74b8,
  skinD: 0xc98c5e, hair: 0xb8562a, flint: 0x8d8a84, flintD: 0x5f5c58, boar: 0x5a3d28, boarD: 0x3a2618, snout: 0xc48f78 };

// an axe: the handle along `ang` (as in sword()), the blade sideways, away from the body (so it never hides the face)
function axe(b, ch, hx, hy, hz, ang, len = 0.75, s = 1) {
  const cy = Math.cos(ang), sz = Math.sin(ang), out = Math.sign(hx) || 1;
  b.cyl(0.026 * s, 0.026 * s, len, W.bark, { ch, x: hx, y: hy + cy * (len / 2 - 0.12), z: hz + sz * (len / 2 - 0.12), rx: ang }, 5);
  const ty = hy + cy * (len - 0.22), tz = hz + sz * (len - 0.22);
  b.box(0.15 * s, 0.17 * s, 0.05 * s, C.metalD, { ch, x: hx + out * 0.08 * s, y: ty, z: tz, rx: ang });
  b.box(0.045 * s, 0.3 * s, 0.055 * s, C.metal, { ch, x: hx + out * 0.17 * s, y: ty, z: tz, rx: ang });
  b.cone(0.03 * s, 0.1 * s, C.metalD, { ch, x: hx - out * 0.05 * s, y: ty, z: tz, rz: out * PI / 2 }, 4); // a spike at the back
}
// a spear with a flint head, pointing along `ang` from the hand
function spear(b, ch, hx, hy, hz, ang, len = 1.1) {
  const cy = Math.cos(ang), sz = Math.sin(ang);
  b.cyl(0.022, 0.022, len, W.bark, { ch, x: hx, y: hy + cy * (len / 2 - 0.3), z: hz + sz * (len / 2 - 0.3), rx: ang }, 5);
  b.cone(0.05, 0.2, W.flint, { ch, x: hx, y: hy + cy * (len - 0.2), z: hz + sz * (len - 0.2), rx: ang }, 5);
  b.box(0.06, 0.05, 0.06, W.berry, { ch, x: hx, y: hy + cy * (len - 0.32), z: hz + sz * (len - 0.32), rx: ang }); // a tuft of red wool
}
// two branching antlers on a head at height y
function antlers(b, y, z, s = 1, col = W.antler) {
  for (const sd of [-1, 1]) {
    b.cone(0.03 * s, 0.34 * s, col, { x: sd * 0.12 * s, y: y + 0.12 * s, z, rz: -sd * 0.5 }, 5);
    b.cone(0.022 * s, 0.18 * s, col, { x: sd * 0.17 * s, y: y + 0.2 * s, z: z + 0.04 * s, rz: sd * 0.2, rx: 0.3 }, 4);
    b.cone(0.02 * s, 0.16 * s, col, { x: sd * 0.25 * s, y: y + 0.3 * s, z: z - 0.03 * s, rz: -sd * 1.0 }, 4);
  }
}
// a big riding boar for the 'rider' rig; returns the height of the saddle
function boarMount(b, s = 1, fur = W.boar, furD = W.boarD) {
  b.sph(0.46 * s, fur, { y: 0.82 * s, sx: 0.92, sy: 0.82, sz: 1.45, shade: 0.3 }, 10, 8);
  for (let i = 0; i < 7; i++) b.cone(0.06 * s, 0.22 * s, furD, { y: 1.15 * s, z: (0.55 - i * 0.15) * s, rx: -0.35 }, 4); // bristly ridge
  b.sph(0.33 * s, fur, { y: 0.84 * s, z: 0.62 * s, sx: 0.95 }, 9, 7);
  b.cyl(0.13 * s, 0.17 * s, 0.26 * s, W.snout, { y: 0.76 * s, z: 0.96 * s, rx: PI / 2 }, 8);
  b.cyl(0.12 * s, 0.12 * s, 0.02 * s, 0x8a5a4a, { y: 0.76 * s, z: 1.1 * s, rx: PI / 2 }, 8);
  for (const x of [-0.13, 0.13]) {
    b.cone(0.04 * s, 0.26 * s, W.antler, { x: x * s, y: 0.8 * s, z: 0.98 * s, rx: -0.7, rz: x > 0 ? -0.55 : 0.55 }, 5); // tusks
    b.sph(0.04 * s, 0x111111, { x: x * 1.5 * s, y: 0.98 * s, z: 0.86 * s }, 5, 4);
    b.cone(0.09 * s, 0.18 * s, furD, { x: x * 1.9 * s, y: 1.12 * s, z: 0.66 * s, rz: x > 0 ? -0.5 : 0.5 }, 4); // ears
  }
  b.cyl(0.02 * s, 0.02 * s, 0.28 * s, furD, { y: 0.84 * s, z: -0.72 * s, rx: -1.0 }, 4);
  // saddle cloth in the player's colour, with a leather saddle
  b.box(0.76 * s, 0.2 * s, 0.62 * s, C.cloth, { y: 1.06 * s, z: -0.02 * s, team: true, shade: 0.3 });
  b.box(0.5 * s, 0.1 * s, 0.46 * s, W.bark, { y: 1.18 * s, z: -0.02 * s });
  const L = [['legFL', -0.22, 0.46], ['legFR', 0.22, 0.46], ['legBL', -0.22, -0.44], ['legBR', 0.22, -0.44]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x * s, 0.58 * s, z * s);
    b.cyl(0.095 * s, 0.07 * s, 0.56 * s, furD, { ch, x: x * s, y: 0.3 * s, z: z * s }, 6);
    b.cyl(0.075 * s, 0.085 * s, 0.08 * s, 0x2a1a10, { ch, x: x * s, y: 0.04 * s, z: z * s }, 6);
  }
  return 1.22 * s;
}
// a rider's legs hanging down both sides of the saddle
function riderLegs(b, seat, col, boot) {
  for (const x of [-0.3, 0.3]) {
    b.box(0.13, 0.4, 0.3, col, { x, y: seat - 0.08, z: 0.08 });
    b.box(0.14, 0.12, 0.26, boot, { x, y: seat - 0.3, z: 0.14 });
  }
}

// Houtsnijder: a stocky woodsman in a moss-green tunic with a fur cap and a felling axe.
export function woodcutter() {
  const b = new MB();
  legs(b, { col: W.barkD, boot: W.furD });
  b.cyl(0.21, 0.27, 0.46, W.moss, { y: 0.66 });
  b.box(0.08, 0.5, 0.36, C.cloth, { y: 0.7, rx: 0, rz: 0.65, team: true }); // sash across the chest
  b.cyl(0.275, 0.275, 0.06, W.bark, { y: 0.5 });
  b.sph(0.11, W.fur, { x: -0.22, y: 0.85 }, 6, 5);
  b.sph(0.11, W.fur, { x: 0.22, y: 0.85 }, 6, 5);
  b.sph(0.2, W.skin, { y: 1.05 }, 10, 8);
  eyes(b, 1.08, 0.17);
  b.sph(0.14, W.hair, { y: 0.95, z: 0.1, sy: 0.9 }, 8, 6); // beard
  b.sph(0.05, W.skinD, { y: 1.02, z: 0.2 }, 6, 5);
  b.sph(0.21, W.fur, { y: 1.16, sy: 0.65 }, 10, 6); // fur cap
  b.cyl(0.215, 0.215, 0.05, C.cloth, { y: 1.12, team: true }, 10);
  // right arm + felling axe
  b.pivot('armR', 0.25, 0.85, 0);
  b.cyl(0.065, 0.06, 0.32, W.moss, { ch: 'armR', x: 0.27, y: 0.68 });
  b.sph(0.07, W.skin, { ch: 'armR', x: 0.27, y: 0.5 }, 6, 5);
  axe(b, 'armR', 0.27, 0.5, 0.04, 0.35, 0.72, 0.85);
  b.pivot('armL', -0.25, 0.85, 0);
  b.cyl(0.065, 0.06, 0.32, W.moss, { ch: 'armL', x: -0.27, y: 0.68 });
  b.sph(0.07, W.skin, { ch: 'armL', x: -0.27, y: 0.5 }, 6, 5);
  // carried resources
  b.sph(0.18, 0xa98252, { ch: 'carryGold', y: 0.82, z: -0.27, sy: 1.1 }, 7, 6);
  b.ico(0.08, C.gold, { ch: 'carryGold', x: 0.04, y: 1.0, z: -0.24 });
  b.ico(0.06, C.gold, { ch: 'carryGold', x: -0.06, y: 0.98, z: -0.2 });
  for (let i = 0; i < 3; i++) {
    b.cyl(0.065, 0.065, 0.62, i === 1 ? 0x9a6a3a : C.wood, { ch: 'carryWood', x: 0, y: 0.92 + (i % 2) * 0.1, z: -0.26 + (i - 1) * 0.11, rz: PI / 2 }, 6);
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.4 };
}

// Berserker: bare-chested with blue war paint, a red beard, a fur cape and a big axe.
export function berserker() {
  const b = new MB();
  legs(b, { col: W.furD, boot: W.barkD, hip: 0.5, sep: 0.12, r: 0.09 });
  b.cyl(0.3, 0.26, 0.24, W.fur, { y: 0.58 }); // fur kilt
  b.cyl(0.27, 0.24, 0.44, W.skin, { y: 0.88 });
  for (const [y, rz] of [[0.8, 0.25], [0.92, -0.25]]) b.box(0.34, 0.04, 0.03, W.paint, { y, z: 0.25, rz }); // war paint
  b.box(0.42, 0.58, 0.04, C.cloth, { y: 0.84, z: -0.28, rx: 0.12, team: true }); // cape
  b.sph(0.17, W.fur, { x: -0.3, y: 1.06, sy: 0.7 }, 7, 5);
  b.sph(0.17, W.fur, { x: 0.3, y: 1.06, sy: 0.7 }, 7, 5);
  b.sph(0.19, W.skin, { y: 1.26 }, 9, 7);
  eyes(b, 1.29, 0.17, 0.065);
  b.box(0.2, 0.03, 0.03, W.paint, { y: 1.33, z: 0.17 });
  b.sph(0.15, W.hair, { y: 1.12, z: 0.11, sy: 1.15 }, 8, 6); // beard
  b.sph(0.2, W.hair, { y: 1.36, z: -0.05, sy: 0.7 }, 9, 6);
  b.tor(0.185, 0.025, W.bark, { y: 1.34, rx: PI / 2 }, PI * 2, 4, 12);
  b.cone(0.03, 0.18, W.antler, { x: -0.16, y: 1.46, z: 0.04, rz: 0.45 }, 5); // boar tusks on the headband
  b.cone(0.03, 0.18, W.antler, { x: 0.16, y: 1.46, z: 0.04, rz: -0.45 }, 5);
  b.pivot('armR', 0.33, 1.02, 0);
  b.cyl(0.08, 0.07, 0.34, W.skin, { ch: 'armR', x: 0.34, y: 0.84 });
  b.cyl(0.075, 0.075, 0.1, W.bark, { ch: 'armR', x: 0.34, y: 0.7 });
  b.sph(0.075, W.skin, { ch: 'armR', x: 0.34, y: 0.62 }, 6, 5);
  axe(b, 'armR', 0.34, 0.62, 0.04, 0.45, 1.0, 1.15);
  b.pivot('armL', -0.33, 1.02, 0);
  b.cyl(0.08, 0.07, 0.34, W.skin, { ch: 'armL', x: -0.34, y: 0.84 });
  b.cyl(0.075, 0.075, 0.1, W.bark, { ch: 'armL', x: -0.34, y: 0.7 });
  b.sph(0.075, W.skin, { ch: 'armL', x: -0.34, y: 0.62 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.6 };
}

// Speerwerper: a lean hunter in a hooded hide tunic, a bundle of spears on the back.
export function spearthrower() {
  const b = new MB();
  legs(b, { col: W.barkD, boot: W.furD, hip: 0.48 });
  b.cyl(0.2, 0.25, 0.46, W.ochre, { y: 0.72 });
  b.cyl(0.255, 0.255, 0.06, W.bark, { y: 0.52 });
  b.box(0.12, 0.46, 0.04, W.leaf, { x: -0.1, y: 0.74, z: 0.22, rz: 0.1 }); // leaf strap
  b.sph(0.19, W.skin, { y: 1.1, z: 0.02 }, 9, 7);
  eyes(b, 1.12, 0.18, 0.065);
  b.box(0.18, 0.025, 0.03, W.paint, { y: 1.06, z: 0.18 });
  b.sph(0.23, C.cloth, { y: 1.15, z: -0.04, team: true }, 9, 7); // hood
  b.cone(0.12, 0.24, C.cloth, { y: 1.3, z: -0.2, rx: -1.1, team: true }, 7);
  b.cone(0.03, 0.14, W.antler, { x: -0.13, y: 1.38, z: 0.02, rz: 0.4 }, 4);
  b.cone(0.03, 0.14, W.antler, { x: 0.13, y: 1.38, z: 0.02, rz: -0.4 }, 4);
  for (let i = 0; i < 3; i++) { // spears on the back
    b.cyl(0.018, 0.018, 1.0, W.bark, { x: -0.05 + i * 0.06, y: 1.0, z: -0.24, rz: 0.3 - i * 0.08 }, 4);
    b.cone(0.035, 0.12, W.flint, { x: -0.05 + i * 0.06 - Math.sin(0.3 - i * 0.08) * 0.52, y: 1.0 + Math.cos(0.3 - i * 0.08) * 0.55, z: -0.24, rz: 0.3 - i * 0.08 }, 4);
  }
  // right arm raised with a spear, ready to throw
  b.pivot('armR', 0.25, 0.95, 0);
  b.cyl(0.062, 0.055, 0.34, W.ochre, { ch: 'armR', x: 0.27, y: 0.8 });
  b.sph(0.065, W.skin, { ch: 'armR', x: 0.27, y: 0.62 }, 6, 5);
  spear(b, 'armR', 0.27, 0.62, 0.02, 0.55, 1.15);
  b.pivot('armL', -0.25, 0.95, 0);
  b.cyl(0.062, 0.055, 0.34, W.ochre, { ch: 'armL', x: -0.27, y: 0.8 });
  b.sph(0.065, W.skin, { ch: 'armL', x: -0.27, y: 0.62 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.55 };
}

// Zwijnruiter: a rider on a big boar, with a wooden shield in the player's colour and a heavy spear.
export function boarrider() {
  const b = new MB();
  const seat = boarMount(b, 1);
  riderLegs(b, seat, W.furD, W.barkD);
  b.cyl(0.21, 0.25, 0.46, W.moss, { y: seat + 0.3 });
  b.box(0.3, 0.38, 0.04, C.cloth, { y: seat + 0.28, z: 0.22, team: true });
  b.sph(0.14, W.fur, { x: -0.26, y: seat + 0.52, sy: 0.7 }, 7, 5);
  b.sph(0.14, W.fur, { x: 0.26, y: seat + 0.52, sy: 0.7 }, 7, 5);
  b.sph(0.18, W.skin, { y: seat + 0.7 }, 9, 7);
  eyes(b, seat + 0.72, 0.16, 0.06);
  b.sph(0.13, W.hair, { y: seat + 0.6, z: 0.1, sy: 0.9 }, 8, 6);
  b.sph(0.2, W.fur, { y: seat + 0.8, sy: 0.7 }, 9, 6); // fur cap
  b.cone(0.03, 0.16, W.antler, { x: -0.15, y: seat + 0.92, rz: 0.45 }, 4);
  b.cone(0.03, 0.16, W.antler, { x: 0.15, y: seat + 0.92, rz: -0.45 }, 4);
  b.pivot('armR', 0.28, seat + 0.5, 0);
  b.cyl(0.07, 0.06, 0.3, W.moss, { ch: 'armR', x: 0.3, y: seat + 0.34 });
  b.sph(0.07, W.skin, { ch: 'armR', x: 0.3, y: seat + 0.18 }, 6, 5);
  spear(b, 'armR', 0.3, seat + 0.18, 0.04, 1.25, 1.3);
  b.pivot('armL', -0.28, seat + 0.5, 0);
  b.cyl(0.07, 0.06, 0.3, W.moss, { ch: 'armL', x: -0.3, y: seat + 0.34 });
  b.cyl(0.29, 0.29, 0.06, W.bark, { ch: 'armL', x: -0.42, y: seat + 0.3, z: 0.1, rz: PI / 2 }, 12);
  b.cyl(0.2, 0.2, 0.065, C.cloth, { ch: 'armL', x: -0.43, y: seat + 0.3, z: 0.1, rz: PI / 2, team: true, shade: 0 }, 12);
  b.sph(0.06, W.flint, { ch: 'armL', x: -0.47, y: seat + 0.3, z: 0.1 }, 6, 5);
  return { ch: b.build(), rig: 'rider', scale: 1.0, height: 2.1 };
}

// Druïde: an old druid in a moss-green robe with a long white beard, an antler crown and a staff with a glowing seed.
export function druid() {
  const b = new MB();
  b.cone(0.38, 1.02, W.mossD, { y: 0.51, shade: 0.35 }, 10);
  b.cone(0.31, 0.74, C.cloth, { y: 0.5, z: 0.07, team: true, shade: 0.3 }, 10);
  b.cyl(0.15, 0.19, 0.32, W.moss, { y: 1.06 });
  b.cyl(0.24, 0.24, 0.05, W.bark, { y: 0.98 });
  b.sph(0.06, W.amber, { x: 0.12, y: 0.92, z: 0.18 }, 6, 5); // gourd on the belt
  b.sph(0.17, W.skin, { y: 1.33 }, 9, 7);
  eyes(b, 1.35, 0.15, 0.06);
  b.cone(0.14, 0.42, 0xf2efe6, { y: 1.08, z: 0.12, rx: PI }, 7); // long white beard
  b.sph(0.19, W.moss, { y: 1.38, z: -0.05, sy: 1.05 }, 9, 7); // hood
  antlers(b, 1.46, -0.02, 0.85);
  b.tor(0.16, 0.025, W.leaf, { y: 1.47, rx: PI / 2 }, PI * 2, 4, 12); // leaf wreath
  b.pivot('armR', 0.2, 1.12, 0);
  b.cyl(0.06, 0.05, 0.34, W.moss, { ch: 'armR', x: 0.24, y: 0.96 });
  b.sph(0.06, W.skin, { ch: 'armR', x: 0.25, y: 0.78 }, 6, 5);
  b.cyl(0.028, 0.034, 1.5, W.bark, { ch: 'armR', x: 0.27, y: 0.95, z: 0.06 }, 5);
  b.tor(0.09, 0.025, W.bark, { ch: 'armR', x: 0.27, y: 1.74, z: 0.06 }, PI * 1.5, 4, 8); // curled top
  for (const [x, z, r] of [[0.33, 0.1, 0.5], [0.21, 0.02, -0.5]]) b.sph(0.05, W.leaf, { ch: 'armR', x, y: 1.6, z, sy: 0.4, rz: r }, 5, 4);
  b.pivot('flame', 0.27, 1.73, 0.06);
  b.sph(0.065, 0xc8f07a, { ch: 'flame', x: 0.27, y: 1.73, z: 0.06 }, 7, 5);
  b.pivot('armL', -0.2, 1.12, 0);
  b.cyl(0.06, 0.05, 0.34, W.moss, { ch: 'armL', x: -0.24, y: 0.96 });
  b.sph(0.06, W.skin, { ch: 'armL', x: -0.25, y: 0.78 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.7 };
}

// Zwijnhoeder (hero): the chieftain on a huge dark boar, with red braids, an antler crown, a fur cloak and a great axe.
export function boarmaster() {
  const b = new MB();
  const seat = boarMount(b, 1.16, 0x4a3020, 0x2e1c10);
  for (let i = 0; i < 3; i++) b.sph(0.05, W.amber, { x: -0.38 + i * 0.38, y: seat - 0.2, z: 0.4, sz: 0.6 }, 6, 5); // amber on the harness
  riderLegs(b, seat, W.furD, W.barkD);
  b.cyl(0.23, 0.27, 0.5, W.moss, { y: seat + 0.32 });
  b.cyl(0.24, 0.24, 0.06, W.bark, { y: seat + 0.14 });
  b.box(0.44, 0.66, 0.05, C.cloth, { y: seat + 0.3, z: -0.27, rx: 0.15, team: true }); // cloak
  b.sph(0.2, W.furL, { y: seat + 0.6, z: -0.06, sx: 1.6, sy: 0.55 }, 9, 6); // fur collar
  b.sph(0.19, W.skin, { y: seat + 0.78 }, 9, 7);
  eyes(b, seat + 0.8, 0.17, 0.065);
  b.box(0.18, 0.03, 0.03, W.paint, { y: seat + 0.86, z: 0.17 });
  b.sph(0.2, W.hair, { y: seat + 0.86, z: -0.05, sy: 0.8 }, 9, 6);
  for (const x of [-0.17, 0.17]) { // braids
    b.cyl(0.045, 0.035, 0.4, W.hair, { x, y: seat + 0.58, z: 0.05 }, 5);
    b.sph(0.04, W.amber, { x, y: seat + 0.37, z: 0.05 }, 5, 4);
  }
  antlers(b, seat + 0.92, -0.02, 1.05);
  b.pivot('armR', 0.3, seat + 0.56, 0);
  b.cyl(0.075, 0.065, 0.32, W.moss, { ch: 'armR', x: 0.32, y: seat + 0.4 });
  b.sph(0.075, W.skin, { ch: 'armR', x: 0.32, y: seat + 0.23 }, 6, 5);
  axe(b, 'armR', 0.32, seat + 0.23, 0.06, 0.5, 1.05, 1.25);
  b.pivot('armL', -0.3, seat + 0.56, 0);
  b.cyl(0.075, 0.065, 0.32, W.moss, { ch: 'armL', x: -0.32, y: seat + 0.4 });
  b.sph(0.075, W.skin, { ch: 'armL', x: -0.32, y: seat + 0.23 }, 6, 5);
  return { ch: b.build(), rig: 'rider', scale: 1.0, height: 2.6 };
}

// a thrown spear and the druid's glowing seed
export function spearBolt() {
  const b = new MB();
  b.cyl(0.022, 0.022, 1.0, W.bark, { rx: PI / 2 }, 4);
  b.cone(0.05, 0.18, W.flint, { z: 0.56, rx: PI / 2 }, 4);
  b.box(0.05, 0.05, 0.06, W.berry, { z: 0.44 });
  return { ch: b.build(), rig: 'static', scale: 1.1, height: 0.1 };
}
export function seedBolt() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.sph(0.1, 0xc8f07a, { ch: 'flame', sz: 1.5 }, 7, 5);
  b.sph(0.055, 0xfffbd0, { ch: 'flame', z: 0.07 }, 6, 4);
  b.sph(0.05, W.leaf, { x: 0.06, y: 0.05, z: -0.06, sy: 0.4 }, 5, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.2 };
}

// ---------- Woudclan buildings: round huts of woven branches, moss roofs, totems, antlers and old oaks ----------
const sin = Math.sin, cos = Math.cos;
// a round wall of woven branches: stakes around a wattle drum, with two bands
function wovenWall(b, r, h, { x = 0, y = 0, z = 0, n = 14, col = W.bark } = {}) {
  b.cyl(r, r * 1.05, h, col, { x, y: y + h / 2, z }, 12);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    b.cyl(0.045, 0.06, h + 0.14, W.barkD, { x: x + sin(a) * (r + 0.03), y: y + h / 2 + 0.03, z: z + cos(a) * (r + 0.03) }, 4);
  }
  for (const f of [0.3, 0.75]) b.tor(r + 0.05, 0.045, W.barkD, { x, y: y + h * f, z, rx: PI / 2 }, PI * 2, 4, 16);
}
// a thick moss roof with lumpy eaves, a painted band in the player's colour (what you see from above,
// so a clan hut does not pass for a tree) and a stick through the smoke hole
function mossRoof(b, r, h, { x = 0, y = 0, z = 0, col = W.moss, lumps = 7 } = {}) {
  b.cone(r, h, col, { x, y: y + h / 2, z, shade: 0.35 }, 12);
  b.tor(r * 0.7, 0.05 + r * 0.035, C.cloth, { x, y: y + h * 0.3, z, rx: PI / 2, team: true, shade: 0.1 }, PI * 2, 4, 18);
  for (let i = 0; i < lumps; i++) {
    const a = (i / lumps) * PI * 2 + 0.4;
    b.ico(r * 0.2, i % 2 ? W.mossD : W.leaf, { x: x + sin(a) * r * 0.86, y: y + h * 0.1, z: z + cos(a) * r * 0.86, sy: 0.6 });
  }
  b.cyl(0.04, 0.07, h * 0.3, W.barkD, { x, y: y + h + 0.02, z }, 5);
}
// an antlered skull over a door or on a pole, looking along +z
function rack(b, x, y, z, s = 1) {
  b.box(0.2 * s, 0.18 * s, 0.16 * s, W.antler, { x, y, z });
  b.box(0.12 * s, 0.1 * s, 0.1 * s, W.antler, { x, y: y - 0.1 * s, z: z + 0.06 * s });
  for (const sd of [-1, 1]) {
    b.box(0.05 * s, 0.05 * s, 0.02 * s, 0x2a1f18, { x: x + sd * 0.05 * s, y: y + 0.02 * s, z: z + 0.08 * s });
    b.cone(0.03 * s, 0.36 * s, W.antler, { x: x + sd * 0.16 * s, y: y + 0.2 * s, z, rz: -sd * 0.7 }, 5);
    b.cone(0.022 * s, 0.2 * s, W.antler, { x: x + sd * 0.2 * s, y: y + 0.3 * s, z: z + 0.04 * s, rz: sd * 0.1 }, 4);
    b.cone(0.02 * s, 0.17 * s, W.antler, { x: x + sd * 0.3 * s, y: y + 0.36 * s, z, rz: -sd * 1.1 }, 4);
  }
}
// a carved totem pole (faces looking along +z), with a band in the player's colour and wings on top
function totem(b, x, z, h, s = 1) {
  const n = 3, sh = h / n;
  for (let i = 0; i < n; i++) {
    const y = sh * i + sh / 2;
    b.cyl(0.19 * s, 0.22 * s, sh, i % 2 ? W.bark : 0x8d6a44, { x, y, z }, 8);
    for (const sd of [-1, 1]) b.box(0.08 * s, 0.06 * s, 0.04 * s, 0x1d1510, { x: x + sd * 0.08 * s, y: y + sh * 0.16, z: z + 0.2 * s });
    b.cone(0.05 * s, 0.16 * s, W.ochre, { x, y: y - sh * 0.04, z: z + 0.25 * s, rx: PI / 2 }, 4);
    b.box(0.22 * s, 0.05 * s, 0.04 * s, i === 1 ? C.cloth : W.berry, { x, y: y - sh * 0.28, z: z + 0.2 * s, team: i === 1 });
  }
  b.box(0.8 * s, 0.1 * s, 0.14 * s, W.bark, { x, y: h - sh * 0.35, z, rz: 0.08 });
  for (const sd of [-1, 1]) b.box(0.3 * s, 0.08 * s, 0.03 * s, C.cloth, { x: x + sd * 0.3 * s, y: h - sh * 0.35, z: z + 0.08 * s, team: true });
  b.cone(0.17 * s, 0.32 * s, W.ochre, { x, y: h + 0.14 * s, z }, 6);
}
// a team-coloured banner on a pole (the cloth waves)
function clanBanner(b, x, z, h, s = 1) {
  b.cyl(0.035 * s, 0.04 * s, h, W.barkD, { x, y: h / 2, z }, 5);
  b.box(0.04, 0.42 * s, 0.55 * s, C.cloth, { ch: 'flag', x, y: h - 0.3 * s, z: z + 0.28 * s, team: true, shade: 0 });
  b.box(0.05, 0.08 * s, 0.57 * s, W.ochre, { ch: 'flag', x, y: h - 0.54 * s, z: z + 0.28 * s });
  b.pivot('flag', x, h - 0.3 * s, z);
}
// a stony footing with rough stones around
function footing(b, r, n = 10) {
  b.cyl(r, r * 1.03, 0.22, 0x6f5a3a, { y: 0.06 }, 14);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + 0.2;
    b.dod(0.15 + (i % 3) * 0.05, i % 2 ? C.rock : C.rockD, { x: sin(a) * r * 0.93, y: 0.16, z: cos(a) * r * 0.93, sy: 0.7 });
  }
}
// a leafy oak crown: one big round blob and a few lumps
function crown(b, x, y, z, r, cols = [W.leaf, W.moss, W.leaf]) {
  b.ico(r, cols[0], { x, y, z, shade: 0.35 }, 1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.6;
    b.ico(r * 0.62, cols[(i % 2) + 1], { x: x + sin(a) * r * 0.75, y: y - r * 0.25 + (i % 2) * r * 0.2, z: z + cos(a) * r * 0.75 }, 0);
  }
}
// a cylinder from (x, y, z) leaning `tilt` towards the direction `a` (0: +z), `len` long; returns its top
function limb(b, x, y, z, a, tilt, len, r0, r1, col) {
  const dx = sin(a) * sin(tilt) * len, dz = cos(a) * sin(tilt) * len, dy = cos(tilt) * len;
  b.cyl(r1, r0, len, col, { x: x + dx / 2, y: y + dy / 2, z: z + dz / 2, rx: tilt, ry: a, order: 'YXZ' }, 5);
  return [x + dx, y + dy, z + dz];
}

// Stamhuis: a round hall of woven branches under a moss roof, with an old oak growing through it.
export function clanHall() {
  const b = new MB();
  footing(b, 1.95, 12);
  wovenWall(b, 1.45, 1.5, { y: 0.15 });
  mossRoof(b, 1.95, 1.65, { y: 1.55 });
  b.cyl(0.26, 0.38, 2.0, W.bark, { y: 3.4 }, 7);
  limb(b, 0.1, 3.9, 0, 1.6, 0.9, 0.9, 0.1, 0.06, W.bark);
  crown(b, 0, 4.7, 0, 0.82);
  // door with an antlered skull above it, between two totems
  b.box(0.72, 1.0, 0.22, 0x2a1f18, { y: 0.7, z: 1.42 });
  b.box(0.95, 0.12, 0.3, W.barkD, { y: 1.26, z: 1.46 });
  rack(b, 0, 1.52, 1.52, 1.4);
  for (const x of [-0.8, 0.8]) totem(b, x, 1.72, 2.0, 0.85);
  // painted shields around the wall
  for (const a of [-1.05, 1.05, 2.2, -2.2]) b.cyl(0.24, 0.24, 0.06, C.cloth, { x: sin(a) * 1.52, y: 1.05, z: cos(a) * 1.52, rx: PI / 2, ry: a, order: 'YXZ', team: true }, 10);
  for (const a of [-1.05, 1.05, 2.2, -2.2]) b.sph(0.06, W.ochre, { x: sin(a) * 1.57, y: 1.05, z: cos(a) * 1.57 }, 5, 4);
  clanBanner(b, -1.6, -1.0, 3.0);
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.4 };
}

// Woudhal: the hall grown taller, under a giant oak with amber lanterns in its branches.
export function greatHall() {
  const b = new MB();
  footing(b, 1.98, 14);
  wovenWall(b, 1.55, 1.7, { y: 0.15, n: 16 });
  mossRoof(b, 1.98, 1.2, { y: 1.75, lumps: 9 });
  wovenWall(b, 0.95, 0.85, { y: 2.6, n: 10, col: 0x7a5636 });
  mossRoof(b, 1.3, 1.1, { y: 3.4, col: W.mossD });
  b.cyl(0.34, 0.5, 2.4, W.bark, { y: 5.0 }, 8);
  const tips = [limb(b, 0.1, 5.4, 0, 1.2, 0.95, 1.1, 0.13, 0.07, W.bark), limb(b, -0.1, 5.6, 0, -1.9, 0.9, 1.0, 0.12, 0.07, W.bark)];
  crown(b, 0, 6.4, 0, 1.15);
  for (const [x, y, z] of tips) {
    b.cyl(0.012, 0.012, 0.3, W.barkD, { x, y: y - 0.2, z }, 3);
    b.sph(0.12, W.amber, { ch: 'glowLamp', x, y: y - 0.42, z, sy: 1.3 }, 6, 5);
  }
  b.box(0.8, 1.15, 0.22, 0x2a1f18, { y: 0.75, z: 1.52 });
  b.box(1.1, 0.14, 0.32, W.barkD, { y: 1.4, z: 1.56 });
  rack(b, 0, 1.7, 1.62, 1.7);
  for (const x of [-0.95, 0.95]) totem(b, x, 1.78, 2.5, 0.95);
  for (const x of [-1.7, 1.7]) totem(b, x, 0.4, 1.6, 0.7);
  for (const a of [-1.0, 1.0, 2.1, -2.1, PI]) b.cyl(0.26, 0.26, 0.06, C.cloth, { x: sin(a) * 1.62, y: 1.15, z: cos(a) * 1.62, rx: PI / 2, ry: a, order: 'YXZ', team: true }, 10);
  clanBanner(b, -1.65, -1.1, 3.6);
  clanBanner(b, 1.65, -1.1, 3.6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 7.0 };
}

// Wortelhut: a small round hut wrapped in roots, with a basket of berries and drying meat.
export function rootHut() {
  const b = new MB();
  b.cyl(0.96, 0.98, 0.12, 0x6f5a3a, { y: 0.04 }, 10);
  wovenWall(b, 0.6, 0.78, { y: 0.08, n: 10 });
  mossRoof(b, 0.88, 0.95, { y: 0.82, lumps: 6 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.9;
    b.tor(0.24, 0.055, W.barkD, { x: sin(a) * 0.66, y: 0.08, z: cos(a) * 0.66, ry: a, sy: 1.5 }, PI, 4, 7);
  }
  b.box(0.34, 0.52, 0.12, 0x2a1f18, { y: 0.34, z: 0.6 });
  rack(b, 0, 0.72, 0.66, 0.7);
  // a feather in the player's colour on the roof
  b.box(0.05, 0.36, 0.12, C.cloth, { y: 2.0, z: 0.02, rz: 0.25, team: true, shade: 0 });
  // berries and drying meat
  b.cyl(0.17, 0.13, 0.18, W.bark, { x: 0.6, y: 0.1, z: 0.52 }, 8);
  for (let i = 0; i < 4; i++) b.sph(0.06, W.berry, { x: 0.6 + (i % 2) * 0.08 - 0.04, y: 0.22, z: 0.52 + (i >> 1) * 0.08 - 0.04 }, 5, 4);
  for (const x of [-0.85, -0.35]) b.cyl(0.03, 0.03, 0.75, W.barkD, { x, y: 0.38, z: 0.55 }, 4);
  b.cyl(0.02, 0.02, 0.56, W.barkD, { x: -0.6, y: 0.72, z: 0.55, rz: PI / 2 }, 4);
  for (const x of [-0.75, -0.6, -0.45]) b.box(0.07, 0.2, 0.04, 0x8a3a2a, { x, y: 0.6, z: 0.55 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.6 };
}

// Krijgerskamp: a hide tent behind a palisade of sharpened stakes, with a war drum and an axe rack.
export function warCamp() {
  const b = new MB();
  b.cyl(1.45, 1.48, 0.12, 0x7a6440, { y: 0.04 }, 14);
  for (let i = 0; i < 17; i++) {
    const a = PI * 0.24 + (i / 16) * PI * 1.52;
    const x = sin(a) * 1.33, z = cos(a) * 1.33, h = 1.0 + (i % 2) * 0.25;
    b.cyl(0.08, 0.09, h, W.bark, { x, y: h / 2, z }, 5);
    b.cone(0.085, 0.24, W.barkD, { x, y: h + 0.12, z }, 5);
  }
  b.tor(1.33, 0.04, W.barkD, { y: 0.55, rx: PI / 2, rz: -PI * 0.26 }, PI * 1.52, 4, 18);
  // the tent: hides over poles, painted with a band in the player's colour
  b.cone(0.95, 1.9, W.furL, { x: -0.3, y: 1.0, z: -0.3, shade: 0.35 }, 7);
  b.cyl(0.7, 0.8, 0.2, C.cloth, { x: -0.3, y: 0.72, z: -0.3, team: true }, 7);
  for (let i = 0; i < 3; i++) b.cyl(0.025, 0.025, 0.6, W.barkD, { x: -0.3 + sin(i * 2.1) * 0.08, y: 2.05, z: -0.3 + cos(i * 2.1) * 0.08, rz: sin(i * 2.1) * 0.3, rx: cos(i * 2.1) * 0.3 }, 4);
  b.box(0.36, 0.6, 0.05, 0x2a1f18, { x: -0.1, y: 0.4, z: 0.42, ry: 0.35 });
  // war drum
  b.cyl(0.28, 0.25, 0.42, W.bark, { x: 0.78, y: 0.27, z: 0.15 }, 10);
  b.cyl(0.29, 0.29, 0.04, W.furL, { x: 0.78, y: 0.5, z: 0.15 }, 10);
  b.tor(0.27, 0.03, W.berry, { x: 0.78, y: 0.3, z: 0.15, rx: PI / 2 }, PI * 2, 4, 12);
  // axe rack
  for (const x of [0.25, 0.95]) b.cyl(0.03, 0.03, 0.7, W.barkD, { x, y: 0.35, z: 0.95 }, 4);
  b.cyl(0.025, 0.025, 0.8, W.barkD, { x: 0.6, y: 0.62, z: 0.95, rz: PI / 2 }, 4);
  axe(b, 'body', 0.42, 0.1, 1.0, 0.1, 0.6, 0.8);
  axe(b, 'body', 0.78, 0.1, 1.0, -0.1, 0.6, 0.8);
  clanBanner(b, 0.95, -0.85, 2.7);
  rack(b, 0.95, 2.82, -0.85, 1.1);
  for (const x of [-0.55, 0.55]) totem(b, x, 1.25, 1.5, 0.65);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.4 };
}

// Zwijnenkraal: a fenced pen with a mud wallow and a big boar, a moss-roofed hut and a trough.
export function boarPen() {
  const b = new MB();
  b.cyl(1.45, 1.48, 0.1, 0x7a6440, { y: 0.03 }, 14);
  b.cyl(0.8, 0.85, 0.06, 0x4e3a26, { x: 0.15, y: 0.09, z: 0.35, sz: 0.75 }, 12);
  const P = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + PI / 12; P.push([sin(a) * 1.32, cos(a) * 1.32, a]); }
  P.forEach(([x, z], i) => {
    b.cyl(0.06, 0.07, 0.8, W.bark, { x, y: 0.4, z }, 5);
    if (i === 0 || i === 11) return; // the gate
    const [x2, z2] = P[(i + 1) % 12], mx = (x + x2) / 2, mz = (z + z2) / 2, ln = Math.hypot(x2 - x, z2 - z), ang = Math.atan2(x2 - x, z2 - z);
    for (const y of [0.32, 0.6]) b.box(0.05, 0.06, ln, W.barkD, { x: mx, y, z: mz, ry: ang });
  });
  // gate posts with a boar skull and a cloth in the player's colour
  for (const sd of [-1, 1]) b.cyl(0.08, 0.09, 1.6, W.barkD, { x: sd * 0.42, y: 0.8, z: 1.32 }, 5);
  b.box(1.05, 0.12, 0.14, W.bark, { y: 1.55, z: 1.32 });
  b.box(0.2, 0.16, 0.2, W.antler, { y: 1.72, z: 1.36 });
  for (const sd of [-1, 1]) b.cone(0.03, 0.2, W.antler, { x: sd * 0.07, y: 1.66, z: 1.48, rx: -0.6, rz: -sd * 0.6 }, 4);
  b.box(0.7, 0.2, 0.03, C.cloth, { y: 1.38, z: 1.4, team: true });
  // a small hut at the back, and a trough
  wovenWall(b, 0.5, 0.6, { x: -0.6, z: -0.6, n: 8 });
  mossRoof(b, 0.75, 0.75, { x: -0.6, y: 0.6, z: -0.6, lumps: 6 });
  b.box(0.3, 0.42, 0.08, 0x2a1f18, { x: -0.38, y: 0.26, z: -0.16, ry: 0.5 });
  b.box(0.75, 0.16, 0.24, W.bark, { x: 0.65, y: 0.12, z: -0.55, ry: -0.5 });
  b.box(0.65, 0.05, 0.16, 0xa88a4a, { x: 0.65, y: 0.2, z: -0.55, ry: -0.5 });
  // a big boar in the mud, facing the gate
  const bx = 0.2, bz = 0.25, k = 1.35;
  b.sph(0.34 * k, W.boar, { x: bx, y: 0.36 * k, z: bz, sx: 0.85, sy: 0.75, sz: 1.35 }, 9, 7);
  b.sph(0.24 * k, W.boar, { x: bx, y: 0.4 * k, z: bz + 0.46 * k }, 8, 6);
  b.cyl(0.1 * k, 0.12 * k, 0.16 * k, W.snout, { x: bx, y: 0.35 * k, z: bz + 0.7 * k, rx: PI / 2 }, 7);
  for (const sd of [-1, 1]) {
    b.cone(0.03 * k, 0.18 * k, W.antler, { x: bx + sd * 0.09 * k, y: 0.36 * k, z: bz + 0.72 * k, rx: -0.7, rz: -sd * 0.5 }, 4);
    b.sph(0.03 * k, 0x111111, { x: bx + sd * 0.11 * k, y: 0.5 * k, z: bz + 0.62 * k }, 5, 4);
    b.cone(0.07 * k, 0.14 * k, W.boarD, { x: bx + sd * 0.16 * k, y: 0.62 * k, z: bz + 0.42 * k, rz: -sd * 0.5 }, 4);
    for (const zz of [-0.25, 0.25]) b.cyl(0.06 * k, 0.05 * k, 0.3 * k, W.boarD, { x: bx + sd * 0.16 * k, y: 0.12 * k, z: bz + zz * k }, 5);
  }
  for (let i = 0; i < 5; i++) b.cone(0.045 * k, 0.16 * k, W.boarD, { x: bx, y: 0.62 * k, z: bz + (0.35 - i * 0.15) * k, rx: -0.3 }, 4);
  clanBanner(b, 1.15, -0.7, 2.4, 0.9);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// Druïdenbosje: a ring of mossy standing stones around a sacred tree hung with glowing seeds.
export function druidGrove() {
  const b = new MB();
  b.cyl(1.45, 1.48, 0.1, W.mossD, { y: 0.03 }, 14);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + 0.45, h = 0.85 + (i % 3) * 0.18;
    b.box(0.32, h, 0.22, C.stone, { x: sin(a) * 1.18, y: h / 2, z: cos(a) * 1.18, ry: a });
    b.box(0.34, 0.1, 0.24, W.moss, { x: sin(a) * 1.18, y: h + 0.02, z: cos(a) * 1.18, ry: a });
  }
  // the sacred tree
  b.cyl(0.18, 0.3, 2.2, W.bark, { y: 1.1 }, 7);
  for (let i = 0; i < 4; i++) limb(b, 0, 0.15, 0, (i / 4) * PI * 2 + 0.3, 1.25, 0.55, 0.12, 0.05, W.barkD);
  limb(b, 0, 1.9, 0, 0.9, 0.8, 0.8, 0.09, 0.05, W.bark);
  limb(b, 0, 2.0, 0, -2.3, 0.85, 0.75, 0.09, 0.05, W.bark);
  crown(b, 0, 3.1, 0, 0.95, [0x8cc456, W.leaf, 0x9fd06a]);
  // glowing seeds hanging from the crown, and ribbons in the player's colour
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2, x = sin(a) * 0.85, z = cos(a) * 0.85;
    b.cyl(0.01, 0.01, 0.3, W.barkD, { x, y: 2.55, z }, 3);
    b.sph(0.09, 0xc8f07a, { ch: 'glowSeeds', x, y: 2.35, z, sy: 1.3 }, 6, 5);
  }
  for (const a of [0.6, 2.6, 4.4]) b.box(0.07, 0.55, 0.02, C.cloth, { x: sin(a) * 0.55, y: 2.25, z: cos(a) * 0.55, ry: a, team: true, shade: 0 });
  // a stone altar with a seed, and red toadstools
  b.box(0.55, 0.35, 0.35, C.stoneD, { y: 0.2, z: 0.75 });
  b.sph(0.11, 0xc8f07a, { ch: 'glowSeeds', y: 0.47, z: 0.75 }, 7, 5);
  for (const [x, z] of [[-0.7, 0.3], [0.65, -0.5], [-0.4, -0.75]]) {
    b.cyl(0.04, 0.05, 0.18, 0xf3ead8, { x, y: 0.12, z }, 5);
    b.sph(0.12, 0xd83a2c, { x, y: 0.22, z, sy: 0.55 }, 7, 5);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.4 };
}

// Voorouderboom: an ancient gnarled tree with a face in its trunk and glowing amber eyes.
export function ancestorTree() {
  const b = new MB();
  b.cyl(1.45, 1.48, 0.1, 0x6f5a3a, { y: 0.03 }, 14);
  b.cyl(0.5, 0.8, 2.5, W.bark, { y: 1.25 }, 9);
  b.cyl(0.42, 0.5, 0.9, 0x5a3d26, { y: 2.9, rz: 0.12 }, 8);
  for (let i = 0; i < 6; i++) limb(b, 0, 0.35, 0, (i / 6) * PI * 2 + 0.25, 1.3, 1.0, 0.22, 0.06, i % 2 ? W.barkD : W.bark);
  limb(b, 0.2, 2.8, 0, 1.3, 1.0, 1.2, 0.18, 0.08, W.bark);
  limb(b, -0.2, 2.9, 0, -1.6, 0.95, 1.1, 0.16, 0.08, W.bark);
  limb(b, 0, 3.1, -0.1, PI, 0.6, 0.8, 0.14, 0.08, W.bark);
  crown(b, 0, 3.75, 0, 1.05, [W.mossD, W.moss, 0x4f6e30]);
  crown(b, 1.05, 3.3, 0.15, 0.55, [W.moss, W.mossD, W.leaf]);
  crown(b, -1.05, 3.4, -0.1, 0.55, [W.moss, W.mossD, W.leaf]);
  // the face: heavy brows, glowing eyes, a hollow mouth and a beard of moss
  for (const sd of [-1, 1]) {
    b.box(0.3, 0.09, 0.16, W.barkD, { x: sd * 0.2, y: 1.84, z: 0.6, rz: sd * 0.25 });
    b.sph(0.08, W.amber, { ch: 'glowEyes', x: sd * 0.19, y: 1.68, z: 0.62 }, 6, 5);
  }
  b.cone(0.09, 0.26, W.barkD, { y: 1.5, z: 0.7, rx: PI / 2 }, 5);
  b.box(0.34, 0.14, 0.1, 0x1d1510, { y: 1.22, z: 0.66 });
  b.cone(0.22, 0.5, W.moss, { y: 0.88, z: 0.7, rx: PI }, 6);
  // offerings: an antlered skull on a stone, amber and ribbons in the player's colour
  b.box(0.6, 0.3, 0.4, C.stoneD, { x: 0.7, y: 0.18, z: 0.85 });
  rack(b, 0.7, 0.45, 0.85, 0.9);
  b.sph(0.08, W.amber, { x: -0.7, y: 0.15, z: 0.95 }, 6, 5);
  for (const [x, y, z] of [[0.9, 2.95, 0.2], [-0.9, 3.05, -0.1], [0.3, 2.6, 0.6]]) b.box(0.08, 0.6, 0.02, C.cloth, { x, y: y - 0.3, z, team: true, shade: 0 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.6 };
}

// Looierij: a hut with hides stretched on frames, a tanning vat and a flint-knapping block.
export function tannery() {
  const b = new MB();
  b.cyl(1.45, 1.48, 0.1, 0x7a6440, { y: 0.03 }, 14);
  wovenWall(b, 0.72, 0.95, { x: -0.5, z: -0.5, n: 10 });
  mossRoof(b, 1.0, 0.95, { x: -0.5, y: 0.95, z: -0.5, lumps: 6 });
  b.box(0.36, 0.6, 0.1, 0x2a1f18, { x: -0.35, y: 0.32, z: 0.2, ry: 0.3 });
  // hides stretched on two frames; one painted in the player's colour
  for (const [x, z, ry, team] of [[0.7, -0.6, -0.4, false], [0.85, 0.35, -1.3, true]]) {
    for (const sd of [-1, 1]) b.cyl(0.035, 0.035, 1.3, W.barkD, { x: x + cos(ry) * sd * 0.42, y: 0.65, z: z - sin(ry) * sd * 0.42 }, 4);
    b.cyl(0.03, 0.03, 0.95, W.barkD, { x, y: 1.25, z, rz: PI / 2, ry, order: 'YXZ' }, 4);
    b.box(0.72, 0.8, 0.03, team ? C.cloth : W.furL, { x, y: 0.8, z, ry, team, shade: 0.2 });
    if (!team) for (const [dx, dy] of [[-0.15, 0.1], [0.12, -0.12]]) b.box(0.14, 0.12, 0.04, W.fur, { x: x + cos(ry) * dx, y: 0.8 + dy, z: z - sin(ry) * dx, ry });
    else b.box(0.3, 0.06, 0.04, W.ochre, { x, y: 0.9, z, ry });
  }
  // the tanning vat
  b.cyl(0.3, 0.26, 0.45, W.barkD, { x: 0.05, y: 0.25, z: 0.85 }, 10);
  b.cyl(0.27, 0.27, 0.03, 0x6b4a2a, { x: 0.05, y: 0.46, z: 0.85 }, 10);
  b.tor(0.29, 0.03, W.bark, { x: 0.05, y: 0.32, z: 0.85, rx: PI / 2 }, PI * 2, 4, 12);
  // a chopping block with flint heads and an axe in it
  b.cyl(0.24, 0.27, 0.36, W.bark, { x: -0.85, y: 0.2, z: 0.75 }, 8);
  for (let i = 0; i < 3; i++) b.dod(0.06, i % 2 ? W.flint : W.flintD, { x: -0.92 + i * 0.08, y: 0.41, z: 0.7 + (i % 2) * 0.08, sy: 0.6 });
  axe(b, 'body', -0.75, 0.42, 0.8, 0.5, 0.55, 0.75);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// Eikentotem: a tall carved totem pole on a pile of stones, with an oak crown full of spiny nuts.
export function oakTotem() {
  const b = new MB();
  b.cyl(0.85, 0.92, 0.2, 0x6f5a3a, { y: 0.06 }, 10);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; b.dod(0.2 + (i % 2) * 0.06, i % 2 ? C.rock : C.rockD, { x: sin(a) * 0.62, y: 0.22, z: cos(a) * 0.62, sy: 0.75 }); }
  totem(b, 0, 0, 3.3, 1.25);
  b.cyl(0.12, 0.2, 0.7, W.bark, { y: 3.9 }, 6);
  crown(b, 0, 4.4, 0, 0.62);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.3, x = sin(a) * 0.62, z = cos(a) * 0.62;
    b.sph(0.1, 0x8a6a2a, { x, y: 4.05, z }, 6, 5);
    for (let k = 0; k < 4; k++) b.cone(0.025, 0.1, 0x5e4a1e, { x: x + sin(k * 1.6) * 0.09, y: 4.05 + cos(k * 1.6) * 0.09, z, rz: -k * 1.6 }, 3);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.0 };
}

// Sterrenwortel: a twisted tree whose roots grip a glowing ley crystal; star motes drift above it.
export function starRoot() {
  const b = new MB();
  b.cyl(0.9, 0.95, 0.16, C.stoneD, { y: 0.05 }, 10);
  b.ico(0.32, 0x9fe8ff, { ch: 'glowRune', y: 0.35, sy: 1.4 }, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.tor(0.32, 0.06, i % 2 ? W.barkD : W.bark, { x: sin(a) * 0.45, y: 0.1, z: cos(a) * 0.45, ry: a + PI / 2, sy: 1.6 }, PI, 4, 8);
  }
  let p = [0, 0.75, 0];
  p = limb(b, p[0], p[1] - 0.1, p[2], 0.5, 0.15, 1.0, 0.2, 0.16, W.bark);
  p = limb(b, p[0], p[1] - 0.05, p[2], 3.4, 0.25, 0.9, 0.16, 0.12, W.bark);
  b.cyl(0.2, 0.2, 0.14, C.cloth, { x: 0.05, y: 1.2, team: true }, 8);
  crown(b, p[0], p[1] + 0.55, p[2], 0.6, [0xa8c8b8, 0x7aa894, 0xc8e0d8]);
  b.pivot('glowSpin', p[0], p[1] + 1.35, p[2]);
  for (let i = 0; i < 3; i++) b.ico(0.08, 0xd8f4ff, { ch: 'glowSpin', x: p[0] + sin(i * 2.1) * 0.45, y: p[1] + 1.35 + (i % 2) * 0.15, z: p[2] + cos(i * 2.1) * 0.45 }, 0);
  return { ch: b.build(), rig: 'static', scale: 1, height: 4.0 };
}

// A Woudclan building growing: roots crawl up around the footprint and lean in like a cage of branches.
export function growRoots(size) {
  const b = new MB();
  const r = size * 0.46, h = size * 0.5 + 0.8, n = size * 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + 0.3, col = i % 2 ? W.barkD : W.bark;
    let p = [sin(a) * r, 0, cos(a) * r];
    const L = [[0.15, 0.38, 0.11, 0.09], [0.5, 0.36, 0.09, 0.07], [1.0, 0.3, 0.07, 0.045]];
    for (const [tilt, f, r0, r1] of L) p = limb(b, p[0], p[1], p[2], a + PI, tilt, h * f, r0 * (size / 3 + 0.4), r1 * (size / 3 + 0.4), col);
    b.ico(0.12, i % 3 ? W.leaf : W.moss, { x: p[0], y: p[1], z: p[2] }, 0);
    b.cone(0.07 * size, 0.3, col, { x: sin(a) * (r + 0.12), y: 0.08, z: cos(a) * (r + 0.12), rx: 1.3, ry: a, order: 'YXZ' }, 5);
  }
  return { ch: b.build(), rig: 'static', scale: 1, height: h };
}
// The seed being planted: a mound of fresh earth with a sapling.
export function sprout() {
  const b = new MB();
  b.sph(0.5, 0x5a4128, { y: 0, sy: 0.35 }, 9, 6);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; b.dod(0.08, C.rockD, { x: sin(a) * 0.5, y: 0.04, z: cos(a) * 0.5, sy: 0.7 }); }
  b.cyl(0.02, 0.03, 0.4, 0x5d7a3a, { y: 0.3 }, 4);
  for (const sd of [-1, 1]) b.sph(0.1, W.leaf, { x: sd * 0.1, y: 0.48, sy: 0.35, sz: 0.6, rz: -sd * 0.5 }, 6, 4);
  return { ch: b.build(), rig: 'static', scale: 1, height: 0.6 };
}
// Kreupelhout: a bramble bush on one cell, a dense leafy mound with short thorny canes arching over it.
// The berries take the team colour, so you can tell your own brambles from the enemy's.
export function bramble() {
  const b = new MB();
  const mound = [[0, 0, 0.3, 0.3, W.mossD], [0.22, 0.12, 0.22, 0.2, W.moss], [-0.2, 0.15, 0.22, 0.2, W.mossD], [0.08, -0.24, 0.23, 0.2, W.moss],
    [-0.22, -0.14, 0.2, 0.18, 0x6a8f3c], [0.25, -0.15, 0.17, 0.15, W.mossD], [-0.05, 0.27, 0.18, 0.16, 0x6a8f3c], [0.02, 0.02, 0.2, 0.46, W.moss]];
  for (const [x, z, r, y, c] of mound) b.ico(r, c, { x, y, z, sy: 0.85 }, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.5, col = i % 2 ? 0x6b2f3a : 0x5a3a2a;
    let p = [sin(a) * 0.16, 0.3, cos(a) * 0.16];
    p = limb(b, p[0], p[1], p[2], a, 0.55, 0.22, 0.032, 0.026, col);
    const q = limb(b, p[0], p[1], p[2], a, 2.0, 0.24, 0.026, 0.016, col);
    b.cone(0.024, 0.08, 0xd8c8a0, { x: p[0], y: p[1] + 0.03, z: p[2], rx: -0.3, ry: a, order: 'YXZ' }, 3);
    b.ico(0.075, i % 2 ? W.moss : 0x6a8f3c, { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 + 0.03, z: (p[2] + q[2]) / 2, sy: 0.6 }, 0);
  }
  // berries in little bunches on top of the bush: the team's, and ripe dark ones
  for (let k = 0; k < 7; k++) {
    const a = k * 2.1 + 0.3, r = 0.12 + (k % 3) * 0.08, team = k % 3 !== 2;
    b.ico(team ? 0.062 : 0.05, team ? C.cloth : 0x2a1830, { x: sin(a) * r, y: 0.57 - r * 0.45, z: cos(a) * r, team }, 0);
  }
  return { ch: b.build(), rig: 'static', scale: 1, height: 0.75 };
}
// ---------- De Woudclans: forest magic (#42) ----------
// Druïde in berenvorm: a big brown bear that still wears the druid's antlers and leaf wreath, a cloth in the player's colour on its back.
export function druidbear() {
  const b = new MB();
  const fur = 0x6b4a30, furD = 0x4a3220, furL = 0x9a7a58;
  b.sph(0.46, fur, { y: 0.84, sx: 0.95, sy: 0.85, sz: 1.5, shade: 0.3 }, 10, 8);
  b.sph(0.42, fur, { y: 1.02, z: 0.3, sx: 1.05, sy: 0.95 }, 9, 7); // the hump over the shoulders
  b.sph(0.27, fur, { y: 1.04, z: 0.8 }, 9, 7);
  b.box(0.22, 0.17, 0.26, furL, { y: 0.96, z: 1.02 });
  b.sph(0.055, 0x1c1410, { y: 1.0, z: 1.15 }, 5, 4);
  b.sph(0.032, 0x1c1410, { x: -0.1, y: 1.12, z: 1.0 }, 5, 4);
  b.sph(0.032, 0x1c1410, { x: 0.1, y: 1.12, z: 1.0 }, 5, 4);
  b.sph(0.085, furD, { x: -0.18, y: 1.27, z: 0.74 }, 6, 5);
  b.sph(0.085, furD, { x: 0.18, y: 1.27, z: 0.74 }, 6, 5);
  antlers(b, 1.18, 0.76, 0.75);
  b.tor(0.2, 0.03, W.leaf, { y: 1.27, z: 0.78, rx: PI / 2 }, PI * 2, 4, 12);
  b.box(0.72, 0.07, 0.64, C.cloth, { y: 1.3, z: 0.1, rx: -0.12, team: true, shade: 0.3 }); // the druid's cloth on its back
  b.box(0.74, 0.03, 0.08, W.ochre, { y: 1.33, z: 0.4, rx: -0.12 });
  b.cone(0.1, 0.18, furD, { y: 0.92, z: -0.72, rx: -2.0 }, 5);
  const L = [['legFL', -0.24, 0.42], ['legFR', 0.24, 0.42], ['legBL', -0.24, -0.42], ['legBR', 0.24, -0.42]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.62, z);
    b.cyl(0.13, 0.1, 0.6, furD, { ch, x, y: 0.32, z }, 7);
    b.box(0.2, 0.07, 0.24, 0x2a1c12, { ch, x, y: 0.04, z: z + 0.05 });
  }
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.8 };
}
// Druïde in uilenvorm: a snowy owl with amber eyes, a ribbon in the player's colour round its neck.
export function druidowl() {
  const b = new MB();
  const Wh = 0xf4f0e6, Gr = 0xcfc8b6, Sp = 0x6a5a44;
  b.sph(0.27, Wh, { sx: 0.9, sy: 1.1, sz: 1.0, shade: 0.25 }, 10, 8);
  b.sph(0.21, Wh, { y: 0.3, z: 0.04 }, 9, 7);
  for (const sd of [-1, 1]) {
    b.cone(0.05, 0.14, Gr, { x: sd * 0.11, y: 0.5, z: 0.02, rz: -sd * 0.3 }, 4); // ear tufts
    b.sph(0.065, W.amber, { x: sd * 0.085, y: 0.33, z: 0.17 }, 7, 5);
    b.sph(0.032, 0x111111, { x: sd * 0.085, y: 0.33, z: 0.225 }, 5, 4);
  }
  b.cone(0.032, 0.09, 0x5a4a34, { y: 0.26, z: 0.22, rx: PI / 2 + 0.5 }, 4);
  for (const [x, y, z] of [[-0.08, 0.02, 0.24], [0.06, -0.06, 0.24], [0.0, 0.1, 0.25], [0.12, 0.06, 0.2], [-0.13, -0.08, 0.2]]) b.sph(0.022, Sp, { x, y, z }, 4, 3);
  b.tor(0.16, 0.03, C.cloth, { y: 0.15, z: 0.02, rx: PI / 2, team: true, shade: 0 }, PI * 2, 4, 12);
  b.box(0.22, 0.04, 0.24, Gr, { y: -0.14, z: -0.3, rx: 0.4 });
  for (const sd of [-1, 1]) b.box(0.05, 0.1, 0.06, 0xc9a14a, { x: sd * 0.08, y: -0.3, z: 0.06 });
  for (const [ch, side] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, side * 0.2, 0.08, 0);
    b.box(0.62, 0.05, 0.38, Wh, { ch, x: side * 0.48, y: 0.1, z: -0.02, rz: side * 0.1 });
    b.box(0.42, 0.04, 0.28, Gr, { ch, x: side * 0.92, y: 0.14, z: -0.08, rz: side * 0.1 });
    for (let i = 0; i < 3; i++) b.box(0.08, 0.045, 0.06, Sp, { ch, x: side * (0.4 + i * 0.22), y: 0.13, z: 0.1 });
  }
  return { ch: b.build(), rig: 'flyer', scale: 1.0, height: 0.8 };
}
// Paddenstoelensjamaan: a small hunched shaman under a huge red toadstool cap, with a glowing mushroom on his staff.
export function shaman() {
  const b = new MB();
  legs(b, { col: W.barkD, boot: W.furD, hip: 0.4, sep: 0.1 });
  b.cone(0.3, 0.58, 0x7a6a48, { y: 0.6, shade: 0.3 }, 9);
  b.cyl(0.17, 0.22, 0.34, 0x8a7a52, { y: 0.8, rx: 0.15 });
  b.box(0.08, 0.46, 0.32, C.cloth, { y: 0.78, z: 0.04, rz: 0.6, team: true });
  for (const [x, z] of [[-0.21, 0.12], [0.2, 0.1], [0.0, -0.22]]) b.sph(0.07, 0x9a7a4a, { x, y: 0.56, z, sy: 1.2 }, 6, 5); // spore pouches
  b.sph(0.16, 0xc8a07a, { y: 1.04, z: 0.08 }, 9, 7);
  eyes(b, 1.06, 0.22, 0.06);
  b.cone(0.11, 0.26, 0xd8d4c8, { y: 0.9, z: 0.16, rx: PI }, 6);
  b.cyl(0.07, 0.1, 0.16, 0xe8dcc0, { y: 1.18, z: 0.04 }, 8); // the stem of the cap
  b.sph(0.38, 0xb8343a, { y: 1.28, z: 0.04, sy: 0.48 }, 12, 8);
  b.cyl(0.34, 0.34, 0.03, 0xe8dcc0, { y: 1.22, z: 0.04 }, 14);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1, r = 0.12 + (i % 3) * 0.08;
    b.sph(0.05, 0xf4efe2, { x: sin(a) * r, y: 1.42 - r * 0.42, z: 0.04 + cos(a) * r, sy: 0.6 }, 5, 4);
  }
  b.pivot('armR', 0.2, 0.95, 0);
  b.cyl(0.055, 0.05, 0.3, 0x8a7a52, { ch: 'armR', x: 0.24, y: 0.8 });
  b.sph(0.055, 0xc8a07a, { ch: 'armR', x: 0.25, y: 0.64 }, 6, 5);
  b.cyl(0.024, 0.03, 1.25, W.barkD, { ch: 'armR', x: 0.27, y: 0.85, z: 0.06 }, 5);
  b.cyl(0.03, 0.04, 0.12, 0xe8dcc0, { ch: 'armR', x: 0.27, y: 1.5, z: 0.06 }, 6);
  b.pivot('flame', 0.27, 1.6, 0.06);
  b.sph(0.11, 0x8ae07a, { ch: 'flame', x: 0.27, y: 1.59, z: 0.06, sy: 0.5 }, 9, 6);
  b.pivot('armL', -0.2, 0.95, 0);
  b.cyl(0.055, 0.05, 0.3, 0x8a7a52, { ch: 'armL', x: -0.24, y: 0.8 });
  b.sph(0.055, 0xc8a07a, { ch: 'armL', x: -0.25, y: 0.64 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.55 };
}
// Mosreus: a giant of rough stone under a coat of moss, with a sapling growing from its back and green glowing eyes.
export function mossgiant() {
  const b = new MB();
  legs(b, { col: C.rockD, boot: C.rock, hip: 0.85, sep: 0.26, r: 0.2 });
  b.dod(0.62, C.rock, { y: 1.5, sx: 1.12, sy: 1.0, sz: 0.85 });
  b.dod(0.4, C.rockD, { y: 1.08, sx: 1.1, sy: 0.7, sz: 0.8 });
  b.sph(0.62, W.moss, { y: 1.82, z: -0.08, sx: 1.18, sy: 0.55, sz: 0.95, shade: 0.35 }, 10, 7); // moss over the shoulders
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 - 2.8;
    b.ico(0.12, i % 2 ? W.mossD : W.leaf, { x: sin(a) * 0.62, y: 1.68 + (i % 3) * 0.08, z: cos(a) * 0.4 - 0.05 }, 0);
  }
  b.box(0.16, 1.0, 0.72, C.cloth, { y: 1.45, z: 0.02, rz: 0.62, team: true }); // a woven band across the chest
  b.dod(0.27, C.rockD, { y: 2.28, z: 0.14 });
  b.sph(0.05, 0x9aff6a, { ch: 'glowEyeL', x: -0.1, y: 2.3, z: 0.38 }, 5, 4);
  b.sph(0.05, 0x9aff6a, { ch: 'glowEyeR', x: 0.1, y: 2.3, z: 0.38 }, 5, 4);
  b.sph(0.2, W.moss, { y: 2.46, z: 0.06, sy: 0.5 }, 8, 6);
  b.cyl(0.035, 0.06, 0.6, W.bark, { x: -0.3, y: 2.25, z: -0.32, rz: 0.15 }, 5);
  crown(b, -0.36, 2.62, -0.32, 0.24);
  for (const [x, z, c] of [[0.42, 0.2, W.berry], [-0.5, 0.1, 0xf2e27a], [0.2, -0.4, 0xe8a8d8]]) b.sph(0.045, c, { x, y: 1.95, z }, 5, 4); // flowers in the moss
  for (const [ch, sd] of [['armR', 1], ['armL', -1]]) {
    b.pivot(ch, sd * 0.66, 1.9, 0);
    b.dod(0.24, C.rock, { ch, x: sd * 0.74, y: 1.78 });
    b.cyl(0.17, 0.2, 0.7, C.rockD, { ch, x: sd * 0.76, y: 1.35 }, 7);
    b.sph(0.14, W.moss, { ch, x: sd * 0.76, y: 1.55, z: -0.08, sy: 0.6 }, 7, 5);
    b.dod(0.24, C.rock, { ch, x: sd * 0.78, y: 0.92 });
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 2.6 };
}
// Eikenoudste (hero): an old sage in a bark-brown robe with a long grey beard, a wreath of oak leaves,
// a gnarled oak staff with a glowing acorn, and a beehive on his belt.
export function elder() {
  const b = new MB();
  b.cone(0.4, 1.1, W.bark, { y: 0.55, shade: 0.35 }, 10);
  b.cone(0.31, 0.8, C.cloth, { y: 0.52, z: 0.08, team: true, shade: 0.3 }, 10);
  b.cyl(0.17, 0.21, 0.34, W.barkD, { y: 1.12 });
  b.cyl(0.26, 0.26, 0.05, W.leaf, { y: 1.0 });
  b.sph(0.12, W.ochre, { x: -0.27, y: 0.86, z: 0.1, sy: 1.25 }, 8, 7); // beehive
  for (const y of [0.8, 0.88, 0.96]) b.tor(0.115 - Math.abs(y - 0.88) * 0.4, 0.016, 0x9a7a2a, { x: -0.27, y, z: 0.1, rx: PI / 2 }, PI * 2, 3, 10);
  b.sph(0.025, 0x2a1a0a, { x: -0.27, y: 0.82, z: 0.22 }, 4, 3);
  b.sph(0.17, W.skin, { y: 1.42 }, 9, 7);
  eyes(b, 1.44, 0.15, 0.06);
  b.cone(0.16, 0.6, 0xd8d4c8, { y: 1.1, z: 0.12, rx: PI }, 7);
  b.sph(0.19, 0xd8d4c8, { y: 1.47, z: -0.06, sy: 0.9 }, 9, 7);
  b.tor(0.18, 0.035, W.leaf, { y: 1.55, rx: PI / 2 }, PI * 2, 4, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.sph(0.06, i % 2 ? W.leaf : W.moss, { x: sin(a) * 0.18, y: 1.58, z: cos(a) * 0.18, sy: 0.45, rz: a }, 5, 4); }
  b.pivot('armR', 0.21, 1.2, 0);
  b.cyl(0.06, 0.055, 0.34, W.bark, { ch: 'armR', x: 0.25, y: 1.03 });
  b.sph(0.06, W.skin, { ch: 'armR', x: 0.26, y: 0.85 }, 6, 5);
  b.cyl(0.032, 0.045, 1.75, W.barkD, { ch: 'armR', x: 0.28, y: 1.02, z: 0.06 }, 6);
  for (const [x, y, a] of [[0.36, 1.82, -0.6], [0.2, 1.86, 0.6], [0.3, 1.95, 0]]) b.cyl(0.02, 0.026, 0.22, W.barkD, { ch: 'armR', x, y, z: 0.06, rz: a }, 4);
  for (const [x, y, z] of [[0.4, 1.94, 0.06], [0.16, 1.98, 0.1], [0.3, 2.06, 0.0]]) b.sph(0.085, W.leaf, { ch: 'armR', x, y, z, sy: 0.6 }, 6, 5);
  b.pivot('flame', 0.28, 1.86, 0.06);
  b.sph(0.065, W.amber, { ch: 'flame', x: 0.28, y: 1.86, z: 0.08, sy: 1.25 }, 7, 5);
  b.pivot('armL', -0.21, 1.2, 0);
  b.cyl(0.06, 0.055, 0.34, W.bark, { ch: 'armL', x: -0.25, y: 1.03 });
  b.sph(0.06, W.skin, { ch: 'armL', x: -0.26, y: 0.85 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.1, height: 2.2 };
}
// Valkenjager (hero): a hunter in a hooded leather coat with a feathered cloak, a longbow, and a falcon on her gloved arm.
export function falconer() {
  const b = new MB();
  const coat = 0x5e6a3e, coatD = 0x434d2a;
  legs(b, { col: W.barkD, boot: W.furD, hip: 0.5 });
  b.cyl(0.21, 0.27, 0.52, coat, { y: 0.76 });
  b.cyl(0.275, 0.275, 0.06, W.bark, { y: 0.54 });
  b.box(0.48, 0.7, 0.05, C.cloth, { y: 0.84, z: -0.27, rx: 0.12, team: true });
  for (let i = 0; i < 5; i++) b.cone(0.05, 0.2, i % 2 ? 0xf4efe2 : 0x8a6a48, { x: -0.2 + i * 0.1, y: 0.44, z: -0.31, rx: PI + 0.12 }, 4); // feathers along the cloak
  b.cyl(0.07, 0.07, 0.5, W.bark, { x: 0.14, y: 1.0, z: -0.24, rz: -0.3 }, 6); // quiver
  for (let i = 0; i < 3; i++) b.cone(0.03, 0.09, 0xf4efe2, { x: 0.22 + i * 0.03, y: 1.26, z: -0.22 + i * 0.02, rz: -0.3 }, 3);
  b.sph(0.18, W.skin, { y: 1.18 }, 9, 7);
  eyes(b, 1.2, 0.16, 0.06);
  b.sph(0.21, coatD, { y: 1.22, z: -0.05 }, 9, 7);
  b.cone(0.1, 0.22, coatD, { y: 1.34, z: -0.22, rx: -1.1 }, 6);
  b.cone(0.025, 0.32, 0xf4efe2, { x: -0.16, y: 1.44, z: -0.05, rz: 0.45 }, 4);
  b.box(0.2, 0.06, 0.03, C.cloth, { y: 1.3, z: 0.16, team: true });
  // the bow in the right hand
  b.pivot('armR', 0.26, 0.98, 0);
  b.cyl(0.062, 0.055, 0.34, coat, { ch: 'armR', x: 0.27, y: 0.82 });
  b.sph(0.065, W.skin, { ch: 'armR', x: 0.27, y: 0.64 }, 6, 5);
  b.tor(0.46, 0.026, W.barkD, { ch: 'armR', x: 0.31, y: 0.66, z: 0.04, rz: -PI / 2, ry: -PI / 2, order: 'YXZ' }, PI, 4, 12);
  b.box(0.012, 0.92, 0.012, 0xf5f0e0, { ch: 'armR', x: 0.31, y: 0.66, z: 0.04 });
  // the left arm held out, in a thick glove, with the falcon on it
  b.pivot('armL', -0.26, 0.98, 0);
  b.cyl(0.062, 0.055, 0.34, coat, { ch: 'armL', x: -0.3, y: 0.98, z: 0.16, rx: 1.25 });
  b.cyl(0.075, 0.07, 0.16, W.bark, { ch: 'armL', x: -0.3, y: 1.05, z: 0.32, rx: 1.25 }, 7);
  b.sph(0.1, 0x8a6a48, { ch: 'armL', x: -0.3, y: 1.2, z: 0.36, sy: 1.25 }, 8, 6);
  b.sph(0.065, 0x5a4430, { ch: 'armL', x: -0.3, y: 1.36, z: 0.38 }, 7, 5);
  b.sph(0.05, 0xf4efe2, { ch: 'armL', x: -0.3, y: 1.32, z: 0.42 }, 6, 5);
  b.cone(0.022, 0.06, 0xe8a830, { ch: 'armL', x: -0.3, y: 1.34, z: 0.45, rx: PI / 2 + 0.6 }, 4);
  b.box(0.06, 0.04, 0.18, 0x5a4430, { ch: 'armL', x: -0.3, y: 1.1, z: 0.24, rx: 0.5 });
  return { ch: b.build(), rig: 'archer', scale: 1.05, height: 2.1 };
}
// Woudwachter: a tree that stepped out of the ground: a trunk with a face, branch arms and a crown of leaves.
export function treant() {
  const b = new MB();
  legs(b, { col: W.barkD, boot: W.bark, hip: 0.7, sep: 0.2, r: 0.16 });
  b.cyl(0.36, 0.46, 1.5, W.bark, { y: 1.3, shade: 0.3 }, 9);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.3; b.box(0.05, 1.2, 0.05, W.barkD, { x: sin(a) * 0.4, y: 1.3, z: cos(a) * 0.4 }); }
  b.sph(0.05, W.amber, { ch: 'glowEyeL', x: -0.13, y: 1.72, z: 0.37 }, 5, 4);
  b.sph(0.05, W.amber, { ch: 'glowEyeR', x: 0.13, y: 1.72, z: 0.37 }, 5, 4);
  b.box(0.3, 0.06, 0.04, 0x2a1a0e, { y: 1.58, z: 0.4, rx: 0.1 });
  b.box(0.08, 0.16, 0.06, W.barkD, { y: 1.65, z: 0.42 });
  b.tor(0.42, 0.06, C.cloth, { y: 1.08, rx: PI / 2, team: true, shade: 0 }, PI * 2, 4, 14); // a ribbon round the trunk
  crown(b, 0, 2.45, 0, 0.78);
  for (const [ch, sd] of [['armR', 1], ['armL', -1]]) {
    b.pivot(ch, sd * 0.38, 1.85, 0);
    b.cyl(0.08, 0.12, 0.95, W.bark, { ch, x: sd * 0.55, y: 1.42, rz: sd * 0.25 }, 6);
    b.cyl(0.04, 0.06, 0.4, W.barkD, { ch, x: sd * 0.78, y: 1.0, z: 0.08, rz: -sd * 0.5 }, 5);
    b.cyl(0.04, 0.06, 0.36, W.barkD, { ch, x: sd * 0.6, y: 0.98, z: -0.06, rz: sd * 0.5 }, 5);
    b.ico(0.18, W.leaf, { ch, x: sd * 0.7, y: 1.7, z: 0.05 }, 0);
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 3.0 };
}
// Geestwolf: a wolf of pale blue spirit light, from the Wilde Jacht.
export function spiritwolf() {
  const b = new MB();
  const fur = 0x7ac8f0, furL = 0xc8f0ff, furD = 0x4a98c8;
  b.sph(0.3, fur, { y: 0.62, sx: 0.85, sy: 0.8, sz: 1.6, shade: 0.1 }, 9, 7);
  b.sph(0.26, furL, { y: 0.66, z: 0.3, sx: 0.95, sy: 0.95, shade: 0.1 }, 8, 6);
  b.sph(0.2, fur, { y: 0.84, z: 0.6 }, 8, 6);
  b.box(0.16, 0.13, 0.26, furL, { y: 0.78, z: 0.8 });
  b.cone(0.07, 0.17, furD, { x: -0.1, y: 1.03, z: 0.56 }, 4);
  b.cone(0.07, 0.17, furD, { x: 0.1, y: 1.03, z: 0.56 }, 4);
  b.sph(0.035, 0xffffff, { ch: 'glowEyeL', x: -0.08, y: 0.9, z: 0.76 }, 5, 4);
  b.sph(0.035, 0xffffff, { ch: 'glowEyeR', x: 0.08, y: 0.9, z: 0.76 }, 5, 4);
  for (let i = 0; i < 3; i++) b.cone(0.09 - i * 0.02, 0.4, i % 2 ? furL : fur, { y: 0.74 + i * 0.05, z: -0.62 - i * 0.12, rx: -2.1 + i * 0.25 }, 6); // a wispy tail
  b.tor(0.17, 0.035, C.cloth, { y: 0.76, z: 0.48, rx: 1.2, team: true, shade: 0 }, PI * 2, 4, 10);
  const L = [['legFL', -0.14, 0.3], ['legFR', 0.14, 0.3], ['legBL', -0.14, -0.3], ['legBR', 0.14, -0.3]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.5, z);
    b.cyl(0.06, 0.03, 0.48, furD, { ch, x, y: 0.26, z }, 5);
  }
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.1 };
}
// Valk: the hunter's falcon, flying out to look around.
export function falcon() {
  const b = new MB();
  const br = 0x7a5a3a, brD = 0x4a3420, cr = 0xf0e6d0;
  b.sph(0.14, br, { sz: 1.5, sy: 0.85 }, 8, 6);
  b.sph(0.1, cr, { y: -0.03, z: 0.08, sz: 1.2, sy: 0.8 }, 7, 5);
  b.sph(0.09, brD, { y: 0.08, z: 0.22 }, 7, 5);
  b.cone(0.025, 0.07, 0xe8a830, { y: 0.06, z: 0.32, rx: PI / 2 + 0.4 }, 4);
  b.sph(0.02, 0xffd23a, { x: -0.05, y: 0.11, z: 0.28 }, 4, 3);
  b.sph(0.02, 0xffd23a, { x: 0.05, y: 0.11, z: 0.28 }, 4, 3);
  b.box(0.16, 0.025, 0.2, brD, { y: 0.0, z: -0.28 });
  b.box(0.07, 0.03, 0.04, C.cloth, { y: -0.08, z: 0.02, team: true }); // jesses in the player's colour
  for (const [ch, side] of [['wingL', -1], ['wingR', 1]]) {
    b.pivot(ch, side * 0.1, 0.02, 0);
    b.box(0.34, 0.025, 0.2, br, { ch, x: side * 0.26, y: 0.03, z: 0.0, rz: side * 0.08 });
    b.box(0.26, 0.02, 0.14, brD, { ch, x: side * 0.54, y: 0.05, z: -0.05, rz: side * 0.08 });
  }
  return { ch: b.build(), rig: 'flyer', scale: 1.2, height: 0.5 };
}
// a spirit boar of the Wilde Kudde (an effect, not a unit): pale green and glowing
export function spiritboar() {
  const b = new MB();
  const fur = 0x9ae0a0, furD = 0x5aa868, furL = 0xd0ffd0;
  b.sph(0.46, fur, { y: 0.82, sx: 0.92, sy: 0.82, sz: 1.45, shade: 0.15 }, 10, 8);
  for (let i = 0; i < 7; i++) b.cone(0.06, 0.22, furD, { y: 1.15, z: 0.55 - i * 0.15, rx: -0.35 }, 4);
  b.sph(0.33, fur, { y: 0.84, z: 0.62, sx: 0.95 }, 9, 7);
  b.cyl(0.13, 0.17, 0.26, furL, { y: 0.76, z: 0.96, rx: PI / 2 }, 8);
  for (const x of [-0.13, 0.13]) {
    b.cone(0.04, 0.26, 0xffffff, { x, y: 0.8, z: 0.98, rx: -0.7, rz: x > 0 ? -0.55 : 0.55 }, 5);
    b.sph(0.045, 0xffffff, { ch: x < 0 ? 'glowEyeL' : 'glowEyeR', x: x * 1.5, y: 0.98, z: 0.86 }, 5, 4);
  }
  b.tor(0.3, 0.04, C.cloth, { y: 0.9, z: 0.35, rx: 1.2, team: true, shade: 0 }, PI * 2, 4, 12);
  const L = [['legFL', -0.22, 0.46], ['legFR', 0.22, 0.46], ['legBL', -0.22, -0.44], ['legBR', 0.22, -0.44]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.58, z);
    b.cyl(0.095, 0.05, 0.56, furD, { ch, x, y: 0.3, z }, 6);
  }
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.3 };
}
// Bijentotem: a carved totem pole with straw beehives hanging from its arms, honey dripping, bees all around.
export function beeTotem() {
  const b = new MB();
  b.cyl(0.85, 0.92, 0.2, 0x6f5a3a, { y: 0.06 }, 10);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; b.dod(0.2 + (i % 2) * 0.06, i % 2 ? C.rock : C.rockD, { x: sin(a) * 0.62, y: 0.22, z: cos(a) * 0.62, sy: 0.75 }); }
  totem(b, 0, 0, 3.0, 1.2);
  b.box(1.7, 0.14, 0.14, W.bark, { y: 3.15 }); // the cross beam
  b.box(0.14, 0.14, 1.3, W.bark, { y: 3.3 });
  for (const [x, z] of [[-0.78, 0], [0.78, 0], [0, -0.6], [0, 0.6]]) {
    b.cyl(0.015, 0.015, 0.25, 0x3a2a1a, { x, y: 3.08, z }, 3);
    b.sph(0.26, W.ochre, { x, y: 2.75, z, sy: 1.25 }, 9, 8);
    for (const y of [2.6, 2.75, 2.9]) b.tor(0.25 - Math.abs(y - 2.75) * 0.6, 0.025, 0x9a7a2a, { x, y, z, rx: PI / 2 }, PI * 2, 3, 12);
    b.sph(0.05, 0x2a1a0a, { x: x * 1.25, y: 2.65, z: z * 1.3 + (x ? 0.2 : 0) }, 4, 3);
    b.cone(0.04, 0.14, 0xffb020, { x, y: 2.38, z, rx: PI }, 5); // a drop of honey
  }
  b.cyl(0.12, 0.2, 0.5, W.bark, { y: 3.55 }, 6);
  b.sph(0.3, W.ochre, { y: 3.95, sy: 1.2 }, 9, 8);
  b.cone(0.3, 0.3, 0xb89a4a, { y: 4.3 }, 9);
  clanBanner(b, 0.6, -0.55, 2.4, 0.8);
  for (let i = 0; i < 12; i++) { // bees
    const a = i * 1.7, r = 0.6 + (i % 4) * 0.25, y = 2.4 + (i % 5) * 0.35;
    b.sph(0.045, i % 2 ? 0xffd23a : 0x2a1a0a, { ch: 'glowBee', x: sin(a) * r, y, z: cos(a) * r, sz: 1.4 }, 4, 3);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.6 };
}

// a spiny nut thrown by the Eikentotem
export function nutBolt() {
  const b = new MB();
  b.sph(0.12, 0x8a6a2a, {}, 7, 5);
  for (let k = 0; k < 6; k++) b.cone(0.03, 0.12, 0x5e4a1e, { x: sin(k * 1.05) * 0.12, y: cos(k * 1.05) * 0.12, rz: -k * 1.05 }, 3);
  b.cone(0.03, 0.12, 0x5e4a1e, { z: 0.12, rx: PI / 2 }, 3);
  return { ch: b.build(), rig: 'static', scale: 1.1, height: 0.2 };
}

// ---------- De Getijdenkust: turquoise, coral, sand, pearls, shells, nets and driftwood ----------
const T = { teal: 0x2f9e98, tealD: 0x1f6f6b, turq: 0x55cfc4, coral: 0xe8685a, coralD: 0xb84a40, pink: 0xf2a0a0, sand: 0xe6d09a, sandD: 0xc4a86c,
  pearl: 0xf6f1e8, shell: 0xf4dcc0, shellD: 0xd6ab86, drift: 0x9c8b72, driftD: 0x6c604e, rope: 0xcdb383, skin: 0xe9b585, skinD: 0xc98f62,
  hair: 0x2c3440, kelp: 0x3f9a6e, kelpD: 0x2c6e50, scale: 0x3aa6b0, scaleD: 0x2a7c88, crab: 0xd95a3c, crabD: 0x9c3826, ink: 0x7d4f96,
  inkL: 0xa679bd, inkD: 0x553868, water: 0x3f9fd0, waterL: 0x8fd8f0, foam: 0xf0fbff, lamp: 0xffe48a, stone: 0xb9b2a0, stoneD: 0x8c8574 };

// a scallop shell standing up, facing +z (ribs fanning out from the hinge at the bottom)
function scallop(b, ch, x, y, z, r, col = T.shell, o = {}) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) - 0.5) * 2.2;
    b.box(r * 0.3, r, r * 0.12, i % 2 ? col : T.shellD, { ch, x: x + sin(a) * r * 0.5, y: y + cos(a) * r * 0.5, z, rz: -a, ...o });
  }
  b.sph(r * 0.18, T.shellD, { ch, x, y, z: z + 0.01 }, 6, 4);
}
// a spiral conch along +y, `h` tall
function conch(b, x, y, z, h, col = T.shell, o = {}) {
  for (let i = 0; i < 5; i++) {
    const t = i / 4, r = h * 0.28 * (1 - t * 0.8);
    b.tor(r, r * 0.55, i % 2 ? col : T.pink, { x, y: y + t * h * 0.8 + r * 0.3, z, rx: PI / 2, ...o }, PI * 2, 5, 10);
  }
  b.cone(h * 0.08, h * 0.25, col, { x, y: y + h * 0.92, z, ...o }, 6);
}
// a branch of coral: a stem with a few arms, `h` tall
function coral(b, x, y, z, h, col = T.coral, ch = 'body') {
  b.cyl(h * 0.06, h * 0.09, h * 0.6, col, { ch, x, y: y + h * 0.3, z }, 5);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + x * 3, ax = x + sin(a) * h * 0.18, az = z + cos(a) * h * 0.18;
    b.cyl(h * 0.04, h * 0.055, h * 0.45, col, { ch, x: ax, y: y + h * (0.55 + 0.1 * i), z: az, rz: sin(a) * 0.5, rx: -cos(a) * 0.5 }, 5);
    b.sph(h * 0.06, col, { ch, x: x + sin(a) * h * 0.32, y: y + h * (0.76 + 0.1 * i), z: z + cos(a) * h * 0.32 }, 5, 4);
  }
  b.sph(h * 0.07, col, { ch, x, y: y + h * 0.62, z }, 5, 4);
}
// a net with cork floats hanging between two poles at (x0, z0) and (x1, z1)
function hangingNet(b, x0, z0, x1, z1, h) {
  for (const [x, z] of [[x0, z0], [x1, z1]]) b.cyl(0.04, 0.05, h, T.driftD, { x, y: h / 2, z }, 5);
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  b.box(0.02, h * 0.55, l, T.rope, { x: (x0 + x1) / 2, y: h * 0.62, z: (z0 + z1) / 2, ry: a, shade: 0 });
  for (let i = 1; i < 4; i++) b.box(0.03, 0.03, l, T.driftD, { x: (x0 + x1) / 2, y: h * (0.35 + i * 0.18), z: (z0 + z1) / 2, ry: a });
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4;
    b.sph(0.06, i % 2 ? C.cloth : T.coral, { x: x0 + dx * t, y: h * 0.36, z: z0 + dz * t, team: i % 2 === 1 }, 6, 4);
  }
}
// a round pond of sea water with a sandy rim
function pond(b, x, z, r, { rim = T.sand, y = 0 } = {}) {
  b.cyl(r + 0.12, r + 0.18, 0.12, rim, { x, y: y + 0.04, z }, 16);
  b.cyl(r, r, 0.13, T.water, { x, y: y + 0.06, z, shade: 0 }, 16);
  b.cyl(r * 0.55, r * 0.55, 0.135, T.waterL, { x: x - r * 0.2, y: y + 0.06, z: z + r * 0.15, shade: 0 }, 12);
}
// a pennant on a pole in the player's colour (the cloth waves)
function pennant(b, x, z, h, s = 1) {
  b.cyl(0.03 * s, 0.035 * s, h, T.driftD, { x, y: h / 2, z }, 5);
  b.box(0.035, 0.3 * s, 0.5 * s, C.cloth, { ch: 'flag', x, y: h - 0.22 * s, z: z + 0.25 * s, team: true, shade: 0 });
  b.cone(0.07 * s, 0.14 * s, T.pearl, { x, y: h + 0.06 * s, z }, 6);
  b.pivot('flag', x, h - 0.22 * s, z);
}
// a harpoon along `ang` from the hand (as in sword()): a pole, a barbed metal head and a coil of rope
function harpoonArm(b, ch, hx, hy, hz, ang, len = 1.2) {
  const cy = cos(ang), sz = sin(ang);
  b.cyl(0.022, 0.022, len, T.drift, { ch, x: hx, y: hy + cy * (len / 2 - 0.3), z: hz + sz * (len / 2 - 0.3), rx: ang }, 5);
  const ty = hy + cy * (len - 0.2), tz = hz + sz * (len - 0.2);
  b.cone(0.045, 0.22, C.metal, { ch, x: hx, y: ty, z: tz, rx: ang }, 4);
  for (const sd of [-1, 1]) b.cone(0.02, 0.1, C.metalD, { ch, x: hx + sd * 0.04, y: ty - cy * 0.12, z: tz - sz * 0.12, rx: ang + PI, rz: sd * 0.6 }, 3);
}
// a mermaid's fish tail curling up from the wave, and the wave itself (for the 'hover' rig)
function mermaidTail(b, s = 1, col = T.scale, colD = T.scaleD) {
  b.cone(0.42 * s, 0.34 * s, T.foam, { y: 0.06 * s, shade: 0.2 }, 10);
  b.cone(0.34 * s, 0.5 * s, T.water, { y: 0.2 * s, rx: PI, shade: 0 }, 10);
  b.sph(0.2 * s, col, { y: 0.42 * s, sx: 1.0, sy: 1.3, shade: 0.3 }, 8, 7);
  b.cyl(0.17 * s, 0.11 * s, 0.32 * s, colD, { y: 0.3 * s, z: -0.16 * s, rx: 1.2 }, 7);
  b.pivot('flag', 0, 0.3 * s, -0.36 * s);
  for (const sd of [-1, 1]) b.box(0.22 * s, 0.03 * s, 0.2 * s, col, { ch: 'flag', x: sd * 0.12 * s, y: 0.34 * s, z: -0.44 * s, ry: sd * 0.5, rx: -0.4 });
}
// a giant crab for the 'rider' rig; returns the height of the saddle
function crabMount(b, s = 1, col = T.crab, colD = T.crabD) {
  b.sph(0.6 * s, col, { y: 0.78 * s, sx: 1.25, sy: 0.5, sz: 0.95, shade: 0.35 }, 12, 8);
  b.sph(0.5 * s, colD, { y: 0.62 * s, sx: 1.2, sy: 0.35, sz: 0.9 }, 10, 6);
  for (let i = 0; i < 5; i++) b.sph(0.07 * s, colD, { x: (i - 2) * 0.22 * s, y: 1.04 * s, z: 0.12 * s, sy: 0.5 }, 5, 4); // knobs on the shell
  // eyes on stalks
  for (const x of [-0.16, 0.16]) {
    b.cyl(0.03 * s, 0.035 * s, 0.26 * s, colD, { x: x * s, y: 1.06 * s, z: 0.5 * s }, 5);
    b.sph(0.07 * s, 0xffffff, { x: x * s, y: 1.2 * s, z: 0.52 * s }, 6, 5);
    b.sph(0.035 * s, 0x111111, { x: x * s, y: 1.21 * s, z: 0.58 * s }, 5, 4);
  }
  // two big claws in front
  for (const sd of [-1, 1]) {
    b.cyl(0.08 * s, 0.1 * s, 0.4 * s, col, { x: sd * 0.5 * s, y: 0.7 * s, z: 0.55 * s, rx: 1.2, rz: sd * 0.3 }, 6);
    b.sph(0.18 * s, col, { x: sd * 0.6 * s, y: 0.72 * s, z: 0.85 * s, sx: 0.8, sz: 1.3 }, 8, 6);
    b.cone(0.08 * s, 0.3 * s, colD, { x: sd * 0.67 * s, y: 0.8 * s, z: 1.08 * s, rx: PI / 2 - 0.3 }, 5);
    b.cone(0.07 * s, 0.26 * s, col, { x: sd * 0.55 * s, y: 0.68 * s, z: 1.08 * s, rx: PI / 2 + 0.2 }, 5);
  }
  // saddle cloth in the player's colour with a shell saddle
  b.box(0.7 * s, 0.12 * s, 0.6 * s, C.cloth, { y: 1.07 * s, z: -0.1 * s, team: true, shade: 0.3 });
  b.box(0.44 * s, 0.12 * s, 0.4 * s, T.shellD, { y: 1.16 * s, z: -0.1 * s });
  // six legs: the front and back pairs walk, the middle pair stands
  const L = [['legFL', -0.62, 0.3], ['legFR', 0.62, 0.3], ['legBL', -0.62, -0.32], ['legBR', 0.62, -0.32]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x * s, 0.7 * s, z * s);
    b.cyl(0.06 * s, 0.05 * s, 0.4 * s, colD, { ch, x: (x + Math.sign(x) * 0.16) * s, y: 0.62 * s, z: z * s, rz: -Math.sign(x) * 1.0 }, 5);
    b.cone(0.05 * s, 0.5 * s, col, { ch, x: (x + Math.sign(x) * 0.36) * s, y: 0.3 * s, z: z * s, rx: PI, rz: Math.sign(x) * 0.25 }, 5);
  }
  for (const sd of [-1, 1]) {
    b.cyl(0.055 * s, 0.05 * s, 0.4 * s, colD, { x: sd * 0.8 * s, y: 0.6 * s, z: 0, rz: -sd * 1.0 }, 5);
    b.cone(0.05 * s, 0.5 * s, col, { x: sd * 1.0 * s, y: 0.3 * s, z: 0, rx: PI, rz: sd * 0.25 }, 5);
  }
  return 1.22 * s;
}

// Netvisser: a fisherman in a striped shirt and a yellow sou'wester, with a rolled net and a boat hook.
export function netfisher() {
  const b = new MB();
  legs(b, { col: 0x4a5a78, boot: 0x3a3a3a });
  b.cyl(0.2, 0.25, 0.44, T.pearl, { y: 0.66 });
  for (const y of [0.55, 0.69, 0.83]) b.cyl(0.215 + (0.83 - y) * 0.1, 0.22 + (0.83 - y) * 0.1, 0.05, C.cloth, { y, team: true }, 10);
  b.cyl(0.255, 0.255, 0.05, T.rope, { y: 0.48 });
  b.sph(0.1, T.pearl, { x: -0.22, y: 0.84 }, 6, 5);
  b.sph(0.1, T.pearl, { x: 0.22, y: 0.84 }, 6, 5);
  b.sph(0.2, T.skin, { y: 1.04 }, 10, 8);
  eyes(b, 1.07, 0.17);
  b.sph(0.055, T.skinD, { y: 1.0, z: 0.2 }, 6, 5);
  b.sph(0.12, 0xd8d0c4, { y: 0.95, z: 0.1, sy: 0.7 }, 8, 6); // short grey beard
  b.sph(0.21, 0xf0c838, { y: 1.15, z: -0.03, sy: 0.6 }, 10, 6); // sou'wester
  b.cyl(0.3, 0.33, 0.03, 0xf0c838, { y: 1.12, z: -0.06, rx: -0.15 }, 12);
  // a rolled net over the left shoulder, with corks
  b.tor(0.22, 0.07, T.rope, { y: 0.86, z: -0.02, rz: 0.8, ry: PI / 2 }, PI * 2, 5, 12);
  for (let i = 0; i < 3; i++) b.sph(0.045, T.coral, { x: -0.1 + i * 0.12, y: 0.98 - i * 0.12, z: -0.12 }, 5, 4);
  b.pivot('armR', 0.25, 0.84, 0);
  b.cyl(0.065, 0.06, 0.32, T.pearl, { ch: 'armR', x: 0.27, y: 0.68 });
  b.sph(0.07, T.skin, { ch: 'armR', x: 0.27, y: 0.5 }, 6, 5);
  b.cyl(0.022, 0.022, 0.8, T.drift, { ch: 'armR', x: 0.27, y: 0.5, z: 0.2, rx: PI / 2 - 0.3 }, 5);
  b.tor(0.06, 0.016, C.metalD, { ch: 'armR', x: 0.27, y: 0.62, z: 0.56, ry: PI / 2 }, PI * 1.3, 4, 8); // boat hook
  b.pivot('armL', -0.25, 0.84, 0);
  b.cyl(0.065, 0.06, 0.32, T.pearl, { ch: 'armL', x: -0.27, y: 0.68 });
  b.sph(0.07, T.skin, { ch: 'armL', x: -0.27, y: 0.5 }, 6, 5);
  // carried resources: gold in a fish basket, wood on the back
  b.cyl(0.17, 0.13, 0.26, T.rope, { ch: 'carryGold', y: 0.8, z: -0.27 }, 8);
  b.ico(0.08, C.gold, { ch: 'carryGold', x: 0.04, y: 0.97, z: -0.25 });
  b.ico(0.06, C.gold, { ch: 'carryGold', x: -0.06, y: 0.95, z: -0.22 });
  for (let i = 0; i < 3; i++) {
    b.cyl(0.065, 0.065, 0.62, i === 1 ? 0xa89070 : T.drift, { ch: 'carryWood', x: 0, y: 0.92 + (i % 2) * 0.1, z: -0.26 + (i - 1) * 0.11, rz: PI / 2 }, 6);
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.4 };
}

// Schelpwacht: a guard in teal scale mail with a fin-crested helmet, a big scallop shield and a cutlass.
export function shellguard() {
  const b = new MB();
  legs(b, { col: T.tealD, boot: T.driftD, hip: 0.5, sep: 0.12, r: 0.09 });
  b.cyl(0.24, 0.27, 0.5, T.teal, { y: 0.74 });
  for (let i = 0; i < 3; i++) b.cyl(0.25 + i * 0.01, 0.255 + i * 0.01, 0.04, T.tealD, { y: 0.62 + i * 0.14 }, 10); // scales
  b.box(0.3, 0.4, 0.05, C.cloth, { y: 0.74, z: 0.25, team: true }); // tabard
  b.cyl(0.28, 0.28, 0.06, T.rope, { y: 0.52 });
  b.sph(0.12, T.shellD, { x: -0.26, y: 0.97, sy: 0.7 }, 7, 5);
  b.sph(0.12, T.shellD, { x: 0.26, y: 0.97, sy: 0.7 }, 7, 5);
  b.sph(0.19, T.skin, { y: 1.17 }, 10, 8);
  eyes(b, 1.18, 0.16, 0.065);
  b.sph(0.21, T.teal, { y: 1.24, sy: 0.85 }, 10, 7); // helmet
  b.box(0.04, 0.22, 0.36, T.coral, { y: 1.4, z: -0.02 }); // fin crest
  b.box(0.3, 0.04, 0.05, T.tealD, { y: 1.15, z: 0.18 });
  b.pivot('armR', 0.29, 0.98, 0);
  b.cyl(0.07, 0.065, 0.36, T.teal, { ch: 'armR', x: 0.31, y: 0.78 });
  b.sph(0.075, T.skin, { ch: 'armR', x: 0.31, y: 0.58 }, 6, 5);
  // a curved cutlass
  b.box(0.06, 0.5, 0.025, 0xe6edf5, { ch: 'armR', x: 0.31, y: 0.62 + 0.3, z: 0.18, rx: 0.9 });
  b.box(0.05, 0.22, 0.025, 0xe6edf5, { ch: 'armR', x: 0.31, y: 1.0, z: 0.42, rx: 1.4 });
  b.box(0.2, 0.04, 0.06, C.gold, { ch: 'armR', x: 0.31, y: 0.64, z: 0.06, rx: 0.9 });
  b.pivot('armL', -0.29, 0.98, 0);
  b.cyl(0.07, 0.065, 0.36, T.teal, { ch: 'armL', x: -0.31, y: 0.78 });
  scallop(b, 'armL', -0.43, 0.48, 0.18, 0.62, T.shell, { ry: -0.25 });
  b.box(0.06, 0.48, 0.13, C.cloth, { ch: 'armL', x: -0.43, y: 0.8, z: 0.22, team: true });
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.55 };
}

// Harpoenier: a sun-tanned harpooner with a red headscarf, a coil of rope on the hip and a barbed harpoon.
export function harpooner() {
  const b = new MB();
  legs(b, { col: 0x5a6a88, boot: T.driftD, hip: 0.48 });
  b.cyl(0.21, 0.25, 0.46, T.sand, { y: 0.7 });
  b.box(0.28, 0.44, 0.04, C.cloth, { y: 0.72, z: 0.22, team: true });
  b.cyl(0.26, 0.26, 0.06, T.driftD, { y: 0.5 });
  b.tor(0.14, 0.04, T.rope, { x: -0.24, y: 0.48, z: 0.05, ry: PI / 2 }, PI * 2, 4, 10); // coil of rope
  b.sph(0.1, T.skinD, { x: -0.23, y: 0.9 }, 6, 5);
  b.sph(0.1, T.skinD, { x: 0.23, y: 0.9 }, 6, 5);
  b.sph(0.19, T.skinD, { y: 1.12 }, 10, 8);
  eyes(b, 1.14, 0.17, 0.065);
  b.sph(0.2, T.coral, { y: 1.2, z: -0.02, sy: 0.7 }, 10, 6); // headscarf
  b.cone(0.06, 0.22, T.coral, { y: 1.18, z: -0.24, rx: -1.9 }, 5);
  b.sph(0.03, C.gold, { x: 0.19, y: 1.08, z: 0.02 }, 5, 4); // earring
  b.pivot('armR', 0.26, 0.92, 0);
  b.cyl(0.065, 0.06, 0.34, T.skinD, { ch: 'armR', x: 0.28, y: 0.75 });
  b.sph(0.07, T.skinD, { ch: 'armR', x: 0.28, y: 0.56 }, 6, 5);
  harpoonArm(b, 'armR', 0.28, 0.56, 0.04, 0.4, 1.35);
  b.pivot('armL', -0.26, 0.92, 0);
  b.cyl(0.065, 0.06, 0.34, T.skinD, { ch: 'armL', x: -0.28, y: 0.75 });
  b.sph(0.07, T.skinD, { ch: 'armL', x: -0.28, y: 0.56 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.5 };
}

// Krabruiter: a rider in a shell helmet on a giant red crab, with a long pike.
export function crabrider() {
  const b = new MB();
  const seat = crabMount(b, 1);
  riderLegs(b, seat, T.tealD, T.driftD);
  b.cyl(0.21, 0.25, 0.46, T.teal, { y: seat + 0.3 });
  b.box(0.3, 0.38, 0.04, C.cloth, { y: seat + 0.28, z: 0.22, team: true });
  b.sph(0.13, T.shellD, { x: -0.26, y: seat + 0.52, sy: 0.7 }, 7, 5);
  b.sph(0.13, T.shellD, { x: 0.26, y: seat + 0.52, sy: 0.7 }, 7, 5);
  b.sph(0.18, T.skin, { y: seat + 0.7 }, 9, 7);
  eyes(b, seat + 0.72, 0.16, 0.06);
  b.sph(0.2, T.shell, { y: seat + 0.78, sy: 0.75 }, 9, 6); // shell helmet
  for (let i = 0; i < 5; i++) b.box(0.03, 0.2, 0.03, T.shellD, { x: (i - 2) * 0.08, y: seat + 0.86, z: -0.02, rz: (i - 2) * 0.25 });
  b.pivot('armR', 0.28, seat + 0.5, 0);
  b.cyl(0.07, 0.06, 0.3, T.teal, { ch: 'armR', x: 0.3, y: seat + 0.34 });
  b.sph(0.07, T.skin, { ch: 'armR', x: 0.3, y: seat + 0.18 }, 6, 5);
  harpoonArm(b, 'armR', 0.3, seat + 0.18, 0.04, 1.25, 1.5);
  b.pivot('armL', -0.28, seat + 0.5, 0);
  b.cyl(0.07, 0.06, 0.3, T.teal, { ch: 'armL', x: -0.3, y: seat + 0.34 });
  b.sph(0.07, T.skin, { ch: 'armL', x: -0.3, y: seat + 0.18 }, 6, 5);
  return { ch: b.build(), rig: 'rider', scale: 1.0, height: 2.0 };
}

// Zeemeermin-zangeres: a mermaid gliding on a little wave, with sea-green hair, a shell top and a glowing pearl.
export function siren() {
  const b = new MB();
  mermaidTail(b, 1);
  b.cyl(0.15, 0.19, 0.32, T.skin, { y: 0.74 });
  for (const x of [-0.08, 0.08]) b.sph(0.08, C.cloth, { x, y: 0.82, z: 0.12, sz: 0.6, team: true }, 6, 5); // shell top
  b.sph(0.16, T.skin, { y: 1.04 }, 9, 7);
  eyes(b, 1.06, 0.14, 0.055);
  b.sph(0.18, T.kelp, { y: 1.08, z: -0.05, sy: 1.05 }, 9, 7);
  b.cone(0.16, 0.6, T.kelp, { y: 0.82, z: -0.12, rx: PI, shade: 0.3 }, 8); // long hair down the back
  b.sph(0.04, T.pink, { x: 0.14, y: 1.16, z: 0.05 }, 5, 4); // a flower of coral in the hair
  b.pivot('armR', 0.19, 0.92, 0);
  b.cyl(0.05, 0.045, 0.3, T.skin, { ch: 'armR', x: 0.21, y: 0.78 });
  b.sph(0.05, T.skin, { ch: 'armR', x: 0.21, y: 0.63 }, 6, 5);
  b.pivot('glow', 0.22, 0.6, 0.1);
  b.sph(0.08, 0xd8f6ff, { ch: 'glow', x: 0.22, y: 0.6, z: 0.1 }, 7, 5);
  b.pivot('armL', -0.19, 0.92, 0);
  b.cyl(0.05, 0.045, 0.3, T.skin, { ch: 'armL', x: -0.21, y: 0.78 });
  b.sph(0.05, T.skin, { ch: 'armL', x: -0.21, y: 0.63 }, 6, 5);
  return { ch: b.build(), rig: 'hover', scale: 1.0, height: 1.5 };
}

// De Kraken: a giant purple squid with big friendly eyes and a sailor's scarf in the player's colour.
export function kraken() {
  const b = new MB();
  krakenParts(b);
  return { ch: b.build(), rig: 'quad', scale: 1.15, height: 2.6 };
}
function krakenParts(b) {
  b.sph(0.62, T.ink, { y: 1.55, sx: 0.95, sy: 1.25, sz: 0.95, shade: 0.35 }, 12, 10); // mantle
  b.cone(0.38, 0.6, T.ink, { y: 2.45, z: -0.12, rx: -0.25 }, 8);
  for (const sd of [-1, 1]) b.box(0.3, 0.05, 0.22, T.inkL, { x: sd * 0.36, y: 2.42, z: -0.12, rz: sd * 0.5 }); // fins
  for (let i = 0; i < 9; i++) b.sph(0.05 + (i % 3) * 0.02, T.inkL, { x: sin(i * 2.4) * 0.5, y: 1.45 + (i % 4) * 0.22, z: cos(i * 2.4) * 0.5 }, 5, 4); // spots
  for (const sd of [-1, 1]) {
    b.sph(0.16, 0xffffff, { x: sd * 0.26, y: 1.2, z: 0.48 }, 8, 6);
    b.sph(0.08, 0x111122, { x: sd * 0.26, y: 1.2, z: 0.62 }, 6, 5);
    b.sph(0.03, 0xffffff, { x: sd * 0.23, y: 1.24, z: 0.68 }, 4, 4);
  }
  b.tor(0.5, 0.07, C.cloth, { y: 0.98, rx: PI / 2, team: true, shade: 0.1 }, PI * 2, 5, 14); // scarf
  b.box(0.12, 0.32, 0.05, C.cloth, { x: 0.32, y: 0.84, z: 0.36, rz: 0.3, team: true });
  b.sph(0.46, T.ink, { y: 0.78, sy: 0.6 }, 10, 7);
  // eight tentacles: four walk (as legs), four curl at rest
  const L = [['legFL', -0.3, 0.3], ['legFR', 0.3, 0.3], ['legBL', -0.3, -0.3], ['legBR', 0.3, -0.3]];
  for (const [ch, x, z] of L) {
    b.pivot(ch, x, 0.7, z);
    b.cyl(0.14, 0.08, 0.75, T.ink, { ch, x: x * 1.5, y: 0.38, z: z * 1.5, rz: -x * 0.9, rx: z * 0.9 }, 7);
    b.cone(0.08, 0.35, T.inkL, { ch, x: x * 2.35, y: 0.08, z: z * 2.35, rz: -x * 2.6, rx: z * 2.6 }, 6);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2;
    b.cyl(0.12, 0.07, 0.7, T.ink, { x: sin(a) * 0.5, y: 0.35, z: cos(a) * 0.5, rz: -sin(a) * 1.0, rx: cos(a) * 1.0 }, 7);
    b.tor(0.13, 0.05, T.inkL, { x: sin(a) * 0.85, y: 0.12, z: cos(a) * 0.85, ry: a + PI / 2 }, PI * 1.5, 4, 8);
  }
}

// Bubbel (campaign, missie 6): Marijn's kraken, bigger than any other, with angry brows and a glowing splinter of the
// Ember stuck in the tentacle curled up in front
export function bubbel() {
  const b = new MB();
  krakenParts(b);
  for (const sd of [-1, 1]) b.box(0.3, 0.07, 0.07, T.inkD, { x: sd * 0.27, y: 1.42, z: 0.56, rz: sd * 0.45 }); // angry brows
  b.cone(0.07, 0.42, 0xffd98a, { ch: 'glowShard', x: 0.1, y: 0.36, z: 0.93, rx: 0.55, rz: -0.35 }, 5);
  b.sph(0.06, 0xfff2c0, { ch: 'glowShard', x: 0.04, y: 0.2, z: 0.88 }, 5, 4);
  return { ch: b.build(), rig: 'quad', scale: 1.4, height: 3.4 };
}

// Getijdenvorst (hero): a big sea king with a white beard, a coral crown, a cloak in the player's colour and a golden trident.
export function tidelord() {
  const b = new MB();
  legs(b, { col: T.tealD, boot: T.driftD, hip: 0.52, sep: 0.14, r: 0.1 });
  b.cyl(0.29, 0.33, 0.62, T.teal, { y: 0.82 });
  for (let i = 0; i < 4; i++) b.cyl(0.3 + i * 0.01, 0.31 + i * 0.01, 0.04, T.tealD, { y: 0.62 + i * 0.13 }, 12);
  b.cyl(0.34, 0.34, 0.08, C.gold, { y: 0.55 });
  b.box(0.6, 0.95, 0.05, C.cloth, { y: 0.78, z: -0.32, rx: 0.12, team: true }); // cloak
  for (const sd of [-1, 1]) scallop(b, 'body', sd * 0.34, 1.08, 0, 0.32, T.shell, { ry: sd * PI / 2 }); // shell pauldrons
  b.sph(0.22, T.skin, { y: 1.36 }, 10, 8);
  eyes(b, 1.38, 0.19, 0.075);
  b.cone(0.2, 0.5, 0xf2f2f0, { y: 1.1, z: 0.14, rx: PI }, 8); // big white beard
  b.sph(0.12, 0xf2f2f0, { y: 1.29, z: 0.16, sx: 1.5, sy: 0.5 }, 7, 5); // moustache
  b.sph(0.21, 0xf2f2f0, { y: 1.46, z: -0.04, sy: 0.8 }, 9, 6);
  b.cyl(0.2, 0.22, 0.1, C.gold, { y: 1.55 }, 12); // crown band
  for (let i = 0; i < 5; i++) coral(b, sin((i - 2) * 0.55) * 0.18, 1.56, cos((i - 2) * 0.55) * 0.18, 0.32 + (i % 2) * 0.08);
  b.pivot('armR', 0.36, 1.12, 0);
  b.cyl(0.085, 0.075, 0.38, T.teal, { ch: 'armR', x: 0.38, y: 0.9 });
  b.sph(0.085, T.skin, { ch: 'armR', x: 0.38, y: 0.7 }, 6, 5);
  // golden trident
  const ang = 0.35, cy = cos(ang), sz = sin(ang);
  b.cyl(0.03, 0.03, 1.8, C.gold, { ch: 'armR', x: 0.38, y: 0.7 + cy * 0.45, z: 0.04 + sz * 0.45, rx: ang }, 6);
  const ty = 0.7 + cy * 1.35, tz = 0.04 + sz * 1.35;
  b.box(0.38, 0.05, 0.05, C.gold, { ch: 'armR', x: 0.38, y: ty, z: tz, rx: ang });
  for (const dx of [-0.17, 0, 0.17]) b.cone(0.045, dx ? 0.3 : 0.38, C.gold, { ch: 'armR', x: 0.38 + dx, y: ty + cy * 0.18, z: tz + sz * 0.18, rx: ang }, 4);
  b.pivot('armL', -0.36, 1.12, 0);
  b.cyl(0.085, 0.075, 0.38, T.teal, { ch: 'armL', x: -0.38, y: 0.9 });
  b.sph(0.085, T.skin, { ch: 'armL', x: -0.38, y: 0.7 }, 6, 5);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 2.3 };
}

// Stormheks (hero): a sea witch in a storm-blue robe with kelp hair, a conch on her belt and a staff with a crackling orb.
export function stormwitch() {
  const b = new MB();
  b.cone(0.4, 1.1, 0x2f4a6e, { y: 0.55, shade: 0.35 }, 10);
  b.cone(0.32, 0.8, C.cloth, { y: 0.52, z: 0.07, team: true, shade: 0.3 }, 10);
  b.cyl(0.15, 0.2, 0.34, 0x2f4a6e, { y: 1.12 });
  b.cyl(0.24, 0.24, 0.05, T.rope, { y: 1.0 });
  conch(b, -0.2, 0.84, 0.16, 0.26);
  b.sph(0.17, T.skin, { y: 1.42 }, 9, 7);
  eyes(b, 1.44, 0.15, 0.06);
  b.sph(0.2, T.kelpD, { y: 1.48, z: -0.05, sy: 1.0 }, 9, 7);
  for (let i = 0; i < 5; i++) b.cone(0.05, 0.5, i % 2 ? T.kelp : T.kelpD, { x: (i - 2) * 0.07, y: 1.18, z: -0.17, rx: PI + 0.2 }, 4); // kelp hair
  b.cone(0.2, 0.36, 0x2f4a6e, { y: 1.72, z: -0.08, rx: -0.4 }, 8); // hood tip
  b.pivot('armR', 0.2, 1.2, 0);
  b.cyl(0.06, 0.05, 0.34, 0x2f4a6e, { ch: 'armR', x: 0.24, y: 1.04 });
  b.sph(0.06, T.skin, { ch: 'armR', x: 0.25, y: 0.86 }, 6, 5);
  b.cyl(0.03, 0.035, 1.6, T.driftD, { ch: 'armR', x: 0.27, y: 1.02, z: 0.06 }, 5);
  b.tor(0.1, 0.025, T.driftD, { ch: 'armR', x: 0.27, y: 1.86, z: 0.06 }, PI * 1.6, 4, 8);
  b.pivot('flame', 0.27, 1.86, 0.06);
  b.ico(0.09, 0xbfe6ff, { ch: 'flame', x: 0.27, y: 1.86, z: 0.06 }, 0);
  b.pivot('armL', -0.2, 1.2, 0);
  b.cyl(0.06, 0.05, 0.34, 0x2f4a6e, { ch: 'armL', x: -0.24, y: 1.04 });
  b.sph(0.06, T.skin, { ch: 'armL', x: -0.25, y: 0.86 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 2.2 };
}

// Zeemeerminkoningin (hero): a mermaid queen on a big wave, with a pearl crown, golden hair and a sceptre with a pearl.
export function merqueen() {
  const b = new MB();
  mermaidTail(b, 1.3, 0x4ab8a0, 0x2f8a78);
  b.cyl(0.18, 0.23, 0.4, T.skin, { y: 0.98 });
  b.cyl(0.24, 0.26, 0.12, C.cloth, { y: 0.83, team: true }, 10);
  for (const x of [-0.1, 0.1]) b.sph(0.09, T.shell, { x, y: 1.08, z: 0.15, sz: 0.6 }, 6, 5);
  b.tor(0.18, 0.025, T.pearl, { y: 1.22, rx: PI / 2 }, PI * 2, 4, 12); // pearl necklace
  b.sph(0.18, T.skin, { y: 1.38 }, 9, 7);
  eyes(b, 1.4, 0.16, 0.06);
  b.sph(0.2, 0xf0c860, { y: 1.42, z: -0.05, sy: 1.05 }, 9, 7);
  b.cone(0.2, 0.75, 0xf0c860, { y: 1.08, z: -0.14, rx: PI, shade: 0.3 }, 8);
  b.cyl(0.15, 0.17, 0.08, C.gold, { y: 1.56 }, 10);
  for (let i = 0; i < 5; i++) b.sph(0.04, T.pearl, { x: sin((i - 2) * 0.6) * 0.16, y: 1.63, z: cos((i - 2) * 0.6) * 0.16 }, 5, 4);
  b.pivot('armR', 0.23, 1.22, 0);
  b.cyl(0.055, 0.05, 0.32, T.skin, { ch: 'armR', x: 0.25, y: 1.06 });
  b.sph(0.055, T.skin, { ch: 'armR', x: 0.25, y: 0.9 }, 6, 5);
  b.cyl(0.025, 0.025, 1.2, C.gold, { ch: 'armR', x: 0.27, y: 1.1, z: 0.06 }, 5);
  b.pivot('glow', 0.27, 1.75, 0.06);
  b.sph(0.1, 0xe8f8ff, { ch: 'glow', x: 0.27, y: 1.75, z: 0.06 }, 8, 6);
  b.pivot('armL', -0.23, 1.22, 0);
  b.cyl(0.055, 0.05, 0.32, T.skin, { ch: 'armL', x: -0.25, y: 1.06 });
  b.sph(0.055, T.skin, { ch: 'armL', x: -0.25, y: 0.9 }, 6, 5);
  return { ch: b.build(), rig: 'hover', scale: 1.0, height: 2.2 };
}

// a tentacle from the deep (Roep van de Diepte): it rises out of a ring of broken ground and whips forward to strike
export function tentacle() {
  const b = new MB();
  for (let i = 0; i < 7; i++) { // broken ground round the base
    const a = (i / 7) * PI * 2;
    b.box(0.26, 0.1, 0.18, i % 2 ? T.stoneD : T.sandD, { x: sin(a) * 0.5, y: 0.05, z: cos(a) * 0.5, ry: a, rx: 0.3 });
  }
  b.tor(0.5, 0.06, C.cloth, { y: 0.12, rx: PI / 2, team: true, shade: 0.1 }, PI * 2, 4, 14);
  b.cyl(0.3, 0.38, 0.9, T.ink, { y: 0.45 }, 9);
  for (let i = 0; i < 3; i++) b.sph(0.06, T.inkL, { x: 0, y: 0.25 + i * 0.25, z: 0.3 - i * 0.015, sz: 0.5 }, 6, 4); // suckers
  b.pivot('armR', 0, 0.85, 0);
  const seg = [[0.26, 0.21, 0.7, 1.2, 0.08], [0.21, 0.15, 0.6, 1.8, 0.25], [0.15, 0.08, 0.55, 2.3, 0.5]];
  for (const [rt, rb, h, y, z] of seg) {
    b.cyl(rt, rb, h, T.ink, { ch: 'armR', y, z, rx: z * 0.9 }, 8);
    b.sph(0.05, T.inkL, { ch: 'armR', y: y - 0.1, z: z + rb + 0.02, sz: 0.5 }, 5, 4);
  }
  b.cone(0.08, 0.4, T.inkL, { ch: 'armR', y: 2.6, z: 0.78, rx: 1.0 }, 6); // the curled tip
  b.tor(0.14, 0.05, T.inkL, { ch: 'armR', y: 2.72, z: 0.92, ry: PI / 2 }, PI * 1.4, 4, 8);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 2.4 };
}

// a thrown harpoon and a glowing water bubble
export function harpoonBolt() {
  const b = new MB();
  b.cyl(0.02, 0.02, 1.0, T.drift, { rx: PI / 2 }, 4);
  b.cone(0.045, 0.2, C.metal, { z: 0.58, rx: PI / 2 }, 4);
  for (const sd of [-1, 1]) b.cone(0.02, 0.1, C.metalD, { x: sd * 0.04, z: 0.45, rx: -PI / 2, rz: sd * 0.6 }, 3);
  b.box(0.02, 0.02, 0.4, T.rope, { z: -0.65 });
  return { ch: b.build(), rig: 'static', scale: 1.1, height: 0.1 };
}
export function bubbleBolt() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.sph(0.12, 0x9fe0ff, { ch: 'flame', shade: 0 }, 8, 6);
  b.sph(0.04, 0xffffff, { ch: 'flame', x: 0.05, y: 0.05, z: 0.08 }, 5, 4);
  b.sph(0.05, 0xbfeeff, { x: -0.1, y: -0.04, z: -0.14 }, 5, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.2 };
}

// ---------- Getijdenkust buildings: shells, coral, sandstone, driftwood and nets ----------
// a ring of sandstone and pebbles as a footing
function sandFooting(b, r, n = 12) {
  b.cyl(r, r * 1.04, 0.2, T.sandD, { y: 0.05 }, 16);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + 0.25;
    b.dod(0.12 + (i % 3) * 0.04, i % 2 ? T.stone : T.stoneD, { x: sin(a) * r * 0.95, y: 0.14, z: cos(a) * r * 0.95, sy: 0.6 });
  }
}
// a big fan of a scallop shell as a roof over (x, y, z), facing +z: ribs from the back bending over to the front
function shellRoof(b, r, { x = 0, y = 0, z = 0, n = 9, col = T.shell, colD = T.shellD } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) - 0.5) * 2.6;
    b.sph(r, i % 2 ? col : colD, { x: x + sin(a) * r * 0.35, y, z, sx: 0.28, sy: 0.75, sz: 1.0, ry: a, shade: 0.35 }, 8, 6);
  }
  b.sph(r * 0.9, col, { x, y: y - r * 0.05, z, sy: 0.6, shade: 0.35 }, 12, 7);
}

// Schelpenhal: a hall of sandstone under a giant scallop shell, with a conch tower and pennants.
export function shellHall() {
  const b = new MB();
  sandFooting(b, 1.95);
  b.cyl(1.45, 1.6, 1.4, T.sand, { y: 0.85 }, 14);
  b.cyl(1.5, 1.5, 0.12, C.cloth, { y: 1.45, team: true }, 14);
  shellRoof(b, 1.7, { y: 1.95 });
  conch(b, 1.15, 1.2, -0.9, 2.6);
  b.pivot('glow', 0, 3.1, 0);
  b.sph(0.28, T.pearl, { ch: 'glow', y: 3.1 }, 10, 8);
  // door with an arch of small shells
  b.box(0.78, 1.0, 0.2, 0x2a3440, { y: 0.7, z: 1.45 });
  for (let i = 0; i < 7; i++) {
    const a = ((i / 6) - 0.5) * PI;
    b.sph(0.08, i % 2 ? T.coral : T.shell, { x: sin(a) * 0.48, y: 1.2 + cos(a) * 0.3, z: 1.55 }, 6, 4);
  }
  for (const [x, z] of [[-1.7, 1.1], [1.75, 0.9]]) coral(b, x, 0.1, z, 0.9 + (x > 0 ? 0.2 : 0));
  hangingNet(b, -1.6, -0.5, -1.0, -1.5, 1.2);
  pennant(b, -0.6, -1.6, 3.6);
  pennant(b, 1.75, 1.55, 2.6, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.2 };
}

// Parelpaleis: the hall with towers of coral, a second tier of shell and a great pearl on top.
export function pearlPalace() {
  const b = new MB();
  sandFooting(b, 2.0, 14);
  b.cyl(1.55, 1.7, 1.5, T.sand, { y: 0.9 }, 16);
  b.cyl(1.6, 1.6, 0.14, C.cloth, { y: 1.55, team: true }, 16);
  shellRoof(b, 1.75, { y: 2.05 });
  b.cyl(0.75, 0.9, 1.1, T.pink, { y: 3.1 }, 12);
  shellRoof(b, 0.95, { y: 3.85, n: 7, col: T.pearl, colD: T.shell });
  b.pivot('glow', 0, 4.95, 0);
  b.sph(0.42, T.pearl, { ch: 'glow', y: 4.95 }, 12, 10);
  b.tor(0.46, 0.06, C.gold, { y: 4.7, rx: PI / 2 }, PI * 2, 4, 16);
  for (const [x, z, h] of [[-1.55, -1.3, 2.6], [1.55, -1.3, 2.9], [-1.65, 1.2, 1.9], [1.65, 1.25, 2.1]]) {
    b.cyl(0.32, 0.4, h, T.coral, { x, y: h / 2, z }, 7);
    coral(b, x, h - 0.2, z, 1.1, T.coral);
    b.cyl(0.35, 0.35, 0.1, C.cloth, { x, y: h * 0.62, z, team: true }, 7);
  }
  b.box(0.85, 1.1, 0.2, 0x2a3440, { y: 0.75, z: 1.55 });
  for (let i = 0; i < 9; i++) {
    const a = ((i / 8) - 0.5) * PI;
    b.sph(0.09, i % 2 ? T.pearl : T.coral, { x: sin(a) * 0.55, y: 1.3 + cos(a) * 0.35, z: 1.66 }, 6, 4);
  }
  pennant(b, 0, -1.75, 4.4);
  return { ch: b.build(), rig: 'building', scale: 1, height: 7.0 };
}

// Netmakershut: a driftwood hut with a thatch of reeds, nets drying on poles, and the fish pond at its side.
export function netHut() {
  const b = new MB();
  b.box(1.95, 0.14, 1.95, T.sandD, { y: 0.0 });
  pond(b, 0.45, 0.45, 0.48);
  b.box(1.0, 0.75, 0.9, T.drift, { x: -0.35, y: 0.45, z: -0.35 });
  for (const x of [-0.8, -0.35, 0.1]) b.box(0.06, 0.78, 0.94, T.driftD, { x, y: 0.45, z: -0.35 });
  b.roof(1.25, 1.15, 0.65, 0xc9b06a, { x: -0.35, y: 0.82, z: -0.35, shade: 0.3 });
  b.box(1.27, 0.08, 0.1, C.cloth, { x: -0.35, y: 1.48, z: -0.35, team: true });
  b.box(0.3, 0.48, 0.06, 0x2a3440, { x: -0.35, y: 0.32, z: 0.12 });
  b.sph(0.08, T.coral, { x: 0.1, y: 0.7, z: 0.12 }, 6, 4); // a buoy by the door
  hangingNet(b, 0.6, -0.85, 0.85, 0.0, 1.0);
  // a little jetty into the pond and a fish on the rack
  b.box(0.22, 0.05, 0.5, T.drift, { x: 0.05, y: 0.16, z: 0.55 });
  b.box(0.08, 0.14, 0.24, 0x8fb8c8, { x: 0.72, y: 0.8, z: -0.42 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.4 };
}

// Getijdenpoel: a pool among rocks, with a shell gateway, crabs on the rocks and a pennant.
export function tidePool() {
  const b = new MB();
  sandFooting(b, 1.45, 10);
  pond(b, 0, 0.15, 1.0, { rim: T.stone });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.3;
    if (a > 2.6 && a < 3.7) continue; // the gateway at the back
    b.dod(0.24 + (i % 3) * 0.07, i % 2 ? T.stone : T.stoneD, { x: sin(a) * 1.2, y: 0.3, z: 0.15 + cos(a) * 1.2, sy: 0.9 });
  }
  // a gateway of two shells at the back
  for (const sd of [-1, 1]) b.cyl(0.14, 0.18, 1.8, T.sand, { x: sd * 0.6, y: 0.9, z: -1.05 }, 7);
  b.box(1.5, 0.16, 0.3, T.sandD, { y: 1.82, z: -1.05 });
  scallop(b, 'body', 0, 1.95, -1.0, 0.8, T.shell);
  b.box(0.5, 0.7, 0.04, C.cloth, { y: 1.4, z: -0.92, team: true });
  // crabs on the rocks
  for (const [x, z] of [[1.0, 0.8], [-1.1, 0.6]]) {
    b.sph(0.14, T.crab, { x, y: 0.62, z, sy: 0.5 }, 7, 5);
    for (const sd of [-1, 1]) b.sph(0.06, T.crab, { x: x + sd * 0.14, y: 0.64, z: z + 0.12 }, 5, 4);
  }
  coral(b, 1.15, 0.1, -0.7, 0.8);
  pennant(b, -1.25, -0.6, 2.4, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.0 };
}

// Koraalgrot: a mound of rock overgrown with pink coral, a dark arch and glowing pearls.
export function coralCave() {
  const b = new MB();
  sandFooting(b, 1.45, 10);
  b.sph(1.35, T.stoneD, { y: 0.4, sx: 1.0, sy: 0.95, sz: 0.95, shade: 0.35 }, 12, 8);
  b.sph(0.9, T.stone, { x: -0.4, y: 1.2, z: -0.3, sy: 0.9 }, 10, 7);
  b.cyl(0.55, 0.55, 0.3, 0x1c2430, { y: 0.55, z: 1.1, rx: PI / 2 }, 12); // the dark mouth
  b.box(1.1, 0.6, 0.3, 0x1c2430, { y: 0.3, z: 1.12 });
  for (const [x, y, z, h, col] of [[0.7, 1.0, 0.6, 1.0, T.pink], [-0.9, 1.1, 0.5, 1.2, T.coral], [0.2, 1.7, -0.2, 1.4, T.pink], [-0.6, 1.9, -0.6, 1.1, T.coral], [0.9, 0.6, -0.8, 0.9, T.coral]]) coral(b, x, y, z, h, col);
  b.pivot('glow', 0, 0.8, 1.2);
  for (const [x, y] of [[-0.35, 0.95], [0.35, 0.95], [0, 1.25]]) b.sph(0.1, 0xd8f6ff, { ch: 'glow', x, y, z: 1.2 }, 7, 5);
  b.tor(0.6, 0.08, C.cloth, { y: 0.55, z: 1.12, team: true }, PI, 4, 12);
  pennant(b, 1.2, 1.0, 2.6, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.0 };
}

// Zeeschrijn: a round platform with shell pillars around a fountain of sea water and a floating pearl.
export function seaShrine() {
  const b = new MB();
  sandFooting(b, 1.45, 10);
  b.cyl(1.25, 1.3, 0.22, T.pearl, { y: 0.2 }, 16);
  pond(b, 0, 0, 0.6, { rim: T.shellD, y: 0.22 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    b.cyl(0.11, 0.14, 1.6, T.sand, { x: sin(a) * 1.0, y: 1.0, z: cos(a) * 1.0 }, 7);
    b.sph(0.16, i % 2 ? T.shell : T.pink, { x: sin(a) * 1.0, y: 1.85, z: cos(a) * 1.0, sy: 0.7 }, 7, 5);
    b.box(0.12, 0.3, 0.04, C.cloth, { x: sin(a) * 1.0, y: 1.4, z: cos(a) * 1.0, ry: a, team: true });
  }
  b.cyl(0.08, 0.14, 0.8, T.shellD, { y: 0.7 }, 7);
  b.cone(0.3, 0.3, T.waterL, { y: 1.2, rx: PI, shade: 0 }, 10); // the fountain's bowl of water
  b.pivot('glowSpin', 0, 1.75, 0);
  b.sph(0.18, T.pearl, { ch: 'glowSpin', y: 1.75 }, 9, 7);
  for (let i = 0; i < 3; i++) b.sph(0.05, 0xd8f6ff, { ch: 'glowSpin', x: sin(i * 2.1) * 0.35, y: 1.75, z: cos(i * 2.1) * 0.35 }, 5, 4);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.6 };
}

// Scheepswerf: a slipway with a half-built boat, a sawhorse, planks and a mast with a sail in the player's colour.
export function shipyard() {
  const b = new MB();
  b.box(2.9, 0.16, 2.9, T.sandD, { y: 0.0 });
  b.box(1.0, 0.1, 2.6, T.drift, { y: 0.12, rx: 0.06 });
  // the hull: a keel and ribs
  b.box(0.12, 0.16, 2.1, T.driftD, { y: 0.4, z: 0.0 });
  for (let i = 0; i < 6; i++) {
    const z = -0.85 + i * 0.34, w = 0.7 - Math.abs(i - 2.5) * 0.12;
    b.tor(w, 0.05, T.drift, { y: 0.45 + w * 0.1, z, sy: 1.15 }, PI, 4, 8);
  }
  for (const sd of [-1, 1]) b.box(0.06, 0.2, 1.6, 0xa89070, { x: sd * 0.6, y: 0.62, z: -0.15, ry: sd * 0.08 }); // the first planks
  // mast with a sail
  b.cyl(0.05, 0.06, 2.6, T.driftD, { x: -1.05, y: 1.3, z: -0.9 }, 6);
  b.box(0.04, 1.2, 0.9, C.cloth, { ch: 'flag', x: -1.05, y: 1.7, z: -0.45, team: true, shade: 0.1 });
  b.pivot('flag', -1.05, 1.7, -0.9);
  b.box(0.06, 0.06, 1.0, T.driftD, { x: -1.05, y: 2.35, z: -0.45 });
  // a pile of planks and a sawhorse
  for (let i = 0; i < 4; i++) b.box(0.6, 0.06, 0.16, i % 2 ? T.drift : 0xa89070, { x: 1.05, y: 0.14 + i * 0.07, z: 0.8 + (i % 2) * 0.05 });
  b.box(0.12, 0.45, 0.9, T.driftD, { x: 1.1, y: 0.35, z: -0.6 });
  b.box(0.7, 0.08, 0.14, T.drift, { x: 1.1, y: 0.62, z: -0.6 });
  hangingNet(b, 1.3, 1.35, -0.2, 1.35, 1.0);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2 };
}

// Vuurtoren: a striped lighthouse with a lamp room and a turning beam.
export function lighthouse() {
  const b = new MB();
  sandFooting(b, 0.95, 8);
  const n = 5, h = 4.4;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, r0 = 0.7 - t0 * 0.25, r1 = 0.7 - (i + 1) / n * 0.25;
    b.cyl(r1, r0, h / n, i % 2 ? C.cloth : T.pearl, { y: 0.2 + h * (i + 0.5) / n, team: i % 2 === 1 }, 10);
  }
  for (const y of [1.4, 2.6]) b.box(0.12, 0.3, 0.06, 0x2a3440, { y, z: 0.64 - y * 0.05 });
  b.box(0.3, 0.5, 0.06, 0x2a3440, { y: 0.45, z: 0.7 });
  b.cyl(0.62, 0.55, 0.14, T.driftD, { y: 4.7 }, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    b.box(0.04, 0.3, 0.04, T.driftD, { x: sin(a) * 0.58, y: 4.9, z: cos(a) * 0.58 });
  }
  b.cyl(0.36, 0.36, 0.7, 0xcfe8f0, { y: 5.15, shade: 0 }, 10);
  b.pivot('flame', 0, 5.15, 0);
  b.sph(0.22, T.lamp, { ch: 'flame', y: 5.15 }, 8, 6);
  b.cone(0.48, 0.55, T.coral, { y: 5.78 }, 10);
  b.sph(0.08, C.gold, { y: 6.12 }, 6, 5);
  // the beam turns slowly
  b.pivot('beam', 0, 5.15, 0);
  b.box(0.08, 0.16, 2.2, 0xfff2b0, { ch: 'beam', y: 5.15, z: 1.35, shade: 0 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 6.4 };
}

// Sterrenschelp: a giant clam, open, with a glowing star pearl inside: it filters stardust out of the ley line.
export function starShell() {
  const b = new MB();
  b.cyl(0.9, 0.95, 0.16, T.stoneD, { y: 0.05 }, 10);
  b.ico(0.32, 0x9fe8ff, { ch: 'glowRune', y: 0.3, sy: 1.2 }, 0);
  b.sph(0.8, T.shell, { y: 0.45, sy: 0.4, shade: 0.35 }, 12, 7);
  for (let i = 0; i < 9; i++) {
    const a = ((i / 8) - 0.5) * 2.4;
    b.box(0.12, 0.05, 0.85, i % 2 ? T.shellD : T.shell, { x: sin(a) * 0.4, y: 0.62, z: cos(a) * 0.4 - 0.4, ry: a });
  }
  // the upper half, open towards the back
  b.sph(0.8, T.shell, { y: 1.0, z: -0.45, sy: 0.4, rx: -1.0, shade: 0.35 }, 12, 7);
  b.tor(0.7, 0.05, C.cloth, { y: 0.62, rx: PI / 2, team: true }, PI * 2, 4, 16);
  b.pivot('glowSpin', 0, 0.95, 0.1);
  b.ico(0.24, 0xfff4c8, { ch: 'glowSpin', y: 0.95, z: 0.1 }, 1);
  for (let i = 0; i < 3; i++) b.ico(0.06, 0xd8f4ff, { ch: 'glowSpin', x: sin(i * 2.1) * 0.45, y: 1.2 + (i % 2) * 0.15, z: 0.1 + cos(i * 2.1) * 0.45 }, 0);
  return { ch: b.build(), rig: 'static', scale: 1, height: 3.0 };
}

// ---------- Het Smidsvolk van de Askam: copper, soot and basalt, with glowing lava ----------
// Models may name points that breathe: `steam` (white puffs from kettles and boilers), `smoke` (sooty chimneys) and
// `sparks` (forges); js/gfx/view.js lets them puff, more while a building is at work.
const S = { copper: 0xc8743a, copperD: 0x8f4f26, brass: 0xd9aa48, iron: 0x6a6e76, ironD: 0x45484f, soot: 0x2f2b29, basalt: 0x4d4843, basaltD: 0x37332f,
  lava: 0xff7a1a, lavaL: 0xffc44a, skin: 0xebb48c, skinD: 0xc98c66, beard: 0xb8542a, beardD: 0x8a3a1c, beardG: 0xb3aca2, leather: 0x7a4a2a, leatherD: 0x553321,
  coal: 0x26221f, brick: 0x9a4a32, brickD: 0x6e3424, wood: 0x7a5230, glass: 0x3a4650, hair: 0x6a2e1a, rail: 0xb09a72 }; // (rail: hemp, a fuse, planks)

// a smith of the Askam: short, broad and bearded, `s` times the size of a miner; returns where the hands hang
function dwarf(b, { coat = S.leather, coatD = S.leatherD, beard = S.beard, s = 1, apron = true, noBeard = false } = {}) {
  legs(b, { col: coatD, boot: S.soot, hip: 0.36 * s, sep: 0.13 * s, r: 0.1 * s });
  b.cyl(0.27 * s, 0.31 * s, 0.46 * s, coat, { y: 0.6 * s });
  if (apron) b.box(0.3 * s, 0.36 * s, 0.04, C.cloth, { y: 0.56 * s, z: 0.29 * s, team: true }); // an apron in the player's colour
  b.cyl(0.32 * s, 0.32 * s, 0.07 * s, S.leatherD, { y: 0.4 * s });
  b.box(0.09 * s, 0.08 * s, 0.03, S.brass, { y: 0.4 * s, z: 0.32 * s });
  b.sph(0.12 * s, coatD, { x: -0.29 * s, y: 0.8 * s, sy: 0.8 }, 7, 5);
  b.sph(0.12 * s, coatD, { x: 0.29 * s, y: 0.8 * s, sy: 0.8 }, 7, 5);
  b.sph(0.21 * s, S.skin, { y: 1.0 * s }, 10, 8);
  b.sph(0.07 * s, S.skinD, { y: 0.98 * s, z: 0.21 * s }, 6, 5); // a big round nose
  eyes(b, 1.05 * s, 0.195 * s, 0.075 * s);
  if (!noBeard) {
    b.sph(0.17 * s, beard, { y: 0.88 * s, z: 0.12 * s, sy: 0.85 }, 8, 6);
    b.cone(0.19 * s, 0.42 * s, beard, { y: 0.66 * s, z: 0.18 * s, rx: PI + 0.15, shade: 0.3 }, 8); // the beard down to the belt
    b.sph(0.09 * s, beard, { y: 0.94 * s, z: 0.21 * s, sx: 1.7, sy: 0.45 }, 6, 4); // moustache
  }
  return { hx: 0.33 * s, hy: 0.47 * s };
}
function dwarfArm(b, ch, sd, coat, s = 1) {
  b.pivot(ch, sd * 0.3 * s, 0.8 * s, 0);
  b.cyl(0.08 * s, 0.075 * s, 0.3 * s, coat, { ch, x: sd * 0.33 * s, y: 0.64 * s });
  b.sph(0.085 * s, S.skin, { ch, x: sd * 0.33 * s, y: 0.47 * s }, 6, 5);
}
// a hammer held along `ang` from the hand (as sword()): a handle and a heavy head across its top, with bright striking faces
function hammerArm(b, ch, hx, hy, hz, ang, len = 0.75, head = 0.3, col = C.metalD) {
  const cy = cos(ang), sz = sin(ang);
  b.cyl(0.03, 0.03, len, S.wood, { ch, x: hx, y: hy + cy * (len / 2 - 0.12), z: hz + sz * (len / 2 - 0.12), rx: ang }, 5);
  const ty = hy + cy * (len - 0.16), tz = hz + sz * (len - 0.16);
  b.box(head * 0.5, head * 0.5, head, col, { ch, x: hx, y: ty, z: tz, rx: ang }); // the head lies across the handle
  for (const sd of [-1, 1]) b.box(head * 0.56, head * 0.56, head * 0.1, C.metal, { ch, x: hx, y: ty - sd * sz * head * 0.48, z: tz + sd * cy * head * 0.48, rx: ang });
  b.box(head * 0.56, head * 0.56, head * 0.14, S.brass, { ch, x: hx, y: ty, z: tz, rx: ang });
}
// a pickaxe along `ang` from the hand
function pickArm(b, ch, hx, hy, hz, ang, len = 0.75) {
  const cy = cos(ang), sz = sin(ang);
  b.cyl(0.026, 0.026, len, S.wood, { ch, x: hx, y: hy + cy * (len / 2 - 0.12), z: hz + sz * (len / 2 - 0.12), rx: ang }, 5);
  const ty = hy + cy * (len - 0.14), tz = hz + sz * (len - 0.14);
  b.cone(0.045, 0.3, C.metalD, { ch, x: hx, y: ty + sz * 0.14, z: tz - cy * 0.14, rx: ang - PI / 2 + 0.25 }, 4);
  b.cone(0.045, 0.24, C.metalD, { ch, x: hx, y: ty - sz * 0.12, z: tz + cy * 0.12, rx: ang + PI / 2 - 0.25 }, 4);
}
// goggles pushed up on the forehead
function goggles(b, y, z, s = 1) {
  b.box(0.42 * s, 0.05 * s, 0.05, S.leatherD, { y, z: z - 0.03 });
  for (const sd of [-1, 1]) {
    b.cyl(0.065 * s, 0.065 * s, 0.06, S.brass, { x: sd * 0.08 * s, y, z, rx: PI / 2 }, 8);
    b.cyl(0.048 * s, 0.048 * s, 0.065, S.glass, { x: sd * 0.08 * s, y, z: z + 0.005, rx: PI / 2, shade: 0 }, 8);
  }
}
// a banner of the player's colour on an iron pole (the cloth waves)
function smithBanner(b, x, z, h, s = 1) {
  b.cyl(0.035 * s, 0.04 * s, h, S.ironD, { x, y: h / 2, z }, 5);
  b.box(0.035, 0.55 * s, 0.4 * s, C.cloth, { ch: 'flag', x, y: h - 0.35 * s, z: z + 0.2 * s, team: true, shade: 0 });
  b.box(0.04, 0.06, 0.44 * s, S.brass, { x, y: h - 0.06, z: z + 0.2 * s });
  b.cone(0.06 * s, 0.14 * s, S.brass, { x, y: h + 0.06 * s, z }, 6);
  b.pivot('flag', x, h - 0.35 * s, z);
}
// a brick chimney with a sooty rim; returns its top
function chimney(b, x, z, h, r = 0.28, y0 = 0) {
  b.cyl(r * 0.85, r, h, S.brick, { x, y: y0 + h / 2, z }, 8);
  for (let i = 1; i < 3; i++) b.cyl(r * 0.95 - i * 0.02, r * 0.97 - i * 0.02, 0.06, S.brickD, { x, y: y0 + h * i / 3, z }, 8);
  b.cyl(r * 1.05, r * 1.05, 0.14, S.soot, { x, y: y0 + h, z }, 8);
  return [x, y0 + h + 0.12, z];
}
// a cog wheel in the XY plane (facing +z), on channel `ch`
function cog(b, ch, x, y, z, r, col = S.brass) {
  b.cyl(r, r, 0.08, col, { ch, x, y, z, rx: PI / 2 }, 12);
  b.cyl(r * 0.3, r * 0.3, 0.1, S.ironD, { ch, x, y, z, rx: PI / 2 }, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(r * 0.28, r * 0.28, 0.08, col, { ch, x: x + sin(a) * r, y: y + cos(a) * r, z, rz: -a });
  }
}
// basalt slabs as a footing, `w` cells wide
function basaltFooting(b, w) {
  b.box(w * 0.97, 0.22, w * 0.97, S.basaltD, { y: 0.02 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.dod(0.2, S.basalt, { x: sx * w * 0.44, y: 0.18, z: sz * w * 0.44, sy: 0.6 });
}

// Mijnwerker: a miner with a brass helmet and its lamp, a pickaxe and a sack of ore.
export function miner() {
  const b = new MB();
  dwarf(b, { coat: 0x8a6a48, coatD: S.leatherD, beard: 0x9a5a2a });
  b.sph(0.22, S.brass, { y: 1.12, sy: 0.62 }, 10, 6); // helmet
  b.cyl(0.27, 0.27, 0.03, S.brass, { y: 1.07 }, 12);
  b.cyl(0.05, 0.06, 0.08, S.copperD, { y: 1.2, z: 0.19, rx: PI / 2 }, 7);
  b.pivot('glow', 0, 1.2, 0.24);
  b.sph(0.045, 0xfff0b0, { ch: 'glow', y: 1.2, z: 0.24 }, 6, 5); // the lamp
  dwarfArm(b, 'armR', 1, 0x8a6a48);
  pickArm(b, 'armR', 0.33, 0.47, 0.04, 0.95, 0.7);
  dwarfArm(b, 'armL', -1, 0x8a6a48);
  // carried: ore in a sack, logs on the back
  b.sph(0.18, 0x8a7350, { ch: 'carryGold', y: 0.75, z: -0.32, sy: 1.1 }, 7, 6);
  b.ico(0.08, C.gold, { ch: 'carryGold', x: 0.04, y: 0.93, z: -0.3 });
  b.ico(0.06, C.gold, { ch: 'carryGold', x: -0.06, y: 0.91, z: -0.26 });
  for (let i = 0; i < 3; i++) b.cyl(0.065, 0.065, 0.62, i === 1 ? 0x9a6a3a : C.wood, { ch: 'carryWood', x: 0, y: 0.85 + (i % 2) * 0.1, z: -0.32 + (i - 1) * 0.11, rz: PI / 2 }, 6);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.3 };
}

// Hamerknecht: a smith in plates and rivets, an iron helmet with a nose guard, a round shield and a heavy hammer.
export function hammerhand() {
  const b = new MB();
  dwarf(b, { coat: S.iron, coatD: S.ironD, beard: S.beard });
  for (let i = 0; i < 8; i++) { // rivets round the breastplate
    const a = (i / 8) * PI * 2;
    b.sph(0.03, S.brass, { x: sin(a) * 0.29, y: 0.74, z: cos(a) * 0.29 }, 4, 3);
  }
  b.sph(0.225, S.iron, { y: 1.12, sy: 0.7 }, 10, 6);
  b.cyl(0.24, 0.24, 0.05, S.ironD, { y: 1.08 }, 12);
  b.box(0.05, 0.16, 0.05, S.ironD, { y: 1.03, z: 0.23 }); // nose guard
  b.cone(0.05, 0.16, S.brass, { y: 1.3 }, 6);
  dwarfArm(b, 'armR', 1, S.iron);
  hammerArm(b, 'armR', 0.33, 0.47, 0.04, 0.7, 0.8, 0.26);
  dwarfArm(b, 'armL', -1, S.iron);
  roundShield(b, 'armL', -0.44, 0.52, 0.1, 0.27);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.45 };
}

// Lontwerper: a bomber with goggles, a bandolier of bombs and a bomb with a fizzing fuse in his hand.
export function fusethrower() {
  const b = new MB();
  dwarf(b, { coat: S.leather, coatD: S.leatherD, beard: 0x5a3a24 });
  b.box(0.1, 0.62, 0.05, S.leatherD, { y: 0.66, z: 0.3, rz: 0.7 }); // bandolier
  for (let i = 0; i < 4; i++) b.sph(0.055, S.coal, { x: -0.18 + i * 0.12, y: 0.5 + i * 0.1, z: 0.33 }, 6, 5);
  b.sph(0.2, S.leatherD, { y: 1.13, sy: 0.6 }, 9, 6); // leather cap
  goggles(b, 1.14, 0.19);
  dwarfArm(b, 'armR', 1, S.leather);
  b.sph(0.11, S.coal, { ch: 'armR', x: 0.33, y: 0.38, z: 0.06 }, 8, 6); // the bomb
  b.cyl(0.012, 0.012, 0.12, S.rail, { ch: 'armR', x: 0.33, y: 0.52, z: 0.06 }, 4);
  b.sph(0.035, S.lavaL, { ch: 'armR', x: 0.33, y: 0.59, z: 0.06 }, 5, 4);
  dwarfArm(b, 'armL', -1, S.leather);
  b.cyl(0.14, 0.12, 0.22, S.leatherD, { x: -0.3, y: 0.32, z: -0.05 }, 7); // a bag of bombs on the hip
  b.sph(0.07, S.coal, { x: -0.3, y: 0.46, z: -0.05 }, 6, 5);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.35 };
}

// Mijnkar-bestormer: a mine cart on iron wheels with a battering ram in front, a little steam engine at the back and a
// smith at the levers. The wheels turn as it rides (channels wheelF and wheelB), and it lunges when it rams (the 'quad' rig).
export function minecart() {
  const b = new MB();
  const wr = 0.27;
  // the cart: iron sides with copper bands and a stripe in the player's colour
  b.box(1.0, 0.1, 1.45, S.ironD, { y: 0.5, z: -0.05 }); // floor
  for (const sd of [-1, 1]) {
    b.box(0.08, 0.55, 1.45, S.ironD, { x: sd * 0.48, y: 0.75, z: -0.05 });
    b.box(1.0, 0.55, 0.08, S.ironD, { y: 0.75, z: -0.05 + sd * 0.69 });
    b.box(0.12, 0.08, 1.5, S.copper, { x: sd * 0.5, y: 1.02, z: -0.05 }); // copper rims
    b.box(1.06, 0.08, 0.12, S.copper, { y: 1.02, z: -0.05 + sd * 0.71 });
  }
  b.box(1.06, 0.08, 1.5, S.copper, { y: 0.5, z: -0.05 });
  for (let i = 0; i < 4; i++) b.dod(0.12, i % 2 ? S.coal : 0x8a7350, { x: -0.3 + i * 0.2, y: 0.62, z: 0.45 - (i % 2) * 0.12 }); // ore in the front of the cart
  for (const sd of [-1, 1]) b.box(0.03, 0.16, 1.2, C.cloth, { x: sd * 0.52, y: 0.75, z: -0.05, team: true });
  for (const [x, z] of [[-0.52, 0.55], [0.52, 0.55], [-0.52, -0.65], [0.52, -0.65]]) b.sph(0.04, S.brass, { x, y: 0.88, z }, 4, 3);
  // wheels on two axles
  for (const [ch, z] of [['wheelF', 0.42], ['wheelB', -0.5]]) {
    b.pivot(ch, 0, wr, z);
    b.cyl(0.04, 0.04, 1.2, S.iron, { ch, y: wr, z, rz: PI / 2 }, 6);
    for (const sd of [-1, 1]) {
      b.cyl(wr, wr, 0.1, S.iron, { ch, x: sd * 0.56, y: wr, z, rz: PI / 2 }, 10);
      b.cyl(wr * 0.45, wr * 0.45, 0.12, S.copperD, { ch, x: sd * 0.56, y: wr, z, rz: PI / 2 }, 6);
      b.box(0.12, wr * 1.8, 0.05, S.ironD, { ch, x: sd * 0.56, y: wr, z }); // a spoke, to see the wheel turn
    }
  }
  // the ram: a log with an iron head
  b.cyl(0.13, 0.15, 1.0, S.wood, { y: 0.78, z: 0.95, rx: PI / 2 }, 7);
  for (const z of [0.7, 1.1]) b.cyl(0.16, 0.16, 0.06, S.ironD, { y: 0.78, z, rx: PI / 2 }, 7);
  b.box(0.36, 0.36, 0.22, C.metalD, { y: 0.78, z: 1.5 });
  b.cone(0.2, 0.22, C.metal, { y: 0.78, z: 1.7, rx: PI / 2 }, 4);
  // a little boiler and chimney at the back
  b.cyl(0.2, 0.2, 0.42, S.copper, { x: 0.25, y: 1.15, z: -0.62 }, 8);
  b.cyl(0.06, 0.08, 0.5, S.soot, { x: 0.25, y: 1.55, z: -0.66 }, 6);
  // the smith in the cart: torso, head and beard above the side
  b.cyl(0.24, 0.27, 0.4, S.leather, { y: 1.15, z: -0.12 });
  b.sph(0.19, S.skin, { y: 1.5, z: -0.1 }, 9, 7);
  eyes(b, 1.54, 0.075, 0.07);
  b.sph(0.06, S.skinD, { y: 1.48, z: 0.09 }, 5, 4);
  b.cone(0.17, 0.38, S.beard, { y: 1.27, z: 0.04, rx: PI + 0.2, shade: 0.3 }, 8);
  b.sph(0.15, S.beard, { y: 1.38, z: 0.0, sy: 0.8 }, 8, 6);
  b.sph(0.2, S.copper, { y: 1.62, z: -0.1, sy: 0.6 }, 9, 6);
  goggles(b, 1.62, 0.07);
  b.pivot('armR', 0.28, 1.3, -0.1);
  b.cyl(0.07, 0.065, 0.3, S.leather, { ch: 'armR', x: 0.3, y: 1.18, z: 0.0, rx: -0.6 });
  b.cyl(0.03, 0.03, 0.4, S.ironD, { ch: 'armR', x: 0.3, y: 1.12, z: 0.25, rx: 0.4 }, 5); // a lever
  b.pivot('armL', -0.28, 1.3, -0.1);
  b.cyl(0.07, 0.065, 0.3, S.leather, { ch: 'armL', x: -0.3, y: 1.18, z: 0.0, rx: -0.6 });
  return { ch: b.build(), rig: 'quad', scale: 1.0, height: 1.9, steam: [[0.25, 1.85, -0.66]] };
}

// Lavasmid: a smith in a thick leather apron with a forge on his back and glowing tongs.
export function lavasmith() {
  const b = new MB();
  dwarf(b, { coat: S.leatherD, coatD: S.soot, beard: S.beardG });
  b.sph(0.2, S.soot, { y: 1.13, sy: 0.55 }, 9, 6);
  goggles(b, 1.12, 0.19);
  // a little forge on the back with glowing coals
  b.box(0.42, 0.4, 0.26, S.brick, { y: 0.78, z: -0.38 });
  b.box(0.44, 0.06, 0.28, S.ironD, { y: 1.0, z: -0.38 });
  b.pivot('glow', 0, 1.06, -0.38);
  for (const [x, z] of [[-0.1, -0.34], [0.08, -0.42], [0, -0.3]]) b.ico(0.07, S.lava, { ch: 'glow', x, y: 1.06, z });
  b.cyl(0.04, 0.05, 0.45, S.soot, { x: 0.15, y: 1.2, z: -0.45 }, 6);
  dwarfArm(b, 'armR', 1, S.leatherD);
  b.box(0.1, 0.12, 0.1, S.soot, { ch: 'armR', x: 0.33, y: 0.47, z: 0.02 }); // heavy glove
  for (const sd of [-1, 1]) b.box(0.02, 0.02, 0.5, S.ironD, { ch: 'armR', x: 0.33 + sd * 0.02, y: 0.44, z: 0.3, rx: -0.15 });
  b.box(0.06, 0.06, 0.2, S.lavaL, { ch: 'armR', x: 0.33, y: 0.4, z: 0.58, rx: -0.15, shade: 0 }); // the red-hot iron
  dwarfArm(b, 'armL', -1, S.leatherD);
  b.box(0.1, 0.12, 0.1, S.soot, { ch: 'armL', x: -0.33, y: 0.47, z: 0.02 });
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.4, steam: [[0.15, 1.45, -0.45]] };
}

// Stoomgolem: a big copper golem with a boiler for a belly, a glowing furnace door, pistons for arms and a chimney.
export function steamgolem() { return golem(S.copper, S.copperD, S.brass); }
// De IJzeren Reus (#121, the Ketelmeester's ultimate): the golem in dark iron with copper rivets, half as big again
export function irongiant() {
  const m = golem(S.iron, S.ironD, S.copper);
  return { ...m, scale: 1.45, height: 3.8 };
}
function golem(copper, copperD, brass) {
  const b = new MB();
  b.pivot('legL', -0.3, 0.9, 0).pivot('legR', 0.3, 0.9, 0);
  for (const [ch, x] of [['legL', -0.3], ['legR', 0.3]]) {
    b.cyl(0.17, 0.2, 0.75, S.iron, { ch, x, y: 0.52 });
    b.cyl(0.22, 0.22, 0.08, brass, { ch, x, y: 0.62 }, 8);
    b.box(0.44, 0.2, 0.56, S.ironD, { ch, x, y: 0.1, z: 0.06 });
  }
  b.cyl(0.62, 0.66, 1.15, copper, { y: 1.5 }, 12); // the boiler
  for (const y of [1.0, 1.5, 2.0]) b.cyl(0.67, 0.67, 0.07, copperD, { y }, 12);
  for (let i = 0; i < 10; i++) b.sph(0.035, brass, { x: sin(i * 0.63) * 0.66, y: 1.25, z: cos(i * 0.63) * 0.66 }, 4, 3);
  b.box(0.55, 0.22, 0.05, C.cloth, { y: 1.85, z: 0.63, team: true }); // a plate in the player's colour
  b.box(0.46, 0.4, 0.06, S.ironD, { y: 1.38, z: 0.63 }); // furnace door
  b.pivot('glow', 0, 1.38, 0.66);
  b.box(0.34, 0.12, 0.04, S.lava, { ch: 'glow', y: 1.42, z: 0.67 });
  b.box(0.34, 0.06, 0.04, S.lavaL, { ch: 'glow', y: 1.3, z: 0.67 });
  b.cyl(0.6, 0.66, 0.16, copper, { y: 2.1 }, 12); // the boiler's lid
  // a small domed head with a glowing visor
  b.cyl(0.16, 0.2, 0.2, S.ironD, { y: 2.3, z: 0.1 }, 8); // neck
  b.sph(0.36, copperD, { y: 2.55, z: 0.12, sy: 0.85 }, 10, 7);
  b.box(0.46, 0.09, 0.08, S.lavaL, { y: 2.56, z: 0.46, shade: 0 }); // the glowing visor
  b.cone(0.07, 0.2, brass, { y: 2.92, z: 0.12 }, 6);
  // chimney on the back
  b.cyl(0.11, 0.13, 0.9, S.soot, { x: -0.25, y: 2.35, z: -0.45 }, 7);
  b.cyl(0.15, 0.15, 0.08, S.ironD, { x: -0.25, y: 2.8, z: -0.45 }, 7);
  // piston arms with big fists
  for (const [ch, sd] of [['armL', -1], ['armR', 1]]) {
    b.pivot(ch, sd * 0.72, 2.05, 0);
    b.sph(0.24, copperD, { ch, x: sd * 0.78, y: 2.05 }, 8, 6);
    b.cyl(0.12, 0.12, 0.55, S.iron, { ch, x: sd * 0.8, y: 1.7 }, 7);
    b.cyl(0.08, 0.08, 0.4, C.metal, { ch, x: sd * 0.8, y: 1.3 }, 6);
    b.box(0.34, 0.34, 0.36, copper, { ch, x: sd * 0.8, y: 1.02 });
    for (let i = 0; i < 3; i++) b.box(0.08, 0.06, 0.06, brass, { ch, x: sd * 0.8 + (i - 1) * 0.1, y: 1.02, z: 0.19 });
  }
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 2.6, steam: [[-0.25, 2.92, -0.45]] };
}

// Vuurbaard (hero): the master smith of the Askam, with a beard of fire (sparks glow in it), a copper helmet with
// wings of iron, a cloak in the player's colour and a great hammer.
export function firebeard() {
  const b = new MB();
  const s = 1.25;
  dwarf(b, { coat: S.leatherD, coatD: S.soot, beard: S.beard, s, apron: false });
  b.box(0.42 * s, 0.4 * s, 0.05, S.leather, { y: 0.56 * s, z: 0.3 * s }); // apron
  b.box(0.62 * s, 0.85 * s, 0.05, C.cloth, { y: 0.66 * s, z: -0.33 * s, rx: 0.12, team: true }); // cloak
  b.cyl(0.36 * s, 0.36 * s, 0.08 * s, S.brass, { y: 0.41 * s }, 12);
  b.sph(0.24 * s, S.copper, { y: 1.12 * s, sy: 0.62 }, 10, 6);
  b.cyl(0.26 * s, 0.26 * s, 0.06, S.brass, { y: 1.06 * s }, 12);
  for (const sd of [-1, 1]) b.box(0.05, 0.22 * s, 0.3 * s, S.ironD, { x: sd * 0.28 * s, y: 1.22 * s, z: -0.05, rz: sd * -0.5 }); // iron wings
  // sparks in the beard
  b.pivot('glow', 0, 0.82 * s, 0.25 * s);
  for (const [x, y, z] of [[-0.08, 0.86, 0.3], [0.1, 0.78, 0.28], [0.0, 0.68, 0.3], [-0.12, 0.72, 0.24], [0.13, 0.92, 0.24]]) b.ico(0.03 * s, S.lavaL, { ch: 'glow', x: x * s, y: y * s, z: z * s });
  dwarfArm(b, 'armR', 1, S.leatherD, s);
  hammerArm(b, 'armR', 0.33 * s, 0.47 * s, 0.05, 0.55, 1.05, 0.34, S.ironD);
  dwarfArm(b, 'armL', -1, S.leatherD, s);
  return { ch: b.build(), rig: 'human', scale: 1.0, height: 1.9 };
}

// Ketelmeester (hero): an inventor in a long coat with a boiler on his back, a pressure gauge, goggles, a tall hat and a
// long copper rifle.
export function kettlemaster() {
  const b = new MB();
  const s = 1.18;
  dwarf(b, { coat: 0x3e4a5a, coatD: S.soot, beard: S.beardG, s, apron: false });
  b.box(0.5 * s, 0.5 * s, 0.05, C.cloth, { y: 0.55 * s, z: 0.3 * s, team: true });
  b.cyl(0.17 * s, 0.19 * s, 0.32 * s, S.soot, { y: 1.3 * s }, 10); // a tall hat
  b.cyl(0.27 * s, 0.27 * s, 0.04, S.soot, { y: 1.15 * s }, 12);
  b.cyl(0.18 * s, 0.18 * s, 0.05, S.brass, { y: 1.2 * s }, 10);
  goggles(b, 1.22 * s, 0.17 * s, s);
  // the boiler on his back, with a gauge and a chimney
  b.cyl(0.22 * s, 0.22 * s, 0.6 * s, S.copper, { y: 0.78 * s, z: -0.36 * s }, 10);
  for (const y of [0.58, 0.98]) b.cyl(0.23 * s, 0.23 * s, 0.04, S.brass, { y: y * s, z: -0.36 * s }, 10);
  b.cyl(0.08 * s, 0.08 * s, 0.03, 0xf4efe0, { x: 0.18 * s, y: 0.85 * s, z: -0.3 * s, rz: PI / 2 }, 10);
  b.cyl(0.04 * s, 0.05 * s, 0.6 * s, S.soot, { x: -0.12 * s, y: 1.3 * s, z: -0.42 * s }, 6);
  dwarfArm(b, 'armR', 1, 0x3e4a5a, s);
  // the rifle: a long copper barrel with brass bands
  const hx = 0.33 * s, hy = 0.47 * s;
  b.cyl(0.035, 0.04, 1.2, S.copper, { ch: 'armR', x: hx, y: hy + 0.1, z: 0.45, rx: PI / 2 - 0.25 }, 6);
  for (const t of [0.2, 0.6, 0.95]) b.cyl(0.05, 0.05, 0.05, S.brass, { ch: 'armR', x: hx, y: hy + 0.1 + sin(0.25) * (t - 0.5) * 1.2, z: 0.45 + cos(0.25) * (t - 0.5) * 1.2, rx: PI / 2 - 0.25 }, 6);
  b.box(0.08, 0.14, 0.3, S.wood, { ch: 'armR', x: hx, y: hy - 0.02, z: -0.05, rx: -0.25 });
  dwarfArm(b, 'armL', -1, 0x3e4a5a, s);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.9, steam: [[-0.14, 1.95, -0.5]] };
}

// Mijngravin (hero): the countess of the deepest mines, with copper braids, a cloak in the player's colour, a pickaxe on her
// back and a lamp on a staff.
export function minecountess() {
  const b = new MB();
  const s = 1.15;
  dwarf(b, { coat: 0x6a3a4a, coatD: S.leatherD, s, apron: false, noBeard: true });
  b.box(0.62 * s, 0.85 * s, 0.05, C.cloth, { y: 0.66 * s, z: -0.33 * s, rx: 0.12, team: true }); // cloak
  b.cyl(0.33 * s, 0.33 * s, 0.07 * s, S.brass, { y: 0.4 * s }, 12);
  for (let i = 0; i < 5; i++) b.sph(0.03 * s, S.lavaL, { x: (i - 2) * 0.09 * s, y: 0.4 * s, z: 0.33 * s }, 4, 3); // a belt of gems
  b.sph(0.215 * s, S.hair, { y: 1.06 * s, z: -0.04, sy: 0.95 }, 10, 7);
  for (const sd of [-1, 1]) { // two thick braids
    for (let i = 0; i < 4; i++) b.sph((0.07 - i * 0.008) * s, i % 2 ? S.hair : 0x8a3e22, { x: sd * 0.2 * s, y: (0.92 - i * 0.12) * s, z: 0.04 * s }, 6, 5);
    b.sph(0.035 * s, S.brass, { x: sd * 0.2 * s, y: 0.47 * s, z: 0.04 * s }, 5, 4);
  }
  b.cyl(0.2 * s, 0.22 * s, 0.06, S.brass, { y: 1.18 * s }, 12); // a circlet
  b.sph(0.04 * s, S.lavaL, { y: 1.18 * s, z: 0.21 * s }, 5, 4);
  // the pickaxe on her back
  b.cyl(0.025, 0.025, 0.8, S.wood, { y: 0.8 * s, z: -0.36 * s, rz: 0.7 }, 5);
  b.cone(0.04, 0.3, C.metalD, { x: 0.24 * s, y: 1.12 * s, z: -0.36 * s, rz: -0.85 }, 4);
  b.cone(0.04, 0.24, C.metalD, { x: 0.36 * s, y: 0.92 * s, z: -0.36 * s, rz: PI - 0.85 }, 4);
  dwarfArm(b, 'armR', 1, 0x6a3a4a, s);
  b.cyl(0.025, 0.025, 1.5, S.ironD, { ch: 'armR', x: 0.36 * s, y: 0.8 * s, z: 0.06 }, 5); // staff
  b.box(0.18, 0.04, 0.04, S.ironD, { ch: 'armR', x: 0.36 * s, y: 1.48 * s, z: 0.06 });
  b.cyl(0.08, 0.09, 0.16, S.brass, { ch: 'armR', x: 0.36 * s, y: 1.38 * s, z: 0.06 }, 6);
  b.pivot('glow', 0.36 * s, 1.36 * s, 0.06);
  b.sph(0.075, 0xfff0b0, { ch: 'glow', x: 0.36 * s, y: 1.36 * s, z: 0.06 }, 7, 5); // the lamp
  dwarfArm(b, 'armL', -1, 0x6a3a4a, s);
  return { ch: b.build(), rig: 'archer', scale: 1.0, height: 1.9 };
}

// a lit bomb, a cannonball and a glowing ember
export function bombBolt() {
  const b = new MB();
  b.sph(0.13, S.coal, {}, 8, 6);
  b.cyl(0.03, 0.03, 0.05, S.ironD, { y: 0.13 }, 5);
  b.cyl(0.01, 0.01, 0.12, S.rail, { y: 0.2, rz: 0.4 }, 4);
  b.pivot('flame', -0.04, 0.27, 0);
  b.sph(0.04, S.lavaL, { ch: 'flame', x: -0.04, y: 0.27 }, 5, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.3 };
}
export function cannonBall() {
  const b = new MB();
  b.sph(0.16, S.ironD, { shade: 0.4 }, 8, 6);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.3 };
}
export function emberBolt() {
  const b = new MB();
  b.pivot('flame', 0, 0, 0);
  b.ico(0.09, S.lava, { ch: 'flame' }, 0);
  b.ico(0.05, S.lavaL, { ch: 'flame', x: 0.03, y: 0.03, z: 0.04 }, 0);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.2 };
}

// ---------- Smidsvolk buildings: basalt, brick and copper, with chimneys that never stop smoking ----------
// Grote Smidse: a basalt hall under a copper roof, a forge glowing in its mouth, a cog on the wall and a great chimney.
export function greatForge() {
  const b = new MB();
  basaltFooting(b, 4);
  b.box(3.0, 1.6, 2.5, S.basalt, { y: 0.95, z: -0.25 });
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.0]) b.box(0.3, 1.7, 0.3, S.basaltD, { x, y: 0.95, z });
  b.box(3.06, 0.14, 2.56, C.cloth, { y: 1.72, z: -0.25, team: true });
  b.roof(3.3, 2.85, 1.1, S.copper, { y: 1.78, z: -0.25, shade: 0.35 });
  b.box(3.35, 0.06, 0.1, S.copperD, { y: 2.85, z: -0.25 });
  // the forge's mouth with the fire inside
  b.box(1.15, 1.0, 0.25, S.soot, { y: 0.66, z: 1.0 });
  b.box(1.3, 0.16, 0.3, S.brickD, { y: 1.22, z: 1.0 });
  b.pivot('flame', 0, 0.55, 1.08);
  b.sph(0.36, S.lava, { ch: 'flame', y: 0.55, z: 1.1, sy: 0.7 }, 9, 6);
  b.sph(0.18, S.lavaL, { ch: 'flame', y: 0.52, z: 1.2, sy: 0.6 }, 7, 5);
  b.pivot('spin', -1.0, 1.25, 1.02);
  cog(b, 'spin', -1.0, 1.25, 1.02, 0.28);
  const top1 = chimney(b, 1.05, -1.0, 3.8, 0.42);
  const top2 = chimney(b, -1.15, -1.05, 2.9, 0.26);
  // an anvil and a pile of coal by the door
  b.box(0.3, 0.36, 0.3, S.basaltD, { x: 1.2, y: 0.4, z: 1.45 });
  b.box(0.6, 0.18, 0.28, C.metalD, { x: 1.2, y: 0.66, z: 1.45 });
  b.cone(0.13, 0.24, C.metalD, { x: 1.62, y: 0.66, z: 1.45, rz: PI / 2 }, 6);
  for (let i = 0; i < 5; i++) b.dod(0.13, S.coal, { x: -1.35 + (i % 3) * 0.2, y: 0.3 + (i > 2 ? 0.15 : 0), z: 1.45 + (i % 2) * 0.15 });
  smithBanner(b, -1.75, 1.7, 2.6);
  smithBanner(b, 1.75, -1.75, 3.0);
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.0, smoke: [top1, top2], sparks: [[0, 0.9, 1.35]] };
}

// Hoogoven: the forge with a tall blast furnace of brick, lava glowing in a channel and at the top, pipes and two chimneys.
export function blastFurnace() {
  const b = new MB();
  basaltFooting(b, 4);
  b.box(3.1, 1.7, 2.5, S.basalt, { y: 1.0, z: 0.05 });
  b.box(3.16, 0.14, 2.56, C.cloth, { y: 1.8, z: 0.05, team: true });
  b.roof(3.4, 2.85, 1.0, S.copper, { y: 1.86, z: 0.05, shade: 0.35 });
  // the blast furnace: a tapering tower with iron bands
  b.cyl(0.75, 1.1, 3.4, S.brick, { x: 0.55, y: 3.0, z: -0.85 }, 12);
  for (const y of [1.9, 2.8, 3.7]) b.cyl(0.95 - (y - 1.9) * 0.1, 0.97 - (y - 1.9) * 0.1, 0.1, S.ironD, { x: 0.55, y, z: -0.85 }, 12);
  b.cyl(0.82, 0.78, 0.2, S.soot, { x: 0.55, y: 4.75, z: -0.85 }, 12);
  b.pivot('flame', 0.55, 4.85, -0.85);
  b.cyl(0.6, 0.6, 0.12, S.lava, { ch: 'flame', x: 0.55, y: 4.85, z: -0.85 }, 12);
  b.sph(0.3, S.lavaL, { ch: 'flame', x: 0.55, y: 4.9, z: -0.85, sy: 0.5 }, 8, 5);
  // a lava channel running out of the furnace along the front
  b.box(0.3, 0.1, 1.9, S.basaltD, { x: 1.35, y: 0.16, z: 0.6 });
  b.pivot('glow', 1.35, 0.2, 0.6);
  b.box(0.18, 0.06, 1.85, S.lava, { ch: 'glow', x: 1.35, y: 0.22, z: 0.6, shade: 0 });
  // pipes from the furnace into the hall
  b.cyl(0.12, 0.12, 1.4, S.copper, { x: -0.25, y: 2.7, z: -0.85, rz: PI / 2 }, 7);
  b.cyl(0.12, 0.12, 0.9, S.copper, { x: -0.95, y: 2.3, z: -0.85 }, 7);
  // the forge's mouth
  b.box(1.1, 1.0, 0.25, S.soot, { x: -0.5, y: 0.66, z: 1.3 });
  b.pivot('glowFire', -0.5, 0.55, 1.38);
  b.sph(0.34, S.lava, { ch: 'glowFire', x: -0.5, y: 0.55, z: 1.4, sy: 0.7 }, 9, 6);
  const top1 = chimney(b, -1.2, -1.1, 3.9, 0.36);
  const top2 = chimney(b, -0.3, -1.3, 3.2, 0.24);
  b.pivot('spin', 0.9, 1.3, 1.32);
  cog(b, 'spin', 0.9, 1.3, 1.32, 0.32);
  smithBanner(b, -1.8, 1.75, 3.0);
  smithBanner(b, 1.8, 1.75, 2.6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 7.0, smoke: [top1, top2, [0.55, 5.0, -0.85]], sparks: [[0.55, 4.95, -0.85], [-0.5, 0.9, 1.6]] };
}

// Stoombrouwerij: a big copper kettle on a brick stove, with a pipe to its chimney, sacks of grain and loaves of bread.
export function steamBrewery() {
  const b = new MB();
  basaltFooting(b, 2);
  b.cyl(0.62, 0.68, 0.45, S.brick, { x: -0.15, y: 0.4, z: -0.1 }, 10);
  b.pivot('glow', -0.15, 0.35, 0.5);
  b.box(0.3, 0.16, 0.05, S.lava, { ch: 'glow', x: -0.15, y: 0.35, z: 0.55 });
  b.sph(0.62, S.copper, { x: -0.15, y: 1.15, z: -0.1, sy: 0.85 }, 12, 9);
  b.tor(0.62, 0.05, C.cloth, { x: -0.15, y: 1.15, z: -0.1, rx: PI / 2, team: true }, PI * 2, 4, 16);
  b.cone(0.3, 0.3, S.copperD, { x: -0.15, y: 1.78, z: -0.1 }, 10);
  b.sph(0.06, S.brass, { x: -0.15, y: 1.95, z: -0.1 }, 6, 4);
  // the pipe to the chimney
  b.cyl(0.07, 0.07, 0.6, S.copperD, { x: 0.35, y: 1.6, z: -0.1, rz: PI / 2 }, 6);
  const top = chimney(b, 0.65, -0.1, 2.2, 0.17);
  // sacks and bread
  for (const [x, z] of [[0.55, 0.6], [0.75, 0.4]]) b.sph(0.18, 0xd8c08a, { x, y: 0.3, z, sy: 1.2 }, 7, 6);
  b.box(0.5, 0.06, 0.3, S.wood, { x: -0.55, y: 0.5, z: 0.65 });
  for (let i = 0; i < 3; i++) b.sph(0.08, 0xc48a40, { x: -0.7 + i * 0.15, y: 0.57, z: 0.65, sx: 1.4 }, 6, 4);
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.8, steam: [top, [-0.15, 2.0, -0.1]] };
}

// Gieterij: an open workshop under a copper lean-to, a crucible of glowing metal pouring into a mould, racks of
// hammers and a pile of cannonballs.
export function foundry() {
  const b = new MB();
  basaltFooting(b, 3);
  b.box(2.6, 1.9, 0.9, S.basalt, { y: 1.05, z: -0.85 });
  b.box(2.66, 0.14, 0.96, C.cloth, { y: 1.9, z: -0.85, team: true });
  for (const x of [-1.25, 1.25]) b.cyl(0.08, 0.08, 1.9, S.ironD, { x, y: 1.05, z: 1.0 }, 6);
  b.box(2.8, 0.08, 2.1, S.copper, { y: 2.05, z: 0.05, rx: -0.14 });
  // the crucible on a frame, pouring
  for (const x of [-0.5, 0.5]) b.box(0.08, 1.4, 0.08, S.ironD, { x, y: 0.8, z: 0.2 });
  b.box(1.1, 0.08, 0.08, S.ironD, { y: 1.5, z: 0.2 });
  b.cyl(0.28, 0.2, 0.4, S.ironD, { y: 1.05, z: 0.2, rz: 0.5 }, 8);
  b.pivot('glow', 0, 0.6, 0.25);
  b.cyl(0.21, 0.21, 0.04, S.lava, { ch: 'glow', x: 0.05, y: 1.22, z: 0.2, rz: 0.5 }, 8);
  b.box(0.06, 0.6, 0.06, S.lavaL, { ch: 'glow', x: 0.28, y: 0.6, z: 0.2, shade: 0 }); // the stream of molten iron
  b.box(0.5, 0.2, 0.5, S.basaltD, { x: 0.3, y: 0.3, z: 0.2 }); // the mould
  b.box(0.36, 0.04, 0.36, S.lava, { ch: 'glow', x: 0.3, y: 0.41, z: 0.2, shade: 0 });
  // racks and cannonballs
  b.box(1.0, 0.06, 0.1, S.wood, { x: -0.7, y: 1.2, z: -0.38 });
  for (let i = 0; i < 3; i++) b.box(0.14, 0.12, 0.2, C.metalD, { x: -1.0 + i * 0.3, y: 1.05, z: -0.34 });
  for (let i = 0; i < 6; i++) b.sph(0.12, S.ironD, { x: 0.9 + (i % 3) * 0.2 - (i > 2 ? 0.1 : 0), y: 0.32 + (i > 2 ? 0.18 : 0), z: 1.0 - (i % 2) * 0.05 }, 6, 5);
  const top = chimney(b, -0.9, -1.05, 3.1, 0.3);
  smithBanner(b, 1.25, -1.1, 2.9);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.6, smoke: [top], sparks: [[0.3, 0.6, 0.2]] };
}

// Ketelhuis: a brick house with three copper boilers outside, pipes and valves, and steam hissing out of them.
export function boilerHouse() {
  const b = new MB();
  basaltFooting(b, 3);
  b.box(2.2, 1.9, 1.8, S.brick, { x: -0.25, y: 1.05, z: -0.4 });
  b.box(2.26, 0.14, 1.86, C.cloth, { x: -0.25, y: 1.95, z: -0.4, team: true });
  b.roof(2.5, 2.1, 0.9, S.copperD, { x: -0.25, y: 2.0, z: -0.4, shade: 0.35 });
  b.box(0.55, 0.9, 0.08, S.soot, { x: -0.25, y: 0.55, z: 0.52 }); // door
  b.pivot('glow', -0.9, 1.3, 0.52);
  for (const x of [-0.9, 0.4]) b.box(0.32, 0.32, 0.06, S.lavaL, { ch: 'glow', x, y: 1.3, z: 0.52, shade: 0 }); // glowing windows
  // three boilers standing along the side, with pipes into the house
  const steam = [];
  for (let i = 0; i < 3; i++) {
    const z = -1.0 + i * 0.75, h = 1.3 + (i % 2) * 0.3;
    b.cyl(0.3, 0.3, h, S.copper, { x: 1.15, y: 0.2 + h / 2, z }, 10);
    b.sph(0.3, S.copper, { x: 1.15, y: 0.2 + h, z, sy: 0.5 }, 10, 5);
    b.cyl(0.31, 0.31, 0.05, S.brass, { x: 1.15, y: 0.2 + h * 0.4, z }, 10);
    b.cyl(0.06, 0.06, 0.45, S.copperD, { x: 0.82, y: 0.2 + h * 0.75, z, rz: PI / 2 }, 6);
    b.cyl(0.04, 0.04, 0.3, S.ironD, { x: 1.15, y: 0.4 + h, z }, 5);
    steam.push([1.15, 0.6 + h, z]);
  }
  b.cyl(0.07, 0.07, 0.03, 0xf4efe0, { x: 1.15, y: 1.0, z: 0.26, rx: PI / 2 }, 10); // a gauge
  const top = chimney(b, -1.0, -1.0, 3.6, 0.26);
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.2, steam, smoke: [top] };
}

// Hal der Voorvaderen: a hall cut into a basalt rock, under the carved face of an old smith with a stone beard,
// with braziers burning on both sides of the door.
export function ancestorHall() {
  const b = new MB();
  basaltFooting(b, 3);
  b.dod(1.3, S.basalt, { y: 1.1, z: -0.3, sx: 1.15, sy: 1.0, sz: 0.85 });
  b.dod(0.8, S.basaltD, { x: -0.9, y: 0.7, z: -0.5 });
  b.dod(0.7, S.basaltD, { x: 1.0, y: 0.6, z: -0.6 });
  // the carved face
  b.box(1.1, 1.0, 0.4, 0x7d776e, { y: 1.75, z: 0.45 });
  b.box(1.2, 0.18, 0.5, 0x6a645c, { y: 2.3, z: 0.45 }); // brow
  b.box(0.2, 0.3, 0.2, 0x7d776e, { y: 1.75, z: 0.7 }); // nose
  for (const sd of [-1, 1]) b.box(0.2, 0.08, 0.05, S.lavaL, { x: sd * 0.25, y: 2.0, z: 0.66, shade: 0 }); // glowing eyes
  b.cone(0.6, 0.9, 0x8a847a, { y: 1.05, z: 0.62, rx: PI }, 6); // the stone beard over the door
  b.box(0.7, 0.85, 0.1, S.soot, { y: 0.45, z: 0.72 }); // door
  b.box(0.82, 0.08, 0.14, S.brass, { y: 0.92, z: 0.74 });
  // braziers
  for (const sd of [-1, 1]) {
    b.cyl(0.06, 0.1, 0.9, S.ironD, { x: sd * 1.05, y: 0.45, z: 0.9 }, 6);
    b.cyl(0.24, 0.14, 0.2, S.ironD, { x: sd * 1.05, y: 0.95, z: 0.9 }, 8);
  }
  b.pivot('flame', 0, 1.1, 0.9);
  for (const sd of [-1, 1]) b.cone(0.18, 0.4, S.lava, { ch: 'flame', x: sd * 1.05, y: 1.22, z: 0.9 }, 6);
  smithBanner(b, -1.25, -0.9, 2.6);
  smithBanner(b, 1.25, -0.9, 2.6);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.6, sparks: [[-1.05, 1.3, 0.9], [1.05, 1.3, 0.9]] };
}

// Slijperij: a workshop with a grindstone in front and a water wheel that turns at the back.
export function grindery() {
  const b = new MB();
  basaltFooting(b, 3);
  b.box(2.0, 1.6, 1.6, S.basalt, { x: -0.3, y: 0.9, z: -0.25 });
  b.box(2.06, 0.14, 1.66, C.cloth, { x: -0.3, y: 1.65, z: -0.25, team: true });
  b.roof(2.3, 1.95, 0.8, S.copper, { x: -0.3, y: 1.7, z: -0.25, shade: 0.35 });
  b.box(0.5, 0.8, 0.08, S.soot, { x: -0.6, y: 0.5, z: 0.57 });
  // the water wheel at the back, in a trough
  b.box(2.0, 0.3, 0.5, S.basaltD, { x: 0.55, y: 0.2, z: -1.2 });
  b.box(1.9, 0.06, 0.4, T.water, { x: 0.55, y: 0.36, z: -1.2, shade: 0 });
  b.pivot('spin', 0.95, 0.95, -1.2);
  b.cyl(0.75, 0.75, 0.06, S.wood, { ch: 'spin', x: 0.95, y: 0.95, z: -1.32, rx: PI / 2 }, 14);
  b.cyl(0.75, 0.75, 0.06, S.wood, { ch: 'spin', x: 0.95, y: 0.95, z: -1.08, rx: PI / 2 }, 14);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(0.08, 0.3, 0.3, S.rail, { ch: 'spin', x: 0.95 + sin(a) * 0.72, y: 0.95 + cos(a) * 0.72, z: -1.2, rz: -a });
  }
  b.cyl(0.08, 0.08, 0.4, S.ironD, { ch: 'spin', x: 0.95, y: 0.95, z: -1.2, rx: PI / 2 }, 6);
  // the grindstone in front
  b.box(0.12, 0.5, 0.5, S.wood, { x: 0.55, y: 0.35, z: 0.75 });
  b.box(0.12, 0.5, 0.5, S.wood, { x: 1.05, y: 0.35, z: 0.75 });
  b.cyl(0.32, 0.32, 0.2, 0x9a958b, { x: 0.8, y: 0.7, z: 0.75, rz: PI / 2 }, 12);
  b.box(0.08, 0.08, 0.7, C.metal, { x: 0.8, y: 1.02, z: 0.75, rx: -0.3 }); // a blade being ground
  const top = chimney(b, -1.0, -0.6, 2.6, 0.2);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2, smoke: [top], sparks: [[0.8, 1.0, 0.95]] };
}

// Kanontoren: a round basalt tower with brick bands, a crenellated top and a cannon looking out.
export function cannonTower() {
  const b = new MB();
  basaltFooting(b, 2);
  b.cyl(0.72, 0.85, 3.2, S.basalt, { y: 1.7 }, 10);
  for (const y of [0.9, 2.0]) b.cyl(0.8 - y * 0.03, 0.81 - y * 0.03, 0.14, S.brick, { y }, 10);
  b.cyl(0.85, 0.78, 0.3, S.basaltD, { y: 3.4 }, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.box(0.26, 0.3, 0.2, S.basaltD, { x: sin(a) * 0.78, y: 3.7, z: cos(a) * 0.78, ry: a });
  }
  b.box(0.12, 0.3, 0.05, S.soot, { y: 1.6, z: 0.8 }); // an arrow slit
  // the cannon
  b.cyl(0.28, 0.28, 0.2, S.wood, { y: 3.65, rz: PI / 2 }, 8);
  b.cyl(0.15, 0.2, 1.1, S.ironD, { y: 3.85, z: 0.45, rx: PI / 2 - 0.15 }, 9);
  b.cyl(0.21, 0.21, 0.08, S.brass, { y: 3.93, z: 0.95, rx: PI / 2 - 0.15 }, 9);
  b.cyl(0.12, 0.12, 0.09, S.coal, { y: 3.94, z: 1.0, rx: PI / 2 - 0.15 }, 8);
  for (let i = 0; i < 3; i++) b.sph(0.11, S.ironD, { x: -0.4 + i * 0.12, y: 3.62, z: -0.35 }, 6, 5);
  smithBanner(b, -0.45, -0.45, 4.7, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 4.6 };
}

// Sterrenoven: a little domed furnace of brick on a ley node, a star crystal glowing in its mouth, blue sparks above.
export function starForge() {
  const b = new MB();
  b.cyl(0.9, 0.95, 0.16, S.basaltD, { y: 0.05 }, 10);
  b.ico(0.32, 0x9fe8ff, { ch: 'glowRune', y: 0.3, sy: 1.2 }, 0);
  b.sph(0.78, S.brick, { y: 0.55, sy: 0.95, shade: 0.35 }, 12, 8);
  b.tor(0.7, 0.05, C.cloth, { y: 0.55, rx: PI / 2, team: true }, PI * 2, 4, 16);
  b.box(0.6, 0.55, 0.3, S.soot, { y: 0.55, z: 0.62 });
  b.pivot('glowSpin', 0, 0.62, 0.7);
  b.ico(0.18, 0xd8ecff, { ch: 'glowSpin', y: 0.62, z: 0.72 }, 1);
  const top = chimney(b, 0.3, -0.25, 1.5, 0.16, 0.9);
  return { ch: b.build(), rig: 'static', scale: 1, height: 3.2, sparks: [top], sparkCol: 0x9fe8ff };
}

// Instorting (#121): a falling rock
export function caveRock() {
  const b = new MB();
  b.dod(0.42, S.basalt, {});
  b.dod(0.24, S.basaltD, { x: 0.22, y: 0.12, z: -0.1 });
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.6 };
}

// Stoomkanon (#121, the Ketelmeester's spell): a little cannon on two wheels with a boiler behind it that steams
export function steamcannon() {
  const b = new MB();
  b.box(0.9, 0.12, 0.7, S.wood, { y: 0.32 }); // the carriage
  for (const sd of [-1, 1]) {
    b.cyl(0.32, 0.32, 0.08, S.wood, { x: sd * 0.5, y: 0.32, rz: PI / 2 }, 10);
    b.cyl(0.08, 0.08, 0.1, S.brass, { x: sd * 0.55, y: 0.32, rz: PI / 2 }, 6);
  }
  b.cyl(0.13, 0.17, 1.0, S.ironD, { y: 0.62, z: 0.3, rx: PI / 2 - 0.25 }, 9); // the barrel
  b.cyl(0.19, 0.19, 0.07, S.brass, { y: 0.74, z: 0.76, rx: PI / 2 - 0.25 }, 9);
  b.cyl(0.1, 0.1, 0.08, S.coal, { y: 0.75, z: 0.8, rx: PI / 2 - 0.25 }, 8);
  b.cyl(0.22, 0.24, 0.48, S.copper, { y: 0.62, z: -0.3 }, 10); // the little boiler
  b.cyl(0.25, 0.25, 0.05, S.copperD, { y: 0.66, z: -0.3 }, 10);
  b.box(0.3, 0.1, 0.03, C.cloth, { y: 0.52, z: -0.05, team: true });
  b.cyl(0.05, 0.06, 0.36, S.soot, { x: 0.1, y: 1.02, z: -0.36 }, 6);
  b.pivot('glow', 0, 0.48, -0.53);
  b.box(0.14, 0.08, 0.03, S.lava, { ch: 'glow', y: 0.48, z: -0.54 });
  return { ch: b.build(), rig: 'static', scale: 1, height: 1.3, steam: [[0.1, 1.22, -0.36]] };
}

// a lava bomb of the Uitbarsting (#58): a glowing chunk of basalt
export function lavaBomb() {
  const b = new MB();
  b.dod(0.34, 0x3a2a22, {});
  b.pivot('flame', 0, 0.2, 0);
  b.sph(0.3, 0xff7a1a, { ch: 'flame', y: 0.22, sy: 1.5 }, 7, 5);
  b.sph(0.18, 0xfff0a0, { ch: 'flame', y: 0.1 }, 6, 4);
  return { ch: b.build(), rig: 'none', scale: 1, height: 0.8 };
}
// Tunnelingang (#58): a shaft in a basalt mound, a timbered mouth with rails running out of it, a lamp, and a headframe
// whose wheel turns above the shaft
export function tunnelEntrance() {
  const b = new MB();
  basaltFooting(b, 2);
  b.sph(0.92, S.basalt, { y: 0.12, sy: 0.72, shade: 0.3 }, 12, 8);
  b.dod(0.34, S.basaltD, { x: -0.62, y: 0.42, z: -0.42 });
  b.dod(0.28, S.basalt, { x: 0.58, y: 0.46, z: -0.5 });
  // the mouth, facing +z: dark, in a timber frame with a band in the player's colour
  b.box(0.78, 0.74, 0.5, S.coal, { y: 0.42, z: 0.58 });
  b.box(0.11, 0.86, 0.13, S.wood, { x: -0.45, y: 0.45, z: 0.84 });
  b.box(0.11, 0.86, 0.13, S.wood, { x: 0.45, y: 0.45, z: 0.84 });
  b.box(1.06, 0.13, 0.15, S.wood, { y: 0.9, z: 0.84 });
  b.box(1.1, 0.1, 0.05, C.cloth, { y: 1.0, z: 0.9, team: true });
  // rails running out of the mouth
  for (const x of [-0.22, 0.22]) b.box(0.045, 0.045, 1.05, S.iron, { x, y: 0.15, z: 0.98 });
  for (let i = 0; i < 4; i++) b.box(0.62, 0.03, 0.08, S.wood, { y: 0.13, z: 0.58 + i * 0.24 });
  // a lamp on a post by the mouth
  b.cyl(0.025, 0.03, 1.05, S.ironD, { x: 0.7, y: 0.6, z: 0.82 }, 5);
  b.cyl(0.07, 0.08, 0.14, S.brass, { x: 0.7, y: 1.12, z: 0.82 }, 6);
  b.pivot('glow', 0.7, 1.2, 0.82);
  b.sph(0.075, 0xfff0b0, { ch: 'glow', x: 0.7, y: 1.2, z: 0.82 }, 7, 5);
  // the headframe over the shaft: two legs, a beam and a turning wheel with its rope
  b.box(0.09, 1.75, 0.09, S.wood, { x: -0.38, y: 1.55, z: -0.12, rz: 0.13 });
  b.box(0.09, 1.75, 0.09, S.wood, { x: 0.38, y: 1.55, z: -0.12, rz: -0.13 });
  b.box(0.82, 0.09, 0.09, S.wood, { y: 2.38, z: -0.12 });
  b.box(0.06, 0.06, 0.6, S.wood, { x: -0.3, y: 1.4, z: 0.1, rx: 0.5 });
  b.pivot('spin', 0, 2.56, -0.12);
  b.cyl(0.36, 0.36, 0.06, S.ironD, { ch: 'spin', y: 2.56, z: -0.12, rx: PI / 2 }, 12);
  b.cyl(0.07, 0.07, 0.12, S.brass, { ch: 'spin', y: 2.56, z: -0.12, rx: PI / 2 }, 6);
  for (let i = 0; i < 4; i++) b.box(0.04, 0.66, 0.03, S.iron, { ch: 'spin', y: 2.56, z: -0.12, rz: (i / 4) * PI });
  b.cyl(0.012, 0.012, 1.7, S.rail, { x: 0.36, y: 1.72, z: -0.12 }, 4);
  smithBanner(b, -0.78, 0.5, 1.9, 0.7);
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.4 };
}

// ---------- Wonders (#59): one per faction, 5×5 cells, the tallest things on the map ----------
// Kathedraal van het Ochtendlicht (Het Koninkrijk): white stone and golden spires, a rose window that glows in the
// morning sun, bells swinging in its two towers and a golden spire over the crossing.
export function cathedral() {
  const b = new MB();
  const st = 0xf3eee2, stD = 0xcfc6b2, glass = 0xffd27a, glassB = 0x8fc3ff;
  b.box(5.0, 0.4, 5.0, stD, { y: 0.0 });
  b.box(4.6, 0.2, 4.6, st, { y: 0.3 });
  // the nave (along z) and the transept (along x), under the player's roofs
  b.box(2.3, 3.4, 3.9, st, { y: 2.1, z: -0.2 });
  b.roof(3.9, 2.5, 1.5, C.cloth, { y: 3.8, z: -0.2, ry: PI / 2, team: true, shade: 0.35 });
  b.box(0.1, 0.1, 3.95, C.gold, { y: 5.3, z: -0.2 });
  b.box(4.4, 3.0, 1.5, st, { y: 1.9, z: -0.7 });
  b.roof(4.5, 1.6, 1.2, C.cloth, { y: 3.4, z: -0.7, team: true, shade: 0.35 });
  // flying buttresses and tall windows of coloured glass along the nave
  for (const sx of [-1, 1]) for (const z of [-1.9, 0.5, 1.4]) {
    b.box(0.3, 2.6, 0.3, stD, { x: sx * 1.55, y: 1.6, z });
    b.box(0.12, 0.9, 0.2, stD, { x: sx * 1.3, y: 3.1, z, rz: sx * 0.6 });
    b.cone(0.16, 0.5, C.gold, { x: sx * 1.55, y: 3.15, z }, 6);
  }
  for (const sx of [-1, 1]) for (const z of [-1.4, 0.95]) {
    b.box(0.06, 1.5, 0.36, glassB, { ch: 'glowWin', x: sx * 1.17, y: 2.3, z });
    b.cyl(0.18, 0.18, 0.06, glassB, { ch: 'glowWin', x: sx * 1.17, y: 3.05, z, rz: PI / 2 }, 8);
  }
  // the crossing tower with its golden spire
  b.cyl(0.85, 0.95, 2.4, st, { y: 5.5, z: -0.7 }, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    b.box(0.14, 0.8, 0.06, 0x2c2638, { x: sin(a) * 0.93, y: 5.6, z: -0.7 + cos(a) * 0.93, ry: a });
    b.cone(0.1, 0.4, C.gold, { x: sin(a) * 0.95, y: 6.9, z: -0.7 + cos(a) * 0.95 }, 5);
  }
  b.cone(0.95, 3.4, C.gold, { y: 8.4, z: -0.7, shade: 0.3 }, 8);
  b.pivot('glow', 0, 10.2, -0.7);
  b.sph(0.16, 0xfff6c8, { ch: 'glow', y: 10.2, z: -0.7 }, 6, 5);
  // the two west towers with bells
  for (const sx of [-1, 1]) {
    const x = sx * 1.25, z = 1.85;
    b.box(1.05, 5.6, 1.05, st, { x, y: 3.1, z });
    b.box(1.15, 0.14, 1.15, stD, { x, y: 4.4, z });
    for (const [dx, dz] of [[0, 0.53], [0, -0.53], [0.53, 0], [-0.53, 0]]) b.box(dz ? 0.36 : 0.06, 0.8, dz ? 0.06 : 0.36, 0x2c2638, { x: x + dx, y: 5.2, z: z + dz });
    b.pivot('bell', x, 5.55, z);
    b.cone(0.26, 0.42, C.gold, { ch: 'bell', x, y: 5.15, z }, 8);
    b.cone(1.6 * 0.5, 2.6, st, { x, y: 7.2, z, ry: PI / 4, shade: 0.3 }, 4);
    b.cone(0.07, 0.7, C.gold, { x, y: 8.8, z }, 5);
    b.box(0.04, 0.34, 0.5, C.cloth, { ch: sx < 0 ? 'flag' : 'body', x, y: 9.0, z: z + 0.26, team: true, shade: 0 });
    if (sx < 0) b.pivot('flag', x, 9.0, z); // (one pivot per channel: only this flag waves)
  }
  b.box(1.5, 4.1, 0.5, st, { y: 2.35, z: 1.95 });
  // the rose window: it glows in the morning sun
  b.cyl(0.62, 0.62, 0.08, glass, { ch: 'glowRose', y: 3.25, z: 2.22, rx: PI / 2 }, 16);
  b.tor(0.64, 0.07, C.gold, { y: 3.25, z: 2.25 }, PI * 2, 4, 16);
  for (let i = 0; i < 8; i++) b.box(0.04, 1.2, 0.04, C.gold, { y: 3.25, z: 2.27, rz: (i / 8) * PI });
  b.sph(0.12, 0xfff6c8, { ch: 'glowRose', y: 3.25, z: 2.28 }, 6, 5);
  // the great door
  b.box(0.9, 1.35, 0.12, C.woodD, { y: 1.05, z: 2.22 });
  b.cyl(0.45, 0.45, 0.12, C.woodD, { y: 1.72, z: 2.22, rx: PI / 2 }, 10);
  b.tor(0.55, 0.07, stD, { y: 1.72, z: 2.27 }, PI, 4, 10);
  for (const x of [-0.6, 0.6]) b.box(0.32, 1.4, 0.04, C.cloth, { x, y: 1.2, z: 2.24, team: true, shade: 0.2 });
  b.box(1.0, 0.12, 0.4, stD, { y: 0.45, z: 2.5 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 10.4 };
}

// De Maanspiegel (Het Maanhof): a silver mirror as big as a house, turning slowly in an arch of thorns on a ring
// of toadstools, catching the moonlight; a silver crescent crowns it.
export function moonMirror() {
  const b = new MB();
  b.cyl(2.45, 2.5, 0.25, M.purpleD, { y: 0.05 }, 18);
  b.cyl(2.0, 2.1, 0.2, M.purple, { y: 0.25 }, 18);
  b.tor(2.05, 0.06, M.silver, { y: 0.36, rx: PI / 2 }, PI * 2, 4, 24);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2 + 0.3;
    toadstool(b, sin(a) * 2.2, cos(a) * 2.2, 0.45 + (i % 3) * 0.25, 0.32 + (i % 2) * 0.12, i % 3 ? M.cap : M.capT, { team: i % 3 === 0 });
  }
  // glowing moon runes on the step
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.box(0.08, 0.04, 0.4, 0xd8b8ff, { ch: 'glowRunes', x: sin(a) * 1.65, y: 0.37, z: cos(a) * 1.65, ry: a });
  }
  // the arch of thorns: two twisted pillars and a half ring
  for (const sx of [-1, 1]) {
    b.cyl(0.3, 0.42, 3.4, M.thorn, { x: sx * 1.85, y: 2.0, z: -0.2 }, 7);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.3, y = 0.8 + i * 0.5;
      b.cone(0.07, 0.38, 0x2c4a28, { x: sx * 1.85 + sin(a) * 0.32, y, z: -0.2 + cos(a) * 0.32, rz: -sin(a) * 1.4, rx: cos(a) * 1.4 }, 4);
    }
    toadstool(b, sx * 1.85, -0.2, 0.25, 0.45, M.cap, { y: 3.6 });
  }
  b.tor(1.85, 0.26, M.thorn, { y: 3.7, z: -0.2 }, PI, 6, 14);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * PI;
    b.cone(0.07, 0.42, 0x2c4a28, { x: cos(a) * 2.1, y: 3.7 + sin(a) * 2.1, z: -0.2, rz: a - PI / 2 }, 4);
  }
  // the mirror: a silver disc that turns slowly and floats a little
  b.pivot('glowSpin', 0, 3.6, -0.2);
  b.cyl(1.45, 1.45, 0.12, M.moon, { ch: 'glowSpin', y: 3.6, z: -0.2, rx: PI / 2 }, 24);
  b.tor(1.5, 0.12, M.silver, { ch: 'glowSpin', y: 3.6, z: -0.2 }, PI * 2, 5, 24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.sph(0.1, M.lilac, { ch: 'glowSpin', x: sin(a) * 1.5, y: 3.6 + cos(a) * 1.5, z: -0.2 }, 5, 4);
  }
  // the silver crescent on top, in the player's colour at its heart
  b.tor(0.55, 0.13, M.silver, { y: 6.35, z: -0.2, rz: -0.5 }, PI * 1.3, 5, 14);
  b.sph(0.18, M.capT, { y: 6.15, z: -0.2, team: true }, 7, 5);
  b.pivot('glow', 0, 7.0, -0.2);
  b.sph(0.12, 0xfff0a8, { ch: 'glow', y: 7.0, z: -0.2 }, 6, 5);
  // lanterns and banners at the front
  for (const sx of [-1, 1]) {
    b.cyl(0.04, 0.05, 1.6, M.silverD, { x: sx * 1.1, y: 1.1, z: 1.6 }, 5);
    b.sph(0.13, M.glow, { ch: 'glowLamp', x: sx * 1.1, y: 1.95, z: 1.6 }, 6, 5);
    b.box(0.04, 0.5, 0.34, C.cloth, { ch: sx < 0 ? 'flag' : 'body', x: sx * 1.1, y: 1.5, z: 1.78, team: true, shade: 0 });
    if (sx < 0) b.pivot('flag', sx * 1.1, 1.5, 1.6); // (one pivot per channel)
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 7.2 };
}

// De Moederboom (De Woudclans): a giant oak with houses and lanterns in its branches, roots as walls around its
// foot and fireflies drifting in its crown.
// De Moederboom, omgehakt (campaign, missie 4): a stump as wide as a house, with the rings of a thousand years on
// its cut, great mossy roots, an axe left behind in it, and under it a faint blue glow: the ley line.
export function motherStump() {
  const b = new MB();
  // the ley line under the roots: cracks of blue light, and one long one running off east
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.4, l = 1.4 + (i % 2) * 0.7;
    b.box(0.16, 0.05, l, 0x7fe0ff, { ch: 'glowRunes', x: sin(a) * (1.6 + l / 2), y: 0.04, z: cos(a) * (1.6 + l / 2), ry: a });
  }
  b.box(0.2, 0.05, 4.2, 0x7fe0ff, { ch: 'glowRunes', x: 3.6, y: 0.05, z: -0.9, ry: PI / 2 - 0.25 });
  // the roots
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.15;
    const p = limb(b, sin(a) * 1.3, 0.75, cos(a) * 1.3, a, 1.9, 1.3, 0.42, 0.22, i % 2 ? W.bark : W.barkD);
    b.ico(0.22, i % 3 ? W.moss : W.mossD, { x: p[0] * 0.92, y: 0.12, z: p[2] * 0.92, sy: 0.55 });
  }
  // the stump, ridged with bark
  b.cyl(1.45, 1.75, 1.3, W.bark, { y: 0.65 }, 14);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2 + 0.3;
    b.cyl(0.13, 0.17, 1.25, W.barkD, { x: sin(a) * 1.55, y: 0.62, z: cos(a) * 1.55, rz: sin(a) * 0.12, rx: -cos(a) * 0.12 }, 5);
  }
  // the cut, with its rings; on one side the wood splintered off when the tree fell
  b.cyl(1.38, 1.38, 0.06, 0xd8b98a, { y: 1.31 }, 14);
  for (const [r, c] of [[1.12, 0xb8955f], [0.82, 0xc4a06a], [0.52, 0xb8955f], [0.24, 0xa8854f]]) b.tor(r, 0.025, c, { y: 1.345, rx: PI / 2 }, PI * 2, 3, 20);
  for (let i = 0; i < 4; i++) {
    const a = -0.9 + i * 0.32;
    b.cone(0.2, 0.55 - i * 0.08, 0xc9a978, { x: sin(a) * 1.25, y: 1.55 - i * 0.03, z: cos(a) * 1.25, rz: sin(a) * 0.2 }, 4);
  }
  // moss on the old bark, and a mushroom or two
  b.ico(0.3, W.moss, { x: -1.5, y: 0.5, z: 0.5, sy: 0.6 });
  b.ico(0.24, W.mossD, { x: 1.2, y: 0.9, z: -1.0, sy: 0.5 });
  b.cyl(0.04, 0.05, 0.2, 0xeee0c8, { x: -1.9, y: 0.1, z: -0.7 }, 5);
  b.sph(0.12, W.berry, { x: -1.9, y: 0.23, z: -0.7, sy: 0.55 }, 7, 4);
  // the axe they left behind
  b.box(0.07, 0.07, 1.0, 0x8a6a42, { x: 0.55, y: 1.62, z: 0.6, rx: -0.9, ry: 0.5 });
  b.box(0.04, 0.3, 0.36, 0xb8c0c8, { x: 0.42, y: 1.38, z: 0.42, rx: -0.9, ry: 0.5 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.7 };
}

// A pile of axes, left in the woodcutters' camp (campaign, missie 4): the Kingdom's arms on the handles, but the steel is
// black and still glows a little at the edge, as only the forges of the Askam make it.
export function axePile() {
  const b = new MB();
  const axes = [[0, 0, 0.3, 0.5], [0.25, 0.15, -0.9, 0.35], [-0.3, 0.1, 1.4, 0.4], [0.1, -0.3, 2.3, 0.3], [-0.15, 0.32, -2.2, 0.55]];
  for (const [x, z, ry, lift] of axes) {
    b.box(0.06, 0.06, 1.0, 0x8a6a42, { x, y: 0.1 + lift * 0.15, z, ry, rx: -lift * 0.3 });
    b.box(0.08, 0.04, 0.12, 0x2f6bff, { x: x + Math.sin(ry) * 0.1, y: 0.12 + lift * 0.15, z: z + Math.cos(ry) * 0.1, ry }); // (the Kingdom's blue band)
    const hx = x + Math.sin(ry) * 0.48, hz = z + Math.cos(ry) * 0.48;
    b.box(0.32, 0.05, 0.2, 0x26221e, { x: hx + Math.cos(ry) * 0.08, y: 0.16 + lift * 0.25, z: hz - Math.sin(ry) * 0.08, ry, metal: 0.6 });
    b.box(0.04, 0.05, 0.2, 0xff7a2a, { ch: 'glowEdge', x: hx + Math.cos(ry) * 0.25, y: 0.16 + lift * 0.25, z: hz - Math.sin(ry) * 0.25, ry });
  }
  b.cyl(0.18, 0.2, 0.3, 0x6b4a2e, { x: 0.45, y: 0.15, z: -0.35 }, 7); // a chopping block
  return { ch: b.build(), rig: 'building', scale: 1, height: 0.7 };
}

// A shade (campaign, missie 5): a shadow without a body. A hooded cloak of tatters over nothing, two pale eyes and
// long grey claws; it floats, and the 'hover' rig lets its tatters flutter. The Vale Schim is bigger, with a pale crown.
function shadeModel(lord) {
  const b = new MB();
  const cl = 0x4a4068, clD = 0x2a2340, pale = 0xdcefff, claw = 0xa8a6ba;
  b.cone(0.46, 1.05, cl, { y: 0.66, shade: 0.4 }, 9);                         // the cloak
  b.cyl(0.47, 0.42, 0.1, clD, { y: 0.17 }, 9);                                // its ragged hem
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    b.cone(0.1, 0.34, clD, { x: Math.sin(a) * 0.38, y: 0.02, z: Math.cos(a) * 0.38, rx: PI }, 4);
  }
  for (const [ch, s] of [['wingL', -1], ['wingR', 1]]) {                       // two long tatters behind, in the wind
    b.pivot(ch, s * 0.16, 1.0, -0.22);
    b.box(0.16, 0.7, 0.03, clD, { ch, x: s * 0.24, y: 0.62, z: -0.32, rz: s * 0.2 });
  }
  b.cyl(0.07, 0.07, 0.05, C.cloth, { y: 1.0, z: 0.27, rx: PI / 2, team: true }, 8); // the clasp of the cloak
  b.sph(0.28, cl, { y: 1.22, sy: 1.15, shade: 0.4 }, 9, 7);                    // the hood
  b.cone(0.13, 0.34, cl, { y: 1.47, z: -0.14, rx: -0.7 }, 6);
  b.sph(0.21, 0x06050a, { y: 1.19, z: 0.1, sy: 1.05 }, 8, 6);                  // nothing inside it
  b.box(0.08, 0.035, 0.03, pale, { ch: 'glowEyes', x: -0.075, y: 1.22, z: 0.29 });
  b.box(0.08, 0.035, 0.03, pale, { ch: 'glowEyes', x: 0.075, y: 1.22, z: 0.29 });
  for (const [ch, s] of [['armR', 1], ['armL', -1]]) {                          // sleeves with claws; the right one strikes
    b.pivot(ch, s * 0.3, 1.02, 0.02);
    b.cyl(0.06, 0.1, 0.56, cl, { ch, x: s * 0.36, y: 0.78, z: 0.1, rz: s * -0.22 }, 6);
    for (const k of [-1, 0, 1]) b.cone(0.022, 0.26, claw, { ch, x: s * 0.42 + k * 0.045, y: 0.42, z: 0.14, rx: PI }, 4);
  }
  if (lord) {
    b.tor(0.2, 0.035, 0xe6e2f2, { y: 1.44, rx: PI / 2 }, PI * 2, 4, 14);       // the pale crown
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      b.cone(0.035, 0.18, 0xe6e2f2, { x: Math.sin(a) * 0.2, y: 1.53, z: Math.cos(a) * 0.2 }, 4);
    }
    b.sph(0.05, pale, { ch: 'glowCrown', y: 1.5, z: 0.2 }, 6, 5);
  }
  return { ch: b.build(), rig: 'hover', scale: lord ? 1.55 : 1.0, height: lord ? 2.6 : 1.6 };
}
export const shade = () => shadeModel(false);
export const shadeLord = () => shadeModel(true);

// A moon mirror of het Maanhof (campaign, missie 5): an oval of silver on a mossy stone. It shows only what is real.
export function mirrorStone() {
  const b = new MB();
  b.cyl(0.85, 1.0, 0.4, 0x8d8a9a, { y: 0.2 }, 8);                              // the stone
  b.cyl(0.88, 0.86, 0.06, 0x5f8a4a, { y: 0.42 }, 8);                           // moss on it
  b.cyl(0.08, 0.11, 0.5, M.silverD, { y: 0.66 }, 6);                           // the stem
  b.tor(0.5, 0.07, M.silver, { y: 1.55, sy: 1.4 }, PI * 2, 5, 22);             // the frame
  b.cyl(0.46, 0.46, 0.04, M.moon, { ch: 'glowMirror', y: 1.55, rx: PI / 2, sz: 1.4 }, 22); // the glass
  for (const s of [-1, 1]) b.cone(0.04, 0.3, M.thorn, { x: s * 0.52, y: 1.1, rz: s * 0.9 }, 4);
  b.tor(0.13, 0.035, M.glow, { ch: 'glowMoon', y: 2.38, rz: -0.6 }, PI * 1.2, 4, 10); // a crescent on top
  toadstool(b, 0.6, 0.5, 0.2, 0.12, M.lilac, { y: 0.4 });
  toadstool(b, -0.55, 0.45, 0.26, 0.14, M.cap, { y: 0.4 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.5 };
}

// A ring of moon mushrooms in het Maanhof (campaign, missie 5): step into it and the court takes you elsewhere. Some
// of them are not there at all.
export function moonRing() {
  const b = new MB();
  b.tor(0.85, 0.05, M.moon, { ch: 'glowRing', y: 0.07, rx: PI / 2 }, PI * 2, 4, 24); // a thin circle of moonlight
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    toadstool(b, Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0.2 + (i % 3) * 0.08, 0.13 + (i % 2) * 0.04, i % 2 ? M.capT : M.lilac);
  }
  b.pivot('glowSpin', 0, 0.7, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * PI * 2;
    b.sph(0.05, M.glow, { ch: 'glowSpin', x: Math.cos(a) * 0.55, y: 0.55 + k * 0.12, z: Math.sin(a) * 0.55 }, 5, 4);
  }
  return { ch: b.build(), rig: 'building', scale: 1, height: 0.7 };
}

// A wooden pier of Emberhaven's harbour (campaign, missie 6): planks on posts out over the water (to -z, north), with
// bollards, a coil of rope and a lantern at its end. Bubbel breaks two of them when he hugs Joris.
export function pier() {
  // (a building is drawn unturned: the deck runs to -z, north, from the shore out over the water)
  const b = new MB();
  for (let i = 0; i < 10; i++) b.box(1.5, 0.08, 0.4, i % 3 ? C.wood : C.woodD, { y: 0.42, z: 0.9 - i * 0.45, rx: (i % 2 ? 0.02 : -0.02) });
  for (const s of [-1, 1]) {
    b.box(0.08, 0.1, 4.6, C.woodD, { x: s * 0.68, y: 0.34, z: -1.15 });
    for (let i = 0; i < 4; i++) b.cyl(0.08, 0.09, 1.9, C.woodD, { x: s * 0.68, y: -0.5, z: 0.6 - i * 1.3 }, 6);
  }
  for (const s of [-1, 1]) b.cyl(0.1, 0.12, 0.3, 0x55504a, { x: s * 0.55, y: 0.6, z: -2.9 }, 6); // bollards
  b.tor(0.16, 0.05, T.rope, { x: -0.35, y: 0.5, z: -0.5, rx: PI / 2 }, PI * 2, 4, 10);
  b.cyl(0.04, 0.04, 1.1, C.woodD, { x: 0.6, y: 1.0, z: -3.25 }, 5);                   // the lantern post
  b.box(0.18, 0.22, 0.18, 0x3a3530, { x: 0.6, y: 1.62, z: -3.25 });
  b.box(0.12, 0.14, 0.12, T.lamp, { ch: 'flame', x: 0.6, y: 1.6, z: -3.25 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.7 };
}

// The old lighthouse on the Koraalpunt (campaign, missie 6): a broken striped tower, its lamp fallen on the rocks.
export function lighthouseRuin() {
  const b = new MB();
  sandFooting(b, 0.95, 8);
  for (let i = 0; i < 2; i++) b.cyl(0.66 - i * 0.04, 0.7 - i * 0.04, 0.85, i % 2 ? T.coralD : T.pearl, { y: 0.6 + i * 0.85 }, 10);
  for (let i = 0; i < 6; i++) { // the jagged top
    const a = (i / 6) * PI * 2;
    b.box(0.32, 0.25 + (i % 3) * 0.22, 0.18, i % 2 ? T.coralD : T.pearl, { x: sin(a) * 0.55, y: 2.15 + (i % 3) * 0.1, z: cos(a) * 0.55, ry: a });
  }
  b.cyl(0.6, 0.6, 0.05, 0x2a2a30, { y: 2.04 }, 10);                                   // dark inside
  b.box(0.3, 0.5, 0.06, 0x2a3440, { y: 0.45, z: 0.7 });                               // the door
  for (const [x, z, r] of [[1.0, 0.5, 0.22], [1.25, -0.3, 0.16], [-0.9, 0.9, 0.2], [0.4, 1.1, 0.14]]) b.ico(r, T.stone, { x, y: r * 0.6, z }); // fallen stones
  b.cyl(0.26, 0.26, 0.45, 0xcfe8f0, { x: -1.0, y: 0.25, z: -0.5, rz: PI / 2 - 0.2, shade: 0 }, 8); // the old lamp room, on its side
  b.cone(0.32, 0.36, T.coral, { x: -1.5, y: 0.3, z: -0.55, rz: PI / 2 + 0.3 }, 8);
  for (const [x, z] of [[0.75, -0.75], [-0.6, -1.0]]) b.cone(0.05, 0.45, T.kelp, { x, y: 0.22, z, rz: 0.2 }, 4); // kelp
  return { ch: b.build(), rig: 'building', scale: 1, height: 2.5 };
}

// The splinter out of Bubbel's tentacle (campaign, missie 6): a shard of the Ember stuck in the sand, still glowing,
// with a mark scratched into it: a star in a circle, with a spyglass through it (the observatory of the court).
export function emberSplinter() {
  const b = new MB();
  b.cyl(0.42, 0.5, 0.06, T.sandD, { y: 0.03 }, 10);
  b.cone(0.16, 0.95, 0xffd98a, { ch: 'glowShard', y: 0.5, rz: 0.25, rx: -0.15 }, 5);
  b.cone(0.09, 0.45, 0xffe9b0, { ch: 'glowShard', x: 0.2, y: 0.2, z: 0.1, rz: -0.6 }, 5);
  b.tor(0.1, 0.018, 0x7a4a20, { x: -0.07, y: 0.42, z: 0.12, rz: 0.25, rx: -0.15 }, PI * 2, 3, 10); // the mark: a circle,
  b.box(0.03, 0.14, 0.02, 0x7a4a20, { x: -0.07, y: 0.42, z: 0.135, rz: 0.25 + PI / 4 });                  // a star,
  b.box(0.03, 0.14, 0.02, 0x7a4a20, { x: -0.07, y: 0.42, z: 0.135, rz: 0.25 - PI / 4 });
  b.box(0.24, 0.025, 0.02, 0x7a4a20, { x: -0.07, y: 0.42, z: 0.14, rz: 0.25 + 0.35 });                    // the spyglass
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.0 };
}

// ---------- Campaign, missie 7: Onder de Askam ----------
// the pale runes of Sibrand's observatory: on his lantern, his gates and the golems he has bound
const PALE = 0xcfe6ff;

// De vuurgeest of the Askam: a living flame with eyes, floating (the 'hover' rig bobs it), little arms of fire.
export function fireSpirit() {
  const b = new MB();
  b.pivot('glow', 0, 0.8, 0);
  b.sph(0.42, S.lava, { ch: 'glow', y: 0.72, sy: 1.15, shade: 0.3 }, 12, 9);                  // the body
  b.sph(0.3, S.lavaL, { ch: 'glow', y: 0.8, z: 0.1, sy: 1.1, shade: 0.2 }, 10, 8);            // its hot heart
  for (let i = 0; i < 5; i++) {                                                                // flames licking up
    const a = (i / 5) * PI * 2;
    b.cone(0.16 - (i % 2) * 0.04, 0.62 + (i % 3) * 0.14, i % 2 ? S.lavaL : S.lava, { ch: 'glow', x: sin(a) * 0.2, y: 1.28 + (i % 3) * 0.05, z: cos(a) * 0.2 - 0.05, rz: sin(a) * 0.3, rx: -cos(a) * 0.3 }, 6);
  }
  b.cone(0.2, 0.75, 0xfff0b0, { ch: 'glow', y: 1.45, z: -0.02 }, 7);                         // the tip, almost white
  b.cone(0.26, 0.5, S.lava, { y: 0.18, rx: PI }, 8);                                           // it tapers off below
  b.sph(0.1, 0xffffff, { x: -0.13, y: 0.92, z: 0.34, sy: 1.3 }, 7, 5);                        // big round eyes
  b.sph(0.1, 0xffffff, { x: 0.13, y: 0.92, z: 0.34, sy: 1.3 }, 7, 5);
  b.sph(0.05, 0x2a1408, { x: -0.13, y: 0.92, z: 0.43 }, 6, 4);
  b.sph(0.05, 0x2a1408, { x: 0.13, y: 0.92, z: 0.43 }, 6, 4);
  b.tor(0.09, 0.025, 0x7a2a08, { y: 0.72, z: 0.38, rz: PI }, PI, 3, 8);                       // a grin
  for (const [ch, s2] of [['armR', 1], ['armL', -1]]) {
    b.pivot(ch, s2 * 0.34, 0.86, 0);
    b.cone(0.09, 0.42, S.lavaL, { ch, x: s2 * 0.5, y: 0.78, z: 0.05, rz: s2 * 1.2 }, 6);
  }
  return { ch: b.build(), rig: 'hover', scale: 1.0, height: 1.7 };
}

// Sibrand's lantern (missie 7): an iron cage on a basalt plinth, pale runes on its bars, and in it, trapped, the fire
// spirit of the Askam.
export function spiritLantern() {
  const b = new MB();
  basaltFooting(b, 3);
  b.cyl(0.75, 0.95, 0.6, S.basalt, { y: 0.4 }, 8);
  b.cyl(0.62, 0.7, 0.18, S.ironD, { y: 0.78 }, 8);                                            // the base of the cage
  for (let i = 0; i < 8; i++) {                                                                // its bars
    const a = (i / 8) * PI * 2;
    b.cyl(0.035, 0.035, 1.5, S.ironD, { x: sin(a) * 0.55, y: 1.6, z: cos(a) * 0.55 }, 5);
    if (i % 2 === 0) b.box(0.05, 0.22, 0.03, PALE, { ch: 'glowRune', x: sin(a) * 0.58, y: 1.6, z: cos(a) * 0.58, ry: a });
  }
  b.cyl(0.4, 0.66, 0.35, S.ironD, { y: 2.5 }, 8);                                             // the roof, a ring to hang it by
  b.cone(0.3, 0.4, S.iron, { y: 2.85 }, 8);
  b.tor(0.16, 0.04, S.iron, { y: 3.15, rx: 0 }, PI * 2, 4, 10);
  b.pivot('glow', 0, 1.55, 0);                                                                 // the spirit inside, small and sad
  b.sph(0.3, S.lava, { ch: 'glow', y: 1.45, sy: 1.2 }, 9, 7);
  b.cone(0.17, 0.5, S.lavaL, { ch: 'glow', y: 1.88 }, 6);
  for (const x of [-0.09, 0.09]) b.sph(0.055, 0xffffff, { ch: 'glow', x, y: 1.55, z: 0.25 }, 5, 4);
  b.box(0.12, 0.02, 0.02, 0x7a2a08, { ch: 'glow', y: 1.4, z: 0.28 });
  b.tor(0.5, 0.03, PALE, { ch: 'glowRune', y: 0.98, rx: PI / 2 }, PI * 2, 3, 16);             // a pale ring of runes round the plinth
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.2 };
}

// An iron gate of Sibrand's (missie 7): bars across a gallery between two basalt posts, a lintel with rivets and a
// pale rune lock in the middle. It is drawn across x; the mission turns it to lie across its gallery.
export function ironGate() {
  const b = new MB();
  const w = 4.6;
  for (const s2 of [-1, 1]) {                                                                  // the posts, sunk into the rock
    b.box(1.1, 3.4, 1.2, S.basaltD, { x: s2 * w, y: 1.5 });
    b.dod(0.6, S.basalt, { x: s2 * (w + 0.4), y: 0.4, z: 0.4 });
    b.dod(0.5, S.basalt, { x: s2 * (w - 0.2), y: 3.2, z: -0.3 });
  }
  b.box(w * 2 + 0.6, 0.4, 0.5, S.ironD, { y: 2.95 });                                        // the lintel
  for (let i = -8; i <= 8; i++) b.sph(0.06, S.iron, { x: i * 0.55, y: 2.95, z: 0.27 }, 5, 4);
  for (let i = -7; i <= 7; i++) {                                                              // the bars, pointed at the foot
    b.cyl(0.07, 0.07, 2.6, i % 2 ? S.iron : S.ironD, { x: i * 0.6, y: 1.55 }, 5);
    b.cone(0.09, 0.25, S.ironD, { x: i * 0.6, y: 0.15, rx: PI }, 5);
  }
  for (const y of [0.9, 2.1]) b.box(w * 2, 0.12, 0.14, S.ironD, { y });                      // cross bars
  b.cyl(0.42, 0.42, 0.14, S.ironD, { y: 1.5, z: 0.12, rx: PI / 2 }, 12);                      // the rune lock
  b.tor(0.32, 0.04, PALE, { ch: 'glowRune', y: 1.5, z: 0.2 }, PI * 2, 3, 14);
  b.box(0.06, 0.36, 0.03, PALE, { ch: 'glowRune', y: 1.5, z: 0.22 });
  b.box(0.36, 0.06, 0.03, PALE, { ch: 'glowRune', y: 1.5, z: 0.22 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 3.4 };
}

// An old mine shaft of the Askam (missie 7), boarded up long ago; a wisp's light finds the way into it.
export function oldShaft() {
  const b = new MB();
  b.sph(0.92, S.basalt, { y: 0.1, sy: 0.7, shade: 0.3 }, 12, 8);
  b.dod(0.36, S.basaltD, { x: -0.66, y: 0.4, z: -0.4 });
  b.dod(0.26, S.basalt, { x: 0.62, y: 0.42, z: -0.46 });
  b.box(0.78, 0.74, 0.5, S.coal, { y: 0.42, z: 0.58 });                                       // the dark mouth
  b.box(0.11, 0.86, 0.13, S.wood, { x: -0.45, y: 0.45, z: 0.84, rz: 0.06 });
  b.box(0.11, 0.8, 0.13, S.wood, { x: 0.45, y: 0.42, z: 0.84, rz: -0.1 });
  b.box(1.06, 0.13, 0.15, S.wood, { y: 0.88, z: 0.84, rz: 0.08 });
  for (const [y, r] of [[0.3, 0.12], [0.55, -0.18], [0.72, 0.05]]) b.box(1.0, 0.1, 0.04, 0x5a4028, { y, z: 0.9, rz: r }); // boards across it
  for (const x of [-0.22, 0.22]) b.box(0.045, 0.045, 0.8, 0x5a4a3a, { x, y: 0.15, z: 1.0 });   // rusty rails
  b.box(0.09, 1.3, 0.09, S.wood, { x: -0.38, y: 1.2, z: -0.12, rz: 0.13 });                   // what is left of the headframe
  b.box(0.09, 0.8, 0.09, S.wood, { x: 0.36, y: 0.9, z: -0.12, rz: -0.5 });
  b.cyl(0.32, 0.32, 0.05, S.ironD, { x: 0.7, y: 0.25, z: -0.6, rz: PI / 2 - 0.3 }, 10);      // its wheel, fallen
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.6 };
}

// A fire basket of the Vale Wacht (missie 7): they stand round Sibrand's cannon towers, at the edge of their light.
export function brazier() {
  const b = new MB();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    b.cyl(0.03, 0.03, 1.0, S.ironD, { x: sin(a) * 0.18, y: 0.48, z: cos(a) * 0.18, rz: sin(a) * 0.3, rx: -cos(a) * 0.3 }, 4);
  }
  b.cyl(0.28, 0.16, 0.2, S.ironD, { y: 1.0 }, 8);
  b.cyl(0.24, 0.24, 0.04, S.coal, { y: 1.1 }, 8);
  b.pivot('flame', 0, 1.25, 0);
  b.cone(0.2, 0.42, S.lava, { ch: 'flame', y: 1.3 }, 6);
  b.cone(0.11, 0.3, S.lavaL, { ch: 'flame', y: 1.32, x: 0.05 }, 5);
  return { ch: b.build(), rig: 'building', scale: 1, height: 1.5 };
}

export function motherTree() {
  const b = new MB();
  footing(b, 2.45, 18);
  // the root walls
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.2;
    let p = [sin(a) * 2.1, 0.1, cos(a) * 2.1];
    p = limb(b, p[0], p[1], p[2], a + PI, 1.15, 1.6, 0.3, 0.24, i % 2 ? W.bark : W.barkD);
    limb(b, p[0], p[1], p[2], a + PI, 0.6, 1.2, 0.24, 0.18, W.bark);
    b.ico(0.2, i % 2 ? W.moss : W.leaf, { x: sin(a) * 2.2, y: 0.3, z: cos(a) * 2.2, sy: 0.6 });
  }
  // the trunk, with a door and a carved face
  b.cyl(0.85, 1.25, 5.2, W.bark, { y: 2.7 }, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.5;
    b.cyl(0.12, 0.2, 4.6, W.barkD, { x: sin(a) * 1.0, y: 2.5, z: cos(a) * 1.0, rz: sin(a) * 0.08, rx: -cos(a) * 0.08 }, 5);
  }
  b.box(0.7, 1.15, 0.2, 0x2a1f18, { y: 0.8, z: 1.18 });
  b.tor(0.38, 0.08, W.barkD, { y: 1.35, z: 1.2 }, PI, 4, 10);
  for (const x of [-0.2, 0.2]) b.sph(0.08, W.amber, { ch: 'glowEye' + (x < 0 ? 'L' : 'R'), x, y: 2.6, z: 0.98 }, 5, 4);
  // the great branches, each carrying a little house and a lantern
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.6;
    let p = limb(b, sin(a) * 0.4, 4.6 + (i % 2) * 0.5, cos(a) * 0.4, a, 1.0, 1.9, 0.34, 0.2, W.bark);
    p = limb(b, p[0], p[1], p[2], a, 0.6, 1.1, 0.2, 0.12, W.bark);
    tips.push(p);
  }
  for (let i = 0; i < 5; i += 2) {
    const [x, y, z] = tips[i];
    b.cyl(0.55, 0.55, 0.1, W.barkD, { x, y: y - 0.55, z }, 8);
    wovenWall(b, 0.34, 0.45, { x, y: y - 0.5, z, n: 7 });
    b.cone(0.5, 0.5, W.moss, { x, y: y + 0.2, z, shade: 0.35 }, 8);
    b.box(0.12, 0.2, 0.04, W.amber, { ch: 'glowWin', x, y: y - 0.3, z: z + 0.35 });
  }
  for (let i = 1; i < 5; i += 2) {
    const [x, y, z] = tips[i];
    b.cyl(0.012, 0.012, 0.4, W.barkD, { x, y: y - 0.25, z }, 3);
    b.sph(0.16, W.amber, { ch: 'glowLamp', x, y: y - 0.55, z, sy: 1.3 }, 6, 5);
  }
  // the crown
  crown(b, 0, 7.6, 0, 2.0);
  crown(b, 1.1, 6.9, 0.6, 1.2, [W.moss, W.leaf, W.mossD]);
  crown(b, -1.0, 7.0, -0.7, 1.25, [W.leaf, W.mossD, W.leaf]);
  crown(b, 0.2, 9.0, -0.2, 1.1);
  b.tor(1.6, 0.08, C.cloth, { y: 6.4, rx: PI / 2, team: true }, PI * 2, 4, 20);
  // fireflies around the crown
  b.pivot('glowSpin', 0, 7.5, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    b.ico(0.07, 0xf6ff9a, { ch: 'glowSpin', x: sin(a) * (2.3 + (i % 3) * 0.3), y: 6.6 + (i % 4) * 0.6, z: cos(a) * (2.3 + (i % 3) * 0.3) }, 0);
  }
  clanBanner(b, -1.9, 1.3, 2.8); // (one waving banner: one pivot per channel)
  for (const x of [-0.9, 0.9]) totem(b, x, 1.8, 1.8, 0.8);
  return { ch: b.build(), rig: 'building', scale: 1, height: 10.0 };
}

// De Grote Vuurtoren (De Getijdenkust): a tower of shells and coral, so high its light shines over the whole map;
// two beams turn around its lamp.
export function greatLighthouse() {
  const b = new MB();
  sandFooting(b, 2.4, 16);
  b.cyl(2.1, 2.3, 0.5, T.stoneD, { y: 0.4 }, 14);
  // coral buttresses and shells around the foot
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.25;
    b.cone(0.42, 2.4, i % 2 ? T.coral : T.coralD, { x: sin(a) * 1.55, y: 1.6, z: cos(a) * 1.55, rx: -cos(a) * 0.25, rz: sin(a) * 0.25 }, 6);
    b.cone(0.16, 0.8, T.coral, { x: sin(a + 0.3) * 1.85, y: 1.1, z: cos(a + 0.3) * 1.85, rx: -cos(a) * 0.6, rz: sin(a) * 0.6 }, 5);
    b.sph(0.34, T.shell, { x: sin(a + 0.5) * 2.0, y: 0.75, z: cos(a + 0.5) * 2.0, sy: 0.5, rx: 0.4, shade: 0.35 }, 8, 5);
  }
  // the tower: rings of pearl and the player's colour
  const n = 7, h = 7.6;
  for (let i = 0; i < n; i++) {
    const r0 = 1.3 - (i / n) * 0.55, r1 = 1.3 - ((i + 1) / n) * 0.55;
    b.cyl(r1, r0, h / n, i % 2 ? C.cloth : T.pearl, { y: 0.65 + h * (i + 0.5) / n, team: i % 2 === 1 }, 12);
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, y = 1.0 + (i / 18) * 6.6, r = 1.3 - ((y - 0.65) / h) * 0.55;
    b.sph(0.12, i % 3 ? T.shellD : T.pink, { x: sin(a) * r, y, z: cos(a) * r, sy: 0.6 }, 5, 4);
  }
  for (const y of [2.2, 3.8, 5.4]) b.box(0.18, 0.42, 0.06, 0x2a3440, { y, z: 1.27 - (y / h) * 0.55 });
  b.box(0.55, 0.9, 0.08, 0x2a3440, { y: 1.05, z: 1.33 });
  b.tor(0.3, 0.06, T.coralD, { y: 1.5, z: 1.35 }, PI, 4, 10);
  // the gallery and the lamp
  b.cyl(1.05, 0.85, 0.22, T.driftD, { y: 8.35 }, 12);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2;
    b.box(0.05, 0.36, 0.05, T.driftD, { x: sin(a) * 1.0, y: 8.62, z: cos(a) * 1.0 });
  }
  b.tor(1.0, 0.04, T.driftD, { y: 8.8, rx: PI / 2 }, PI * 2, 4, 20);
  b.cyl(0.6, 0.6, 1.1, 0xcfe8f0, { y: 9.0, shade: 0 }, 12);
  b.pivot('flame', 0, 9.0, 0);
  b.sph(0.42, T.lamp, { ch: 'flame', y: 9.0 }, 10, 8);
  b.cone(0.8, 0.9, T.coral, { y: 10.0 }, 12);
  b.sph(0.14, C.gold, { y: 10.55 }, 6, 5);
  // two beams turn around the lamp
  b.pivot('beam', 0, 9.0, 0);
  for (const s of [-1, 1]) b.box(0.14, 0.26, 4.2, 0xfff2b0, { ch: 'beam', y: 9.0, z: s * 2.5, shade: 0 });
  return { ch: b.build(), rig: 'building', scale: 1, height: 10.6 };
}

// Het Hart van de Askam (Het Smidsvolk): a forge in the shape of a little volcano. In its crater beats a heart of
// lava; lava runs down its flanks, chains hold it to iron posts, and its chimneys smoke.
export function askamHeart() {
  const b = new MB();
  basaltFooting(b, 5);
  // the volcano
  b.cyl(1.0, 2.35, 3.6, S.basalt, { y: 2.0 }, 12);
  b.cyl(0.85, 1.05, 0.5, S.basaltD, { y: 4.0 }, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.2;
    b.dod(0.45 + (i % 3) * 0.1, i % 2 ? S.basalt : S.basaltD, { x: sin(a) * 2.2, y: 0.45, z: cos(a) * 2.2, sy: 0.7 });
  }
  // lava running down the flanks
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.5;
    b.box(0.16, 3.2, 0.07, S.lava, { ch: 'glowLava', x: sin(a) * 1.68, y: 2.3, z: cos(a) * 1.68, ry: a, rx: -0.36, order: 'YXZ' });
  }
  // the heart: a ball of lava that beats in the crater
  b.pivot('glow', 0, 4.55, 0);
  b.sph(0.72, S.lavaL, { ch: 'glow', y: 4.55 }, 12, 9);
  b.tor(0.78, 0.09, S.brass, { y: 4.55, rx: PI / 2 }, PI * 2, 5, 18);
  b.tor(0.78, 0.07, S.brass, { y: 4.55 }, PI * 2, 5, 18);
  b.tor(0.9, 0.1, C.cloth, { y: 4.25, rx: PI / 2, team: true }, PI * 2, 4, 18);
  // the forge in front: a glowing mouth and an anvil
  b.box(1.4, 1.2, 0.6, S.brick, { y: 0.75, z: 2.0 });
  b.box(0.9, 0.7, 0.1, S.soot, { y: 0.65, z: 2.31 });
  b.pivot('glowFire', 0, 0.6, 2.36);
  b.sph(0.32, S.lava, { ch: 'glowFire', y: 0.6, z: 2.36, sy: 0.7 }, 9, 6);
  b.box(0.5, 0.2, 0.26, S.iron, { x: 1.2, y: 0.55, z: 2.15 });
  b.box(0.22, 0.3, 0.18, S.ironD, { x: 1.2, y: 0.32, z: 2.15 });
  // chimneys
  const tops = [chimney(b, -1.5, -1.2, 4.6, 0.34), chimney(b, 1.6, -0.9, 3.8, 0.28)];
  // iron posts with chains up to the crater
  for (const [x, z] of [[-2.1, 1.4], [2.1, 1.4], [-2.0, -2.0], [2.0, -1.9]]) {
    b.cyl(0.12, 0.16, 1.4, S.ironD, { x, y: 0.8, z }, 6);
    b.cone(0.15, 0.3, S.brass, { x, y: 1.65, z }, 6);
    const tx = x * 0.42, tz = z * 0.42, ty = 3.9;
    for (let i = 0; i < 6; i++) {
      const f = (i + 0.5) / 6;
      b.tor(0.1, 0.03, S.iron, { x: x + (tx - x) * f, y: 1.5 + (ty - 1.5) * f, z: z + (tz - z) * f, ry: Math.atan2(tx - x, tz - z), rx: i % 2 ? 0 : PI / 2 }, PI * 2, 3, 8);
    }
  }
  // a big cog on the side and banners
  b.pivot('spin', 2.05, 1.6, 0.6);
  cog(b, 'spin', 2.05, 1.6, 0.6, 0.55);
  smithBanner(b, -1.0, 2.3, 2.6); // (one waving banner: one pivot per channel)
  return { ch: b.build(), rig: 'building', scale: 1, height: 5.4, smoke: tops, sparks: [[0, 5.2, 0], [0, 0.9, 2.5]] };
}

export const MODEL_FACTORIES = {
  peasant, swordsman, bowman, knight, champion, swanknight: swanKnight,
  priest, apprentice, magetower: mageTower, spark, scarecrow, runeguardian: runeGuardian, belltower: bellTower, fire: fireBolt, archmage, stargazer, altar,
  thornprince: thornPrince, owlseer: owlSeer, moonaltar: moonAltar, bigHammer, meteorRock, starRock,
  wisp, thornknight: thornKnight, mirrordancer: mirrorDancer, mothrider: mothRider, twilightqueen: twilightQueen,
  dewfairy: dewFairy, dreamweaver: dreamWeaver, dreamgarden: dreamGarden,
  mushroomring: mushroomRing, mushroompalace: mushroomPalace, silverweave: silverWeave, lanternhouse: lanternHouse, thorncourt: thornCourt, cocoonnursery: cocoonNursery,
  fairyring: fairyRing, moontower: moonTower, bolt: moonBolt,
  bandit: () => bandit(false), brute: () => bandit(true), troll, tollChest, wishingwell: wishingWell, cursedFrog,
  dragon, dragonsky: dragonSky, youngdragon: youngDragon, campDragon: dragonNest, dragonEgg, wolf, werewolf, giantfrog: giantFrog, boar, campFrog: frogPond, campBoar: boarWallow,
  merchant, lootBag, keep, castle, blacksmith, farm, barracks, tower, swanpond: swanPond, mine: goldMine, leytower: leyTower, leychalice: leyChalice,
  woodcutter, berserker, spearthrower, boarrider, druid, boarmaster, spear: spearBolt, seed: seedBolt,
  clanhall: clanHall, greathall: greatHall, roothut: rootHut, warcamp: warCamp, boarpen: boarPen, druidgrove: druidGrove, ancestortree: ancestorTree,
  druidbear, druidowl, shaman, mossgiant, elder, falconer, treant, spiritwolf, falcon, spiritboar, beetotem: beeTotem,
  tannery, oaktotem: oakTotem, starroot: starRoot, nut: nutBolt, bramble, sprout, roots2: () => growRoots(2), roots3: () => growRoots(3), roots4: () => growRoots(4),
  scaffold2: () => scaffold(2), scaffold3: () => scaffold(3), scaffold4: () => scaffold(4),
  campBandit: banditCamp, campWolf: wolfDen, arrow, rally: rallyFlag,
  netfisher, shellguard, harpooner, crabrider, siren, kraken, tidelord, stormwitch, merqueen, tentacle, harpoon: harpoonBolt, bubble: bubbleBolt,
  shellhall: shellHall, pearlpalace: pearlPalace, nethut: netHut, tidepool: tidePool, coralcave: coralCave, seashrine: seaShrine,
  shipyard, lighthouse, starshell: starShell,
  miner, hammerhand, fusethrower, minecart, lavasmith, steamgolem, firebeard, kettlemaster, minecountess, bomb: bombBolt, cannonball: cannonBall, ember: emberBolt,
  greatforge: greatForge, blastfurnace: blastFurnace, steambrewery: steamBrewery, foundry, boilerhouse: boilerHouse, ancestorhall: ancestorHall,
  grindery, cannontower: cannonTower, starforge: starForge, tunnel: tunnelEntrance, lavaBomb, steamcannon, irongiant, rock: caveRock,
  // the wonders (#59), and a scaffold and roots their size
  cathedral, moonmirror: moonMirror, mothertree: motherTree, motherstump: motherStump, axepile: axePile, shade, shadelord: shadeLord, mirrorstone: mirrorStone, moonring: moonRing, bubbel, pier, lighthouseruin: lighthouseRuin, splinter: emberSplinter, greatlighthouse: greatLighthouse, askamheart: askamHeart,
  firespirit: fireSpirit, spiritlantern: spiritLantern, irongate: ironGate, oldshaft: oldShaft, brazier,
  ashwing, asgier, valebanner: valeBanner, sibrand, exsibrand: () => sibrand(true), citadel, teapot, otto, valeward: valeWard, valecrown: valeCrown, emberheart: emberHeart, pactstone: pactStone,
  scaffold5: () => scaffold(5), roots5: () => growRoots(5),
};
