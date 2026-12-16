// Prestatietest (#137): a fixed set of scenes, each with a fixed seed and a fixed camera path, timed frame by frame.
// Start it from Instellingen → Prestatietest, or open the game with ?bench (all scenes) or ?bench=kust (one scene);
// ?q=low|medium|high measures another quality without changing the setting.
// Per scene: frame times (average, p95, p99), the JavaScript time per part, the GPU time per frame (the median) where the
// browser can measure it (EXT_disjoint_timer_query_webgl2), draw calls, triangles and shader programs.
import { TICK, BUILDINGS } from './config.js';
import { footprint, placementCheck } from './rules.js';

const WARMUP = 2.5;  // seconds before measuring
const LENGTH = 12;   // seconds measured per scene

// the scenes: `game` is what the match is started with, `setup` builds the scene, `cam` moves the camera
export const SCENES = {
  // the battle that has always been the test: ~80 units in front of a forest, a little outside player 1's base
  gevecht: {
    name: 'Gevecht', game: { mode: 'bench', map: 'kroonvallei', seed: 7 },
    setup(b) {
      const W = b.W, base = W.map.starts[0];
      const dir = toward(base, { x: W.map.size / 2, z: W.map.size / 2 });
      b.a = { x: base.x + dir.x * 9, z: base.z + dir.z * 9 };
      b.c = { x: base.x + dir.x * 21, z: base.z + dir.z * 21 };
      b.mid = { x: (b.a.x + b.c.x) / 2, z: (b.a.z + b.c.z) / 2 + 3 };
      b.side = { x: -dir.z, z: dir.x };
      b.waves = [{ at: 0, n: 30 }, { at: 9, n: 10 }];
    },
    frame(b) { while (b.wave < b.waves.length && b.t >= b.waves[b.wave].at) armies(b, b.waves[b.wave++].n); },
    cam(b, rig, t) {
      rig.dist = portrait() ? 30 : 22;
      const s = Math.sin(t * 0.2) * 3;
      rig.jump(b.mid.x + b.side.x * s, b.mid.z + b.side.z * s);
    },
  },
  // the main menu: the match that plays behind it, a few minutes in, with the menu over it
  menu: {
    name: 'Hoofdmenu', game: { mode: 'spectate', map: 'kroonvallei', seed: 4821, factions: ['koninkrijk', 'woudclans'] },
    menu: true, ahead: 150,
  },
  // het Maanhof at night under a full moon: a base full of glowing things
  maannacht: {
    name: 'Maannacht', game: { mode: 'bench', map: 'rivieren', seed: 7, factions: ['maanhof', 'koninkrijk'] },
    setup(b) {
      const W = b.W, base = W.map.starts[0];
      W.held = { night: 1, moon: 1, shine: 1 };
      base3(b, base, ['moonaltar', 'dreamgarden', 'dreamgarden', 'silverweave', 'lanternhouse', 'lanternhouse', 'thorncourt',
        'cocoonnursery', 'fairyring', 'fairyring', 'moontower', 'moontower', 'moontower']);
      troops(b, base, { wisp: 8, thornknight: 6, mirrordancer: 6, dewfairy: 4, dreamweaver: 3, mothrider: 3, twilightqueen: 1, owlseer: 1 });
    },
    cam: orbit(24, 0.12),
  },
  // de Getijdenkust: water, foam and swimmers along a shore
  kust: {
    name: 'Kust', game: { mode: 'bench', map: 'eilanden', seed: 7, factions: ['getijdenkust', 'koninkrijk'] },
    setup(b) {
      const W = b.W, base = W.map.starts[0];
      base3(b, base, ['nethut', 'nethut', 'tidepool', 'coralcave', 'seashrine', 'lighthouse', 'lighthouse']);
      // the nearest deep water: the swimmers go up and down along it
      const sea = nearestWet(W, base, 2) || nearestWet(W, base, 1) || base;
      b.sea = sea;
      const swim = { shellguard: 8, harpooner: 8, crabrider: 6, siren: 4, netfisher: 6, kraken: 2, tidelord: 1 };
      const ids = [];
      let i = 0;
      for (const [type, n] of Object.entries(swim)) for (let k = 0; k < n; k++, i++) ids.push(W.spawnUnit(type, 0, sea.x + ((i % 6) - 3) * 1.3, sea.z + Math.floor(i / 6) * 1.3).id);
      const d = toward(base, sea), side = { x: -d.z, z: d.x };
      W.issue(0, { c: 'patrol', ids, x: sea.x + side.x * 14, z: sea.z + side.z * 14 });
      b.mid = { x: (base.x + sea.x) / 2, z: (base.z + sea.z) / 2 };
      b.side = side;
    },
    cam(b, rig, t) {
      rig.dist = portrait() ? 30 : 24;
      const s = Math.sin(t * 0.18) * 7;
      rig.jump(b.sea.x + b.side.x * s, b.sea.z + b.side.z * s + 2);
    },
  },
  // het Smidsvolk: a big base, every chimney smoking and every boiler steaming (in the winter)
  smidsbasis: {
    name: 'Smidsbasis', game: { mode: 'bench', map: 'bergpas', seed: 7, factions: ['smidsvolk', 'koninkrijk'] },
    setup(b) {
      const W = b.W, base = W.map.starts[0];
      base3(b, base, ['blastfurnace', 'steambrewery', 'steambrewery', 'foundry', 'foundry', 'boilerhouse', 'boilerhouse',
        'ancestorhall', 'grindery', 'cannontower', 'cannontower', 'cannontower']);
      troops(b, base, { hammerhand: 8, fusethrower: 6, minecart: 3, lavasmith: 3, steamgolem: 3, steamcannon: 2, irongiant: 1, firebeard: 1 });
      // the miners at work
      const mine = W.nearestMine(base.x, base.z);
      for (let k = 0; k < 10; k++) {
        const u = W.spawnUnit('miner', 0, base.x + (k % 5) - 2, base.z + 3 + Math.floor(k / 5));
        if (mine) W.orderGather(u, 'gold', mine.id);
      }
    },
    cam: orbit(26, 0.1),
  },
};
export const SCENE_IDS = Object.keys(SCENES);

const portrait = () => innerHeight > innerWidth;
function toward(a, b) {
  const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
}
// a slow circle round player 1's base
function orbit(dist, speed) {
  return (b, rig, t) => {
    rig.dist = portrait() ? dist + 6 : dist;
    rig.yaw = t * speed;
    rig.jump(b.home.x, b.home.z);
  };
}
// the two armies of the battle, walking into each other
function armies(b, n) {
  const W = b.W, MIX = ['swordsman', 'swordsman', 'bowman', 'bowman', 'knight'];
  const put = (pid, c, i) => {
    const cols = 6, x = c.x + ((i % cols) - cols / 2) * 1.2, z = c.z + Math.floor(i / cols) * 1.2 * (pid ? 1 : -1);
    return W.spawnUnit(MIX[i % MIX.length], pid, x, z).id;
  };
  const ids = [[], []];
  for (let i = 0; i < n / 2; i++) { ids[0].push(put(0, b.a, i)); ids[1].push(put(1, b.c, i)); }
  W.issue(0, { c: 'amove', ids: ids[0], x: b.c.x, z: b.c.z });
  W.issue(1, { c: 'amove', ids: ids[1], x: b.a.x, z: b.a.z });
}
// buildings in rings round the base (complete; where they fit)
function base3(b, base, types) {
  const W = b.W;
  let k = 0;
  for (const type of types) {
    for (let tries = 0; tries < 80; tries++, k++) {
      const r = 8 + (k % 40) * 0.35, a = k * 2.4;
      const fp = footprint(BUILDINGS[type].size, base.x + Math.cos(a) * r, base.z + Math.sin(a) * r);
      if (!placementCheck(W.grid, type, fp.cx, fp.cz).ok) continue;
      W.spawnBuilding(type, 0, fp.cx, fp.cz, true);
      break;
    }
  }
  W.updFood?.();
}
// a group of units that walk up and down in front of the base
function troops(b, base, mix) {
  const W = b.W, ids = [];
  const d = toward(base, { x: W.map.size / 2, z: W.map.size / 2 });
  const at = { x: base.x + d.x * 10, z: base.z + d.z * 10 };
  let i = 0;
  for (const [type, n] of Object.entries(mix)) for (let k = 0; k < n; k++, i++) ids.push(W.spawnUnit(type, 0, at.x + ((i % 7) - 3) * 1.2, at.z + Math.floor(i / 7) * 1.2).id);
  W.issue(0, { c: 'patrol', ids, x: at.x + d.z * 10, z: at.z - d.x * 10 });
}
function nearestWet(W, c, deep) {
  let best = null, bd = 1e9;
  for (let z = 1; z < W.map.size - 1; z++) for (let x = 1; x < W.map.size - 1; x++) {
    if (W.grid.wetAt(x + 0.5, z + 0.5) !== deep) continue;
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < bd) { bd = d; best = { x: x + 0.5, z: z + 0.5 }; }
  }
  return best;
}

// Math.random seeded for the length of a test: the computer players and the effects draw from it
export function seedRandom(seed) {
  const old = Math.random;
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => { Math.random = old; };
}

export class Bench {
  constructor(game, id) {
    this.g = game;
    this.id = id;
    this.S = SCENES[id];
    this.W = game.world;
    this.t = 0;
    this.frames = [];          // frame interval in ms
    this.gpu = [];             // GPU time per frame in ms, where it can be measured
    this.parts = { sim: 0, view: 0, hud: 0, render: 0 };
    this.calls = 0; this.tris = 0;
    this.n = 0;
    this.done = false;
    this.wave = 0;
    this.home = this.W.map.starts[0];
    // the timer for the GPU (not in every browser; never on iPhone)
    const gl = game.renderer.getContext();
    this.gl = gl;
    this.tq = gl.getExtension && gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.queries = [];
    if (this.S.setup) this.S.setup(this);
    // a few minutes into the match (the menu's)
    if (this.S.ahead) this.ahead(this.S.ahead);
    this.title = this.S.name;
  }

  // play the match on without drawing it
  ahead(sec) {
    const g = this.g, W = this.W;
    for (let t = 0; t < sec; t += TICK) {
      W.tick(TICK);
      for (const ai of g.ais) ai.update(TICK);
      const evs = W.drainEvents();
      // (what the view needs to know: trees that fell; the rest would only be effects long gone)
      const keep = evs.filter((e) => e.type === 'treeFall' || e.type === 'treeGone');
      if (keep.length) g.handleEvents(keep);
      W.treeEvents.length = 0;
    }
  }

  // the camera, before the frame is drawn (called by the game)
  camera(dt) {
    if (this.S.frame) this.S.frame(this);
    if (this.S.cam) this.S.cam(this, this.g.rig, this.t + dt);
  }

  gpuBegin() {
    if (!this.tq || this.t < WARMUP || this.done) return;
    const gl = this.gl, q = gl.createQuery();
    gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q);
    this.queries.push(q);
    this.open = true;
  }
  gpuEnd() {
    if (!this.open) return;
    this.open = false;
    const gl = this.gl, tq = this.tq;
    gl.endQuery(tq.TIME_ELAPSED_EXT);
    // the answers come a few frames later
    while (this.queries.length) {
      const q = this.queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
      if (!disjoint) this.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
      this.queries.shift();
    }
  }

  // called by the main loop once per frame, after it was drawn
  frame(dt, msFrame, msRender) {
    if (this.done) return;
    this.t += dt;
    if (this.t < WARMUP) return;
    this.frames.push(msFrame); // real time between frames, not the clamped game step
    const P = this.parts, T = this.g.timing, info = this.g.renderer.info.render;
    P.sim += T.sim; P.view += T.view; P.hud += T.hud; P.render += msRender;
    this.calls += info.calls; this.tris += info.triangles;
    this.n++;
    if (this.t >= WARMUP + LENGTH) this.finish();
  }

  finish() {
    this.done = true;
    this.g.paused = true;
    for (const q of this.queries) this.gl.deleteQuery(q);
    this.queries = [];
    const f = this.frames.slice().sort((a, b) => a - b);
    const avg = f.reduce((s, x) => s + x, 0) / f.length;
    const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    const gs = this.gpu.slice().sort((a, b) => a - b);
    const P = this.parts, n = this.n || 1, r = this.g.renderer;
    this.result = {
      scene: this.id, fps: 1000 / avg, avg, p95: pct(f, 0.95), p99: pct(f, 0.99), max: f[f.length - 1], hitches: f.filter((x) => x > 100).length,
      gpu: gs.length ? pct(gs, 0.5) : null, gpuAvg: gs.length ? gs.reduce((s, x) => s + x, 0) / gs.length : null, gpu95: gs.length ? pct(gs, 0.95) : null,
      sim: P.sim / n, view: P.view / n, hud: P.hud / n, render: P.render / n,
      calls: this.calls / n, tris: this.tris / n, programs: r.info.programs ? r.info.programs.length : 0,
      units: this.W.list.filter((e) => e.kind === 'unit' && !e.dead && !e.removed).length,
    };
    this.g.app.benchDone?.(this.result, this);
  }
}

// the report: one line per scene, then the device
export function benchReport(results, info) {
  const fx = (x, d = 1) => (x == null ? '–' : x.toFixed(d));
  const pad = (s, n) => String(s).padStart(n);
  const lines = [
    `WebWar prestatietest (${new Date().toISOString().slice(0, 10)})`,
    `Kwaliteit ${info.quality} · schaduwen ${info.shadows ? 'aan' : 'uit'} · pixelratio ${fx(info.pr, 2)} · scherm ${info.w}×${info.h}`,
    '',
    `${'scène'.padEnd(11)}${pad('fps', 5)}${pad('p95', 6)}${pad('p99', 6)}${pad('GPU', 6)}${pad('sim', 6)}${pad('beeld', 6)}${pad('HUD', 5)}${pad('render', 7)}${pad('calls', 6)}${pad('drieh.', 7)}${pad('shaders', 8)}`,
  ];
  for (const r of results) {
    lines.push(`${SCENES[r.scene].name.padEnd(11)}${pad(fx(r.fps, 0), 5)}${pad(fx(r.p95), 6)}${pad(fx(r.p99), 6)}${pad(fx(r.gpu), 6)}${pad(fx(r.sim), 6)}${pad(fx(r.view), 6)}${pad(fx(r.hud), 5)}${pad(fx(r.render), 7)}${pad(Math.round(r.calls), 6)}${pad(Math.round(r.tris / 1000) + 'k', 7)}${pad(r.programs, 8)}`);
  }
  lines.push('', '(tijden in ms per frame; GPU: de mediaan, gemeten door de browser, – als die dat niet kan)', `GPU: ${info.gpu || 'onbekend'}`, `Browser: ${navigator.userAgent}`);
  return lines.join('\n');
}
