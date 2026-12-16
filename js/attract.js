// The camera of the title screen (#137): it films the match behind the menu like a trailer. A shot lasts some
// seconds: a fight from close by, a base circled slowly, or a sweep high over the land; between two shots a short
// dip to black. It only reads the world (where units were last hit, where the buildings stand), so the match plays
// the same with or without it.
import { clamp, lerp } from './util.js';
import { isPlayer } from './rules.js';

const DIP = 0.4; // seconds to black, and as long back
const smooth = (t) => t * t * (3 - 2 * t);

export class Attract {
  constructor(game, fadeEl = null) {
    this.g = game; this.fadeEl = fadeEl;
    this.shot = null; this.t = 0; this.dip = 0; this.next = null; this.last = '';
    this.retarget = 0;
  }

  // a fight: the spot where the most units were hit in the last few seconds
  hotSpot() {
    const W = this.g.world, now = W.time, hot = [];
    for (const e of W.list) if (e.kind === 'unit' && !e.dead && !e.removed && isPlayer(e.owner) && now - (e.hitT ?? -1e9) < 3) hot.push(e);
    let best = null, bestN = 0;
    for (let i = 0; i < hot.length; i += Math.max(1, (hot.length / 24) | 0)) {
      const c = hot[i]; let n = 0, x = 0, z = 0;
      for (const o of hot) if (Math.abs(o.x - c.x) < 9 && Math.abs(o.z - c.z) < 9) { n++; x += o.x; z += o.z; }
      if (n > bestN) { bestN = n; best = { x: x / n, z: z / n, n }; }
    }
    return bestN >= 3 ? best : null;
  }
  bases() {
    const out = [];
    for (const e of this.g.world.list) if (e.kind === 'building' && !e.removed && isPlayer(e.owner) && e.progress >= 1) out.push(e);
    return out.sort((a, b) => b.maxHp - a.maxHp);
  }

  // how far beside the middle of the screen the subject goes: the middle belongs to the menu, but a wide screen has
  // room left and right of it (on a phone the menu is nearly as wide as the screen: it shows only in part there)
  aside(dist) {
    const c = this.g.camera;
    return c && c.aspect > 1.3 ? dist * Math.tan((c.fov * Math.PI) / 360) * c.aspect * 0.62 : 0;
  }

  // the next shot: a fight if there is one (but not twice in a row when there is something else to see)
  pick() {
    const N = this.g.map.size, R = Math.random, fight = this.hotSpot(), side = R() < 0.5 ? -1 : 1, at = R() < 0.5 ? -1 : 1;
    const inside = (v) => clamp(v, 14, N - 14);
    if (fight && (this.last !== 'fight' || R() < 0.4)) {
      const dist = 15 + R() * 3;
      return { kind: 'fight', x: fight.x, z: fight.z, dist, off: at * this.aside(dist), pitch: 0.74, yaw: side * (0.25 + R() * 0.35), spin: -side * 0.035, len: 9 };
    }
    const bases = this.bases();
    if (bases.length && this.last !== 'base' && R() < 0.65) {
      const b = bases[(R() * Math.min(bases.length, 4)) | 0], dist = 21 + R() * 4;
      return { kind: 'base', x: b.x, z: b.z, dist, off: at * this.aside(dist), pitch: 0.8, yaw: side * (0.2 + R() * 0.5), spin: side * 0.05, len: 10 };
    }
    // a sweep: slowly across the land, from one side of the middle to the other
    const a = R() * Math.PI * 2, cx = N / 2 + (R() - 0.5) * 20, cz = N / 2 + (R() - 0.5) * 20;
    return { kind: 'vista', x: inside(cx - Math.cos(a) * 12), z: inside(cz - Math.sin(a) * 12),
      vx: Math.cos(a) * 1.6, vz: Math.sin(a) * 1.6, dist: 25 + R() * 3, off: 0, pitch: 1.0, yaw: side * R() * 0.3, spin: 0, len: 11 };
  }

  begin(s) {
    const r = this.g.rig;
    this.shot = s; this.t = 0; this.last = s.kind; this.retarget = 1;
    s.fx = s.x; s.fz = s.z; // what is filmed (a fight drifts after the spot where it is fought)
    r.dist = s.dist; r.yaw = s.yaw; r.pitchOv = s.pitch;
    this.frame();
    r.gy = Math.max(0, this.g.map.heightAt(r.tx, r.tz)); // (no glide up or down after a cut)
  }
  // the camera looks at a point beside the subject, so the subject stays where the menu leaves room
  frame() {
    const s = this.shot, r = this.g.rig;
    r.jump(s.fx + Math.cos(r.yaw) * s.off, s.fz - Math.sin(r.yaw) * s.off);
  }

  update(dt) {
    const r = this.g.rig;
    if (!this.shot) this.begin(this.pick());
    const s = this.shot;
    this.t += dt;
    // during the shot: a slow turn and a slow push in; a fight is followed, a sweep glides on
    r.yaw += s.spin * dt;
    r.dist = Math.max(r.minD, r.dist - dt * (s.kind === 'vista' ? 0.25 : 0.18));
    if (s.kind === 'vista') { s.fx += s.vx * dt; s.fz += s.vz * dt; }
    if (s.kind === 'fight' && (this.retarget -= dt) <= 0) {
      this.retarget = 1;
      const f = this.hotSpot();
      if (f && Math.hypot(f.x - s.x, f.z - s.z) < 12) { s.x = f.x; s.z = f.z; }
    }
    if (s.kind === 'fight') { const k = Math.min(1, dt * 0.6); s.fx = lerp(s.fx, s.x, k); s.fz = lerp(s.fz, s.z, k); }
    this.frame();
    // the cut: to black, the next shot, back again
    if (this.t > s.len && !this.next) { this.next = this.pick(); this.dip = 0; }
    let fade = 0;
    if (this.next) {
      this.dip += dt;
      if (this.dip >= DIP && this.next !== true) { this.begin(this.next); this.next = true; this.t = 0; }
      fade = this.dip < DIP ? smooth(this.dip / DIP) : 1 - smooth(clamp((this.dip - DIP) / DIP, 0, 1));
      if (this.dip >= 2 * DIP) { this.next = null; fade = 0; }
    }
    if (this.fadeEl) this.fadeEl.style.opacity = fade ? fade.toFixed(3) : '';
  }

  dispose() {
    if (this.fadeEl) this.fadeEl.style.opacity = '';
    const r = this.g.rig; r.yaw = 0; r.pitchOv = null;
  }
}
