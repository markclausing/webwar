// Client-side fog of war: visible / explored grids + smoothly fading texture.
import { MAP_SIZE } from '../config.js';
import { FACTIONS } from '../factions/index.js';
import { nightAt, fullMoonAt } from '../daynight.js';
import { fowTexture, fowBytes, shared } from './materials.js';
import { weatherAt, sightMul } from '../weather.js';
import { Sight } from '../sight.js';
import { WONDER } from '../factions/wonder.js';

const N = MAP_SIZE;

export class Fog {
  constructor(world, pid, enabled = true) {
    this.world = world;
    this.pid = pid;
    this.enabled = enabled;
    this.vis = new Uint8Array(N * N);
    this.air = new Uint8Array(N * N);   // within someone's sight circle: enemy flyers there are seen
    this.explored = new Uint8Array(N * N);
    this.sight = new Sight(world.map);  // lines of sight: forests and cliffs block the view
    this.cost = 0;
    this.target = new Float32Array(N * N);
    this.cur = new Float32Array(N * N);
    this.tmp = new Float32Array(N * N);
    this.t = 0;
    this.first = true;
    shared.uFowOn.value = enabled ? 1 : 0;
  }
  // watching a replay: the fog on (what one player saw) or off (everything); a new side starts unexplored
  setEnabled(on) {
    this.enabled = on;
    shared.uFowOn.value = on ? 1 : 0;
    this.reset();
  }
  // a cut-scene (#33) sees everything for a moment, without exploring it
  lift(on) {
    if (on === !!this.lifted) return;
    this.lifted = on;
    if (on) { this.was = this.enabled; this.enabled = false; } else { this.enabled = this.was; this.t = 0; }
    shared.uFowOn.value = this.enabled ? 1 : 0;
  }
  reset() {
    this.explored.fill(0);
    this.first = true;
    this.t = 0;
  }
  visibleAt(x, z) {
    if (!this.enabled) return true;
    const i = Math.floor(x), j = Math.floor(z);
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    return this.vis[j * N + i] === 1;
  }
  // is this (enemy) unit seen? A flyer only needs to be inside someone's sight circle.
  sees(e) {
    if (!this.enabled) return true;
    if (!(e.d && e.d.air)) return this.visibleAt(e.x, e.z);
    const i = Math.floor(e.x), j = Math.floor(e.z);
    return i >= 0 && j >= 0 && i < N && j < N && this.air[j * N + i] === 1;
  }
  exploredAt(x, z) {
    if (!this.enabled) return true;
    const i = Math.floor(x), j = Math.floor(z);
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    return this.explored[j * N + i] === 1;
  }
  update(dt) {
    if (!this.enabled) return;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.2;
      this.recompute();
    }
    // fade towards target
    const cur = this.cur, tg = this.target;
    const k = this.first ? 1 : Math.min(1, dt * 5);
    for (let i = 0; i < cur.length; i++) cur[i] += (tg[i] - cur[i]) * k;
    this.first = false;
    for (let i = 0; i < cur.length; i++) fowBytes[i] = cur[i];
    fowTexture.needsUpdate = true;
  }
  recompute() {
    const t0 = performance.now();
    const vis = this.vis, ex = this.explored, air = this.air;
    vis.fill(0); air.fill(0);
    const grid = this.world.grid, trees = grid ? (k) => grid.b[k] === 2 : () => false;
    const W = this.world, night = W.night ?? nightAt(W.time || 0);
    // teammates share their sight: everything they see, you see
    const ally = (o) => (W.allied ? W.allied(o, this.pid) : o === this.pid);
    // the wishing well's rainbow: for a little while you (and your allies) see the whole map
    const now = W.time || 0;
    if ((W.players || []).some((P, i) => P && P.revealT > now && ally(i))) { vis.fill(1); ex.fill(1); air.fill(1); }
    // Dageraad: the caster's side sees further; Eeuwige Nacht: the other side sees less
    const sky = W.sky && W.time < W.sky.until ? W.sky : null;
    const skySight = sky ? (sky.mode === 'day' ? (ally(sky.by) ? sky.sight : 0) : (!ally(sky.by) ? sky.sight : 0)) : 0;
    // rain and snow: everyone sees a little less far
    const wm = W.map ? sightMul(weatherAt(W.map, W.time || 0)) : 1;
    const moonK = 1 + 0.5 * fullMoonAt(W.time || 0, night); // the full moon: the Maanhof's night sight half as strong again
    for (const e of this.world.list) {
      if (e.removed || e.dead || !ally(e.owner) || e.kind === 'bramble') continue; // brambles have no eyes
      if (e.kind === 'building' && e.progress < 1 && e.progress < 0.05) continue;
      const np = e.kind === 'unit' && e.d.faction && FACTIONS[e.d.faction].nightPower;
      let r = Math.max(4, ((e.d.sight || 8) + (np ? np.sight * night * moonK : 0) + (e.kind === 'unit' ? skySight : 0)) * wm); // the Maanhof sees further at night
      if (e.kind === 'unit' && (e.smokeT > W.time || e.forged & 4)) r = e.smokeSee || 2; // in an enemy Rookwolk (#121)
      this.sight.look(e.x, e.z, e.kind === 'building' && e.progress < 1 ? Math.min(r, 5) : r, e.kind === 'unit' && !!e.d.air, trees, vis, ex, air);
    }
    // Wonders (#59): everyone sees every wonder, from its first stone, and a little around it
    for (const e of this.world.list) if (e.kind === 'building' && e.d.wonder && !e.removed && !ally(e.owner)) this.sight.look(e.x, e.z, WONDER.reveal, true, trees, vis, ex, air);
    this.cost = performance.now() - t0;
    const tg = this.target, tmp = this.tmp;
    for (let i = 0; i < tg.length; i++) tmp[i] = vis[i] ? 255 : ex[i] ? 118 : 22;
    // 3x3 blur for soft edges
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, z = j + dj;
        if (x < 0 || z < 0 || x >= N || z >= N) continue;
        s += tmp[z * N + x]; c++;
      }
      tg[j * N + i] = s / c;
    }
    // mark enemy buildings as seen
    for (const e of this.world.list) {
      if (e.kind === 'unit' || e.removed) continue;
      if (!e.seen && this.visibleAt(e.x, e.z)) e.seen = true;
      if (!e.seen && e.fp) {
        // any footprint corner visible counts
        if (this.visibleAt(e.fp.ox, e.fp.oz) || this.visibleAt(e.fp.ox + e.fp.w - 0.1, e.fp.oz + e.fp.h - 0.1)) e.seen = true;
      }
    }
  }
}
