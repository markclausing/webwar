// Client-side fog of war: visible / explored grids + smoothly fading texture.
import { MAP_SIZE } from '../config.js';
import { FACTIONS } from '../factions/index.js';
import { nightAt } from '../daynight.js';
import { fowTexture, fowBytes, shared } from './materials.js';
import { weatherAt, sightMul } from '../weather.js';

const N = MAP_SIZE;

export class Fog {
  constructor(world, pid, enabled = true) {
    this.world = world;
    this.pid = pid;
    this.enabled = enabled;
    this.vis = new Uint8Array(N * N);
    this.explored = new Uint8Array(N * N);
    this.target = new Float32Array(N * N);
    this.cur = new Float32Array(N * N);
    this.tmp = new Float32Array(N * N);
    this.t = 0;
    this.first = true;
    shared.uFowOn.value = enabled ? 1 : 0;
    this.circles = new Map();
  }
  circle(r) {
    const k = Math.round(r * 2);
    if (this.circles.has(k)) return this.circles.get(k);
    const out = [];
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= r * r) out.push(i, j);
    this.circles.set(k, out);
    return out;
  }
  visibleAt(x, z) {
    if (!this.enabled) return true;
    const i = Math.floor(x), j = Math.floor(z);
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    return this.vis[j * N + i] === 1;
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
    const vis = this.vis, ex = this.explored;
    vis.fill(0);
    const W = this.world, night = W.night ?? nightAt(W.time || 0);
    // Dageraad: the caster's side sees further; Eeuwige Nacht: the other side sees less
    const sky = W.sky && W.time < W.sky.until ? W.sky : null;
    const skySight = sky ? (sky.mode === 'day' ? (sky.by === this.pid ? sky.sight : 0) : (sky.by !== this.pid ? sky.sight : 0)) : 0;
    // rain and snow: everyone sees a little less far
    const wm = W.map ? sightMul(weatherAt(W.map, W.time || 0)) : 1;
    for (const e of this.world.list) {
      if (e.removed || e.owner !== this.pid || e.dead) continue;
      if (e.kind === 'building' && e.progress < 1 && e.progress < 0.05) continue;
      const np = e.kind === 'unit' && e.d.faction && FACTIONS[e.d.faction].nightPower;
      const r = Math.max(4, ((e.d.sight || 8) + (np ? np.sight * night : 0) + (e.kind === 'unit' ? skySight : 0)) * wm); // the Maanhof sees further at night
      const c = this.circle(e.kind === 'building' && e.progress < 1 ? Math.min(r, 5) : r);
      const ci = Math.floor(e.x), cj = Math.floor(e.z);
      for (let n = 0; n < c.length; n += 2) {
        const i = ci + c[n], j = cj + c[n + 1];
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const k = j * N + i;
        vis[k] = 1; ex[k] = 1;
      }
    }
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
