// Guest-side replica of the world, rebuilt from host snapshots.
import { factionOf } from './factions/index.js';
import { TYPE_LIST, UP_LIST, ANIM_LIST, CARRY_LIST, PROJ_LIST, ITEM_LIST, defOf, kindOf } from './config.js';
import { Grid } from './path.js';
import { footprint, autoSpells, seatPid, pidSeat, hostile, allied } from './rules.js';
import { clamp, lerp, lerpAngle } from './util.js';

function decodeQueue(ti, t) {
  if (ti <= -20000) return { type: 'revive', hero: TYPE_LIST[-ti - 20000], t, total: 1 };
  if (ti <= -10000) { const to = TYPE_LIST[-ti - 10000]; return { type: 'morph', to, t, total: 1, cost: defOf(to).cost }; }
  if (ti <= -100) { const key = UP_LIST[-ti - 100]; return { type: 'research', key, t, total: 1 }; }
  return { type: TYPE_LIST[ti], t, total: 1 };
}

export class Mirror {
  constructor(map, factions = [], { teams = [], names = [], cpu = [], wonders = true } = {}) {
    this.wonders = wonders; // (#59: whether the host's lobby allowed wonders)
    this.map = map;
    this.grid = Grid.fromMap(map);
    this.trees = map.trees.map((t) => ({ ...t }));
    this.entities = new Map();
    this.list = [];
    this.projectiles = [];
    this.projMap = new Map();
    this.items = [];
    // the same seats as the host's Sim: players 0 and 1, the neutral creeps at 2, then 3 and 4
    this.pids = Array.from({ length: Math.max(2, factions.length) }, (_, s) => seatPid(s));
    this.players = Array.from({ length: Math.max(...this.pids) + 1 }, (_, i) => ({
      id: i, faction: factionOf(i === 2 ? undefined : factions[pidSeat(i)]).id, gold: 0, lumber: 0, food: 0, foodCap: 0, alive: true, heroes: {}, stats: {}, up: {},
      team: i === 2 ? undefined : teams[pidSeat(i)] ?? i, name: i === 2 ? 'Neutraal' : names[pidSeat(i)] || '', ai: i !== 2 && !!cpu[pidSeat(i)],
    }));
    this.time = 0;
    this.night = 0;
    this.sky = null;
    this.winner = -1;
    this.events = [];
    this.lastAt = 0;
    this.interval = 0.1;
    this.ready = false;
  }
  alpha(now) {
    if (!this.lastAt) return 1;
    return clamp((now - this.lastAt) / this.interval, 0, 1);
  }
  apply(s, now) {
    const a0 = this.alpha(now);
    for (const e of this.list) {
      e.px = lerp(e.px, e.x, a0); e.pz = lerp(e.pz, e.z, a0); e.prot = lerpAngle(e.prot, e.rot, a0);
    }
    for (const p of this.projectiles) { p.px = lerp(p.px, p.x, a0); p.py = lerp(p.py, p.y, a0); p.pz = lerp(p.pz, p.z, a0); }
    if (this.lastAt) this.interval = clamp(lerp(this.interval, now - this.lastAt, 0.25), 0.06, 0.25);
    this.lastAt = now;
    this.time = s.time;
    this.winner = s.w;
    this.night = s.nt ?? 0;
    this.sky = s.sky ? { mode: s.sky[0] ? 'night' : 'day', by: s.sky[1], until: s.sky[2], from: s.sky[3], sight: s.sky[4] } : null;

    const seen = new Set();
    for (const a of s.e) {
      const id = a[0];
      seen.add(id);
      let e = this.entities.get(id);
      const x = a[3] / 100, z = a[4] / 100, rot = a[5] / 100;
      if (!e) {
        const type = TYPE_LIST[a[1]];
        const kind = kindOf(type), d = defOf(type);
        e = { id, kind, type, d, owner: a[2], x, z, px: x, pz: z, rot, prot: rot, removed: false, queue: [], rally: null };
        if (kind === 'unit') e.r = d.radius;
        else if (kind === 'bramble') { e.r = 0.45; e.fp = footprint(1, x, z); } // no obstacle: not in the grid
        else {
          e.r = d.size / 2;
          e.fp = footprint(d.size, x, z);
          this.grid.setRect(e.fp.ox, e.fp.oz, e.fp.w, e.fp.h, 3);
        }
        this.entities.set(id, e);
        this.list.push(e);
      } else {
        e.x = x; e.z = z; e.rot = rot;
        if (TYPE_LIST[a[1]] !== e.type) { e.type = TYPE_LIST[a[1]]; e.d = defOf(e.type); } // a building was upgraded
      }
      e.owner = a[2];
      e.hp = a[6]; e.maxHp = a[7];
      e.anim = ANIM_LIST[a[8]];
      e.animSeq = a[9];
      e.carry = CARRY_LIST[a[10]];
      e.progress = a[11] / 1000;
      e.dead = e.anim === 'dead';
      e.inside = e.anim === 'inside';
      e.idle = a[13] === 1;
      e.wp = a[14] ? a[14].map((w) => ({ x: w[0] / 10, z: w[1] / 10, k: w[2] })) : null;
      const ex = a[12];
      e.invis = !!(ex && ex.iv); e.hidden = !!(ex && ex.hd);
      e.slowed = !!(ex && ex.sl);
      e.rallied = !!(ex && ex.rl);
      e.forged = ex && ex.fo ? ex.fo : 0; // (1 Smeedvuur, 2 Heet ijzer, 4 in an enemy Rookwolk: bits)
      e.frog = !!(ex && ex.fg);
      e.summon = !!(ex && ex.sm);
      e.sleepwalk = !!(ex && ex.sw); e.netted = !!(ex && ex.nt); e.growing = ex ? ex.gr || 0 : 0; e.bubbled = !!(ex && ex.bb);
      e.lured = !!(ex && ex.lu);
      if (ex && ex.ms !== undefined) e.moss = ex.ms;
      if (ex) {
        if (ex.lv !== undefined) {
          e.level = ex.lv; e.xp = ex.xp;
          e.skill = Object.fromEntries((e.d.abilities || []).map((k, i) => [k, (ex.sk && ex.sk[i]) || 0]));
          e.inv = (ex.inv || [0, 0, 0, 0, 0, 0]).map((v) => (v ? { type: ITEM_LIST[v - 1] } : null));
        }
        // cooldowns arrive as the moment they end
        const left = (end) => (end ? Math.max(0, Math.round((end - this.time) * 10) / 10) : 0);
        if (ex.cd) e.abil = Object.fromEntries((e.d.abilities || []).map((k, i) => [k, left(ex.cd[i])]));
        if (ex.tm !== undefined) (e.abil || (e.abil = {})).tame = left(ex.tm);
        if (ex.il) e.illusion = true;
        if (ex.mp !== undefined) { e.mana = ex.mp; e.maxMana = e.d.mana.max; }
        if (ex.ac !== undefined) e.auto = Object.fromEntries(autoSpells(e.d).map((k, i) => [k, !!(ex.ac & (1 << i))]));
        if (ex.q) {
          e.queue = ex.q.map(([ti, f]) => decodeQueue(ti, f / 1000));
          e.rally = ex.r ? { x: ex.r[0] / 10, z: ex.r[1] / 10 } : null;
        }
        if (ex.g !== undefined) e.gold = ex.g;
        e.egg = ex.eg !== undefined ? ex.eg : 0; // the moment the egg hatches
        e.wonderAt = ex.wa || 0; // the moment a wonder wins (#59)
        if (ex.st) e.stock = Object.fromEntries(ITEM_LIST.map((k, i) => [k, ex.st[i]]).filter(([, v]) => v >= 0));
      }
    }
    for (const e of this.list) {
      if (seen.has(e.id)) continue;
      e.removed = true;
      this.entities.delete(e.id);
      if (e.fp && e.kind !== 'bramble') this.grid.setRect(e.fp.ox, e.fp.oz, e.fp.w, e.fp.h, 0);
    }
    this.list = this.list.filter((e) => !e.removed);

    const pseen = new Set();
    for (const q of s.p) {
      pseen.add(q[0]);
      let p = this.projMap.get(q[0]);
      const x = q[1] / 100, y = q[2] / 100, z = q[3] / 100;
      if (!p) { p = { id: q[0], x, y, z, px: x, py: y, pz: z, kind: PROJ_LIST[q[4] || 0] }; this.projMap.set(q[0], p); this.projectiles.push(p); }
      else { p.x = x; p.y = y; p.z = z; }
    }
    if (pseen.size !== this.projectiles.length) {
      this.projectiles = this.projectiles.filter((p) => { if (pseen.has(p.id)) return true; this.projMap.delete(p.id); return false; });
    }
    s.pl.forEach((v, i) => {
      const P = this.players[i];
      if (!P) return;
      P.gold = v[0]; P.lumber = v[1]; P.food = v[2]; P.foodCap = v[3];
      const hs = {};
      for (const [ti, level, dead, xp, pts, wishT] of v[4] || []) {
        const t = TYPE_LIST[ti], old = P.heroes[t];
        hs[t] = { level, dead: !!dead, xp, pts, skill: old ? old.skill : {}, wishT: wishT || 0 };
      }
      P.heroes = hs;
      P.alive = !!v[6]; if (v[7]) P.stats = v[7];
      P.up = v[8] || {};
      P.toll = v[9] ? 'fight' : 'pay';
      P.revealT = v[10] || 0;
      P.stardust = v[11] || 0;
      P.oven = v[12] || 0; // Ovenvuur (#58)
    });
    const felled = [], back = [];
    for (const [i, wood] of s.tr || []) {
      const t = this.trees[i];
      if (!t) continue;
      if (wood <= 0 && t.wood > 0) felled.push(i);
      if (wood > 0 && t.wood <= 0) back.push(i); // a woudwachter rooted again (Het Woud Ontwaakt)
      t.wood = wood;
      this.grid.b[t.cz * this.map.size + t.cx] = wood > 0 ? 2 : 0;
    }
    if (s.ev && s.ev.length) this.events.push(...s.ev);
    // trees whose fall we missed (back after a lost connection, or a reloaded page): gone without a sound.
    // (after the host's own treeFall, which lets a tree fall: that one is then already on its way down)
    for (const i of felled) this.events.push({ type: 'treeGone', tree: i });
    for (const i of back) this.events.push({ type: 'treeBack', tree: i });
    this.items = (s.it || []).map(([id, ti, x, z]) => ({ id, type: ITEM_LIST[ti], x: x / 10, z: z / 10 }));
    this.ready = true;
  }
  isEnemy(a, b) { return hostile(this.players, a, b); }
  allied(a, b) { return allied(this.players, a, b); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  waypoints(e) { return e.wp || []; }
}
