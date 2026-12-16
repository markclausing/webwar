// Rendering of the world: instanced animated models, effects, bars, lighting, camera.
import * as THREE from '../../vendor/three.module.min.js';
import { MODEL_FACTORIES } from './models.js';
import { Halos, SpellCircles, FX_LEVELS, Mist } from './fx.js';
import { WeatherFx } from './weather.js';
import { weatherAt } from '../weather.js';
import { makeEntityMaterial, shared, gradeColor, setGrade, lookOn } from './materials.js';
import { buildTerrain, buildTrees, buildDecor } from './terrain.js';
import { WATER_Y } from '../map.js';
import { PLAYER_COLORS, DAY_LENGTH, BUILDINGS, UPGRADES } from '../config.js';
import { footprint } from '../rules.js';
import { dayPhase, nightAt, fullMoonAt, bloomLeft } from '../daynight.js';
import { FACTIONS } from '../factions/index.js';
import { lerpAngle, clamp, lerp, smoothstep, RNG } from '../util.js';
import { landscapeOf } from '../landscapes.js';
import { access, CAPTIONS } from '../access.js';

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _l = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const WP_MAX = 240;
const WP_COLORS = [[0.36, 1, 0.42], [1, 0.33, 0.25], [1, 0.85, 0.35], [0.45, 0.75, 1]]; // move, attack, work, patrol
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), _c2 = new THREE.Color();
const TEAM = PLAYER_COLORS.map((h) => new THREE.Color(h));
// glow and trail colour of magic projectiles
// Each spell's signature: a rune circle under the caster (c, radius r) and a flash of light (f, size fs) where it hits.
// sx/sz on an event = the caster of a single-target spell.
const SPELL_FX = {
  slam: { c: 0xffd36a, r: 2.4, f: 0xfff0b0, fs: 5 },
  bless: { c: 0xfff2a0, r: 2.8, f: 0xfff8c0, fs: 4 },
  moonwell: { c: 0xcfe6ff, r: 2.8, f: 0xd8ecff, fs: 4 },
  starfall: { c: 0xcfe6ff, r: 2.6, f: 0xffffff, fs: 5 },
  veil: { c: 0x9a7ad8, r: 2.2 },
  thornshield: { c: 0x6fb04a, r: 2.4, f: 0xb8ff8a, fs: 3 },
  fireball: { c: 0xff8a2a, r: 1.3, f: 0xffb060, fs: 2 },
  ringbell: { c: 0xffd34d, r: 3.2, f: 0xfff0a0, fs: 5 },
  dawn: { c: 0xffd34d, r: 4, f: 0xfff6c0, fs: 9 },
  eternalnight: { c: 0x7b4fb5, r: 4, f: 0xb48aff, fs: 7 },
  mirror: { c: 0xd8c8ff, r: 1.8, f: 0xffffff, fs: 3 },
  teleport: { f: 0xd8ecff, fs: 4 },
  potion: { f: 0xff6a6a, fs: 2 },
  tamed: { c: 0x9fd86a, r: 1.4, f: 0xd8ffb0, fs: 3 },
  levelup: { c: 0xffe27a, r: 1.6, f: 0xfff0a0, fs: 4 },
  impact: { f: 0xffc070, fs: 8 },
  tidesong: { c: 0x7fe0e0, r: 3.5, f: 0xcff8ff, fs: 3 },
  tidalwave: { c: 0x6fd0ff, r: 1.6, f: 0xbfefff, fs: 3 },
  bubbleshield: { c: 0x9fe0ff, r: 2, f: 0xdff6ff, fs: 3 },
  maelstrom: { c: 0x2f8fd0, r: 4, f: 0x9fe0ff, fs: 6 },
  lightning: { c: 0xbfe6ff, r: 1.2, f: 0xe8f6ff, fs: 3 },
  springtide: { c: 0x5fc8f0, r: 1.4, f: 0xbfefff, fs: 3 },
  tidespring: { c: 0x7fe0e0, r: 3, f: 0xcff8ff, fs: 4 },
  lure: { c: 0xf0c8ff, r: 1.6, f: 0xfff0ff, fs: 3 },
  deepcall: { c: 0x2f6fa0, r: 3, f: 0x9fe0ff, fs: 7 },
};
const EFFECT_FX = { heal: { c: 0xfff2a0, f: 0xfff8c0 }, slow: { c: 0xb99ae0, f: 0xd8c8ff }, root: { c: 0x6fb04a, f: 0xb8ff8a }, sleep: { c: 0xe6d2ff, f: 0xf4eaff } };
const PROJ_GLOW = { bolt: { color: 0xb8d8ff, size: 1.1 }, spark: { color: 0xfff0a0, size: 1.0 }, fire: { color: 0xff8a2a, size: 1.8 }, seed: { color: 0xc8f07a, size: 0.9 }, bubble: { color: 0x9fe0ff, size: 1.0 },
  bomb: { color: 0xffb050, size: 0.6 }, ember: { color: 0xff7a2a, size: 0.9 } };
const WHITE = new THREE.Color(1, 1, 1);
const FOAM = { r: 0.92, g: 0.98, b: 1 }, SEA = { r: 0.45, g: 0.8, b: 1 }, DEEP_SEA = { r: 0.18, g: 0.45, b: 0.75 };
const NOTE = { r: 0.98, g: 0.82, b: 1 }, ZAP = { r: 0.85, g: 0.95, b: 1 };
const DUST_C = { r: 0.54, g: 0.48, b: 0.4 }; // (Aardbeving, #121)
const STEAM = { r: 0.86, g: 0.88, b: 0.92 }, SOOT = { r: 0.36, g: 0.34, b: 0.33 }, SPARK = { r: 1, g: 0.72, b: 0.28 }, SPARK_BLUE = { r: 0.65, g: 0.9, b: 1 };
const LAVA_C = { r: 1, g: 0.45, b: 0.1 }, EMBER_C = { r: 1, g: 0.78, b: 0.35 }; // (#58: the Lavaspleet, Smeedvuur)
const LEY_C = { r: 0.5, g: 0.9, b: 1 }, SPORE = { r: 0.85, g: 0.95, b: 0.45 }, BEE_Y = { r: 1, g: 0.82, b: 0.15 }, BEE_K = { r: 0.15, g: 0.1, b: 0.05 }, ROPE = { r: 0.85, g: 0.75, b: 0.5 };

// ---------- instanced model with animated channels ----------
class InstModel {
  constructor(scene, def, mat, glowMat, cap, shadow) {
    this.scene = scene; this.def = def; this.mat = mat; this.glowMat = glowMat; this.shadow = shadow;
    this.chs = Object.keys(def.ch).map((name) => {
      const c = def.ch[name], p = c.pivot;
      return {
        name, geo: c.geo, glow: name === 'flame' || name.startsWith('glow'),
        pre: new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]),
        post: new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]),
        mesh: null, flash: null, up: null,
      };
    });
    this.n = 0;
    this.overflow = false;
    this.alloc(cap);
  }
  alloc(cap) {
    this.cap = cap;
    for (const c of this.chs) {
      if (c.mesh) { this.scene.remove(c.mesh); c.mesh.dispose(); }
      c.flash = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      c.flash.setUsage(THREE.DynamicDrawUsage);
      c.geo.setAttribute('iFlash', c.flash);
      c.up = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
      c.up.setUsage(THREE.DynamicDrawUsage);
      c.geo.setAttribute('iUp', c.up);
      const m = new THREE.InstancedMesh(c.geo, c.glow ? this.glowMat : this.mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = this.shadow && !c.glow;
      m.receiveShadow = true;
      m.name = this.def.name || '';
      m.count = 0;
      this.scene.add(m);
      c.mesh = m;
    }
  }
  begin() { this.n = 0; }
  push(base, color, flash, poser, st, up = null) {
    if (this.n >= this.cap) { this.overflow = true; return; }
    const i = this.n++;
    for (const c of this.chs) {
      const r = poser ? poser(c.name, st, _l) : 0;
      if (r === -1) c.mesh.setMatrixAt(i, _zero);
      else if (r === 1) { _m2.multiplyMatrices(base, c.pre).multiply(_l).multiply(c.post); c.mesh.setMatrixAt(i, _m2); }
      else c.mesh.setMatrixAt(i, base);
      c.mesh.instanceColor.setXYZ(i, color.r, color.g, color.b);
      c.flash.setX(i, flash);
      c.up.setXY(i, up ? up.w : 0, up ? up.a : 0);
    }
  }
  end() {
    const n = this.n;
    for (const c of this.chs) {
      c.mesh.count = n;
      // an empty model is skipped entirely (no draw state, no uploads); otherwise only the used part is sent
      c.mesh.visible = n > 0;
      if (!n) continue;
      upload(c.mesh.instanceMatrix, n * 16);
      upload(c.mesh.instanceColor, n * 3);
      upload(c.flash, n);
      upload(c.up, n * 2);
    }
    if (this.overflow) { this.overflow = false; this.alloc(this.cap * 2); }
  }
}
function upload(attr, len) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, len);
  attr.needsUpdate = true;
}

// ---------- animation ----------
function swingCurve(s) {
  if (s < 0.4) { const t = s / 0.4; return -2.5 * t * t * (3 - 2 * t); }
  if (s < 0.58) return lerp(-2.5, -0.35, (s - 0.4) / 0.18);
  return lerp(-0.35, 0, (s - 0.58) / 0.42);
}
const ST = { legA: 0, armR: 0, armL: 0, carry: null, time: 0, ph: 0, flame: 1, spin: 0, flap: 0, roll: 0 };
function poser(ch, st, out) {
  switch (ch) {
    case 'body': return 0;
    case 'legL': case 'legFL': case 'legBR': out.makeRotationX(st.legA); return 1;
    case 'legR': case 'legFR': case 'legBL': out.makeRotationX(-st.legA); return 1;
    case 'armR': out.makeRotationX(st.armR); return 1;
    case 'armL': out.makeRotationX(st.armL); return 1;
    case 'glow': { const p = 1 + Math.sin(st.time * 4 + st.ph) * 0.12; out.makeScale(p, p, p); return 1; }
    case 'wingL': out.makeRotationZ(st.flap); return 1;
    case 'wingR': out.makeRotationZ(-st.flap); return 1;
    case 'carryGold': return st.carry === 'gold' ? 0 : -1;
    case 'carryWood': return st.carry === 'wood' ? 0 : -1;
    case 'flag': out.makeRotationY(Math.sin(st.time * 3.2 + st.ph) * 0.35); return 1;
    case 'spin': out.makeRotationZ(st.time * 1.8 + st.ph); return 1;
    case 'bell': out.makeRotationX(Math.sin(st.time * 2.2 + st.ph) * (st.bell || 0.08)); return 1;
    case 'glowSpin': out.makeRotationY(st.time * 1.2 + st.ph); out.setPosition(0, Math.sin(st.time * 2 + st.ph) * 0.12, 0); return 1;
    case 'beam': out.makeRotationY(st.time * 0.9 + st.ph); return 1; // the lighthouse's turning beam
    case 'wheelF': case 'wheelB': out.makeRotationX(st.roll); return 1; // the mine cart's wheels roll as it rides
    case 'flame': {
      const f = st.flame;
      out.makeScale(1 + Math.sin(st.time * 9 + st.ph) * 0.12, f, 1 + Math.cos(st.time * 11) * 0.12);
      return 1;
    }
  }
  return 0;
}

// ---------- particles ----------
class Particles {
  constructor(scene, cap = 900) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.cap = cap;
    this.p = [];
  }
  add(x, y, z, vx, vy, vz, life, size, color, grav = -9, drag = 0.98) {
    if (this.p.length >= this.cap) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, life, max: life, size, r: color.r, g: color.g, b: color.b, grav, drag, rot: Math.random() * 6 });
  }
  burst(x, y, z, { n = 8, color = 0xffffff, speed = 3, up = 2, life = 0.6, size = 0.08, grav = -9, spread = 0.2, drag = 0.97, vary = 0.25 } = {}) {
    const base = _c.set(color);
    const r0 = base.r, g0 = base.g, b0 = base.b;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
      const k = 1 - vary / 2 + Math.random() * vary;
      this.add(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread,
        Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s, life * (0.6 + Math.random() * 0.6),
        size * (0.6 + Math.random() * 0.8), { r: r0 * k, g: g0 * k, b: b0 * k }, grav, drag);
    }
  }
  update(dt) {
    const P = this.p;
    let n = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.grav * dt;
      p.vx *= p.drag; p.vz *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; }
      p.rot += dt * 4;
      P[n++] = p;
      const t = p.life / p.max;
      const s = p.size * Math.min(1, t * 3);
      _q.setFromAxisAngle(_v.set(0.3, 1, 0.2).normalize(), p.rot);
      _m.compose(_v.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
      this.mesh.setMatrixAt(n - 1, _m);
      this.mesh.instanceColor.setXYZ(n - 1, p.r, p.g, p.b);
    }
    P.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- camera ----------
export class CameraRig {
  constructor(cam, map) {
    this.cam = cam; this.map = map;
    this.tx = 48; this.tz = 48; this.dist = 24; this.minD = 11; this.maxD = 58;
    this.gy = 1; this.shakeT = 0; this.shakeA = 0;
    this.vx = 0; this.vz = 0;
    this.yaw = 0;        // looking from the south; a cut-scene (#33) may circle round
    this.pitchOv = null; // a cut-scene's own angle (null: the one for this zoom)
  }
  jump(x, z) { this.tx = x; this.tz = z; this.clampT(); }
  pan(dx, dz) { this.tx += dx; this.tz += dz; this.clampT(); }
  zoom(f) { this.dist = clamp(this.dist * f, this.minD, this.maxD); }
  shake(a) { if (access.calm) return; this.shakeA = Math.max(this.shakeA, a); this.shakeT = 0.4; } // (#35: not when asked for calm)
  clampT() {
    const N = this.map.size;
    this.tx = clamp(this.tx, 2, N - 2);
    this.tz = clamp(this.tz, 4, N + 2);
  }
  // steeper as you zoom out; beyond the old limit (42) it tilts further towards an overview
  pitch() { return this.pitchOv ?? this.pitchAt(this.dist); }
  pitchAt(d) { return 0.9 + 0.2 * clamp((d - 11) / 31, 0, 1) + 0.14 * clamp((d - 42) / 16, 0, 1); }
  update(dt) {
    if (Math.abs(this.vx) + Math.abs(this.vz) > 0.01) {
      this.pan(this.vx * dt, this.vz * dt);
      const k = Math.pow(0.02, dt);
      this.vx *= k; this.vz *= k;
    }
    const h = Math.max(0, this.map.heightAt(this.tx, this.tz));
    this.gy += (h - this.gy) * Math.min(1, dt * 4);
    const p = this.pitch();
    let ox = 0, oz = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * (this.shakeT / 0.4);
      ox = (Math.random() - 0.5) * a; oz = (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    const back = this.dist * Math.cos(p);
    this.cam.position.set(this.tx + ox + (this.yaw ? Math.sin(this.yaw) * back : 0), this.gy + this.dist * Math.sin(p), this.tz + (this.yaw ? Math.cos(this.yaw) * back : back) + oz);
    this.cam.lookAt(this.tx + ox, this.gy, this.tz + oz);
  }
}

// ---------- main view ----------
export const FLASH_COLORS = [0xfff0a0, 0xffb08a]; // own / enemy ultimate
const ALLY_RING = 0x4ab8ff; // selection ring of a teammate's unit or building

export class View {
  constructor(renderer, scene, camera, world, pid, opts) {
    TEAM.forEach((c, i) => c.set(PLAYER_COLORS[i])); // (the colour-blind colours may have been switched since, #35)
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.world = world; this.map = world.map; this.pid = pid; this.opts = opts;
    this.quality = opts.quality;
    this.shadows = opts.quality !== 'low' && opts.shadows !== false;
    this.mat = makeEntityMaterial({ rim: 1 }); // (units and buildings: a rim of sky light on Middel and Hoog, #137)
    this.glowMat = makeEntityMaterial({ glow: true });
    this.models = {};
    this.visible = [];
    this.selection = new Set();
    this.hover = 0;
    this.showAllBars = false;
    this.time = 0;
    this.texts = [];
    this.fallingTrees = [];
    this.fallers = [];          // hammers, meteors and stars on their way down
    this.sleepers = new Map();  // unit id -> time its sleep ends (for the Zzz)
    this.talker = 0;            // the unit speaking in a mission (#33): it talks with its hands
    this.cinema = false;        // a cut-scene: no health bars or selection rings (#33)
    this.redMoon = 0; this.redMoonT = 0; // a mission's full moon turning silver-red (#60), 0..1
    this.beam = null;           // a mission's thin beam of light from the sky (#60)
    this.drain = null;          // a mission's ley line being drained: stardust flowing away from { x, z } to { tx, tz } (#61)
    this.drains = [];           // stardust streaming all the way from { x, z } into { tx, ty, tz } (missie 9: the towers feed the crown)
    this.dome = null;           // a mission's shield: a dome of pale light round { x, z } (missie 9)
    this.swarms = [];           // bee swarms: { x, z, r, end }
    this.whirls = [];           // Draaikolk: { x, z, r, end }
    this.floods = [];           // Springvloed: { x, z, r, end }
    this.fissures = [];         // Lavaspleet: { x, z, dx, dz, len, w, end }
    this.smokes = [];           // Rookwolk: { x, z, r, end }
    this.quakes = [];           // Aardbeving: { x, z, r, end, next }
    this.herds = [];            // the Wilde Kudde running: { x, z, tx, tz, w, dur, t, color }
    this.shifting = new Map();  // druid id -> time it has changed shape (leaves swirl round it)
    this.woke = new Set();      // trees that walk about as woudwachters (no stump where they stood)
    this.shakingTrees = new Map();
    this.fireT = 0;
    this.sparkT = 0;
    this.rng = new RNG(7);
  }

  init(fog) {
    this.fog = fog;
    const S = this.scene, q = this.quality;
    // lights
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6a7a3a, 1.25);
    S.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
    this.sunDir = new THREE.Vector3(-0.55, 1, 0.42).normalize();
    if (this.shadows) {
      this.sun.castShadow = true;
      const sz = q === 'high' ? 2048 : 1024;
      this.sun.shadow.mapSize.set(sz, sz);
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.02;
      this.sun.shadow.camera.near = 1;
      this.sun.shadow.camera.far = 120;
    }
    S.add(this.sun); S.add(this.sun.target);
    this.land = landscapeOf(this.map.landscape);
    this.bg = new THREE.Color(this.land.light.bg);
    S.background = this.bg;
    S.fog = new THREE.Fog(this.land.light.bg, 55, 110);

    const t = buildTerrain(this.map, S);
    this.terrain = t.mesh; this.water = t.water;
    this.trees = buildTrees(this.map, S, q);
    for (const tr of this.world.trees) if (tr.wood <= 0) this.hideTree(tr.i, true);
    this.decor = buildDecor(this.map, S, q, this.world.grid);

    const shadow = this.shadows;
    const caps = { peasant: 48, swordsman: 48, bowman: 48, knight: 32, champion: 4, swanknight: 24, swanpond: 6, wisp: 48, thornknight: 48, mirrordancer: 48, mothrider: 24, twilightqueen: 4,
      mushroomring: 6, lanternhouse: 24, thorncourt: 8, cocoonnursery: 6, fairyring: 12, moontower: 12, bolt: 64, bandit: 12, brute: 4, troll: 4, tollChest: 4, wishingwell: 4, cursedFrog: 6, dragon: 2, dragonsky: 2, youngdragon: 8, campDragon: 2, dragonEgg: 4, leytower: 6, leychalice: 6, wolf: 12, werewolf: 12,
      priest: 24, apprentice: 24, scarecrow: 16, runeguardian: 12, belltower: 4, archmage: 4, stargazer: 4, thornprince: 4, owlseer: 4, altar: 4, moonaltar: 4, fire: 16, bigHammer: 2, meteorRock: 2, starRock: 6, dewfairy: 24, dreamweaver: 24, magetower: 4, dreamgarden: 4, spark: 48, merchant: 2, lootBag: 12, keep: 6, castle: 4, blacksmith: 4, mushroompalace: 4, silverweave: 4, farm: 24, barracks: 8, tower: 12, mine: 6, scaffold2: 8, scaffold3: 4, scaffold4: 2,
      campBandit: 4, campWolf: 4, campFrog: 4, campBoar: 4, giantfrog: 12, boar: 12, arrow: 64, rally: 24,
      woodcutter: 48, berserker: 48, spearthrower: 48, boarrider: 24, druid: 24, boarmaster: 4, spear: 64, seed: 32,
      clanhall: 6, greathall: 4, roothut: 24, warcamp: 8, boarpen: 6, druidgrove: 4, ancestortree: 4, tannery: 4, oaktotem: 12, starroot: 6,
      nut: 48, bramble: 96, sprout: 8, roots2: 8, roots3: 4, roots4: 2,
      druidbear: 16, druidowl: 12, shaman: 24, mossgiant: 12, elder: 4, falconer: 4, treant: 12, spiritwolf: 12, falcon: 4, spiritboar: 16, beetotem: 12,
      netfisher: 48, shellguard: 48, harpooner: 48, crabrider: 24, siren: 24, kraken: 4, tidelord: 4, stormwitch: 4, merqueen: 4, tentacle: 16, harpoon: 64, bubble: 32,
      shellhall: 6, pearlpalace: 4, nethut: 24, tidepool: 8, coralcave: 4, seashrine: 4, shipyard: 4, lighthouse: 12, starshell: 6,
      miner: 48, hammerhand: 48, fusethrower: 48, minecart: 24, lavasmith: 24, steamgolem: 12, firebeard: 4, kettlemaster: 4, minecountess: 4, bomb: 64, cannonball: 32, ember: 32,
      greatforge: 6, blastfurnace: 4, steambrewery: 24, foundry: 8, boilerhouse: 4, ancestorhall: 4, grindery: 4, cannontower: 12, starforge: 6, tunnel: 10, lavaBomb: 10, steamcannon: 8, irongiant: 4, rock: 12,
      cathedral: 4, moonmirror: 4, mothertree: 4, greatlighthouse: 4, askamheart: 4, scaffold5: 4, roots5: 4 }; // (the wonders, #59)
    this.defs = {};
    for (const k in MODEL_FACTORIES) {
      const def = MODEL_FACTORIES[k]();
      this.defs[k] = def;
      def.name = k;
      this.models[k] = new InstModel(S, def, this.mat, this.glowMat, caps[k] || 16, shadow && k !== 'arrow');
    }

    // selection rings / hero aura / bars
    const ringGeo = new THREE.RingGeometry(0.86, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = this.makeInst(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), 200);
    this.rings.renderOrder = 2;
    const auraGeo = new THREE.CircleGeometry(1, 28);
    auraGeo.rotateX(-Math.PI / 2);
    this.auras = this.makeInst(auraGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), 8);
    const barGeo = new THREE.PlaneGeometry(1, 1);
    const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true });
    this.barsBg = this.makeInst(barGeo, barMat, 300); this.barsBg.renderOrder = 10;
    this.barsFg = this.makeInst(barGeo, barMat.clone(), 300); this.barsFg.renderOrder = 11;

    this.particles = new Particles(S, q === 'low' ? 400 : 900);
    // light effects (#19, #47): fewer or none on low quality
    this.fxq = FX_LEVELS[q] || FX_LEVELS.medium;
    this.puffRate = q === 'low' ? 0.4 : q === 'high' ? 1.2 : 1; // chimney smoke and steam (Het Smidsvolk)
    this.halos = new Halos(S, this.fxq.halos);
    this.circles = new SpellCircles(S, this.fxq.circles);
    this.flashes = [];
    this.fireflies = [];
    this.mist = new Mist(S, this.map, this.land.light.mist ? this.fxq.mist : 0);
    this.weather = new WeatherFx(S, q, this.opts.weather !== false);
    this.wx = { amount: 0, kind: 'clear', storm: false };
    this.onThunder = null;
    // ring effects pool
    this.fxRings = [];
    const fxGeo = new THREE.RingGeometry(0.8, 1.0, 40);
    fxGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false; m.renderOrder = 3;
      S.add(m);
      this.fxRings.push({ mesh: m, t: 0, life: 0, r0: 0, r1: 0 });
    }
    // placement ghost
    this.ghost = null;
    const cellGeo = new THREE.PlaneGeometry(0.94, 0.94);
    cellGeo.rotateX(-Math.PI / 2);
    this.ghostCells = this.makeInst(cellGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), 16);
    this.ghostCells.renderOrder = 4;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x66ff66, transparent: true, opacity: 0.5, depthWrite: false });

    // waypoint lines for queued orders of the selected units
    const wpGeo = new THREE.BufferGeometry();
    this.wpPos = new Float32Array(WP_MAX * 2 * 3);
    this.wpCol = new Float32Array(WP_MAX * 2 * 3);
    wpGeo.setAttribute('position', new THREE.BufferAttribute(this.wpPos, 3).setUsage(THREE.DynamicDrawUsage));
    wpGeo.setAttribute('color', new THREE.BufferAttribute(this.wpCol, 3).setUsage(THREE.DynamicDrawUsage));
    wpGeo.setDrawRange(0, 0);
    this.wpLines = new THREE.LineSegments(wpGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false }));
    this.wpLines.frustumCulled = false;
    this.wpLines.renderOrder = 6;
    S.add(this.wpLines);

    this.textLayer = document.getElementById('floaters');
    const campModel = { bandit: 'campBandit', wolf: 'campWolf', frog: 'campFrog', boar: 'campBoar', dragon: 'campDragon' };
    // (Grommel's spot by the bridge has no camp to draw)
    this.camps = this.map.camps.filter((c) => c.props !== 'troll').map((c) => ({ x: c.x, z: c.z, type: campModel[c.props] || 'campWolf', ph: Math.random() * 6 }));
  }

  makeInst(geo, mat, cap) {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.frustumCulled = false;
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  // ---------- trees ----------
  treeMatrix(i, extraRotX = 0, extraRotZ = 0, scaleK = 1) {
    const b = this.trees.base[i];
    _q.copy(b.q);
    if (extraRotX || extraRotZ) {
      _e.set(extraRotX, 0, extraRotZ);
      const q2 = new THREE.Quaternion().setFromEuler(_e);
      _q.premultiply(q2);
    }
    _m.compose(b.pos, _q, _s.copy(b.s).multiplyScalar(scaleK));
    return _m;
  }
  hideTree(i, instant = false, noStump = false) {
    const h = this.trees.handles[i];
    if (!h || h.hidden) return;
    h.hidden = true;
    if (instant) { this.trees.pines.setMatrix(h, _zero); if (!noStump) this.addStump(i); return; }
    const a = Math.random() * Math.PI * 2;
    this.fallingTrees.push({ i, h, t: 0, ax: Math.cos(a), az: Math.sin(a) });
  }
  // a tree is back (a woudwachter rooted again): it stands there again, and its stump goes
  showTree(i) {
    const T = this.trees, h = T.handles[i];
    if (!h || !h.hidden) return;
    h.hidden = false; T.pines.setMatrix(h, this.treeMatrix(i));
    T.stumps.count = 0;
    for (const tr of this.world.trees) if (T.handles[tr.i] && T.handles[tr.i].hidden && tr.wood <= 0 && !this.woke.has(tr.i)) this.addStump(tr.i);
  }
  // a replay jumped (back): every tree as the world has it now, without the falling
  syncTrees() {
    const T = this.trees;
    for (const f of this.fallingTrees) { T.pines.setMatrix(f.h, _zero); this.addStump(f.i); }
    this.fallingTrees.length = 0;
    for (const [i] of this.shakingTrees) if (!T.handles[i].hidden) T.pines.setMatrix(T.handles[i], this.treeMatrix(i));
    this.shakingTrees.clear();
    let back = false;
    for (const tr of this.world.trees) {
      const h = T.handles[tr.i];
      if (!h) continue;
      if (tr.wood <= 0) this.hideTree(tr.i, true);
      else if (h.hidden) { h.hidden = false; T.pines.setMatrix(h, this.treeMatrix(tr.i)); back = true; }
    }
    if (back) { // trees came back: their stumps go
      T.stumps.count = 0;
      for (const tr of this.world.trees) if (T.handles[tr.i] && T.handles[tr.i].hidden) this.addStump(tr.i);
    }
  }
  addStump(i) {
    const st = this.trees.stumps;
    if (st.count >= 1200) return;
    const b = this.trees.base[i];
    _m.compose(b.pos, b.q, _s.set(1, 1, 1));
    st.setMatrixAt(st.count, _m);
    st.instanceColor.setXYZ(st.count, 1, 1, 1);
    st.count++;
    st.instanceMatrix.needsUpdate = true;
    st.instanceColor.needsUpdate = true;
  }
  updateTrees(dt) {
    const T = this.trees;
    for (let k = this.fallingTrees.length - 1; k >= 0; k--) {
      const f = this.fallingTrees[k];
      f.t += dt;
      const fall = Math.min(1, (f.t / 1.1) ** 2) * 1.45;
      const sink = Math.max(0, f.t - 1.4) * 1.2;
      if (f.t > 2.6) {
        T.pines.setMatrix(f.h, _zero);
        this.addStump(f.i);
        this.fallingTrees.splice(k, 1);
        continue;
      }
      const m = this.treeMatrix(f.i, f.az * fall, -f.ax * fall, 1 - sink * 0.5);
      T.pines.setMatrix(f.h, m);
    }
    for (const [i, s] of this.shakingTrees) {
      s.t -= dt;
      const h = T.handles[i];
      if (h.hidden) { this.shakingTrees.delete(i); continue; }
      if (s.t <= 0) { T.pines.setMatrix(h, this.treeMatrix(i)); this.shakingTrees.delete(i); continue; }
      const a = Math.sin(s.t * 40) * 0.05 * (s.t / 0.3);
      T.pines.setMatrix(h, this.treeMatrix(i, a, a * 0.5));
    }
  }

  // ---------- effects ----------
  // a thin beam of light from the sky down to x, z (a mission's plot, #60); null takes it away
  setBeam(at) {
    if (!this.beam) {
      // a bright core in a soft glow
      const mat = (o) => new THREE.MeshBasicMaterial({ color: 0xffc8d2, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.3, 160, 12, 1, true), mat(1));
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.5, 160, 16, 1, true), mat(0.3));
      this.beam = new THREE.Group();
      this.beam.add(core, glow);
      this.beam.userData = { a: 0, on: false, parts: [core, glow] };
      for (const m of [core, glow]) m.frustumCulled = false;
      this.scene.add(this.beam);
    }
    this.beam.userData.on = !!at;
    if (at) {
      // (slanted a little; its lower end, 80 below its middle, comes down on x, z itself)
      this.beam.rotation.set(0.1, 0, -0.22);
      const end = new THREE.Vector3(0, -80, 0).applyEuler(this.beam.rotation);
      this.beam.position.set(at.x - end.x, -end.y, at.z - end.z);
    }
  }
  // a dome of pale light round x, z with radius r (missie 9: the shield round Sibrand's citadel); `power` 0..1 is how
  // strong it still is; null shatters it
  setDome(o) {
    if (!o) { if (this.dome) { this.dome.userData.shatter = 0.001; this.ring(this.dome.position.x, this.dome.position.z, 0xd8ccff, 1, this.dome.userData.r * 1.6, 1.4); } return; }
    if (!this.dome) {
      const mat = (o, w) => new THREE.MeshBasicMaterial({ color: 0xc9b8ff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: w });
      const fill = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0.12, false));
      const net = new THREE.Mesh(new THREE.IcosahedronGeometry(1.01, 2), mat(0.3, true));
      this.dome = new THREE.Group();
      this.dome.add(fill, net);
      for (const m of [fill, net]) m.frustumCulled = false;
      this.scene.add(this.dome);
    }
    const D = this.dome;
    D.userData = { ...D.userData, r: o.r, power: o.power ?? 1, shatter: 0, parts: D.children };
    D.position.set(o.x, Math.max(WATER_Y, this.map.heightAt(o.x, o.z)), o.z);
    D.scale.setScalar(o.r); D.visible = true;
  }
  ring(x, z, color, r0, r1, life, y = null) {
    const r = this.fxRings.find((f) => f.t >= f.life) || this.fxRings[0];
    r.t = 0; r.life = life; r.r0 = r0; r.r1 = r1;
    r.mesh.material.color.set(color);
    r.mesh.position.set(x, (y ?? this.map.heightAt(x, z)) + 0.08, z);
    r.mesh.visible = true;
  }
  text(x, y, z, str, cls, life = 1.4, rise = 0.9) {
    if (!this.textLayer) return;
    const el = document.createElement('div');
    el.className = 'floater ' + (cls || '');
    el.textContent = str;
    this.textLayer.appendChild(el);
    this.texts.push({ el, x, y, z, t: 0, life, rise });
  }
  // a ping from a player: rings that pulse for a few seconds and its words above the spot (also in the fog)
  mark(x, z, color, label, k) {
    (this.marks || (this.marks = [])).push({ x, z, color, t: 0, n: 0 });
    this.text(x, this.floor(x, z) + 2.2, z, label, `ping ping${k}`, 4, 0.15);
  }
  updateMarks(dt) {
    if (!this.marks) return;
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i];
      m.t += dt;
      while (m.n * 0.55 <= m.t && m.t < 3.3) { this.ring(m.x, m.z, m.color, 0.3, 2.6, 0.9); m.n++; }
      if (m.t > 4) this.marks.splice(i, 1);
    }
  }
  floor(x, z) { return this.map.heightAt(x, z); }
  burstAt(x, z, dy, o) {
    const fy = this.floor(x, z);
    this.particles.burst(x, fy + dy, z, o);
    const P = this.particles.p;
    for (let i = P.length - (o.n || 8); i < P.length; i++) if (i >= 0) P[i].floor = fy + 0.02;
  }
  visibleFx(x, z) { return this.fog.visibleAt(x, z); }
  // rune circles and flashes of light for spells (see SPELL_FX)
  spellFx(ev, x, z) {
    if (x === undefined) return;
    const h = this.map.heightAt;
    const E = EFFECT_FX[ev.effect];
    if (E) {
      if (ev.sx !== undefined) this.circles.add(ev.sx, ev.sz, 0.9, E.c, 0.9, 2);
      if (ev.effect === 'sleep') this.circles.add(x, z, ev.r || 2, E.c, 1.4, 0.6);
      this.flashAt(x, h(x, z) + 1, z, ev.effect === 'sleep' ? 4 : 2, E.f, 0.4);
      return;
    }
    if (ev.type === 'incoming') { this.circles.add(x, z, ev.r, ev.key === 'firerain' ? 0xff8a2a : ev.key === 'fallingstar' ? 0xcfe6ff : 0xffd34d, ev.delay + 0.3, 0.8); return; }
    if (ev.type === 'hit' && ev.k === 'fire') { this.flashAt(x, h(x, z) + 1, z, 3, 0xffa040, 0.3); return; }
    const S = SPELL_FX[ev.type];
    if (!S) return;
    if (S.c) this.circles.add(x, z, S.r, S.c, ev.type === 'dawn' || ev.type === 'eternalnight' ? 2 : 1.2);
    if (S.f) this.flashAt(x, h(x, z) + (ev.type === 'impact' ? 0.8 : 1.2), z, ev.type === 'impact' ? (ev.r || 3) * 2.4 : S.fs, ev.key === 'stormsurge' ? 0xd8eeff : S.f, ev.type === 'impact' ? 0.5 : 0.4);
  }
  // halos on the glowing parts of a model (lanterns, crystals, flames, runes)
  glowHalos(def, m, a) {
    const e = m.elements;
    for (const gp of def.ch.glows) {
      const x = e[0] * gp.x + e[4] * gp.y + e[8] * gp.z + e[12];
      const y = e[1] * gp.x + e[5] * gp.y + e[9] * gp.z + e[13];
      const z = e[2] * gp.x + e[6] * gp.y + e[10] * gp.z + e[14];
      const sc = Math.hypot(e[0], e[1], e[2]);
      this.halos.add(x, y, z, Math.max(0.5, gp.r * 6 * sc), gp.color, a);
    }
  }
  // puffs of steam, soot or sparks from points of a model (Het Smidsvolk), turned with the entity; `rate` per point per frame
  puff(pts, col, x, y, z, rot, sc, rate) {
    const c = Math.cos(rot), sn = Math.sin(rot), spark = col === SPARK || col === SPARK_BLUE;
    for (const p of pts) {
      if (Math.random() >= rate) continue;
      const px = x + (p[0] * c + p[2] * sn) * sc, py = y + p[1] * sc, pz = z + (-p[0] * sn + p[2] * c) * sc;
      if (spark) this.particles.add(px, py, pz, (Math.random() - 0.5) * 1.6, 1.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.6, 0.55, 0.045, col, -6, 0.98);
      else this.particles.add(px + (Math.random() - 0.5) * 0.12, py, pz + (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.3 + 0.15, 0.9 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3,
        col === SOOT ? 1.9 : 1.2, (col === SOOT ? 0.13 : 0.09) * Math.max(0.7, sc), col, 0.3, 0.985);
    }
  }
  // a short burst of light (impacts, spells)
  flashAt(x, y, z, size, color, life = 0.35) {
    if (!this.fxq.flashes) return;
    if (this.flashes.length >= this.fxq.flashes) this.flashes.shift();
    this.flashes.push({ x, y: y ?? this.map.heightAt(x, z) + 1, z, size, color, life, t: 0 });
  }
  updateFlashes(dt) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += dt;
      if (f.t >= f.life) { this.flashes.splice(i, 1); continue; }
      const k = f.t / f.life;
      this.halos.add(f.x, f.y, f.z, f.size * (0.6 + 0.6 * k), f.color, (1 - k) * (1 - k) * 1.2);
    }
  }
  // fireflies at the forest edges at night (only where you have explored)
  updateFireflies(dt) {
    const want = this.night > 0.45 ? this.fxq.fireflies : 0;
    const F = this.fireflies, rig = this.opts.rig, trees = this.world.trees;
    if (F.length < want && rig && trees.length && Math.random() < dt * 8) {
      for (let tries = 0; tries < 6; tries++) {
        const t = trees[(Math.random() * trees.length) | 0];
        if (t.wood <= 0 || Math.abs(t.x - rig.tx) > 24 || Math.abs(t.z - rig.tz) > 18 || !this.fog.exploredAt(t.x, t.z)) continue;
        F.push({ x: t.x + (Math.random() - 0.5) * 3, z: t.z + (Math.random() - 0.5) * 3, y: 0.6 + Math.random() * 1.6, ph: Math.random() * 6, life: 6 + Math.random() * 8, vx: 0, vz: 0 });
        break;
      }
    }
    const hAt = this.map.heightAt;
    for (let i = F.length - 1; i >= 0; i--) {
      const f = F[i];
      f.life -= dt;
      if (f.life <= 0 || (!want && Math.random() < dt)) { F.splice(i, 1); continue; }
      f.vx += (Math.random() - 0.5) * dt * 2; f.vz += (Math.random() - 0.5) * dt * 2;
      f.vx *= 0.98; f.vz *= 0.98;
      f.x += f.vx * dt; f.z += f.vz * dt;
      const blink = Math.max(0, Math.sin(this.time * 2.3 + f.ph * 3)) ** 3;
      this.halos.add(f.x, hAt(f.x, f.z) + f.y + Math.sin(this.time + f.ph) * 0.2, f.z, 0.45, 0xd8ff6a, blink * Math.min(1, f.life));
    }
  }
  // a short full-screen flash (ultimate spells)
  // Draw one frame behind the loading screen in which every model and effect appears once, even the
  // ones that stay hidden until their first use. The GPU then compiles its shaders and sets up its
  // draw state now, instead of stalling the frame of the first ring, meteor or spell (#1).
  // Shader programs are shared by key, so later matches reuse them.
  warmup() {
    const hidden = [], empty = [], culled = [];
    this.scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.isInstancedMesh && o.count === 0) { empty.push(o); o.count = 1; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    try {
      this.renderer.compile(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    } catch (e) { /* warming up is only an optimisation */ }
    for (const o of hidden) o.visible = false;
    for (const o of empty) o.count = 0;
    for (const o of culled) o.frustumCulled = true;
    for (const c of FLASH_COLORS) this.flashEl(c);
  }
  // full-screen flash for an ultimate. Its layers are made (and painted) up front in warmup():
  // making one during the fight cost a long frame on the first ultimate.
  flashEl(color) {
    const id = 'fxFlash' + color.toString(16);
    let el = document.getElementById(id);
    if (!el) {
      const c = '#' + color.toString(16).padStart(6, '0');
      el = document.createElement('div');
      el.id = id;
      el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;will-change:opacity;background:radial-gradient(circle, ${c}cc, ${c}33 70%)`;
      document.body.appendChild(el);
    }
    return el;
  }
  flash(color) {
    const el = this.flashEl(color);
    el.style.transition = 'none';
    el.style.opacity = access.calm ? '0.18' : '0.75'; // (#35: a soft glow instead of a flash)
    requestAnimationFrame(() => { el.style.transition = `opacity ${access.calm ? 1.2 : 0.7}s ease-out`; el.style.opacity = '0'; });
  }
  onEvent(ev, audio, own) {
    const x = ev.x, z = ev.z;
    // Het Woud Ontwaakt: trees step out of the ground and root again (the world changes, seen or not)
    if (ev.type === 'treeWake' || ev.type === 'treeRoot') {
      if (ev.type === 'treeWake') { this.woke.add(ev.tree); this.hideTree(ev.tree, true, true); } else { this.woke.delete(ev.tree); this.showTree(ev.tree); }
      if (this.visibleFx(x, z)) this.burstAt(x, z, 1.6, { n: 18, color: 0x7fae4a, speed: 2.2, up: 1.6, life: 1.0, size: 0.11, grav: 1.2, spread: 0.8 });
      return;
    }
    if (x !== undefined && !this.visibleFx(x, z) && ev.type !== 'treeFall') return;
    const near = audio ? audio.near(x, z) : 0;
    // a caption for what the sound tells you (#35), when it is loud enough to hear
    if (access.subs && near > 0.12 && CAPTIONS[ev.type]) this.onCaption?.(CAPTIONS[ev.type], x, z);
    this.spellFx(ev, x, z);
    // single-target spells (healers and slowers): a trail of light from caster to target
    if (ev.effect === 'root') {
      this.burstAt(x, z, 0.2, { n: 14, color: 0x4f8a3a, speed: 1.2, up: 2.4, life: 0.9, size: 0.1, grav: 2, spread: 0.6 });
      this.ring(x, z, 0x6fb04a, 0.2, 1.2, 0.5);
      audio?.play('roots', near);
      return;
    }
    if (ev.effect === 'sleep') {
      this.ring(x, z, 0xe6d2ff, 0.4, ev.r, 0.8);
      for (const id of ev.ids || []) this.sleepers.set(id, this.time + (ev.dur || 4));
      this.burstAt(x, z, 0.6, { n: 18, color: 0xe9c77a, speed: 1.6, up: 1, life: 1.1, size: 0.08, grav: 0.3, spread: ev.r });
      audio?.play('sleep', near);
      return;
    }
    if (ev.effect === 'heal' || ev.effect === 'slow') {
      const heal = ev.effect === 'heal', h = this.map.heightAt;
      const col = heal ? { r: 1, g: 0.95, b: 0.55 } : { r: 0.75, g: 0.55, b: 1 };
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, px = ev.sx + (x - ev.sx) * t, pz = ev.sz + (z - ev.sz) * t;
        this.particles.add(px, h(px, pz) + 1.2 + Math.sin(t * Math.PI) * 0.8, pz, 0, 0.3, 0, 0.35 + t * 0.25, 0.09, col, 0, 0.95);
      }
      if (heal) this.burstAt(x, z, 0.4, { n: 8, color: 0xfff08a, speed: 0.5, up: 2.2, life: 0.9, size: 0.08, grav: 0.8 });
      else this.burstAt(x, z, 1.0, { n: 10, color: 0xb99ae0, speed: 1.2, up: 0.4, life: 1.0, size: 0.09, grav: 0.3, spread: 0.6 });
      audio?.play(heal ? 'heal' : 'slow', near * 0.8);
      return;
    }
    switch (ev.type) {
      case 'hit':
        if (ev.k === 'build') this.burstAt(x, z, 0.8, { n: 4, color: 0xb59a74, speed: 2, size: 0.07 });
        else this.burstAt(x, z, 0.85, { n: ev.k === 'arrow' ? 3 : 5, color: ev.k === 'bite' ? 0xffd9c2 : 0xfff6c8, speed: 2.6, up: 1.5, life: 0.35, size: 0.06 });
        if (ev.k === 'zap') { // Bliksemschicht: a flash from the sky where it strikes
          const y = this.floor(x, z);
          for (let k = 0; k < 7; k++) this.particles.add(x + (Math.random() - 0.5) * 0.3, y + 0.4 + k * 0.7, z + (Math.random() - 0.5) * 0.3, 0, 0, 0, 0.18, 0.16, ZAP, 0, 1);
          this.flashAt(x, y + 1, z, 4, 0xd8eeff, 0.3);
          this.ring(x, z, 0xbfe6ff, 0.2, 1.6, 0.35);
          audio?.play('thunder', near);
        }
        if (ev.k === 'boom') { // a bomb of the fuse throwers or a cannonball: a small blast of fire and soot
          this.burstAt(x, z, 0.5, { n: 10, color: 0xffa040, speed: 2.8, up: 2.2, life: 0.45, size: 0.1 });
          this.burstAt(x, z, 0.7, { n: 6, color: 0x4a4440, speed: 1.2, up: 1.6, life: 1.0, size: 0.22, grav: 0.4 });
          this.flashAt(x, this.floor(x, z) + 0.8, z, 2.5, 0xffa040, 0.25);
          audio?.play('boom', near);
          break;
        }
        if (ev.k === 'charge') { // Doorstoot: the boar rider comes in at full speed
          this.burstAt(x, z, 0.3, { n: 12, color: 0xa08a68, speed: 3.5, up: 1.6, life: 0.6, size: 0.12, spread: 0.5 });
          this.ring(x, z, 0xffe3a0, 0.25, 1.4, 0.35);
          audio?.play('slam', near * 0.6);
        }
        audio?.play(ev.k === 'arrow' ? 'arrowHit' : ev.k === 'bite' ? 'bite' : ev.k === 'build' ? 'knock' : 'clang', near);
        break;
      case 'shoot': audio?.play('bow', near); break;
      case 'death':
        this.burstAt(x, z, 0.5, { n: 10, color: 0xe8e2d8, speed: 1.6, up: 2.5, life: 0.7, size: 0.13, grav: -2 });
        audio?.play(ev.unit === 'wolf' || ev.unit === 'werewolf' ? 'howl' : 'death', near);
        break;
      case 'transform':
        // a wolf turns into a werewolf (or back): a swirl of dark smoke in silver moonlight
        this.burstAt(x, z, 0.7, { n: 16, color: ev.unit === 'werewolf' ? 0x3c3846 : 0xc8ccd8, speed: 1.8, up: 2.2, life: 0.9, size: 0.2, grav: 0.3 });
        this.ring(x, z, 0xd8e0ff, 0.4, 1.8, 0.7);
        break;
      case 'breath': {
        // a cone of fire from the dragon's mouth
        const fy = this.floor(x, z) + (ev.air ? 3.4 : 1.8), mx = x + Math.sin(ev.rot) * 1.6, mz = z + Math.cos(ev.rot) * 1.6;
        for (let i = 0; i < 90; i++) {
          // big flames close to the mouth, smaller and faster ones further out, some dark smoke on top
          const a = ev.rot + (Math.random() - 0.5) * 1.25, sp = 3 + Math.random() * 7, r = Math.random();
          const c = r < 0.35 ? { r: 1, g: 0.42, b: 0.08 } : r < 0.8 ? { r: 1, g: 0.75, b: 0.22 } : { r: 1, g: 0.95, b: 0.65 };
          this.particles.add(mx, fy - Math.random() * 0.4, mz, Math.sin(a) * sp, ev.air ? -2.5 : 0.8 + Math.random(), Math.cos(a) * sp, 0.5 + Math.random() * 0.4, 0.35 + Math.random() * 0.35 * (1 - sp / 10), c, 0.6, 0.96);
        }
        for (let i = 0; i < 6; i++) {
          const a = ev.rot + (Math.random() - 0.5) * 0.9, d = 2 + Math.random() * 4;
          this.particles.add(mx + Math.sin(a) * d, fy + 0.6, mz + Math.cos(a) * d, 0, 1.4, 0, 1.3, 0.3, { r: 0.32, g: 0.28, b: 0.26 }, 0.5, 0.98);
        }
        // the glow of the fire (additive light along the cone)
        for (const d of [0.5, 1.8, 3.1, 4.4, 5.7]) {
          for (const s of d > 2 ? [-1, 1] : [0]) {
            const a = ev.rot + s * 0.28;
            this.flashAt(x + Math.sin(a) * (1.6 + d), fy - 0.4, z + Math.cos(a) * (1.6 + d), 2.4 + d * 0.35, d < 2 ? 0xffd27a : 0xff7a22, 0.9);
          }
        }
        audio?.play('crash', near * 0.7);
        if (near > 0.4) this.opts.rig?.shake(0.15);
        break;
      }
      case 'takeoff':
        this.burstAt(x, z, 0.4, { n: 28, color: 0xb59a74, speed: 4, up: 2, life: 1.1, size: 0.3, spread: 2 });
        audio?.play('howl', near);
        break;
      case 'hatched':
        this.burstAt(x, z, 0.6, { n: 20, color: 0xd8e8a0, speed: 2, up: 3, life: 0.9, size: 0.12 });
        this.ring(x, z, 0xffd23a, 0.4, 2.4, 0.8);
        break;
      case 'wish': {
        // a splash and a sparkle at the well, and something for the hero
        this.burstAt(x, z, 0.9, { n: 14, color: 0x9fe8ff, speed: 1.6, up: 3, life: 0.8, size: 0.1 });
        audio?.play('coin', near);
        const hx = ev.hx, hz = ev.hz;
        if (ev.wish === 'treasure') { this.text(hx, this.floor(hx, hz) + 2.4, hz, `+${ev.amt}`, 'gold'); this.burstAt(hx, hz, 1, { n: 18, color: 0xffd23a, speed: 2.5, up: 4, life: 0.9, size: 0.1 }); }
        else if (ev.wish === 'heal') { this.ring(hx, hz, 0x7dff9a, 0.4, 2.2, 0.7); this.burstAt(hx, hz, 1.2, { n: 16, color: 0x9dffb0, speed: 1.2, up: 3, life: 0.9, size: 0.1 }); }
        else if (ev.wish === 'frogs' || ev.wish === 'frog') this.burstAt(hx, hz, 0.6, { n: 20, color: 0x8fd35a, speed: 2.4, up: 2.5, life: 0.8, size: 0.16 });
        else if (ev.wish === 'wisdom') { this.ring(hx, hz, 0xffe38a, 0.4, 2.6, 0.9); this.ring(hx, hz, 0xffffff, 0.2, 1.6, 0.6); }
        else if (ev.wish === 'rainbow') this.showRainbow(x, z);
        break;
      }
      case 'toll':
        if (own) this.text(x, this.floor(x, z) + 2, z, `-${ev.amt}`, 'gold');
        audio?.play('coin', near * 0.6);
        break;
      case 'tollRefused': case 'trollBack':
        this.ring(x, z, 0x9fd37a, 0.5, 3, 0.6);
        break;
      case 'trollDown':
        this.burstAt(x, z, 0.8, { n: 22, color: 0xffd23a, speed: 3, up: 4, life: 1, size: 0.12 });
        break;
      case 'howl':
        this.ring(x, z, 0xcfd8ff, 0.6, 7, 1.1);
        audio?.play('howl', Math.min(1, near * 1.4));
        break;
      case 'destroyed': {
        const s = ev.size || 2;
        this.burstAt(x, z, 1, { n: 26, color: 0x9b8a72, speed: 4, up: 5, life: 1.3, size: 0.22, spread: s });
        this.burstAt(x, z, 0.5, { n: 18, color: 0xd8d2c4, speed: 1.5, up: 1.5, life: 1.6, size: 0.4, grav: 0.5, spread: s });
        this.burstAt(x, z, 1, { n: 10, color: 0xff9a2a, speed: 2.5, up: 4, life: 0.8, size: 0.15, spread: s * 0.6 });
        this.ring(x, z, 0xffd28a, s * 0.4, s * 1.6, 0.6);
        audio?.play('crash', near);
        if (near > 0.3) this.opts.rig?.shake(0.35);
        break;
      }
      case 'upgraded':
        this.burstAt(x, z, 0.5, { n: 24, color: 0xffe9a8, speed: 3, up: 3, life: 1.2, size: 0.2, grav: 0.2, spread: ev.size });
        this.ring(x, z, 0xffe27a, 0.6, (ev.size || 4) * 1.4, 0.9);
        if (own) audio?.play('upgraded', 1);
        break;
      case 'researched':
        this.burstAt(x, z, 1.2, { n: 14, color: 0xffc06a, speed: 3.2, up: 3, life: 0.7, size: 0.1 });
        this.ring(x, z, 0xffd28a, 0.4, 3, 0.6);
        if (own) audio?.play('researched', 1);
        break;
      case 'built':
        // a grown Woudclan building blossoms; a built one shakes off its dust
        if (ev.grow) {
          this.burstAt(x, z, 1.6, { n: 26, color: 0xffd0e0, speed: 2.2, up: 1.6, life: 2, size: 0.08, grav: -1.5, spread: ev.size, vary: 0.5 });
          this.burstAt(x, z, 1.2, { n: 10, color: 0xfff6f0, speed: 1.8, up: 1.4, life: 1.8, size: 0.07, grav: -1.5, spread: ev.size });
        } else this.burstAt(x, z, 0.3, { n: 16, color: 0xe6dccb, speed: 2.5, up: 1, life: 1, size: 0.25, grav: 0.3, spread: ev.size });
        this.ring(x, z, 0xfff0a0, 0.5, (ev.size || 2) * 1.1, 0.7);
        if (own) audio?.play('built', 1);
        break;
      case 'placed':
        this.burstAt(x, z, 0.2, { n: 10, color: 0xd9ccb0, speed: 2, up: 0.8, life: 0.8, size: 0.22, grav: 0.3, spread: 1.5 });
        break;
      case 'chop': {
        this.burstAt(x, z, 0.9, { n: 3, color: 0xc89a5a, speed: 2, up: 2.5, life: 0.5, size: 0.06 });
        if (ev.tree !== undefined) this.shakingTrees.set(ev.tree, { t: 0.3 });
        audio?.play('chop', near * 0.7);
        break;
      }
      case 'dig':
        this.burstAt(x, z, 0.2, { n: 3, color: 0x6a4a2a, speed: 1.6, up: 2.2, life: 0.45, size: 0.07 });
        audio?.play('dig', near * 0.6);
        break;
      case 'planted':
        this.burstAt(x, z, 0.4, { n: 12, color: 0x8cc456, speed: 1.8, up: 1.8, life: 1.1, size: 0.08, grav: -3, spread: ev.size * 0.5 });
        this.ring(x, z, 0xb8ff8a, 0.3, (ev.size || 2) * 0.8, 0.6);
        if (own) audio?.play('plant', 1);
        break;
      case 'thicket': // Kreupelhout: brambles burst out of the ground
        if (!this.visibleFx(x, z)) break;
        this.burstAt(x, z, 0.2, { n: 18, color: 0x5d7a3a, speed: 2.6, up: 2.4, life: 0.8, size: 0.09, spread: 1.4 });
        this.burstAt(x, z, 0.1, { n: 8, color: 0x6a4a2a, speed: 1.6, up: 1.8, life: 0.5, size: 0.08, spread: 1.4 });
        audio?.play('thicket', near);
        break;
      // ---------- De Woudclans: forest magic (#42) ----------
      case 'shifting': // a druid changes shape: leaves swirl round it while it does
        this.shifting.set(ev.id, this.time + (ev.dur || 3));
        this.ring(x, z, 0x9fd86a, 0.3, 1.4, 0.8);
        audio?.play('shift', near * 0.7);
        break;
      case 'shift':
        this.burstAt(x, z, 0.8, { n: 22, color: ev.unit === 'druidowl' ? 0xf4f0e6 : ev.unit === 'druidbear' ? 0x6b4a30 : 0x7fae4a, speed: 2.4, up: 2.2, life: 0.9, size: 0.1, grav: 1, spread: 0.6 });
        this.flashAt(x, this.floor(x, z) + 1, z, 3, 0xd8ffb0, 0.4);
        audio?.play(ev.unit === 'druidbear' ? 'roar' : ev.unit === 'druidowl' ? 'hoot' : 'heal', near);
        break;
      case 'spores': { // Sporenwolk: glowing spores from the shaman to the spot, then a cloud
        const h = this.map.heightAt;
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, px = ev.sx + (x - ev.sx) * t, pz = ev.sz + (z - ev.sz) * t;
          this.particles.add(px, h(px, pz) + 1.3 + Math.sin(t * Math.PI) * 0.6, pz, 0, 0.2, 0, 0.3 + t * 0.3, 0.08, SPORE, 0, 0.95);
        }
        this.burstAt(x, z, 0.6, { n: 30, color: 0xd8f07a, speed: 1.4, up: 0.8, life: 1.4, size: 0.12, grav: 0.2, spread: ev.r });
        this.ring(x, z, 0xc8e070, 0.3, ev.r + 0.3, 0.8);
        audio?.play('spores', near);
        break;
      }
      case 'rush': // Stormloop
        this.burstAt(x, z, 0.2, { n: 14, color: 0xa08a68, speed: 2.5, up: 1.2, life: 0.7, size: 0.13, spread: 0.6 });
        audio?.play('rush', near);
        break;
      case 'rushHit':
        this.burstAt(x, z, 0.4, { n: 18, color: 0xa08a68, speed: 3.5, up: 1.8, life: 0.7, size: 0.13, spread: 0.6 });
        this.ring(x, z, 0xffe3a0, 0.3, 1.8, 0.45);
        audio?.play('slam', near);
        break;
      case 'herd': // Wilde Kudde: eight spirit boars thunder along the line
        this.herds.push({ x, z, tx: ev.tx, tz: ev.tz, w: ev.w || 1.8, dur: ev.dur || 0.85, t: 0, color: TEAM[ev.by] || WHITE });
        this.flashAt(x, this.floor(x, z) + 1.2, z, 5, 0xb8ffb0, 0.5);
        audio?.play('herd', Math.max(near, 0.5));
        break;
      case 'swarm': { // a swarm of bees flies out to the spot and hangs there
        this.swarms.push({ x, z, r: ev.r, end: this.time + (ev.dur || 4) });
        const h = this.map.heightAt;
        if (ev.sx !== undefined) for (let i = 0; i < 16; i++) {
          const t = Math.random(), px = ev.sx + (x - ev.sx) * t, pz = ev.sz + (z - ev.sz) * t;
          this.particles.add(px, h(px, pz) + 1.6 + Math.sin(t * Math.PI), pz, (x - ev.sx) * 0.6, 0, (z - ev.sz) * 0.6, 0.4, 0.05, i % 3 ? BEE_Y : BEE_K, 0, 0.95);
        }
        audio?.play('bees', near);
        break;
      }
      case 'tidesong': // Getijdenlied: a ripple of song, and bubbles rising from whoever it heals
        this.ring(x, z, 0x7fe0e0, 0.4, ev.r, 0.7);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.5, { n: 6, color: 0xbff2ff, speed: 0.4, up: 2.2, life: 0.9, size: 0.08, grav: -0.4 });
        }
        audio?.play('song', near);
        break;
      case 'tidalwave': { // Vloedgolf: a wall of spray rolling forward
        const W = ev.w / 2, px = -ev.dz, pz = ev.dx;
        for (let i = 0; i < 70; i++) {
          const al = Math.random() * 1.2, sd = (Math.random() * 2 - 1) * W, sx = x + ev.dx * al + px * sd, sz = z + ev.dz * al + pz * sd, sp = 7 + Math.random() * 3;
          this.particles.add(sx, this.floor(sx, sz) + 0.2 + Math.random() * 0.8, sz, ev.dx * sp, 1.5 + Math.random() * 2, ev.dz * sp, ev.len / sp, 0.08 + Math.random() * 0.08, Math.random() < 0.5 ? FOAM : SEA, 2.5, 0.97);
        }
        this.ring(x, z, 0x6fd0ff, 0.3, 1.6, 0.4);
        audio?.play('wave', near);
        break;
      }
      case 'bubbleshield': // Bubbelschild: a ring of foam round the hero, and a bubble forming round every soldier
        this.ring(x, z, 0x9fe0ff, 0.3, ev.r || 1.2, 0.6);
        for (const id of ev.ids || [ev.id]) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.8, { n: 6, color: 0xdff6ff, speed: 0.8, up: 1, life: 0.8, size: 0.07, grav: -0.5 });
        }
        audio?.play('bubble', near);
        break;
      case 'pop':
        this.burstAt(x, z, 1, { n: 12, color: 0xdff6ff, speed: 2.2, up: 1, life: 0.4, size: 0.06 });
        audio?.play('pop', near);
        break;
      case 'maelstrom': // Draaikolk: a whirlpool turning on the spot for a while
        this.whirls.push({ x, z, r: ev.r, end: this.time + (ev.dur || 6) });
        this.ring(x, z, 0x2f8fd0, 0.5, ev.r, 1);
        audio?.play('whirl', near);
        if (near > 0.3) this.opts.rig?.shake(0.3);
        break;
      // ---------- Het Smidsvolk (#58) ----------
      case 'tunnelIn': case 'tunnelOut': // dust from the shaft
        this.burstAt(x, z, 0.3, { n: 10, color: 0x8a7a66, speed: 1.4, up: 1.4, life: 0.8, size: 0.14, grav: 0.4, spread: 0.4 });
        audio?.play('tunnel', near * 0.7);
        break;
      case 'lavafissure': { // Lavaspleet: the ground cracks open in a line and lava wells up
        this.fissures.push({ x, z, dx: ev.dx, dz: ev.dz, len: ev.len, w: ev.w, end: this.time + (ev.dur || 5) });
        for (let i = 0; i < 50; i++) {
          const al = Math.random() * ev.len, sd = (Math.random() - 0.5) * ev.w, px = x + ev.dx * al + ev.dz * sd, pz = z + ev.dz * al - ev.dx * sd;
          this.particles.add(px, this.floor(px, pz) + 0.1, pz, (Math.random() - 0.5) * 0.6, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 0.6, 0.7, 0.1, Math.random() < 0.6 ? LAVA_C : SOOT, 4, 0.96);
        }
        this.flashAt(x + ev.dx * ev.len / 2, this.floor(x, z) + 0.8, z + ev.dz * ev.len / 2, 5, 0xff7a1a, 0.4);
        audio?.play('lava', near);
        if (near > 0.3) this.opts.rig?.shake(0.25);
        break;
      }
      case 'forgefire': // Smeedvuur: a ring of fire round the Vuurbaard, flames from every soldier it reaches
        this.ring(x, z, 0xff8a2a, 0.4, ev.r, 0.7);
        this.ring(x, z, 0xffd34d, 0.2, ev.r * 0.6, 0.5);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.9, { n: 7, color: 0xff9a3a, speed: 1.2, up: 2.2, life: 0.6, size: 0.07, grav: 0 });
        }
        audio?.play('forge', near);
        break;
      case 'hotiron': // Heet ijzer: the soldiers' weapons glow
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 1.0, { n: 5, color: 0xffb050, speed: 1.6, up: 1.5, life: 0.45, size: 0.05 });
        }
        audio?.play('hotiron', near * 0.8);
        break;
      // ---------- The Ketelmeester and the Mijngravin (#121) ----------
      case 'deploycannon': // Stoomkanon: set down in a puff of steam
        this.ring(x, z, 0xd9aa48, 0.3, 1.4, 0.5);
        this.burstAt(x, z, 0.6, { n: 16, color: 0xe8e4dc, speed: 1.4, up: 1.6, life: 1.0, size: 0.16, grav: -0.3, spread: 0.5 });
        audio?.play('cannonset', near);
        break;
      case 'smokecloud': // Rookwolk
        this.smokes.push({ x, z, r: ev.r, end: this.time + (ev.dur || 8) });
        this.burstAt(x, z, 0.5, { n: 30, color: 0x8a8680, speed: 2.2, up: 1.2, life: 1.4, size: 0.4, grav: -0.2, spread: ev.r * 0.5 });
        audio?.play('smoke', near);
        break;
      case 'giant': // De IJzeren Reus: steam bursts out where the giant stands up
        this.ring(x, z, 0xd9aa48, 0.5, 3, 1);
        this.burstAt(x, z, 0.8, { n: 36, color: 0xf0ece4, speed: 2.6, up: 2.6, life: 1.4, size: 0.22, grav: -0.3, spread: 1.0 });
        this.flashAt(x, this.floor(x, z) + 2, z, 6, 0xffb050, 0.4);
        audio?.play('giant', Math.max(near, 0.5));
        if (near > 0.3) this.opts.rig?.shake(0.5);
        break;
      // ---------- campaign, missie 7 ----------
      case 'whistle': // a bound steam golem has seen you: it whistles like a kettle, steam out of its top
        this.burstAt(x, z, 2.6, { n: 26, color: 0xf0ece4, speed: 1.4, up: 4.2, life: 1.2, size: 0.2, grav: -0.4, spread: 0.3 });
        this.ring(x, z, 0xcfe6ff, 0.6, 5, 0.9);
        audio?.play('whistle', Math.max(near, 0.6));
        break;
      case 'melt': // an iron gate of Sibrand's melts in the fire spirit's heat
        this.burstAt(x, z, 1.4, { n: 40, color: 0xff7a1a, speed: 3.2, up: 3.6, life: 1.1, size: 0.18, grav: 3, spread: 3.5 });
        this.burstAt(x, z, 2.2, { n: 24, color: 0x6a6e76, speed: 1.2, up: 2.0, life: 1.5, size: 0.24, grav: -0.2, spread: 3 });
        this.flashAt(x, this.floor(x, z) + 1.5, z, 7, 0xff9a40, 0.5);
        audio?.play('lava', Math.max(near, 0.5));
        break;
      case 'freed': // the fire spirit bursts out of its lantern, or the forges light up again
        this.ring(x, z, 0xffb040, 0.6, 6, 1.1);
        this.burstAt(x, z, 1.2, { n: 50, color: 0xffc44a, speed: 4, up: 5, life: 1.2, size: 0.14, grav: 2, spread: 0.6 });
        this.flashAt(x, this.floor(x, z) + 2, z, 9, 0xffa040, 0.6);
        audio?.play('forge', Math.max(near, 0.6));
        if (near > 0.3) this.opts.rig?.shake(0.4);
        break;
      case 'burrow': // Graafgang: the group digs in, dust flies up from every spot
        this.ring(x, z, 0x8a7a66, 0.4, ev.r, 0.8);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.2, { n: 10, color: 0x8a7a66, speed: 1.6, up: 1.8, life: 0.9, size: 0.14, grav: 0.4, spread: 0.4 });
        }
        audio?.play('tunnel', near);
        break;
      case 'quake': // Aardbeving
        this.quakes.push({ x, z, r: ev.r, end: this.time + (ev.dur || 10), next: 0 });
        this.ring(x, z, 0x8a7a66, 0.5, ev.r, 1.2);
        audio?.play('quake', Math.max(near, 0.4));
        break;
      case 'eruption': // Uitbarsting: a warning ring, then the lava bombs fall one after another (each lands as an 'impact')
        this.ring(x, z, 0xff6a1a, ev.r, ev.r * 0.9, 4.6);
        for (const [bx, bz, at] of ev.bombs || []) this.fallers.push({ x: bx, z: bz, t: 0.6 - at, T: 0.6, model: 'lavaBomb' });
        audio?.play('incoming', near);
        break;
      // ---------- De Getijdenkust: the Stormheks and the Zeemeerminkoningin (#117) ----------
      case 'lightning': audio?.play('zap', near); break;
      case 'springtide': { // Springvloed: a stream of sea water from the witch to the spot, then a pool for a while
        this.floods.push({ x, z, r: ev.r, end: this.time + (ev.dur || 10) });
        const h = this.map.heightAt;
        if (ev.sx !== undefined) for (let i = 0; i < 18; i++) {
          const t = Math.random(), px = ev.sx + (x - ev.sx) * t, pz = ev.sz + (z - ev.sz) * t;
          this.particles.add(px, h(px, pz) + 1.2 + Math.sin(t * Math.PI) * 0.8, pz, (x - ev.sx) * 0.5, 0, (z - ev.sz) * 0.5, 0.45, 0.07, i % 2 ? FOAM : SEA, 0, 0.95);
        }
        this.ring(x, z, 0x5fc8f0, 0.4, ev.r, 0.8);
        audio?.play('wave', near * 0.8);
        break;
      }
      case 'tidespring': // Getijdenbron: a ring of water, droplets springing up
        this.ring(x, z, 0x7fe0e0, 0.4, ev.r, 0.8);
        this.burstAt(x, z, 0.4, { n: 24, color: 0xbff2ff, speed: 2, up: 3, life: 1.0, size: 0.08, grav: 4, spread: ev.r * 0.5 });
        audio?.play('song', near);
        break;
      case 'lure': { // Lokroep: rings of song closing in on the spot, and notes towards the queen
        for (let i = 0; i < 3; i++) this.ring(x, z, 0xf0c8ff, ev.r + 1.2 - i * 0.5, 0.3, 0.5 + i * 0.2);
        const h = this.map.heightAt;
        for (let i = 0; i <= 10; i++) {
          const t = i / 10, px = x + (ev.sx - x) * t, pz = z + (ev.sz - z) * t;
          this.particles.add(px, h(px, pz) + 1.4 + Math.sin(t * Math.PI * 2) * 0.3, pz, (ev.sx - x) * 0.3, 0.3, (ev.sz - z) * 0.3, 0.5 + t * 0.4, 0.08, NOTE, 0, 0.95);
        }
        audio?.play('lure', near);
        break;
      }
      case 'deepcall': // Roep van de Diepte: the ground (or the water) splits where the tentacles rise
        this.ring(x, z, 0x2f6fa0, 0.5, ev.r, 1);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (!u) continue;
          this.burstAt(u.x, u.z, 0.2, { n: 14, color: 0x6a5a48, speed: 2.4, up: 3, life: 0.8, size: 0.12, spread: 0.4 });
          this.burstAt(u.x, u.z, 0.3, { n: 10, color: 0xbfefff, speed: 1.6, up: 3.5, life: 0.9, size: 0.08, spread: 0.3 });
        }
        audio?.play('deep', Math.max(near, 0.4));
        if (near > 0.3) this.opts.rig?.shake(0.4);
        break;
      case 'growth': // Groeikracht
        this.ring(x, z, 0x9fd86a, 0.4, ev.r, 0.8);
        this.burstAt(x, z, 0.6, { n: 24, color: 0x8cc456, speed: 2.2, up: 1.4, life: 1.1, size: 0.09, grav: -0.5, spread: ev.r * 0.6 });
        audio?.play('heal', near);
        break;
      case 'awaken': // Het Woud Ontwaakt
        this.ring(x, z, 0x7fae4a, 0.5, ev.r, 1.2);
        this.flashAt(x, this.floor(x, z) + 1.5, z, 7, 0xb8ff8a, 0.6);
        audio?.play('awaken', Math.max(near, 0.5));
        break;
      case 'treeBack': this.showTree(ev.tree); break;
      case 'hawkeye': audio?.play('screech', near); break;
      case 'net': { // Vangnet: a net flies from the hunter and wraps round the target
        const h = this.map.heightAt;
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, px = ev.sx + (x - ev.sx) * t, pz = ev.sz + (z - ev.sz) * t;
          this.particles.add(px, h(px, pz) + 1.2 + Math.sin(t * Math.PI) * 0.5, pz, 0, 0, 0, 0.25 + t * 0.2, 0.06, ROPE, 0, 0.95);
        }
        this.burstAt(x, z, ev.air ? 2 : 0.8, { n: 16, color: 0xc8b088, speed: 1.6, up: 0.6, life: 0.6, size: 0.07, spread: 0.5 });
        this.ring(x, z, 0xc8b088, 0.2, 1.1, 0.5);
        audio?.play('net', near);
        break;
      }
      case 'hunt': // De Wilde Jacht
        this.ring(x, z, 0x9ad8ff, 0.4, 3, 0.9);
        this.burstAt(x, z, 0.6, { n: 30, color: 0xbfe8ff, speed: 2.6, up: 1.4, life: 1.0, size: 0.11, spread: 1.4 });
        audio?.play('howl', Math.max(near, 0.4));
        break;
      case 'wither':
        if (!this.visibleFx(x, z)) break;
        this.burstAt(x, z, 0.4, { n: 6, color: 0x8a6a3a, speed: 0.8, up: 0.6, life: 1.2, size: 0.07, grav: 0.4, spread: 0.4 });
        audio?.play('wither', near * 0.5);
        break;
      case 'hammer':
        this.burstAt(x, z, 0.6, { n: 2, color: 0xffe9a8, speed: 1.5, up: 2, life: 0.3, size: 0.05 });
        audio?.play('knock', near * 0.6);
        break;
      case 'treeGone': this.hideTree(ev.tree, true); break;
      case 'treeFall':
        this.hideTree(ev.tree);
        if (this.visibleFx(x, z)) audio?.play('treeFall', near);
        break;
      case 'deposit':
        if (own && near > 0.15) {
          this.text(x, this.floor(x, z) + 3.2, z, `+${ev.amt}`, ev.res === 'gold' ? 'gold' : 'wood');
          if (ev.res === 'gold') this.burstAt(x, z, 2.5, { n: 3, color: 0xffe14a, speed: 1, up: 2, life: 0.5, size: 0.06 });
        }
        break;
      case 'bounty':
        this.text(x, this.floor(x, z) + 2.2, z, `+${ev.amt}`, 'gold');
        audio?.play('coin', near);
        break;
      case 'slam':
        this.ring(x, z, 0xffe3a0, 0.4, ev.r * 1.1, 0.5);
        this.ring(x, z, 0xffffff, 0.2, ev.r * 0.7, 0.35);
        this.burstAt(x, z, 0.2, { n: 22, color: 0xa08a68, speed: 5, up: 3, life: 0.8, size: 0.16, spread: 1 });
        this.burstAt(x, z, 0.2, { n: 12, color: 0xd8cdb8, speed: 3, up: 1, life: 1, size: 0.3, grav: 0.4, spread: 1 });
        audio?.play('slam', near);
        if (near > 0.3) this.opts.rig?.shake(0.5);
        break;
      case 'bless':
        this.ring(x, z, 0xfff2a0, 0.5, ev.r, 0.8);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (!u) continue;
          this.burstAt(u.x, u.z, 0.4, { n: 6, color: 0xfff08a, speed: 0.5, up: 2.5, life: 1, size: 0.07, grav: 0.8 });
        }
        audio?.play('bless', near);
        break;
      case 'warn': // a mission's warning: a ring where something is about to come down (missie 9: Sibrand's star rain)
        this.ring(x, z, ev.color ?? 0xcfe6ff, ev.r * 1.15, ev.r * 0.95, ev.life ?? 1.4);
        break;
      case 'starfall':
        this.ring(x, z, 0xcfe6ff, 0.3, ev.r, 0.6);
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * ev.r;
          this.burstAt(x + Math.cos(a) * r, z + Math.sin(a) * r, 3 + Math.random() * 2, { n: 4, color: 0xfff6c8, speed: 0.5, up: -6, life: 0.5, size: 0.1, grav: -8 });
        }
        audio?.play('starfall', near);
        break;
      case 'moonwell':
        this.ring(x, z, 0xcfe6ff, 0.5, ev.r, 0.8);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.4, { n: 6, color: 0xd8ecff, speed: 0.5, up: 2.5, life: 1, size: 0.07, grav: 0.8 });
        }
        audio?.play('bless', near);
        break;
      case 'thornshield':
        this.ring(x, z, 0x6fb04a, 0.5, ev.r, 0.8);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.8, { n: 6, color: 0x9fd86a, speed: 1.2, up: 0.6, life: 0.6, size: 0.07, grav: 0 });
        }
        audio?.play('shield', near);
        break;
      case 'fireball': audio?.play('fireball', near); break;
      case 'ringbell':
        // golden sound waves rolling out from the tower
        for (let i = 0; i < 3; i++) this.ring(x, z, 0xffd34d, 0.5, ev.r * (0.45 + i * 0.28), 0.7 + i * 0.25);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 1.2, { n: 4, color: 0xffe27a, speed: 0.8, up: 1.5, life: 0.7, size: 0.07, grav: 0 });
        }
        audio?.play('bell', Math.max(near, own ? 0.8 : 0));
        break;
      case 'awaken':
        this.burstAt(x, z, 0.6, { n: 12, color: 0xe5bf5a, speed: 1.5, up: 2, life: 0.7, size: 0.08 });
        audio?.play('poof', near * 0.6);
        break;
      case 'tamed':
        this.ring(x, z, 0x9fd86a, 0.3, 2.0, 0.7);
        this.burstAt(x, z, 0.8, { n: 14, color: 0xffe27a, speed: 1.4, up: 2, life: 0.8, size: 0.08, grav: 0 });
        audio?.play('item', near);
        break;
      case 'itemDrop': this.burstAt(x, z, 0.4, { n: 10, color: 0xffe27a, speed: 1.5, up: 2.5, life: 0.6, size: 0.07 }); audio?.play('coin', near); break;
      case 'itemPick': case 'itemBuy': case 'itemGive':
        this.burstAt(x, z, 0.8, { n: 10, color: 0xffe27a, speed: 1.2, up: 2, life: 0.6, size: 0.07, grav: 0 });
        if (own) audio?.play('item', 1);
        break;
      case 'potion':
        this.burstAt(x, z, 0.5, { n: 12, color: 0xff6a6a, speed: 0.8, up: 2.6, life: 0.9, size: 0.08, grav: 0.6 });
        audio?.play('heal', near);
        break;
      case 'incoming':
        // a warning circle on the ground, and (for meteors) something falling from the sky
        this.ring(x, z, ev.key === 'firerain' ? 0xff8a2a : ev.key === 'fallingstar' ? 0xcfe6ff : ev.key === 'stormsurge' ? 0x8fc8ff : ev.key === 'cavein' ? 0x8a7a66 : 0xffd34d, ev.r, ev.r * 0.9, ev.delay);
        if (ev.key === 'stormsurge') { audio?.play('thunder', near); break; }
        if (ev.key === 'cavein') { // Instorting (#121): rocks come down, one after another
          for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, rr = Math.random() * ev.r * 0.6; this.fallers.push({ x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, t: -i * 0.08, T: ev.delay - 0.24, model: 'rock' }); }
          audio?.play('rockfall', near);
          break;
        }
        if (ev.key !== 'firerain') this.fallers.push({ x, z, t: 0, T: ev.delay, model: ev.key === 'skyhammer' ? 'bigHammer' : ev.key === 'meteor' ? 'meteorRock' : 'starRock' });
        audio?.play(ev.key === 'firerain' ? 'fireball' : 'incoming', near);
        break;
      case 'impact': {
        const big = ev.key === 'skyhammer' || ev.key === 'meteor';
        if (ev.key === 'stormsurge') { // Stormvloed: a wave of lightning, bolt after bolt
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * 6.28, rr = Math.random() * ev.r;
            const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, py = this.map.heightAt(px, pz);
            for (let k = 0; k < 8; k++) this.particles.add(px + (Math.random() - 0.5) * 0.25, py + 0.3 + k * 0.75, pz + (Math.random() - 0.5) * 0.25, 0, 0, 0, 0.16, 0.15, ZAP, 0, 1);
            this.burstAt(px, pz, 0.2, { n: 5, color: 0xd8eeff, speed: 2.2, up: 1.5, life: 0.35, size: 0.08 });
          }
          this.flashAt(x, this.floor(x, z) + 2, z, 8, 0xd8eeff, 0.25);
          audio?.play('thunder', near * 0.7);
          if (near > 0.3) this.opts.rig?.shake(0.25);
          break;
        }
        if (ev.key === 'firerain') {
          for (let i = 0; i < 5; i++) {
            const a = Math.random() * 6.28, rr = Math.random() * ev.r;
            const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, py = this.map.heightAt(px, pz);
            for (let k = 0; k < 4; k++) this.particles.add(px, py + 5 - k * 0.6, pz, 0, -14, 0, 0.35, 0.18, { r: 1, g: 0.5 + Math.random() * 0.3, b: 0.1 }, -9, 1);
            this.burstAt(px, pz, 0.2, { n: 6, color: 0xff8a2a, speed: 2, up: 2, life: 0.5, size: 0.12 });
          }
          audio?.play('explosion', near * 0.5);
          break;
        }
        if (ev.key === 'cavein') { // Instorting: dust and stone chips
          this.burstAt(x, z, 0.3, { n: 26, color: 0x8a7a66, speed: 3.4, up: 3, life: 1.0, size: 0.2, spread: ev.r * 0.6 });
          this.burstAt(x, z, 0.3, { n: 14, color: 0x4d4843, speed: 4, up: 4, life: 0.8, size: 0.12, grav: 9, spread: ev.r * 0.5 });
          this.ring(x, z, 0x8a7a66, 0.3, ev.r * 1.3, 0.6);
          if (near > 0.2) this.opts.rig?.shake(0.4);
          break;
        }
        if (ev.key === 'eruption') { // a lava bomb lands: a splash of lava and a cloud of soot
          this.burstAt(x, z, 0.3, { n: 22, color: 0xff7a1a, speed: 4, up: 4, life: 0.8, size: 0.13, spread: ev.r * 0.4 });
          this.burstAt(x, z, 0.5, { n: 10, color: 0x3a3430, speed: 1.6, up: 2.2, life: 1.4, size: 0.3, grav: 0.4, spread: ev.r * 0.5 });
          this.ring(x, z, 0xff8a2a, 0.3, ev.r * 1.2, 0.5);
          this.flashAt(x, this.floor(x, z) + 1, z, 4, 0xff8a2a, 0.3);
          audio?.play('explosion', near * 0.7);
          if (near > 0.3) this.opts.rig?.shake(0.35);
          break;
        }
        const col = ev.key === 'fallingstar' ? 0xcfe6ff : ev.key === 'skyhammer' ? 0xffe27a : 0xff8a2a;
        this.ring(x, z, col, 0.3, ev.r * 1.3, big ? 0.9 : 0.6);
        this.burstAt(x, z, 0.3, { n: big ? 40 : 18, color: col, speed: big ? 6 : 3.5, up: big ? 5 : 3, life: big ? 1.1 : 0.7, size: big ? 0.2 : 0.12, spread: ev.r * 0.5 });
        this.burstAt(x, z, 0.3, { n: big ? 20 : 8, color: 0x9b8a72, speed: 3, up: 4, life: 1.2, size: 0.25, spread: ev.r });
        audio?.play(big ? 'explosion' : 'starfall', near);
        if (near > 0.2) this.opts.rig?.shake(big ? 0.9 : 0.3);
        break;
      }
      case 'dawn': case 'eternalnight':
        this.ring(x, z, ev.key === 'dawn' || ev.mode === 'day' ? 0xffe27a : 0x7b4fb5, 0.5, 14, 1.4);
        audio?.play(ev.mode === 'day' ? 'dawn' : 'night', 1);
        break;
      case 'mirror':
        this.ring(x, z, 0xd8c8ff, 0.4, ev.big ? 8 : 2.2, 0.7);
        this.burstAt(x, z, 0.8, { n: 16, color: 0xe8dcff, speed: 2.2, up: 1.5, life: 0.7, size: 0.07, grav: 0 });
        audio?.play('mirror', near);
        break;
      case 'veil':
        this.ring(x, z, 0x9a7ad8, 0.5, ev.r, 0.9);
        for (const id of ev.ids || []) {
          const u = this.world.entities.get(id);
          if (u) this.burstAt(u.x, u.z, 0.6, { n: 5, color: 0x8a6ad0, speed: 0.6, up: 1.2, life: 0.9, size: 0.09, grav: 0 });
        }
        audio?.play('veil', near);
        break;
      case 'teleport':
        this.ring(x, z, 0xcfe6ff, 0.3, 1.8, 0.6);
        this.burstAt(x, z, 0.4, { n: 14, color: 0xd8ecff, speed: 0.8, up: 4, life: 0.8, size: 0.08, grav: 0.4 });
        audio?.play('teleport', near);
        break;
      case 'poof':
        this.burstAt(x, z, 0.7, { n: 12, color: 0xc8b8f0, speed: 1.4, up: 1.5, life: 0.5, size: 0.1, grav: 0 });
        audio?.play('poof', near);
        break;
      case 'miss':
        this.text(x, this.floor(x, z) + 2.4, z, 'mis', 'miss');
        break;
      case 'levelup': {
        this.ring(x, z, 0xffd84a, 0.3, 2.2, 0.9);
        this.burstAt(x, z, 0.3, { n: 24, color: 0xffe066, speed: 0.8, up: 4, life: 1.3, size: 0.08, grav: 0.6, spread: 0.8 });
        this.text(x, this.floor(x, z) + 3, z, `Niveau ${ev.level}!`, 'level');
        audio?.play('levelup', Math.max(near, own ? 0.8 : 0));
        break;
      }
      case 'ready':
        // a freshly trained unit reports for duty; the jingle stays as fallback
        if (own && !audio?.voice(ev.unit, 'ready', 0.85)) audio?.play('ready', 0.9);
        break;
      case 'revived':
        this.ring(x, z, 0xffe9a0, 0.3, 2, 0.8);
        this.burstAt(x, z, 0.3, { n: 20, color: 0xfff2b0, speed: 0.6, up: 3.5, life: 1.2, size: 0.08, grav: 0.5 });
        break;
      case 'mineGone':
        this.burstAt(x, z, 1, { n: 24, color: 0x8a857a, speed: 3, up: 3, life: 1.2, size: 0.25, spread: 2 });
        audio?.play('crash', near);
        break;
    }
  }
  // Switch shadows off while playing (automatic quality on a device that cannot keep up).
  disableShadows() {
    if (!this.sun.castShadow) return false;
    this.sun.castShadow = false;
    this.shadows = false;
    return true;
  }

  // Fit the shadow camera tightly around the ground that is on screen. A loose box wastes
  // shadow-map texels and makes the GPU draw every tree around the view twice.
  fitShadow() {
    const cam = this.camera, sun = this.sun, sc = sun.shadow.camera;
    if (!this.lightBasis) {
      const z = this.sunDir.clone(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
      this.lightBasis = { x, y, z };
    }
    const { x: ax, y: ay, z: az } = this.lightBasis;
    cam.updateMatrixWorld();
    const P = cam.position, pts = this._shPts || (this._shPts = new Float32Array(8));
    let cx = 0, cz = 0;
    for (let i = 0; i < 4; i++) {
      _v.set(i === 1 || i === 2 ? 1 : -1, i < 2 ? 1 : -1, 0.5).unproject(cam).sub(P).normalize();
      const t = _v.y < -0.02 ? Math.min(160, (0 - P.y) / _v.y) : 160; // where the corner ray meets y = 0
      pts[i * 2] = P.x + _v.x * t; pts[i * 2 + 1] = P.z + _v.z * t;
      cx += pts[i * 2] / 4; cz += pts[i * 2 + 1] / 4;
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i += 2) {
      const dx = pts[i] - cx, dz = pts[i + 1] - cz;
      const lx = dx * ax.x + dz * ax.z, ly = dx * ay.x + dz * ay.z;
      x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
    }
    // margin for tall things just off screen; round the box so it does not change every frame
    const m = 4, st = 2;
    x0 = Math.floor((x0 - m) / st) * st; x1 = Math.ceil((x1 + m) / st) * st;
    y0 = Math.floor((y0 - m) / st) * st; y1 = Math.ceil((y1 + m) / st) * st;
    if (sc.left !== x0 || sc.right !== x1 || sc.bottom !== y0 || sc.top !== y1) {
      sc.left = x0; sc.right = x1; sc.bottom = y0; sc.top = y1; sc.updateProjectionMatrix();
    }
    // snap the centre to whole shadow-map texels so shadows do not shimmer while the camera pans
    const tx = (x1 - x0) / sun.shadow.mapSize.x, ty = (y1 - y0) / sun.shadow.mapSize.y;
    const lx = Math.round((cx * ax.x + cz * ax.z) / tx) * tx, ly = Math.round((cx * ay.x + cz * ay.z) / ty) * ty;
    const lz = -(ay.y * ly) / az.y; // keep the target on the y = 0 plane
    sun.target.position.set(ax.x * lx + ay.x * ly + az.x * lz, ax.y * lx + ay.y * ly + az.y * lz, ax.z * lx + ay.z * ly + az.z * lz);
    sun.position.copy(sun.target.position).addScaledVector(this.sunDir, 50);
  }

  // the Mosreus: bigger with every tree around it, smaller in the open (it grows and shrinks slowly)
  // where an amphibious unit stands in the water: wading up to the knees, swimming up to the shoulders (the Kraken up to
  // its eyes), and a mermaid floating on the surface
  wetGround(ud, def, x, z) {
    const g = this.map.heightAt(x, z), surf = WATER_Y - 0.06;
    if (g > surf) return g;
    const deep = this.world.grid && this.world.grid.wetAt(x, z) === 2;
    const sink = def.rig === 'hover' ? 0.1 : deep ? Math.min(ud.height * 0.55, 1.3) : 0.3;
    return Math.max(g, surf - sink);
  }
  mossScale(e, v, dt) {
    const t = e.moss ? 1 + 0.05 * e.moss : 0.88;
    v.ms = v.ms === undefined ? t : v.ms + (t - v.ms) * Math.min(1, dt * 1.5);
    return v.ms;
  }
  // Wilde Kudde: the spirit boars, in two rows, from the hero along the line
  drawHerds(dt, hAt) {
    for (let i = this.herds.length - 1; i >= 0; i--) {
      const H = this.herds[i];
      H.t += dt;
      if (H.t > H.dur + 0.5) { this.herds.splice(i, 1); continue; }
      const dx = H.tx - H.x, dz = H.tz - H.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, rot = Math.atan2(dx, dz);
      for (let k = 0; k < 8; k++) {
        const p = (H.t - (k % 4) * 0.06 - (k >> 2) * 0.14) / H.dur;
        if (p < 0 || p > 1) continue;
        const off = ((k % 4) - 1.5) * H.w * 0.5 + (k >> 2) * 0.35;
        const x = H.x + ux * L * p - uz * off, z = H.z + uz * L * p + ux * off;
        if (!this.visibleFx(x, z)) continue;
        ST.legA = Math.sin(this.time * 18 + k) * 0.8; ST.armR = 0; ST.armL = 0; ST.flap = 0; ST.time = this.time; ST.ph = k; ST.carry = null; ST.flame = 1;
        _q.setFromAxisAngle(_s.set(0, 1, 0), rot);
        _m.compose(_v.set(x, hAt(x, z) + Math.abs(Math.sin(this.time * 9 + k)) * 0.18, z), _q, _s.set(0.9, 0.9, 0.9));
        this.models.spiritboar.push(_m, H.color, 0.35 + Math.sin(this.time * 12 + k) * 0.1, poser, ST, null);
        if (Math.random() < dt * 24) this.particles.add(x - ux * 0.7, hAt(x, z) + 0.15, z - uz * 0.7, (Math.random() - 0.5), 0.8, (Math.random() - 0.5), 0.5, 0.12, { r: 0.62, g: 0.55, b: 0.42 }, 0.4, 0.95);
      }
    }
  }
  // Draaikolk: foam and dark water spiralling in to the middle
  updateWhirls(dt) {
    for (let i = this.whirls.length - 1; i >= 0; i--) {
      const S = this.whirls[i];
      if (this.time > S.end) { this.whirls.splice(i, 1); continue; }
      if (!this.visibleFx(S.x, S.z)) continue;
      for (let n = dt * 90 * S.r; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.7) * S.r, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, sp = 5 / (0.5 + r);
        this.particles.add(x, this.floor(x, z) + 0.1 + Math.random() * 0.3, z, Math.cos(a) * sp * r * 0.6 - Math.sin(a) * 1.2, 0.2, -Math.sin(a) * sp * r * 0.6 - Math.cos(a) * 1.2, 0.5, 0.05 + Math.random() * 0.05, Math.random() < 0.55 ? FOAM : DEEP_SEA, 0, 0.93);
      }
    }
  }
  // Lavaspleet: glowing lava along the crack, and embers rising from it; it cools down at the end
  updateFissures(dt) {
    for (let i = this.fissures.length - 1; i >= 0; i--) {
      const F = this.fissures[i];
      if (this.time > F.end) { this.fissures.splice(i, 1); continue; }
      if (!this.visibleFx(F.x + F.dx * F.len / 2, F.z + F.dz * F.len / 2)) continue;
      const fade = Math.min(1, (F.end - this.time) / 0.8);
      for (let n = dt * 60 * F.len * fade; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const al = Math.random() * F.len, sd = (Math.random() - 0.5) * F.w * 0.6, x = F.x + F.dx * al + F.dz * sd, z = F.z + F.dz * al - F.dx * sd, hot = Math.random() < 0.75;
        this.particles.add(x, this.floor(x, z) + 0.06, z, 0, hot ? 0.15 : 1.4, 0, hot ? 0.4 : 0.9, hot ? 0.17 : 0.05, hot ? LAVA_C : EMBER_C, hot ? 0 : -0.5, 0.95);
      }
    }
  }
  // Rookwolk (#121): thick grey smoke rolling over the spot
  updateSmokes(dt) {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const S = this.smokes[i];
      if (this.time > S.end) { this.smokes.splice(i, 1); continue; }
      if (!this.visibleFx(S.x, S.z)) continue;
      const fade = Math.min(1, (S.end - this.time) / 1.2);
      for (let n = dt * 26 * S.r * fade; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * S.r, x = S.x + Math.cos(a) * rr, z = S.z + Math.sin(a) * rr, g = 0.45 + Math.random() * 0.2;
        this.particles.add(x, this.floor(x, z) + 0.3 + Math.random() * 1.6, z, (Math.random() - 0.5) * 0.5, 0.25, (Math.random() - 0.5) * 0.5, 1.6 + Math.random(), 0.55 + Math.random() * 0.4, { r: g, g: g * 0.97, b: g * 0.94 }, -0.05, 0.97);
      }
    }
  }
  // Aardbeving (#121): dust and stones jump up over the shaking ground, now and then the camera shakes
  updateQuakes(dt) {
    for (let i = this.quakes.length - 1; i >= 0; i--) {
      const Q = this.quakes[i];
      if (this.time > Q.end) { this.quakes.splice(i, 1); continue; }
      if (!this.visibleFx(Q.x, Q.z)) continue;
      for (let n = dt * 14 * Q.r; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * Q.r, x = Q.x + Math.cos(a) * rr, z = Q.z + Math.sin(a) * rr;
        this.particles.add(x, this.floor(x, z) + 0.05, z, (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8, 0.6, Math.random() < 0.3 ? 0.12 : 0.2, Math.random() < 0.3 ? SOOT : DUST_C, 5, 0.96);
      }
      if (this.time > Q.next) {
        Q.next = this.time + 0.7 + Math.random() * 0.5;
        this.ring(Q.x, Q.z, 0x8a7a66, Q.r * 0.3, Q.r, 0.7);
        const cam = this.camera.position, d = Math.hypot(cam.x - Q.x, cam.z - Q.z);
        if (d < 30) this.opts.rig?.shake(0.25);
      }
    }
  }
  // Springvloed: a shallow pool of sea water, with foam and ripples
  updateFloods(dt) {
    for (let i = this.floods.length - 1; i >= 0; i--) {
      const S = this.floods[i];
      if (this.time > S.end) { this.floods.splice(i, 1); continue; }
      if (!this.visibleFx(S.x, S.z)) continue;
      for (let n = dt * 40 * S.r; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * S.r, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r;
        this.particles.add(x, this.floor(x, z) + 0.06, z, Math.sin(a) * 0.4, 0.05, Math.cos(a) * 0.4, 0.9, 0.07 + Math.random() * 0.05, Math.random() < 0.35 ? FOAM : SEA, 0, 0.97);
      }
      if (Math.random() < dt * 3) { const a = Math.random() * 6.28, r = Math.random() * S.r * 0.8; this.ring(S.x + Math.sin(a) * r, S.z + Math.cos(a) * r, 0x8fd8ff, 0.1, 0.8, 0.8); }
    }
  }
  // bee swarms: little yellow and black bees buzzing about inside the circle
  updateSwarms(dt) {
    for (let i = this.swarms.length - 1; i >= 0; i--) {
      const S = this.swarms[i];
      if (this.time > S.end) { this.swarms.splice(i, 1); continue; }
      if (!this.visibleFx(S.x, S.z)) continue;
      let n = dt * 55 * S.r;
      for (; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * S.r, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r;
        this.particles.add(x, this.floor(x, z) + 0.4 + Math.random() * 1.4, z, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3, 0.25 + Math.random() * 0.2, 0.045, Math.random() < 0.6 ? BEE_Y : BEE_K, 0, 0.9);
      }
    }
  }
  nearOwnTower(e) {
    for (const b of this.world.list) {
      if (b.kind === 'building' && b.owner === this.pid && !b.removed && b.d.attack && Math.hypot(b.x - e.x, b.z - e.z) < 8) return true;
      if (b.kind === 'unit' && b.owner === this.pid && !b.removed && b.d.trueSight && Math.hypot(b.x - e.x, b.z - e.z) < b.d.sight) return true; // Valkenoog
    }
    return false;
  }

  // lines and little flags along the queued orders of selected own units
  drawWaypoints(W, hAt, poser) {
    let n = 0, flags = 0;
    const P = this.wpPos, C = this.wpCol, seen = [];
    const seg = (ax, az, bx, bz, k) => {
      if (n >= WP_MAX) return;
      const c = WP_COLORS[k] || WP_COLORS[0], o = n * 6;
      P[o] = ax; P[o + 1] = hAt(ax, az) + 0.15; P[o + 2] = az;
      P[o + 3] = bx; P[o + 4] = hAt(bx, bz) + 0.15; P[o + 5] = bz;
      for (let i = 0; i < 6; i += 3) { C[o + i] = c[0]; C[o + i + 1] = c[1]; C[o + i + 2] = c[2]; }
      n++;
    };
    let count = 0;
    for (const id of this.selection) {
      const e = W.entities.get(id);
      if (!e || e.kind !== 'unit' || e.owner !== this.pid || e.dead || e.removed) continue;
      if (++count > 30) break;
      const wps = W.waypoints ? W.waypoints(e) : [];
      if (wps.length < 2 && !(wps[0] && wps[0].k === 3)) continue;
      let ax = e.x, az = e.z;
      for (const w of wps) { seg(ax, az, w.x, w.z, w.k); ax = w.x; az = w.z; }
      const last = wps[wps.length - 1];
      if (last.k === 3) seg(ax, az, wps[wps.length - 2].x, wps[wps.length - 2].z, 3);
      for (const w of wps) {
        if (flags >= 24 || seen.some((p) => Math.abs(p.x - w.x) < 0.8 && Math.abs(p.z - w.z) < 0.8)) continue;
        seen.push(w); flags++;
        _m.compose(_v.set(w.x, hAt(w.x, w.z), w.z), _q.identity(), _s.set(0.6, 0.6, 0.6));
        ST.time = this.time; ST.ph = w.x;
        this.models.rally.push(_m, TEAM[this.pid], 0, poser, ST);
      }
    }
    this.wpLines.geometry.setDrawRange(0, n * 2);
    if (n) { this.wpLines.geometry.attributes.position.needsUpdate = true; this.wpLines.geometry.attributes.color.needsUpdate = true; }
  }
  moveMarker(x, z, attack) {
    this.ring(x, z, attack ? 0xff4a3a : 0x5cff6a, 0.9, 0.25, 0.45);
  }

  // ---------- placement ghost ----------
  setGhost(type) {
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    this.ghostType = type;
    this.ghostCells.count = 0;
    if (!type) return;
    const def = this.defs[type];
    const g = new THREE.Group();
    for (const k in def.ch) {
      const mesh = new THREE.Mesh(def.ch[k].geo, this.ghostMat);
      g.add(mesh);
    }
    g.renderOrder = 5;
    this.ghost = g;
    this.scene.add(g);
  }
  updateGhost(x, z, check) {
    if (!this.ghost) return;
    const fp = check.fp;
    this.ghost.position.set(fp.cx, this.buildingY(fp), fp.cz);
    this.ghostMat.color.set(check.ok ? 0x7dff7d : 0xff6a5a);
    const m = this.ghostCells;
    let n = 0;
    for (let j = 0; j < fp.h; j++) for (let i = 0; i < fp.w; i++) {
      const cx = fp.ox + i + 0.5, cz = fp.oz + j + 0.5;
      _m.makeTranslation(cx, this.map.heightAt(cx, cz) + 0.06, cz);
      m.setMatrixAt(n, _m);
      _c.set(check.cells[j * fp.w + i] ? 0x3cff5a : 0xff3a2a);
      m.instanceColor.setXYZ(n, _c.r, _c.g, _c.b);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
  }

  // a Woudclan building growing (instead of a scaffold): while it is being planted, a mound with a sapling;
  // then roots crawl up and lean in like a cage, the building swells up inside them, and leaves fall at the end
  growing(e, v, y, k, teamC, dt) {
    const size = e.d.size, M = this.models;
    if (k <= 0) {
      _m.compose(_v.set(e.x, y, e.z), _q.identity(), _s.set(size * 0.5, size * 0.5, size * 0.5));
      M.sprout.push(_m, WHITE, 0, null, ST);
      return;
    }
    const w = 0.5 + 0.5 * Math.min(1, k * 1.25);
    _m.compose(_v.set(e.x, y, e.z), _q.identity(), _s.set(w, 0.04 + 0.96 * k, w));
    M[e.type]?.push(_m, teamC, v.flash * 0.6, poser, ST);
    const ry = k < 0.7 ? 0.25 + k * 1.08 : Math.max(0, (1 - k) / 0.3);
    if (ry > 0.02) {
      _m.compose(_v.set(e.x, y, e.z), _q.identity(), _s.set(1, ry, 1));
      M['roots' + size]?.push(_m, WHITE, 0, null, ST);
    }
    if (k > 0.6 && Math.random() < dt * 3 * size && this.visibleFx(e.x, e.z)) {
      const g = 0.55 + Math.random() * 0.25;
      this.particles.add(e.x + (Math.random() - 0.5) * size * 0.9, y + e.d.height * k * (0.5 + Math.random() * 0.4), e.z + (Math.random() - 0.5) * size * 0.9,
        (Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6, 1.8, 0.07, { r: g * 0.6, g, b: g * 0.3 }, -1.2, 0.97);
    }
  }
  buildingY(fp) {
    const h = this.map.heightAt;
    return (h(fp.ox, fp.oz) + h(fp.ox + fp.w, fp.oz) + h(fp.ox, fp.oz + fp.h) + h(fp.ox + fp.w, fp.oz + fp.h) + h(fp.cx, fp.cz) * 2) / 6 - 0.05;
  }

  // the wishing well's rainbow: seven coloured half-rings standing over the well for a few seconds
  showRainbow(x, z) {
    if (!this.rainbow) {
      this.rainbow = new THREE.Group();
      [0xff4a4a, 0xff9a3a, 0xffe14a, 0x5ee05a, 0x4ab8ff, 0x5a6aff, 0xb25aff].forEach((c, i) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(7 - i * 0.32, 0.17, 6, 48, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        this.rainbow.add(m);
      });
      this.scene.add(this.rainbow);
    }
    this.rainbow.position.set(x, this.floor(x, z) - 0.5, z);
    this.rainbow.rotation.y = Math.atan2(this.camera.position.x - x, this.camera.position.z - z);
    this.rainbow.visible = true;
    this.rainbowT = 0;
  }
  updateRainbow(dt) {
    if (!this.rainbow || !this.rainbow.visible) return;
    this.rainbowT += dt;
    const a = Math.min(1, this.rainbowT / 0.6) * Math.min(1, Math.max(0, (6 - this.rainbowT) / 1.5)) * 0.75;
    for (const m of this.rainbow.children) m.material.opacity = a;
    if (this.rainbowT > 6) this.rainbow.visible = false;
  }

  // ---------- lighting ----------
  updateLighting(t) {
    const W = this.world, ph = dayPhase(t), night = W.night ?? nightAt(t);  // spells can hold the sky (Dageraad, Eeuwige Nacht)
    // (a mission that holds the sky has no dusk or dawn, and its own moonlight: `shine`)
    const dusk = W.held ? 0 : Math.max(0, 1 - Math.abs(ph - 0.64) / 0.05) + Math.max(0, 1 - Math.abs(ph - 0.955) / 0.04);
    this.night = night;
    this.dayPhase = ph;
    const L = this.land.light;
    const sc = _c.set(L.sun).lerp(new THREE.Color(0x8ea6ff), night);
    sc.lerp(new THREE.Color(0xffa25e), Math.min(1, dusk) * 0.6);
    this.sun.color.copy(sc);
    this.sun.intensity = lerp(2.7, 1.25, night) * (L.dim ?? 1);
    this.hemi.color.set(L.sky).lerp(new THREE.Color(0x6a7cc0), night);
    this.hemi.groundColor.set(L.ground).lerp(new THREE.Color(0x2a3358), night);
    this.hemi.intensity = lerp(1.3, 1.05, night) * (L.dim ?? 1);
    this.bg.set(L.bg).lerp(new THREE.Color(0x0b1020), night);
    // full moon: a bright silver light and a paler, bluer sky
    const fm = this.moon = W.held ? W.held.shine ?? W.held.moon : fullMoonAt(t, night);
    if (fm > 0) {
      this.sun.color.lerp(_c2.set(0xc4d2ff).lerp(_c.set(0xff9aa4), this.redMoon), fm * 0.6);
      this.sun.intensity += 0.35 * fm;
      this.hemi.color.lerp(_c2.set(0x95a6dc), fm * 0.5);
      this.hemi.intensity += 0.1 * fm;
      this.bg.lerp(_c2.set(0x222b48).lerp(_c.set(0x40222c), this.redMoon), fm * 0.8);
    }
    // clouds: rain and snow dim the sun and grey the sky; lightning lights everything up for a moment
    const ov = this.wx.amount * (this.opts.weather === false ? 0.5 : 1), fl = this.weather.flash * (access.calm ? 0.25 : 1);
    this.sun.intensity *= 1 - 0.38 * ov;
    this.bg.lerp(_c2.set(0x3a4250), ov * 0.35);
    if (fl > 0) { this.hemi.intensity += fl * 2.2; this.bg.lerp(_c2.set(0xc8d4ff), fl * 0.45); }
    // the look (#137): the landscape's colour grade by day, a cooler and paler one by night, warm at dusk;
    // a rim of the sky's light round units and buildings (moonlight at night)
    if (lookOn()) {
      const G = this.land.grade || { tint: [1, 1, 1], sat: 1, con: 1 }, n = night, d = Math.min(1, dusk);
      setGrade([lerp(G.tint[0], 0.96, n) * (1 + 0.05 * d), lerp(G.tint[1], 1.0, n), lerp(G.tint[2], 1.06, n) * (1 - 0.06 * d)], lerp(G.sat, 0.9, n), lerp(G.con, 1.03, n));
      shared.uRimCol.value.copy(this.hemi.color).multiplyScalar(lerp(0.32, 0.5, n) * (L.dim ?? 1));
      gradeColor(this.bg);
      // the shadows of clouds drifting over the land, by day; under a grey sky there are no single clouds
      const C = shared.uCloud.value;
      C.set(0.17 * (1 - night) * (1 - 0.8 * ov), (this.time * 0.012) % 1, (this.time * 0.007) % 1); // (about a unit a second)
    }
    this.scene.fog.color.copy(this.bg);
    const wl = this.water.material.uniforms.uLight.value;
    wl.set(lerp(1, 0.55, night), lerp(1, 0.62, night), lerp(1, 0.85, night));
  }

  // ---------- per-frame ----------
  update(dt, alpha, rig) {
    this.time += dt;
    shared.uTime.value = this.time;
    const W = this.world;
    this.wx = weatherAt(this.map, W.time || 0);
    shared.uWet.value += ((this.wx.kind === 'rain' ? this.wx.amount : 0) - shared.uWet.value) * Math.min(1, dt * 0.4);
    this.redMoon += (this.redMoonT - this.redMoon) * Math.min(1, dt * 0.5);
    this.updateLighting(W.time);
    // a ley line being drained (#61): blue specks of stardust stream out from under it, away over the ground, and sink
    if (this.drain) {
      const D = this.drain, h = this.map.heightAt, dx = D.tx - D.x, dz = D.tz - D.z, l = Math.hypot(dx, dz) || 1;
      D.acc = (D.acc || 0) + dt;
      while (D.acc > 0.025) {
        D.acc -= 0.025;
        const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.6, x = D.x + Math.cos(a) * r, z = D.z + Math.sin(a) * r, v = 2.2 + Math.random() * 1.5;
        this.particles.add(x, h(x, z) + 0.12, z, (dx / l) * v, 0.15, (dz / l) * v, 1.4 + Math.random(), 0.07, LEY_C, -0.25, 1);
      }
    }
    // the towers feeding the crown (missie 9): pale specks stream over ground and water into the citadel
    for (const D of this.drains) {
      const h = this.map.heightAt, dx = D.tx - D.x, dz = D.tz - D.z, l = Math.hypot(dx, dz) || 1;
      D.acc = (D.acc || 0) + dt;
      while (D.acc > 0.12) { // (~50 specks a stream: four of them leave room in the particle pool for the fighting)
        D.acc -= 0.12;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.9, x = D.x + Math.cos(a) * r, z = D.z + Math.sin(a) * r, v = 3.2 + Math.random();
        const y0 = Math.max(WATER_Y, h(x, z)) + 1.2, life = l / v;
        this.particles.add(x, y0, z, (dx / l) * v, ((D.ty ?? 3) + 0.9 - y0) / life, (dz / l) * v, life, 0.12, LEY_C, 0, 1);
      }
    }
    if (this.dome) {
      const D = this.dome, k = D.userData;
      if (k.shatter) {
        k.shatter += dt;
        D.scale.setScalar(k.r * (1 + k.shatter * 0.35));
        const o = Math.max(0, 1 - k.shatter / 1.2);
        k.parts[0].material.opacity = 0.12 * o; k.parts[1].material.opacity = 0.3 * o;
        if (o <= 0) { this.scene.remove(D); this.dome = null; }
      } else {
        const p = 0.35 + 0.65 * k.power, f = 0.85 + Math.sin(this.time * 1.7) * 0.15;
        k.parts[0].material.opacity = 0.12 * p * f; k.parts[1].material.opacity = (0.12 + 0.2 * p) * f;
        k.parts[1].rotation.y += dt * 0.05;
      }
    }
    if (this.beam) {
      const b = this.beam, k = b.userData;
      k.a += ((k.on ? 0.6 : 0) - k.a) * Math.min(1, dt * 0.8);
      const o = k.a * (0.8 + Math.sin(this.time * 2.3) * 0.2);
      k.parts[0].material.opacity = o; k.parts[1].material.opacity = o * 0.35;
      b.visible = k.a > 0.01;
    }
    // distance fog follows the zoom (55..110 at the default zoom of 24)
    // (a swamp is hazier: its landscape pulls the fog closer)
    const fk = this.land.light.fog * (1 - 0.22 * this.wx.amount);
    this.scene.fog.near = (25 + rig.dist * 1.25) * fk;
    this.scene.fog.far = (55 + rig.dist * 2.3) * (0.5 + fk * 0.5);
    // shadow camera follows view target
    if (this.sun.castShadow) {
      this.fitShadow();
    } else {
      this.sun.target.position.set(rig.tx, 0, rig.tz);
      this.sun.position.set(rig.tx + this.sunDir.x * 50, this.sunDir.y * 50, rig.tz + this.sunDir.z * 50);
    }

    for (const k in this.models) this.models[k].begin();
    this.halos.begin(this.camera.quaternion);
    const glowA = 0.3 + 0.45 * Math.max(this.night || 0, this.land.light.glow || 0); // glows show more at night (and in the Askam)
    // smithing levels per player: w = weapons, a = armour (drawn as shine on metal parts)
    const upLv = W.players.map((P) => {
      const o = { w: 0, a: 0 };
      for (const k in P.up || {}) { const U = UPGRADES[k]; if (U) { if (U.dmg) o.w += P.up[k]; if (U.armor) o.a += P.up[k]; } }
      return o;
    });
    const vis = this.visible;
    vis.length = 0;
    let nRing = 0, nAura = 0, nBar = 0;
    const camQ = this.camera.quaternion;
    const right = _v.set(1, 0, 0).applyQuaternion(camQ).clone();
    const fog = this.fog;
    const hAt = this.map.heightAt;
    const showAll = this.showAllBars;

    for (const e of W.list) {
      if (e.removed) continue;
      const own = e.owner === this.pid;
      const ally = !own && this.pid >= 0 && W.allied && W.allied(e.owner, this.pid); // a teammate's: always in sight
      if (e.kind === 'unit') {
        if (e.inside) continue;
        if (!own && !ally && !fog.sees(e)) continue;
        if (!own && !ally && e.hidden) continue; // under the veil and not detected
      } else if (e.kind === 'bramble') {
        if (!own && !ally && !fog.sees(e)) continue; // brambles come and go: only seen while in sight, like units
      } else if (!own && !ally && !e.seen && fog.enabled) continue;
      const v = e.v || (e.v = { walk: 0, ph: Math.random() * 6, seq: e.animSeq, swing: 9, flash: 0, hp: e.hp, deadT: e.anim === 'dead' ? 5 : 0, rot: e.rot });
      const x = lerp(e.px, e.x, alpha), z = lerp(e.pz, e.z, alpha);
      const rot = lerpAngle(e.prot, e.rot, alpha);
      if (e.hp < v.hp - 0.5) v.flash = 0.45;
      v.hp = e.hp;
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt * 2.2);
      const sel = this.selection.has(e.id);
      const teamC = e.owner >= 0 ? TEAM[e.owner] : WHITE;

      if (e.kind === 'unit') {
        const def = this.defs[e.type];
        const ud = e.d;
        if (e.animSeq !== v.seq) { v.seq = e.animSeq; v.swing = 0; }
        v.swing += dt;
        const walking = e.anim === 'walk';
        v.walk += ((walking ? 1 : 0) - v.walk) * Math.min(1, dt * 10);
        v.ph += dt * ud.speed * (def.rig === 'rider' || def.rig === 'quad' ? 2.4 : 3.1);
        v.roll = (v.roll || 0) + dt * ud.speed * v.walk / 0.27; ST.roll = v.roll; // the mine cart's wheels
        const dur = (ud.windup || 0.4) / 0.55;
        const s = v.swing / dur;
        let swing = s < 1 ? swingCurve(s) : 0;
        if (e.anim === 'work') swing = swingCurve((this.time * 1.33 + v.ph * 0.1) % 1);
        const sw = Math.sin(v.ph);
        ST.legA = sw * (def.rig === 'rider' ? 0.75 : 0.65) * v.walk;
        ST.armR = -sw * 0.45 * v.walk + swing;
        ST.armL = sw * 0.45 * v.walk;
        ST.carry = e.carry;
        let lean = 0.07 * v.walk, bob = Math.abs(sw) * 0.06 * v.walk, fz = 0;
        if (def.rig === 'archer') {
          ST.armR = -sw * 0.3 * v.walk + (s < 1 ? -Math.sin(Math.min(1, s * 1.4) * Math.PI) * 0.5 : 0);
          ST.armL = (s < 1 ? -0.25 * Math.sin(Math.min(1, s) * Math.PI) : 0) + sw * 0.2 * v.walk;
        } else if (def.rig === 'quad') {
          const lunge = s < 1 ? Math.sin(Math.min(1, s * 1.6) * Math.PI) : 0;
          fz = lunge * 0.3; lean = -lunge * 0.18;
          bob = Math.abs(sw) * 0.05 * v.walk;
        } else if (def.rig === 'rider') {
          bob = Math.abs(Math.sin(v.ph * 0.5)) * 0.1 * v.walk;
          lean = 0;
        } else if (def.rig === 'hover') {
          // wisps float and flutter
          ST.flap = Math.sin(this.time * 16 + v.ph) * 0.55;
          bob = 0.22 + Math.sin(this.time * 3 + e.id) * 0.07;
          lean = 0.1 * v.walk + (e.anim === 'work' ? Math.sin(this.time * 9) * 0.15 : 0);
        } else if (def.rig === 'flyer') {
          // hover with flapping wings; dive towards the target when attacking
          const dive = s < 1 ? Math.sin(Math.min(1, s * 1.3) * Math.PI) : 0;
          ST.flap = Math.sin(this.time * (7 + 5 * v.walk) + v.ph) * (0.55 + 0.25 * v.walk) - 0.1;
          ST.armR = -0.2 - dive * 0.5; ST.armL = 0;
          bob = (ud.fly || 2) + Math.sin(this.time * 2.2 + e.id) * 0.12 - dive * 0.9;
          lean = 0.12 * v.walk + dive * 0.35; fz = dive * 0.4;
        } else if (swing < -0.5 && e.anim !== 'work') lean += 0.1;
        if (e.id === this.talker && e.anim !== 'dead' && v.walk < 0.5) {
          ST.armL = -0.75 - Math.sin(this.time * 6.5) * 0.3;
          ST.armR = Math.min(ST.armR, -0.1 - Math.max(0, Math.sin(this.time * 4.1 + 1)) * 0.4);
          bob += Math.abs(Math.sin(this.time * 6.5)) * 0.03;
        }
        const lured = (e.walkT > W.time && e.lure) || e.lured; // Lokroep: walking to the queen (a flier comes down)
        const netted = e.netT > W.time || e.netted, down = netted || (lured && ud.air), flyY = def.rig === 'flyer' && down ? 0.3 : ud.fly || 0;
        if (def.rig === 'flyer' && down) { bob = 0.3; ST.flap = Math.sin(this.time * 22 + e.id) * 0.25; } // Vangnet: down on the ground
        if ((e.walkT > W.time && !lured) || e.sleepwalk) lean += Math.sin(this.time * 4 + e.id) * 0.15; // Sporenwolk
        let fall = 0, sink = 0;
        if (e.anim === 'dead') {
          v.deadT += dt;
          fall = Math.min(1, v.deadT / 0.45);
          sink = Math.max(0, v.deadT - 2.8) * 0.45;
          ST.legA = 0; ST.armR = -0.4 * fall; ST.armL = 0.3 * fall; ST.flap = 0.6 * (1 - fall);
          bob = ud.fly ? ud.fly * Math.max(0, 1 - v.deadT / 0.6) : 0; lean = 0;
        }
        const ground = ud.amph ? this.wetGround(ud, def, x, z) : hAt(x, z);
        const y = ground + bob - sink;
        const sc = def.scale * (ud.forest ? this.mossScale(e, v, dt) : 1) * (e.big || 1); // (big: a mission's boss, #33)
        _q.setFromAxisAngle(_s.set(0, 1, 0), rot);
        _m.compose(_v.set(x, y, z), _q, _s.set(sc, sc, sc));
        if (fall > 0) { _m2.makeRotationZ(fall * 1.45 * (e.id % 2 ? 1 : -1)); _m.multiply(_m2); }
        if (lean || fz) { _m2.makeRotationX(lean); _m2.setPosition(0, 0, fz); _m.multiply(_m2); }
        ST.time = this.time; ST.ph = e.id; ST.flame = 1; // glowing parts (mirrors, staffs, wisps)
        // illusions shimmer for their owner (and for enemies near their own towers); veiled units for their owner
        let fl = v.flash;
        if ((e.illusion && (own || this.nearOwnTower(e))) || (own && (e.invis || e.invisT > W.time))) fl = Math.max(fl, 0.22 + Math.sin(this.time * 6 + e.id) * 0.12);
        if (e.frog || e.frogT > W.time) {
          // cursed by the wishing well: drawn as a frog (with a little hop) instead of the hero
          const hop = Math.abs(Math.sin(this.time * 7 + e.id)) * 0.25 * v.walk, fs = this.defs.cursedFrog.scale;
          _m.compose(_v.set(x, hAt(x, z) + hop, z), _q, _s.set(fs, fs, fs));
          this.models.cursedFrog.push(_m, teamC, fl, poser, ST, null);
        } else this.models[e.type].push(_m, teamC, fl, poser, ST, ud.hero || ud.worker || ud.creep ? null : upLv[e.owner]);
        if (this.halos.cap && def.ch.glows.length && e.anim !== 'dead' && !(e.frog || e.frogT > W.time)) this.glowHalos(def, _m, glowA);
        // Het Smidsvolk: steam puffs from the golem's and the cart's chimneys and the boilers on their backs
        if (def.steam && e.anim !== 'dead' && (own || ally || fog.sees(e))) this.puff(def.steam, STEAM, x, y, z, rot, sc, dt * (walking ? 5 : 2) * this.puffRate);
        if (e.anim !== 'dead') {
          vis.push({ e, x, y: ground + flyY, z, h: ud.height * sc, r: e.r });
          // the Getijdenkust in the water: a ring of foam round whoever wades or swims
          if (ground < WATER_Y - 0.1 && Math.random() < dt * (walking ? 10 : 2.5)) {
            const a = Math.random() * 6.28, r = e.r * (0.8 + Math.random() * 0.5);
            this.particles.add(x + Math.cos(a) * r, WATER_Y, z + Math.sin(a) * r, Math.cos(a) * 0.4, 0.15, Math.sin(a) * 0.4, 0.7, 0.07, FOAM, 0, 0.95);
          }
          // Bubbelschild: a glassy bubble round the unit
          if ((e.bubbleT > W.time && e.bubble > 0) || e.bubbled) {
            this.halos.add(x, ground + flyY + ud.height * 0.5, z, ud.height * 2.2 + 0.6, 0x9fe0ff, 0.22);
            if (Math.random() < dt * 4) this.particles.add(x + (Math.random() - 0.5) * 1.2, ground + flyY + Math.random() * ud.height, z + (Math.random() - 0.5) * 1.2, 0, 0.6, 0, 0.7, 0.05, FOAM, 0, 0.97);
          }
          // sleeping units: a little Zzz
          const sl = this.sleepers.get(e.id);
          if (sl !== undefined) {
            if (sl < this.time || e.sleep === false || e.dead) this.sleepers.delete(e.id);
            else if (Math.random() < dt * 2.5) this.particles.add(x + 0.2, hAt(x, z) + ud.height + 0.3, z, 0.25, 0.6, 0, 1.2, 0.12, { r: 0.92, g: 0.88, b: 1 }, 0, 0.99);
          }
          // Smeedvuur: little flames lick round the soldier; Heet ijzer: sparks fly off its weapon
          const fo = (e.forged || (e.forgeT > W.time ? 1 : 0) + (e.hotT > W.time ? 2 : 0)) & 3;
          if (fo & 1 && Math.random() < dt * 7) this.particles.add(x + (Math.random() - 0.5) * 0.6, hAt(x, z) + flyY + Math.random() * ud.height * 0.7, z + (Math.random() - 0.5) * 0.6, 0, 1.1, 0, 0.45, 0.07, LAVA_C, 0, 0.96);
          if (fo & 2 && Math.random() < dt * 5) this.particles.add(x + (Math.random() - 0.5) * 0.5, hAt(x, z) + flyY + ud.height * (0.4 + Math.random() * 0.4), z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.5, 1.2, (Math.random() - 0.5) * 1.5, 0.35, 0.04, SPARK, -4, 0.97);
          // units rallied by the bell sparkle golden
          if ((e.rallyT > W.time || e.rallied) && Math.random() < dt * 5) {
            this.particles.add(x + (Math.random() - 0.5) * 0.6, hAt(x, z) + 0.3 + Math.random() * ud.height, z + (Math.random() - 0.5) * 0.6, 0, 0.8, 0, 0.6, 0.06, { r: 1, g: 0.85, b: 0.35 }, 0, 0.97);
          }
          // Sporenwolk: sleepwalkers sway under a little cloud of spores
          if (lured && Math.random() < dt * 5) { // Lokroep: little notes above the head
            this.particles.add(x + (Math.random() - 0.5) * 0.4, hAt(x, z) + flyY + ud.height + 0.25, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4, 0.8, 0.07, NOTE, 0, 0.98);
          }
          if (((e.walkT > W.time && !lured) || e.sleepwalk) && Math.random() < dt * 9) {
            this.particles.add(x + (Math.random() - 0.5) * 0.5, hAt(x, z) + flyY + ud.height + 0.2 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3, 0.9, 0.08, SPORE, 0, 0.98);
          }
          // Vangnet: the ropes of the net round whoever is caught
          if (netted && Math.random() < dt * 16) {
            const a = Math.random() * Math.PI * 2, r = e.r + 0.15;
            this.particles.add(x + Math.sin(a) * r, hAt(x, z) + flyY + Math.random() * ud.height * 0.8, z + Math.cos(a) * r, 0, 0, 0, 0.35, 0.05, ROPE, 0, 0.9);
          }
          // Groeikracht: green leaves drift up
          if ((e.growT > W.time || e.growing) && Math.random() < dt * 4) {
            const spring = (e.growT > W.time && e.growW) || e.growing === 2; // Getijdenbron: droplets instead of leaves
            this.particles.add(x + (Math.random() - 0.5) * 0.6, hAt(x, z) + 0.2 + Math.random() * ud.height * 0.6, z + (Math.random() - 0.5) * 0.6, 0, 0.7, 0, 0.8, 0.06, spring ? SEA : { r: 0.55, g: 0.9, b: 0.35 }, 0, 0.97);
          }
          // a druid changing shape: a swirl of leaves
          const shf = this.shifting.get(e.id);
          if (shf !== undefined) {
            if (shf < this.time || e.dead) this.shifting.delete(e.id);
            else if (Math.random() < dt * 30) {
              const a = this.time * 6 + Math.random() * 0.6, r = 0.7;
              this.particles.add(x + Math.sin(a) * r, hAt(x, z) + 0.2 + Math.random() * 1.6, z + Math.cos(a) * r, Math.cos(a) * 1.5, 0.8, -Math.sin(a) * 1.5, 0.5, 0.07, { r: 0.5, g: 0.85, b: 0.3 }, 0, 0.95);
            }
          }
          // Razernij: a wounded berserker steams red
          if (ud.rage && !e.dead && e.hp < e.maxHp * ud.rage.below && Math.random() < dt * 7) {
            this.particles.add(x + (Math.random() - 0.5) * 0.5, hAt(x, z) + ud.height * (0.6 + Math.random() * 0.4), z + (Math.random() - 0.5) * 0.5, 0, 0.9, 0, 0.5, 0.07, { r: 1, g: 0.25, b: 0.15 }, 0, 0.96);
          }
          // slowed units trail drowsy purple motes
          if ((e.slowT > 0 || e.slowed) && Math.random() < dt * 8) {
            const a = Math.random() * 6.28;
            this.particles.add(x + Math.cos(a) * 0.4, hAt(x, z) + (ud.fly || 0) + 0.2 + Math.random() * ud.height, z + Math.sin(a) * 0.4, 0, 0.25, 0, 0.8, 0.06, { r: 0.72, g: 0.55, b: 1 }, 0, 0.97);
          }
          if (ud.hero && nAura < 8) {
            const pulse = 0.95 + Math.sin(this.time * 3) * 0.05;
            _m.compose(_v.set(x, hAt(x, z) + 0.05, z), _q.identity(), _s.set(pulse, 1, pulse));
            this.auras.setMatrixAt(nAura, _m);
            _c.set(own ? 0xffe27a : ally ? 0x9ad8ff : e.owner === 2 ? 0xffd27a : 0xff8a6a);
            this.auras.instanceColor.setXYZ(nAura++, _c.r, _c.g, _c.b);
          }
          if (sel && nRing < 200 && !this.cinema) {
            const rr = e.r * 1.35 + 0.1;
            _m.compose(_v.set(x, hAt(x, z) + 0.07, z), _q.identity(), _s.set(rr, 1, rr));
            this.rings.setMatrixAt(nRing, _m);
            _c.set(own ? 0x46ff5a : ally ? ALLY_RING : e.owner === 2 ? 0xffe14a : 0xff4a3a);
            this.rings.instanceColor.setXYZ(nRing++, _c.r, _c.g, _c.b);
          }
          if ((sel || showAll || e.hp < e.maxHp || this.hover === e.id) && nBar < 290 && !this.cinema) {
            nBar = this.bar(nBar, x, hAt(x, z) + (ud.fly || 0) + ud.height * (def.scale || 1) + 0.3, z, 1.0, e.hp / e.maxHp, right, e.maxMana ? e.mana / e.maxMana : null);
          }
        }
      } else if (e.kind === 'bramble') {
        // Kreupelhout: a bush shoots up in half a second; the berries carry the team colour
        v.age = (v.age || 0) + dt;
        const k = Math.min(1, v.age / 0.5), y = hAt(e.x, e.z);
        _q.setFromAxisAngle(_s.set(0, 1, 0), e.rot);
        _m.compose(_v.set(e.x, y, e.z), _q, _s.set(0.5 + 0.5 * k, 0.15 + 0.85 * k, 0.5 + 0.5 * k));
        this.models.bramble.push(_m, teamC, v.flash * 0.6, null, ST);
        vis.push({ e, x: e.x, y, z: e.z, h: 0.75, r: 0.45, fp: e.fp });
        if (sel && nRing < 200 && !this.cinema) {
          _m.compose(_v.set(e.x, y + 0.08, e.z), _q.identity(), _s.set(0.75, 1, 0.75));
          this.rings.setMatrixAt(nRing, _m);
          _c.set(own ? 0x46ff5a : ally ? ALLY_RING : 0xff4a3a);
          this.rings.instanceColor.setXYZ(nRing++, _c.r, _c.g, _c.b);
        }
        if ((sel || e.hp < e.maxHp - 1 || this.hover === e.id) && nBar < 290) nBar = this.bar(nBar, e.x, y + 1.05, e.z, 0.6, e.hp / e.maxHp, right, null);
      } else {
        // buildings & mines
        const fp = e.fp || footprint(e.d.size, e.x, e.z);
        if (!e.fp) e.fp = fp;
        const y = v.y ?? (v.y = this.buildingY(fp));
        const prog = e.progress ?? 1;
        const kind = e.type;
        _q.identity();
        if (e.landmark && e.rot) _q.setFromEuler(_e.set(0, e.rot, 0)); // (a building stands as it was built; a landmark of the story can be turned)
        ST.time = this.time; ST.ph = e.id * 1.7;
        if (e.d.grow && prog < 1) this.growing(e, v, y, prog, teamC, dt);
        else {
          _m.compose(_v.set(e.x, y, e.z), _q, _s.set(1, prog < 1 ? 0.12 + 0.88 * prog : 1, 1));
          if (this.models[kind]) this.models[kind].push(_m, teamC, v.flash * 0.6, poser, ST);
          if (this.halos.cap && prog >= 1 && this.defs[kind] && this.defs[kind].ch.glows.length) this.glowHalos(this.defs[kind], _m, glowA);
          if (prog < 1) {
            _m.compose(_v.set(e.x, y, e.z), _q, _s.set(1, 1, 1));
            this.models['scaffold' + e.d.size]?.push(_m, WHITE, 0, null, ST);
          }
        }
        const hgt = e.d.height * (prog < 1 ? 0.3 + 0.7 * prog : 1);
        vis.push({ e, x: e.x, y, z: e.z, h: hgt, r: e.d.size / 2, fp });
        if (sel && nRing < 200 && !this.cinema) {
          const rr = e.d.size * 0.78;
          _m.compose(_v.set(e.x, y + 0.12, e.z), _q.identity(), _s.set(rr, 1, rr));
          this.rings.setMatrixAt(nRing, _m);
          _c.set(own ? 0x46ff5a : ally ? ALLY_RING : e.kind === 'mine' || e.landmark ? 0xffe14a : 0xff4a3a); // (a landmark is nobody's)
          this.rings.instanceColor.setXYZ(nRing++, _c.r, _c.g, _c.b);
        }
        if (e.kind === 'building' && e.type !== 'merchant' && (sel || showAll || e.hp < e.maxHp - 1 || prog < 1 || this.hover === e.id) && nBar < 290 && !this.cinema) {
          const w = e.d.size * 0.7;
          nBar = this.bar(nBar, e.x, y + hgt + 0.45, e.z, w, e.hp / e.maxHp, right, prog < 1 ? prog : (e.queue && e.queue[0] && own ? e.queue[0].t / e.queue[0].total : null));
        }
        // a dragon egg hatching in the main building: it sits by the door and wobbles
        if (e.kind === 'building' && e.egg > W.time && e.fp) {
          const ex = e.fp.ox + e.fp.w + 0.2, ez = e.fp.oz + e.fp.h + 0.2, wob = Math.sin(this.time * (3 + 6 * (1 - (e.egg - W.time) / 120))) * 0.12;
          _q.setFromAxisAngle(_s.set(0, 0, 1), wob);
          _m.compose(_v.set(ex, hAt(ex, ez), ez), _q, _s.set(1.6, 1.6, 1.6));
          this.models.dragonEgg.push(_m, WHITE, 0, poser, ST);
        }
        // damaged building fire
        if (e.kind === 'building' && prog >= 1 && e.hp < e.maxHp * 0.55) {
          v.fire = (v.fire || 0) - dt;
          if (v.fire <= 0) {
            v.fire = e.hp < e.maxHp * 0.3 ? 0.08 : 0.18;
            const ox = (Math.random() - 0.5) * e.d.size * 0.6, oz = (Math.random() - 0.5) * e.d.size * 0.6;
            this.particles.add(e.x + ox, y + hgt * 0.6, e.z + oz, 0, 1.5, 0, 0.7, 0.16, { r: 1, g: 0.55 + Math.random() * 0.3, b: 0.1 }, 1, 0.99);
            this.particles.add(e.x + ox, y + hgt * 0.75, e.z + oz, 0.2, 1.2, 0, 1.6, 0.25, { r: 0.35, g: 0.33, b: 0.32 }, 0.4, 0.99);
          }
        }
        // Het Smidsvolk: chimneys smoke, kettles steam and forges spark, harder while the building is at work
        const bd = this.defs[e.type];
        if (bd && (bd.smoke || bd.steam || bd.sparks) && prog >= 1 && (own || ally || fog.visibleAt(e.x, e.z))) {
          const busy = e.queue && e.queue.length ? 2.5 : 1, k = dt * busy * this.puffRate;
          if (bd.smoke) this.puff(bd.smoke, SOOT, e.x, y, e.z, 0, 1, k * 1.6);
          if (bd.steam) this.puff(bd.steam, STEAM, e.x, y, e.z, 0, 1, k * 2);
          if (bd.sparks) this.puff(bd.sparks, bd.sparkCol ? SPARK_BLUE : SPARK, e.x, y, e.z, 0, 1, k * (busy > 1 ? 3 : 0.8));
        }
        // Bloeiseizoen: blossom drifts down around the clan's buildings
        const BL = e.kind === 'building' && prog >= 1 && e.d.faction && FACTIONS[e.d.faction].bloom;
        if (BL && Math.random() < dt * 2.5 * e.d.size && bloomLeft(W.time, BL.dur) > 0 && !(W.sky && W.sky.mode === 'night' && W.time < W.sky.until)) {
          const a = Math.random() * 6.283, rr = e.d.size * (0.3 + Math.random() * 0.4);
          this.particles.add(e.x + Math.cos(a) * rr, y + hgt * (0.7 + Math.random() * 0.4), e.z + Math.sin(a) * rr, (Math.random() - 0.5) * 0.5, -0.35, (Math.random() - 0.5) * 0.5,
            2.6, 0.07, Math.random() < 0.6 ? { r: 1, g: 0.78, b: 0.88 } : { r: 1, g: 0.95, b: 0.97 }, 0, 0.995);
        }
        // mine sparkle
        if (e.kind === 'mine' && Math.random() < dt * 1.5) {
          this.particles.add(e.x + (Math.random() - 0.5) * 2, y + 0.8 + Math.random() * 1.2, e.z + (Math.random() - 0.2) * 1.6, 0, 0.6, 0, 0.6, 0.06, { r: 1, g: 0.95, b: 0.5 }, 0, 1);
        }
      }
    }
    // camps
    for (const c of this.camps) {
      if (!fog.exploredAt(c.x, c.z)) continue;
      const y = hAt(c.x, c.z);
      _m.compose(_v.set(c.x, y, c.z), _q.identity(), _s.set(1, 1, 1));
      ST.time = this.time; ST.ph = c.ph; ST.flame = 1 + Math.sin(this.time * 13 + c.ph) * 0.15;
      this.models[c.type].push(_m, WHITE, 0, poser, ST);
      if (this.halos.cap && this.defs[c.type].ch.glows.length && fog.visibleAt(c.x, c.z)) this.glowHalos(this.defs[c.type], _m, glowA + 0.2);
      if (c.type === 'campBandit' && Math.random() < dt * 6 && fog.visibleAt(c.x, c.z)) {
        this.particles.add(c.x + (Math.random() - 0.5) * 0.3, y + 0.6, c.z + (Math.random() - 0.5) * 0.3, 0, 1.3, 0, 0.6, 0.07, { r: 1, g: 0.7, b: 0.2 }, 0.5, 1);
      }
    }
    // items lying on the ground: a bobbing pouch that glints now and then
    for (const it of W.items || []) {
      if (!fog.visibleAt(it.x, it.z)) continue;
      const y = hAt(it.x, it.z) + Math.sin(this.time * 2.5 + it.id) * 0.06;
      _q.setFromAxisAngle(_s.set(0, 1, 0), this.time * 0.8 + it.id);
      _m.compose(_v.set(it.x, y, it.z), _q, _s.set(1.3, 1.3, 1.3));
      this.models[it.type === 'tollchest' ? 'tollChest' : it.type === 'dragonegg' ? 'dragonEgg' : 'lootBag'].push(_m, WHITE, 0, poser, ST);
      if (Math.random() < dt * 1.5) this.particles.add(it.x + (Math.random() - 0.5) * 0.4, y + 0.8, it.z + (Math.random() - 0.5) * 0.4, 0, 0.5, 0, 0.6, 0.06, { r: 1, g: 0.95, b: 0.5 }, 0, 1);
    }
    // spell objects falling from the sky
    for (let i = this.fallers.length - 1; i >= 0; i--) {
      const f = this.fallers[i];
      f.t += dt;
      if (f.t >= f.T) { this.fallers.splice(i, 1); continue; }
      if (f.t < 0) continue; // (still waiting for its turn)
      // falls in from high up and further away from the camera (so it never passes through the camera)
      const k = f.t / f.T, y = hAt(f.x, f.z) + 13 * (1 - k * k), fx = f.x + (1 - k) * 2, fz = f.z - (1 - k) * 6;
      _q.setFromEuler(_e.set(f.model === 'meteorRock' || f.model === 'lavaBomb' ? this.time * 3 : 0, f.model === 'bigHammer' ? 0 : this.time * 2, 0));
      _m.compose(_v.set(fx, y, fz), _q, _s.set(1, 1, 1));
      this.models[f.model]?.push(_m, WHITE, 0, poser, ST);
      if (Math.random() < dt * 30) this.particles.add(fx, y + 0.5, fz, 0, 1, 0, 0.5, 0.25, f.model === 'starRock' ? { r: 0.8, g: 0.9, b: 1 } : { r: 1, g: 0.6, b: 0.2 }, 0, 0.98);
    }
    // projectiles
    for (const p of W.projectiles) {
      if (!fog.visibleAt(p.x, p.z)) continue;
      const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha), z = lerp(p.pz, p.z, alpha);
      const dx = p.x - p.px, dy = p.y - p.py, dz = p.z - p.pz;
      _e.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_v.set(x, y, z), _q, _s.set(1.2, 1.2, 1.2));
      (this.models[p.kind] || this.models.arrow).push(_m, WHITE, 0, null, ST);
      // magic projectiles glow and leave a trail
      const pc = PROJ_GLOW[p.kind];
      if (pc) {
        this.halos.add(x, y, z, pc.size, pc.color, 0.9);
        if (this.fxq.trails && Math.random() < dt * 40) this.particles.add(x, y, z, 0, 0.2, 0, 0.35, pc.size * 0.18, _c.set(pc.color), 0, 0.9);
      }
    }
    // rally flag for a single selected own building
    if (this.selection.size === 1) {
      const e = W.entities.get([...this.selection][0]);
      if (e && e.kind === 'building' && e.owner === this.pid && e.rally) {
        _m.compose(_v.set(e.rally.x, hAt(e.rally.x, e.rally.z), e.rally.z), _q.identity(), _s.set(1, 1, 1));
        ST.time = this.time; ST.ph = 0;
        this.models.rally.push(_m, TEAM[this.pid], 0, poser, ST);
      }
    }
    this.drawWaypoints(W, hAt, poser);
    // tutorial: a big flag where the hero should walk
    if (this.tutFlag) {
      const f = this.tutFlag;
      _m.compose(_v.set(f.x, hAt(f.x, f.z), f.z), _q.identity(), _s.set(1.6, 1.6, 1.6));
      ST.time = this.time; ST.ph = 1;
      this.models.rally.push(_m, TEAM[Math.max(0, this.pid)], 0, poser, ST);
    }
    this.drawHerds(dt, hAt);
    this.updateSwarms(dt); this.updateWhirls(dt); this.updateFloods(dt); this.updateFissures(dt); this.updateSmokes(dt); this.updateQuakes(dt);
    for (const k in this.models) this.models[k].end();
    this.rings.count = nRing; this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
    this.auras.count = nAura; this.auras.instanceMatrix.needsUpdate = true; this.auras.instanceColor.needsUpdate = true;
    this.barsBg.count = nBar; this.barsFg.count = nBar;
    for (const b of [this.barsBg, this.barsFg]) { b.instanceMatrix.needsUpdate = true; b.instanceColor.needsUpdate = true; }

    this.updateFlashes(dt);
    this.updateFireflies(dt);
    this.updateRainbow(dt);
    this.weather.update(dt, this.wx, rig, hAt, this.time, (x, z) => this.onThunder && this.onThunder(x, z), right);
    if (this.mist.count) {
      const fog = this.fog, lightK = 1 - (this.night || 0) * 0.6;
      this.mist.update(dt, this.camera.quaternion, hAt, (x, z) => (fog.visibleAt(x, z) ? 1 : fog.exploredAt(x, z) ? 0.5 : 0.1) * lightK, this.time);
    }
    this.halos.end();
    this.circles.update(dt, hAt);
    this.particles.update(dt);
    this.updateTrees(dt);
    for (const r of this.fxRings) {
      if (r.t >= r.life) { r.mesh.visible = false; continue; }
      r.t += dt;
      const k = Math.min(1, r.t / r.life);
      const rr = lerp(r.r0, r.r1, 1 - (1 - k) * (1 - k));
      r.mesh.scale.set(rr, 1, rr);
      r.mesh.material.opacity = 1 - k;
    }
    this.updateMarks(dt);
    this.updateTexts(dt);
  }

  bar(n, x, y, z, w, ratio, right, prog) {
    const h = 0.13;
    ratio = clamp(ratio, 0, 1);
    _q.copy(this.camera.quaternion);
    _m.compose(_v.set(x, y, z), _q, _s.set(w + 0.06, h + 0.06, 1));
    this.barsBg.setMatrixAt(n, _m);
    this.barsBg.instanceColor.setXYZ(n, 0.05, 0.05, 0.05);
    const off = -(w * (1 - ratio)) / 2;
    _m.compose(_v.set(x + right.x * off, y + right.y * off, z + right.z * off), _q, _s.set(Math.max(0.001, w * ratio), h, 1));
    this.barsFg.setMatrixAt(n, _m);
    _c.set(ratio > 0.6 ? 0x35d83a : ratio > 0.3 ? 0xf2d23a : 0xe8392a);
    this.barsFg.instanceColor.setXYZ(n, _c.r, _c.g, _c.b);
    n++;
    if (prog !== null && prog !== undefined && n < 299) {
      const y2 = y - 0.2;
      _m.compose(_v.set(x, y2, z), _q, _s.set(w + 0.06, 0.1, 1));
      this.barsBg.setMatrixAt(n, _m);
      this.barsBg.instanceColor.setXYZ(n, 0.05, 0.05, 0.05);
      const o2 = -(w * (1 - prog)) / 2;
      _m.compose(_v.set(x + right.x * o2, y2 + right.y * o2, z + right.z * o2), _q, _s.set(Math.max(0.001, w * prog), 0.07, 1));
      this.barsFg.setMatrixAt(n, _m);
      _c.set(0x5aa8ff);
      this.barsFg.instanceColor.setXYZ(n, _c.r, _c.g, _c.b);
      n++;
    }
    return n;
  }

  updateTexts(dt) {
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.t >= t.life) { t.el.remove(); this.texts.splice(i, 1); continue; }
      _v.set(t.x, t.y + t.t * t.rise, t.z).project(this.camera);
      const sx = (_v.x * 0.5 + 0.5) * w, sy = (-_v.y * 0.5 + 0.5) * h;
      t.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
      t.el.style.opacity = String(1 - Math.max(0, (t.t - t.life * 0.6) / (t.life * 0.4)));
    }
  }

  // ---------- picking ----------
  groundAt(sx, sy) {
    const el = this.renderer.domElement;
    const nx = (sx / el.clientWidth) * 2 - 1, ny = -(sy / el.clientHeight) * 2 + 1;
    const o = this.camera.position.clone();
    const d = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera).sub(o).normalize();
    const h = this.map.heightAt;
    let t = 0, prev = 0;
    for (let i = 0; i < 400; i++) {
      t += 0.5;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= h(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 10; k++) {
          const m = (a + b) / 2;
          const mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m;
          if (my <= h(mx, mz)) b = m; else a = m;
        }
        return { x: o.x + d.x * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    // fallback: plane y=0
    const tt = -o.y / d.y;
    return { x: o.x + d.x * tt, z: o.z + d.z * tt };
  }
  toScreen(x, y, z) {
    const el = this.renderer.domElement;
    _v.set(x, y, z).project(this.camera);
    return { x: (_v.x * 0.5 + 0.5) * el.clientWidth, y: (-_v.y * 0.5 + 0.5) * el.clientHeight, z: _v.z };
  }
  pick(sx, sy, touch = false) {
    let best = null, bd = 1e9;
    const tol = touch ? 30 : 16;
    const g = this.groundAt(sx, sy);
    for (const it of this.visible) {
      const e = it.e;
      if (e.kind === 'unit') {
        const a = this.toScreen(it.x, it.y + 0.1, it.z), b = this.toScreen(it.x, it.y + it.h, it.z);
        // distance from point to vertical segment
        const t = clamp((sy - a.y) / ((b.y - a.y) || 1), 0, 1);
        const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
        const pr = Math.abs(a.y - b.y) * 0.35 + 6;
        const d = Math.hypot(sx - px, sy - py) - pr;
        if (d < tol && d < bd) { bd = d; best = e; }
      } else {
        const fp = it.fp;
        if (g.x >= fp.ox - 0.2 && g.x <= fp.ox + fp.w + 0.2 && g.z >= fp.oz - 0.2 && g.z <= fp.oz + fp.h + 0.2) {
          const d = 4;
          if (d < bd) { bd = d; best = e; }
        } else {
          const top = this.toScreen(it.x, it.y + it.h * 0.7, it.z), bot = this.toScreen(it.x, it.y, it.z);
          const halfW = Math.abs(this.toScreen(it.x + fp.w / 2, it.y, it.z).x - bot.x);
          if (sx > bot.x - halfW && sx < bot.x + halfW && sy > top.y && sy < bot.y) {
            const d = 8;
            if (d < bd) { bd = d; best = e; }
          }
        }
      }
    }
    return best;
  }
  pickTree(gx, gz) {
    const N = this.map.size;
    let best = -1, bd = 1.1;
    const cx = Math.floor(gx), cz = Math.floor(gz);
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const ti = this.map.treeIndex[j * N + i];
      if (ti < 0 || this.world.trees[ti].wood <= 0) continue;
      const t = this.world.trees[ti];
      const d = Math.hypot(t.x - gx, t.z - gz);
      if (d < bd) { bd = d; best = ti; }
    }
    return best;
  }
  unitsInRect(x0, y0, x1, y1) {
    const out = [];
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    for (const it of this.visible) {
      if (it.e.kind !== 'unit' || it.e.owner !== this.pid) continue;
      const p = this.toScreen(it.x, it.y + it.h * 0.4, it.z);
      if (p.x >= ax - 6 && p.x <= bx + 6 && p.y >= ay - 6 && p.y <= by + 6) out.push(it.e);
    }
    return out;
  }
  onScreen(e) {
    const p = this.toScreen(e.x, this.map.heightAt(e.x, e.z), e.z);
    const el = this.renderer.domElement;
    return p.x >= 0 && p.y >= 0 && p.x <= el.clientWidth && p.y <= el.clientHeight;
  }
}
