// Computer opponent. Uses exactly the same command interface as a human player.
import { UNITS, BUILDINGS } from './config.js';
import { footprint, isEnemy } from './rules.js';
import { distSeg } from './util.js';

const DIFF = {
  easy: { think: 1.6, workers: 10, wave: 9, grow: 2, towers: 0, barracks: 1, creepArmy: 6, attackAt: 420, knights: 0.15 },
  normal: { think: 0.8, workers: 13, wave: 7, grow: 2, towers: 1, barracks: 2, creepArmy: 4, attackAt: 300, knights: 0.3 },
  hard: { think: 0.4, workers: 14, wave: 8, grow: 3, towers: 2, barracks: 3, creepArmy: 3, attackAt: 210, knights: 0.4 },
};

export class AI {
  constructor(sim, pid, difficulty = 'normal') {
    this.sim = sim;
    this.pid = pid;
    this.cfg = DIFF[difficulty] || DIFF.normal;
    this.t = 1;
    this.wave = this.cfg.wave;
    this.mode = 'grow';      // grow | creep | attack
    this.campTarget = -1;
    this.attackTarget = null;
  }
  cmd(c) { this.sim.issue(this.pid, c); }
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = this.cfg.think;
    try { this.think(); } catch (e) { console.warn('AI error', e); }
  }

  think() {
    const S = this.sim, P = S.players[this.pid];
    if (!P.alive || S.winner >= 0) return;
    const workers = [], army = [], buildings = [];
    let hero = null;
    for (const e of S.list) {
      if (e.removed || e.owner !== this.pid) continue;
      if (e.kind === 'unit') {
        if (e.dead) continue;
        if (e.d.worker) workers.push(e);
        else { army.push(e); if (e.d.hero) hero = e; }
      } else if (e.kind === 'building') buildings.push(e);
    }
    const keep = buildings.find((b) => b.type === 'keep' && b.progress >= 1) || buildings.find((b) => b.type === 'keep');
    this.keep = keep;
    if (keep) {
      this.economy(P, workers, keep);
      this.production(P, workers, army, buildings, keep);
    }
    this.military(P, army, hero, buildings, keep);
  }

  economy(P, workers, keep) {
    const S = this.sim;
    let gold = 0, wood = 0;
    const idle = [];
    for (const w of workers) {
      const o = w.order;
      if (o.type === 'gather') { if (o.res === 'gold') gold++; else wood++; }
      else if (o.type === 'idle') idle.push(w);
    }
    const mine = S.nearestMine(keep.x, keep.z, 30);
    for (const w of idle) {
      if (mine && gold < 5) { this.cmd({ c: 'gather', ids: [w.id], target: mine.id }); gold++; }
      else {
        const t = S.findTreeNear(keep.x, keep.z, w.x, w.z, -1, 22);
        if (t >= 0) { this.cmd({ c: 'gather', ids: [w.id], tree: t }); wood++; }
        else if (mine) this.cmd({ c: 'gather', ids: [w.id], target: mine.id });
      }
    }
  }

  production(P, workers, army, buildings, keep) {
    const S = this.sim, cfg = this.cfg;
    const count = (t) => buildings.filter((b) => b.type === t).length;
    const building = (t) => buildings.some((b) => b.type === t && b.progress < 1) ||
      workers.some((w) => w.order.type === 'build' && w.order.btype === t);
    const barracks = buildings.filter((b) => b.type === 'barracks');
    const doneBarracks = barracks.filter((b) => b.progress >= 1);

    // hero revival
    if (P.hero.dead && keep.progress >= 1 && !keep.queue.some((q) => q.type === 'revive')) {
      this.cmd({ c: 'revive', id: keep.id });
    }
    // food
    const spare = P.foodCap - P.food;
    if (spare <= 4 + doneBarracks.length * 2 && P.foodCap < 100 && !building('farm') && P.gold >= 60 && P.lumber >= 45) {
      this.build('farm', workers, keep);
      return;
    }
    // barracks
    if (barracks.length < cfg.barracks && !building('barracks') && workers.length >= 7 &&
        (barracks.length === 0 || army.length >= 5) && P.gold >= 140 && P.lumber >= 110) {
      this.build('barracks', workers, keep);
      return;
    }
    // towers
    if (count('tower') < cfg.towers && doneBarracks.length && !building('tower') && P.gold >= 220 && P.lumber >= 140) {
      this.build('tower', workers, keep);
    }
    // army
    for (const b of doneBarracks) {
      if (!b.rally) this.setRally(b, keep);
      if (b.queue.length >= 2) continue;
      let type = 'swordsman';
      const r = Math.random();
      if (P.gold >= 210 && P.lumber >= 90 && r < cfg.knights) type = 'knight';
      else if (P.lumber >= 40 && r < 0.55) type = 'bowman';
      const ud = UNITS[type];
      if (P.gold >= ud.cost.gold && P.lumber >= ud.cost.lumber && P.food + ud.food <= P.foodCap) {
        this.cmd({ c: 'train', id: b.id, type });
      }
    }
    // workers
    const queued = keep.queue.filter((q) => q.type === 'peasant').length;
    const reserve = barracks.length === 0 && workers.length >= 7 ? 140 : 0;
    if (keep.progress >= 1 && workers.length + queued < cfg.workers && queued < 2 && P.gold >= 75 + reserve && P.food + 1 <= P.foodCap) {
      this.cmd({ c: 'train', id: keep.id, type: 'peasant' });
    }
  }

  setRally(b, keep) {
    const N = this.sim.N;
    const dx = N / 2 - keep.x, dz = N / 2 - keep.z, l = Math.hypot(dx, dz) || 1;
    this.cmd({ c: 'rally', id: b.id, x: keep.x + (dx / l) * 9, z: keep.z + (dz / l) * 9 });
  }

  findSpot(type, keep) {
    const S = this.sim, G = S.grid, size = BUILDINGS[type].size;
    const mine = S.nearestMine(keep.x, keep.z, 30);
    const a0 = Math.random() * Math.PI * 2;
    for (let r = 5; r <= 16; r++) {
      const steps = 10 + r * 2;
      for (let k = 0; k < steps; k++) {
        const a = a0 + (k / steps) * Math.PI * 2;
        const fp = footprint(size, keep.x + Math.cos(a) * r, keep.z + Math.sin(a) * r);
        if (mine && distSeg(fp.cx, fp.cz, keep.x, keep.z, mine.x, mine.z) < 3 + size / 2) continue;
        let ok = true;
        for (let j = fp.oz - 1; j <= fp.oz + size && ok; j++) {
          for (let i = fp.ox - 1; i <= fp.ox + size; i++) { if (G.blocked(i, j)) { ok = false; break; } }
        }
        if (ok) return { x: fp.cx, z: fp.cz };
      }
    }
    return null;
  }

  build(type, workers, keep) {
    const spot = this.findSpot(type, keep);
    if (!spot) return;
    const cands = workers.filter((w) => !w.inside && w.order.type !== 'build' && w.order.type !== 'construct');
    if (!cands.length) return;
    cands.sort((a, b) => {
      const wa = a.order.res === 'wood' ? 0 : 3, wb = b.order.res === 'wood' ? 0 : 3;
      return wa + Math.hypot(a.x - spot.x, a.z - spot.z) * 0.1 - (wb + Math.hypot(b.x - spot.x, b.z - spot.z) * 0.1);
    });
    this.cmd({ c: 'build', ids: [cands[0].id], type, x: spot.x, z: spot.z });
  }

  military(P, army, hero, buildings, keep) {
    const S = this.sim, cfg = this.cfg;
    // hero spells
    if (hero && hero.abil) {
      let foes = 0, hurt = 0;
      S.queryUnits(hero.x, hero.z, 3.4, (o) => { if (isEnemy(hero.owner, o.owner)) foes += o.d.hero ? 2 : 1; });
      if (foes >= 2 && hero.abil.slam <= 0) this.cmd({ c: 'ability', id: hero.id, key: 'slam' });
      S.queryUnits(hero.x, hero.z, 6, (o) => { if (o.owner === hero.owner) hurt += o.maxHp - o.hp; });
      if (hurt >= 260 && hero.abil.bless <= 0) this.cmd({ c: 'ability', id: hero.id, key: 'bless' });
    }
    // defend the base
    let threat = null;
    for (const b of buildings) {
      S.queryUnits(b.x, b.z, 13, (o) => { if (!threat && o.owner < 2 && isEnemy(this.pid, o.owner)) threat = o; });
      if (threat) break;
    }
    const ids = army.map((u) => u.id);
    if (threat) {
      const idle = army.filter((u) => u.order.type !== 'attack');
      if (idle.length) this.cmd({ c: 'amove', ids: idle.map((u) => u.id), x: threat.x, z: threat.z });
      return;
    }
    // retreat a wounded hero
    if (hero && hero.hp < hero.maxHp * 0.28 && keep && this.mode !== 'grow') {
      this.cmd({ c: 'move', ids: [hero.id], x: keep.x + 3, z: keep.z + 3 });
    }
    const soldiers = army.filter((u) => !u.d.hero);
    const camps = this.liveCamps();

    if (this.mode === 'attack') {
      if (soldiers.length < Math.max(2, this.launched * 0.35)) { this.mode = 'grow'; this.regroup(army, keep); return; }
      const tgt = this.enemyTarget();
      if (!tgt) return;
      const idle = army.filter((u) => u.order.type === 'idle' || (u.order.type === 'move' && u.d.hero && hero.hp > hero.maxHp * 0.6));
      if (idle.length) this.cmd({ c: 'amove', ids: idle.map((u) => u.id), x: tgt.x, z: tgt.z });
      return;
    }
    if (soldiers.length >= this.wave && S.time > cfg.attackAt * 0.6) {
      this.mode = 'attack';
      this.launched = soldiers.length;
      this.wave += cfg.grow;
      const tgt = this.enemyTarget();
      if (tgt) this.cmd({ c: 'amove', ids, x: tgt.x, z: tgt.z });
      return;
    }
    if (this.mode === 'creep') {
      const c = camps.find((cc) => cc.index === this.campTarget);
      if (!c || !hero || army.length < 2 || c.strength > army.length * 1.15 || hero.hp < hero.maxHp * 0.3) { this.mode = 'grow'; this.regroup(army, keep); return; }
      const idle = army.filter((u) => u.order.type === 'idle');
      if (idle.length) this.cmd({ c: 'amove', ids: idle.map((u) => u.id), x: c.x, z: c.z });
      return;
    }
    // grow: maybe go creeping
    if (hero && army.length >= cfg.creepArmy && camps.length && hero.hp > hero.maxHp * 0.7) {
      camps.sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) * (a.strength) - Math.hypot(b.x - hero.x, b.z - hero.z) * (b.strength));
      const c = camps[0];
      if (c.strength <= army.length * 0.85 && army.length >= 4) {
        this.mode = 'creep';
        this.campTarget = c.index;
        this.cmd({ c: 'amove', ids, x: c.x, z: c.z });
        return;
      }
    }
    // gather idle army at the front of the base
    if (keep) {
      const idle = army.filter((u) => u.order.type === 'idle' && Math.hypot(u.x - keep.x, u.z - keep.z) > 14);
      if (idle.length) this.regroup(idle, keep);
    }
  }
  regroup(units, keep) {
    if (!keep || !units.length) return;
    const N = this.sim.N;
    const dx = N / 2 - keep.x, dz = N / 2 - keep.z, l = Math.hypot(dx, dz) || 1;
    this.cmd({ c: 'move', ids: units.map((u) => u.id), x: keep.x + (dx / l) * 9, z: keep.z + (dz / l) * 9 });
  }
  liveCamps() {
    const S = this.sim, out = new Map();
    for (const e of S.list) {
      if (e.kind !== 'unit' || e.dead || e.removed || e.owner !== 2 || e.camp === undefined) continue;
      const c = S.map.camps[e.camp];
      if (!out.has(e.camp)) out.set(e.camp, { index: e.camp, x: c.x, z: c.z, strength: 0 });
      out.get(e.camp).strength += e.maxHp / 250;
    }
    return [...out.values()];
  }
  enemyTarget() {
    const S = this.sim;
    let best = null, bd = 1e9;
    const k = this.keep || { x: S.map.starts[this.pid].x, z: S.map.starts[this.pid].z };
    for (const e of S.list) {
      if (e.removed || e.kind !== 'building' || !isEnemy(this.pid, e.owner) || e.owner > 1) continue;
      const d = Math.hypot(e.x - k.x, e.z - k.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
}
