// Authoritative game simulation. Pure JS, no rendering — runs on the host (or offline).
import {
  UNITS, BUILDINGS, MINE, ABILITIES, UPGRADES, HERO_XP, HERO_MAX_LEVEL, REVIVE, WORKER, START_RES, MAX_FOOD,
  ITEMS, INV_SIZE, CAMP_LOOT, MERCHANT, NEUTRAL, TOLL, WELL, DRAGON_EGG, STARDUST, BRAMBLE,
} from './config.js';
import { Grid, PathFinder } from './path.js';
import { wonderBlock, footprint, snapBuilding, placementCheck, rectDist, treesNear, hostile, allied, armorReduction, ringRule, capBlock, researchBlock, morphBlock, upBonus, learnBlock, heroBlock, heroCost, spellVal, hasBuilding, autoSpells, autoDefault, isPlayer, seatPid, pidSeat, tunnelRule, placeMsg } from './rules.js';
import { clamp, lerpAngle, distSeg, RNG } from './util.js';
import { factionOf, FACTIONS } from './factions/index.js';
import { WONDER } from './factions/wonder.js';
import { nightAt, fullMoonAt, bloomLeft } from './daynight.js';
import { hypot, atan2, sin, cos } from './dmath.js';

// at the full moon the Maanhof's night power is half as strong again
export const FULL_MOON_POWER = 0.5;

const HASH = 4;
const OPEN_ENDED = new Set(['idle', 'gather', 'hold']);
const QUEUEABLE = new Set(['smart', 'move', 'amove', 'attack', 'gather', 'build', 'patrol', 'return', 'hold']);
const IDLE = () => ({ type: 'idle' });
const RUSH_SPEED = 14; // Stormloop: cells per second
const SHORE_WAIT = 5;   // seconds a melee unit waits at the shore for a swimmer it cannot reach (#56)

export class Sim {
  // `seed`: all chance in a match (damage rolls, loot, who looks around first) comes from this one number,
  // so the same commands at the same ticks give the same match again: a replay (replay.js)
  // `wonders`: whether a wonder can be built (#59, the lobby's choice; on unless switched off)
  constructor(map, players, { seed = (Math.random() * 4294967296) >>> 0, wonders = true } = {}) {
    this.map = map;
    this.seed = seed >>> 0;
    this.wonders = !!wonders;
    this.rng = new RNG(this.seed);
    this.N = map.size;
    this.grid = Grid.fromMap(map);
    this.pf = new PathFinder(this.grid);
    this.pfA = new PathFinder(this.grid, true); // for amphibious units: through water (De Getijdenkust)
    this.trees = map.trees.map((t) => ({ ...t }));
    this.entities = new Map();
    this.list = [];
    this.nextId = 1;
    this.time = 0;
    this.tickN = 0;
    // one entry per seat of the map; the neutral creeps sit at id 2, so a third and fourth player get ids 3 and 4
    this.players = [];
    this.pids = players.map((p, seat) => seatPid(seat));
    players.forEach((p, seat) => {
      const id = seatPid(seat);
      this.players[id] = {
        id, name: p.name, ai: !!p.ai, faction: factionOf(p.faction).id, gold: START_RES.gold, lumber: START_RES.lumber, stardust: 0, food: 0, foodCap: 0,
        alive: true, heroes: {}, up: {}, team: p.team ?? id, // without teams everyone plays for themselves
        empty: !!p.empty, // a seat a mission leaves empty: no castle, no workers, no hero (#32)
        stats: { trained: 0, kills: 0, lost: 0, gold: 0, lumber: 0, stardust: 0, built: 0 }, lastAlarm: -99,
      };
    });
    this.players[NEUTRAL] = { id: NEUTRAL, name: 'Neutraal', neutral: true, gold: 0, lumber: 0, stardust: 0, food: 0, foodCap: 0, alive: true, heroes: {}, stats: {} };
    this.trollBack = []; // bridge trolls waiting to come back: { at, camp }
    this.pending = [];   // delayed spell effects (falling stars, meteors, rain of fire)
    this.items = [];     // items lying on the ground: { id, type, x, z, noPick, noPickT }
    this.nextItem = 1;
    this.sky = null;     // Dageraad / Eeuwige Nacht: { mode: 'day'|'night', until, by, sight }
    this.held = null;    // a mission holds the sky (het Maanhof lives in an endless night): { night, moon } (#61)
    this.brambleAt = new Int32Array(this.N * this.N); // Kreupelhout: the bramble on a cell (its id), 0 for none
    this.nBrambles = 0;
    this.zones = [];     // areas that hurt for a while: bee swarms (De Woudclans)
    this.roots = [];     // woudwachters' trees waiting for their spot to be free (Het Woud Ontwaakt)
    this.events = [];
    this.treeEvents = [];
    this.projectiles = [];
    this.nextProj = 1;
    this.hashW = Math.ceil(this.N / HASH);
    this.buckets = Array.from({ length: this.hashW * this.hashW }, () => []);
    this.winner = -1;
    this.night = 0;
    this.moon = 0;        // how full-moonlit the night is (0..1)
    this.wolfMoon = false; // the camp wolves are werewolves
    this.pathBudget = 0;
    this.dirty = false;
    this.setup();
  }

  // ---------- setup & spawning ----------
  setup() {
    for (const m of this.map.mines) this.spawnMine(m.x, m.z);
    for (const m of this.map.merchants || []) this.spawnMerchant(m.x, m.z);
    for (const w of this.map.wells || []) this.spawnWell(w.x, w.z);
    for (const pid of this.pids) {
      if (this.players[pid].empty) continue;
      const s = this.map.starts[pidSeat(pid)];
      const F = factionOf(this.players[pid].faction);
      const keep = this.spawnBuilding(F.hall, pid, s.x, s.z, true);
      const mine = this.nearestMine(s.x, s.z, 30);
      // (a mission's map can start you without a mine nearby: the workers then wait in front of the castle, #32)
      const cx = this.N / 2 - keep.x, cz = this.N / 2 - keep.z, cl = hypot(cx, cz) || 1;
      const dx = mine ? mine.x - keep.x : (cx / cl) * 7, dz = mine ? mine.z - keep.z : (cz / cl) * 7, dl = hypot(dx, dz);
      for (let k = 0; k < F.startWorkers; k++) {
        const t = 0.45 + (k - 2) * 0.09;
        const px = keep.x + dx * t + (-dz / dl) * (k - 2) * 0.9, pz = keep.z + dz * t + (dx / dl) * (k - 2) * 0.9;
        const u = this.spawnUnit(F.worker, pid, px, pz);
        if (mine) this.orderGather(u, 'gold', mine.id);
      }
      const hx = keep.x - dx / dl * 4, hz = keep.z - dz / dl * 4;
      const hero = this.spawnUnit(F.hero, pid, hx, hz);
      hero.rot = atan2(this.N / 2 - hx, this.N / 2 - hz);
    }
    this.map.camps.forEach((c, ci) => {
      c.units.forEach((t, k) => {
        const a = (k / c.units.length) * Math.PI * 2 + ci;
        const rr = k === 0 && c.units.length > 2 ? 0 : 1.6;
        const u = this.spawnUnit(t, NEUTRAL, c.x + cos(a) * rr, c.z + sin(a) * rr);
        u.home = { x: u.x, z: u.z };
        u.camp = ci;
        u.rot = this.rng.next() * Math.PI * 2;
        if (c.bridge !== undefined) this.makeTroll(u, c);
      });
    });
    this.updFood();
  }

  // Grommel de Brugtrol: guards bridge c.bridge, collects tolls, and is only hostile to whoever refuses to pay
  makeTroll(u, c) {
    u.bridge = c.bridge; u.collected = 0; u.angry = {};
    const b = this.map.bridges[c.bridge];
    u.rot = atan2(b.x - u.x, b.z - u.z);
  }
  // is the troll (or a unit near it) at war with this player right now?
  trollAngry(troll, pid) { return troll.angry[pid] > this.time; }
  // every half second: units that step onto a bridge pay the toll, or the troll gets angry
  tolls() {
    for (const tr of this.list) {
      if (tr.type !== 'troll' || tr.dead || tr.removed || !tr.home) continue;
      if (tr.hp < tr.maxHp) tr.hp = Math.min(tr.maxHp, tr.hp + tr.d.regen * 0.5);
      if (hypot(tr.x - tr.home.x, tr.z - tr.home.z) > 10) continue; // off chasing someone: no toll now
      const b = this.map.bridges[tr.bridge];
      this.queryUnits(b.x, b.z, b.len / 2 + 2.5, (u) => {
        if (!isPlayer(u.owner) || u.dead || u.illusion || u.d.air || u.tollPaid === tr.id) return;
        if (distSeg(u.x, u.z, b.ax, b.az, b.bx, b.bz) > b.w + 0.3) return;
        const P = this.players[u.owner];
        u.tollPaid = tr.id;
        if (this.trollAngry(tr, u.owner)) return;
        if (P.toll !== 'fight' && P.gold >= TOLL.gold) {
          P.gold -= TOLL.gold; tr.collected += TOLL.gold;
          this.emit({ type: 'toll', p: u.owner, amt: TOLL.gold, x: u.x, z: u.z, id: tr.id, first: !P.tollSeen });
          P.tollSeen = true;
        } else {
          tr.angry[u.owner] = this.time + TOLL.angry;
          this.emit({ type: 'tollRefused', p: u.owner, x: tr.x, z: tr.z, id: tr.id, broke: P.toll !== 'fight' });
          if (tr.order.type === 'idle') { tr.order = { type: 'attack', target: u.id, auto: true, ox: tr.home.x, oz: tr.home.z }; this.resetNav(tr); }
        }
      });
    }
    // a unit that stepped off the bridge pays again next time it crosses
    for (const u of this.list) if (u.tollPaid && u.kind === 'unit') {
      const tr = this.entities.get(u.tollPaid), b = tr && this.map.bridges[tr.bridge];
      if (!b || distSeg(u.x, u.z, b.ax, b.az, b.bx, b.bz) > b.w + 0.9) u.tollPaid = 0;
    }
    // a fallen troll comes back after a while
    for (let i = this.trollBack.length - 1; i >= 0; i--) {
      const R = this.trollBack[i];
      if (this.time < R.at) continue;
      this.trollBack.splice(i, 1);
      const c = this.map.camps[R.camp];
      const u = this.spawnUnit('troll', NEUTRAL, c.x, c.z);
      u.home = { x: c.x, z: c.z }; u.camp = R.camp;
      this.makeTroll(u, c);
      this.emit({ type: 'trollBack', x: u.x, z: u.z, id: u.id });
    }
  }
  add(e) {
    this.entities.set(e.id, e);
    this.list.push(e);
    return e;
  }
  remove(e) {
    if (e.removed) return;
    e.removed = true;
    this.entities.delete(e.id);
    this.dirty = true;
  }

  spawnUnit(type, owner, x, z) {
    const d = UNITS[type];
    const p = this.freeSpot(x, z, !!d.amph);
    const e = {
      id: this.nextId++, kind: 'unit', type, owner, d, x: p.x, z: p.z, px: p.x, pz: p.z, rot: 0, prot: 0,
      hp: d.hp, maxHp: d.hp, r: d.radius, armor: d.armor, dmgMin: d.dmg[0], dmgMax: d.dmg[1],
      order: IDLE(), queued: [], path: null, pi: 0, navKey: null, anim: 'idle', animSeq: 0, cd: 0, wind: 0, windTarget: 0,
      carry: null, carryAmt: 0, stun: 0, acqT: this.rng.next() * 0.4, moving: false, stuck: 0, chkT: 0, chkX: p.x, chkZ: p.z,
      dead: false, inside: false, removed: false, level: 0, xp: 0,
    };
    const F = d.faction && FACTIONS[d.faction];
    e.np = F && F.nightPower ? F.nightPower : null; // night power (Het Maanhof)
    if (d.amph) e.wet = this.grid.wetAt(e.x, e.z); // in the water from the start (De Getijdenkust)
    if (d.hero) (e.abil || (e.abil = {})).tame = 0; // every hero can tame a beast
    if (d.abilities && d.abilities.length) e.abil = Object.assign(e.abil || {}, Object.fromEntries(d.abilities.map((k) => [k, 0])));
    // spells that cast themselves (autocast): almost all start switched on. Healers and slowers come in
    // groups, so their checks are spread over the ticks; heroes are few and start checking at once.
    const auto = autoSpells(d);
    if (auto.length) {
      e.auto = Object.fromEntries(auto.map((k) => [k, this.autoOn(owner, k)]));
      e.castT = auto.some((k) => ABILITIES[k].autocast) ? this.rng.next() * 0.3 : 0;
    }
    if (d.mana) { e.maxMana = d.mana.max; e.mana = d.mana.start ?? d.mana.max; }
    this.applyUpgrades(e);
    if (d.hero) {
      // a hero keeps its level, experience and learned spells in the player's record, also while dead
      const P = this.players[owner];
      const h = P.heroes[type] || (P.heroes[type] = { level: 1, xp: 0, dead: false, id: 0, skill: {}, pts: 1, inv: new Array(INV_SIZE).fill(null) });
      e.level = h.level; e.xp = h.xp; e.skill = h.skill; e.inv = h.inv;
      e.auto = h.auto || (h.auto = e.auto); // which spells go by themselves survives death and revival
      this.applyHero(e); e.hp = e.maxHp;
      h.id = e.id; h.dead = false;
    }
    return this.add(e);
  }

  spawnBuilding(type, owner, cx, cz, complete) {
    const d = BUILDINGS[type];
    const fp = footprint(d.size, cx, cz);
    const e = {
      id: this.nextId++, kind: 'building', type, owner, d, x: fp.cx, z: fp.cz, px: fp.cx, pz: fp.cz, rot: 0, prot: 0, fp,
      hp: complete ? d.hp : d.hp * 0.1, maxHp: d.hp, armor: d.armor, progress: complete ? 1 : 0, builders: 0,
      queue: [], rally: null, cd: 0, acqT: 0, tgt: 0, r: d.size * 0.5, animSeq: 0, anim: 'idle', removed: false,
    };
    if (d.abilities) e.abil = Object.fromEntries(d.abilities.map((k) => [k, 0]));
    const auto = autoSpells(d); // the bell tower rings by itself
    if (auto.length) { e.auto = Object.fromEntries(auto.map((k) => [k, this.autoOn(owner, k)])); e.castT = 0; }
    this.grid.setRect(fp.ox, fp.oz, fp.w, fp.h, 3);
    if (this.nBrambles) {
      for (let j = fp.oz; j < fp.oz + fp.h; j++) for (let i = fp.ox; i < fp.ox + fp.w; i++) {
        const br = this.entities.get(this.brambleAt[j * this.N + i]);
        if (br) this.witherBramble(br);
      }
    }
    this.add(e);
    // push units out of the footprint
    for (const u of this.list) {
      if (u.kind !== 'unit' || u.dead || u.inside) continue;
      if (u.x > fp.ox - 0.2 && u.x < fp.ox + fp.w + 0.2 && u.z > fp.oz - 0.2 && u.z < fp.oz + fp.h + 0.2) {
        const p = this.exitPoint(e, u.x, u.z);
        u.x = u.px = p.x; u.z = u.pz = p.z; this.resetNav(u);
      }
    }
    return e;
  }

  spawnMerchant(x, z) {
    const fp = footprint(MERCHANT.size, x, z);
    const e = {
      id: this.nextId++, kind: 'building', type: 'merchant', owner: -1, d: MERCHANT, x: fp.cx, z: fp.cz, px: fp.cx, pz: fp.cz,
      rot: 0, prot: 0, fp, hp: 1, maxHp: 1, armor: 0, progress: 1, queue: [], rally: null, cd: 0, acqT: 0, tgt: 0, r: 1.5,
      anim: 'idle', animSeq: 0, removed: false, stock: { ...MERCHANT.shop }, restockT: MERCHANT.restock, invulnerable: true,
    };
    this.grid.setRect(fp.ox, fp.oz, fp.w, fp.h, 3);
    return this.add(e);
  }
  spawnWell(x, z) {
    const fp = footprint(WELL.size, x, z);
    const e = {
      id: this.nextId++, kind: 'building', type: 'wishingwell', owner: -1, d: WELL, x: fp.cx, z: fp.cz, px: fp.cx, pz: fp.cz,
      rot: 0, prot: 0, fp, hp: 1, maxHp: 1, armor: 0, progress: 1, queue: [], rally: null, cd: 0, acqT: 0, tgt: 0, r: 1,
      anim: 'idle', animSeq: 0, removed: false, invulnerable: true,
    };
    this.grid.setRect(fp.ox, fp.oz, fp.w, fp.h, 3);
    return this.add(e);
  }
  // De Wensput: the nearest of your heroes by the well throws in 50 gold, and something happens
  cmdWish(pid, c) {
    const w = this.entities.get(c.id), P = this.players[pid];
    if (!w || w.type !== 'wishingwell') return;
    let h = null, bd = WELL.range, wait = 0;
    for (const o of this.list) {
      if (o.kind !== 'unit' || o.owner !== pid || !o.d.hero || o.dead || o.illusion) continue;
      const d = rectDist(o.x, o.z, w.fp), R = P.heroes[o.type];
      if (d >= bd) continue;
      const left = R && R.wishT > this.time ? R.wishT - this.time : 0;
      if (left > 0) { wait = wait ? Math.min(wait, left) : left; continue; }
      bd = d; h = o;
    }
    if (!h) return this.msg(pid, wait ? `De put moet nog ${Math.ceil(wait)} s rusten voor deze held weer een wens mag doen.` : 'Breng een held naar de wensput.');
    if (P.gold < WELL.cost) return this.msg(pid, 'Niet genoeg goud.');
    P.gold -= WELL.cost;
    P.heroes[h.type].wishT = this.time + WELL.cooldown;
    const W = WELL.wishes;
    let r = this.rng.next() * Object.values(W).reduce((s, x) => s + x.weight, 0), key = 'nothing';
    for (const k in W) { r -= W[k].weight; if (r < 0) { key = k; break; } }
    this.wish(h, key, w);
  }
  wish(h, key, w) {
    const P = this.players[h.owner], X = WELL.wishes[key], ev = { type: 'wish', p: h.owner, wish: key, x: w.x, z: w.z, hx: h.x, hz: h.z, unit: h.type };
    switch (key) {
      case 'treasure': P.gold += X.gold; P.stats.gold = (P.stats.gold || 0) + X.gold; ev.amt = X.gold; break;
      case 'heal': h.hp = h.maxHp; if (h.maxMana) h.mana = h.maxMana; break;
      case 'frogs':
        for (let i = 0; i < X.n; i++) {
          const a = (i / X.n) * Math.PI * 2, f = this.spawnUnit(X.unit, h.owner, h.x + cos(a) * 1.5, h.z + sin(a) * 1.5);
          f.summon = true; f.expire = this.time + X.dur; f.rot = h.rot;
        }
        break;
      case 'wisdom': this.gainXp(h, X.xp); break;
      case 'rainbow': P.revealT = this.time + X.dur; break;
      case 'frog': h.frogT = this.time + X.dur; this.setIdle(h); break;
    }
    this.emit(ev);
  }
  spawnMine(x, z) {
    const fp = footprint(MINE.size, x, z);
    const e = {
      id: this.nextId++, kind: 'mine', type: 'mine', owner: -1, d: MINE, x: fp.cx, z: fp.cz, px: fp.cx, pz: fp.cz,
      rot: 0, prot: 0, fp, gold: MINE.gold, occupant: 0, hp: 1, maxHp: 1, r: 1.5, progress: 1, anim: 'idle', animSeq: 0, removed: false,
    };
    this.grid.setRect(fp.ox, fp.oz, fp.w, fp.h, 3);
    return this.add(e);
  }

  // Smithing upgrades: soldiers (not heroes or workers) get extra damage and armor per researched level.
  applyUpgrades(u) {
    if (u.d.hero) return;
    const b = upBonus(this.players[u.owner], u.d);
    u.armor = u.d.armor + b.armor;
    u.dmgMin = u.d.dmg[0] * (1 + b.dmg);
    u.dmgMax = u.d.dmg[1] * (1 + b.dmg);
  }
  applyHero(u) {
    const d = u.d, L = u.level - 1;
    // items that work on their own (ring, amulet, boots, heartstone)
    let hp = 0, dmg = 0, armor = 0, speed = 0;
    for (const it of u.inv || []) {
      const I = it && ITEMS[it.type];
      if (!I) continue;
      hp += I.hp || 0; dmg += I.dmg || 0; armor += I.armor || 0; speed += I.speed || 0;
    }
    u.maxHp = d.hp + L * d.perLevel.hp + hp;
    u.dmgMin = d.dmg[0] + L * d.perLevel.dmg + dmg;
    u.dmgMax = d.dmg[1] + L * d.perLevel.dmg + dmg;
    u.armor = d.armor + L * d.perLevel.armor + armor;
    u.itemSpeed = speed;
  }
  // after the inventory changed: new bonuses, and the health keeps its share
  refreshHero(u) {
    const f = u.hp / u.maxHp;
    this.applyHero(u);
    u.hp = Math.max(1, Math.min(u.maxHp, u.maxHp * f));
  }

  // ---------- helpers ----------
  emit(ev) { this.events.push(ev); }
  msg(p, text) { this.emit({ type: 'msg', p, text }); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  freeSpot(x, z, amph = false) {
    const cx = Math.floor(x), cz = Math.floor(z);
    const c = this.grid.nearestFree(cx, cz, 12, undefined, undefined, amph); // (the Getijdenkust may stand in water)
    if (!c) return { x, z };
    if (c[0] === cx && c[1] === cz) return { x, z };
    return { x: c[0] + 0.5, z: c[1] + 0.5 };
  }
  exitPoint(b, tx, tz) {
    const fp = b.fp;
    let px = clamp(tx, fp.ox - 0.6, fp.ox + fp.w + 0.6);
    let pz = clamp(tz, fp.oz - 0.6, fp.oz + fp.h + 0.6);
    if (px > fp.ox - 0.5 && px < fp.ox + fp.w + 0.5 && pz > fp.oz - 0.5 && pz < fp.oz + fp.h + 0.5) {
      const dl = px - fp.ox, dr = fp.ox + fp.w - px, dt = pz - fp.oz, db = fp.oz + fp.h - pz;
      const m = Math.min(dl, dr, dt, db);
      if (m === db) pz = fp.oz + fp.h + 0.6; else if (m === dt) pz = fp.oz - 0.6;
      else if (m === dl) px = fp.ox - 0.6; else px = fp.ox + fp.w + 0.6;
    }
    return this.freeSpot(px, pz);
  }
  edgeDist(u, t) {
    if (t.kind === 'unit') return hypot(t.x - u.x, t.z - u.z) - u.r - t.r;
    return rectDist(u.x, u.z, t.fp) - u.r;
  }
  myUnits(pid, ids) {
    const out = [];
    if (!ids) return out;
    for (const id of ids) {
      const e = this.entities.get(id);
      if (e && e.owner === pid && e.kind === 'unit' && !e.dead && !e.inside && !e.d.guard) out.push(e);
    }
    return out;
  }
  nearestMine(x, z, maxD = 1e9) {
    let best = null, bd = maxD;
    for (const e of this.list) {
      if (e.kind !== 'mine' || e.removed) continue;
      const d = hypot(e.x - x, e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  nearestDrop(owner, x, z) {
    let best = null, bd = 1e9;
    for (const e of this.list) {
      if (e.kind !== 'building' || e.owner !== owner || e.removed || e.progress < 1 || !e.d.dropoff) continue;
      const d = hypot(e.x - x, e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  findTreeNear(x, z, ux, uz, exclude = -1, maxR = 12) {
    const N = this.N, cx = Math.floor(x), cz = Math.floor(z);
    let best = -1, bd = 1e9;
    for (let j = Math.max(0, cz - maxR); j <= Math.min(N - 1, cz + maxR); j++) {
      for (let i = Math.max(0, cx - maxR); i <= Math.min(N - 1, cx + maxR); i++) {
        const ti = this.map.treeIndex[j * N + i];
        if (ti < 0 || ti === exclude) continue;
        const t = this.trees[ti];
        if (t.wood <= 0) continue;
        // needs a free neighbour
        if (this.grid.blocked(i + 1, j) && this.grid.blocked(i - 1, j) && this.grid.blocked(i, j + 1) && this.grid.blocked(i, j - 1)) continue;
        const d = (t.x - x) ** 2 + (t.z - z) ** 2 + 0.3 * ((t.x - ux) ** 2 + (t.z - uz) ** 2);
        if (d < bd) { bd = d; best = ti; }
      }
    }
    return best;
  }
  rebuildHash() {
    const W = this.hashW;
    for (const b of this.buckets) b.length = 0;
    for (const e of this.list) {
      if (e.kind !== 'unit' || e.dead || e.inside || e.removed) continue;
      const i = clamp((e.x / HASH) | 0, 0, W - 1), j = clamp((e.z / HASH) | 0, 0, W - 1);
      this.buckets[j * W + i].push(e);
    }
  }
  queryUnits(x, z, r, fn) {
    const W = this.hashW;
    const i0 = Math.max(0, ((x - r - 1) / HASH) | 0), i1 = Math.min(W - 1, ((x + r + 1) / HASH) | 0);
    const j0 = Math.max(0, ((z - r - 1) / HASH) | 0), j1 = Math.min(W - 1, ((z + r + 1) / HASH) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (const e of this.buckets[j * W + i]) {
        if (e.dead || e.removed || e.inside) continue;
        const rr = r + e.r;
        if ((e.x - x) ** 2 + (e.z - z) ** 2 <= rr * rr) fn(e);
      }
    }
  }
  acquire(u, range, buildings = false) {
    if (u.calm) return null; // a unit a mission keeps out of every fight (Morwen, hiding between her spiegelbeelden, #61)
    if (u.smokeT > this.time) range = Math.min(range, u.smokeSee); // in an enemy smoke cloud it sees no further (Rookwolk)
    let best = null, bd = 1e9;
    this.queryUnits(u.x, u.z, range, (o) => {
      if (!this.isEnemy(u.owner, o.owner) || !this.canHit(u, o)) return;
      // the bridge troll only fights whoever refused his toll (or attacked him), and the other way round
      if (o.type === 'troll' && o.angry && !this.trollAngry(o, u.owner)) return;
      // a sleeping dragon is only woken on purpose: passing armies leave it alone
      if (o.type === 'dragon' && o.order.type === 'idle') return;
      if (u.type === 'troll' && u.angry && !this.trollAngry(u, o.owner)) return;
      if (o.invisT > this.time && this.hiddenFrom(o, u.owner)) return;
      if (o.id === u.skipId && u.skipT > this.time) return; // the swimmer it just gave up on
      const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2;
      if (d < bd) { bd = d; best = o; }
    });
    if (!best && buildings) {
      for (const e of this.list) {
        if (e.kind !== 'building' || e.removed || !this.isEnemy(u.owner, e.owner)) continue;
        const d = rectDist(u.x, u.z, e.fp);
        if (d <= range && d < bd) { bd = d; best = e; }
      }
    }
    return best;
  }
  resetNav(u) { u.path = null; u.navKey = null; u.stuck = 0; }
  // night power: faster and stronger at night, a little weaker by day
  speedOf(u) {
    const frog = u.frogT > this.time ? WELL.wishes.frog.speed : 1;
    const s = frog * (u.np ? u.d.speed * (1 + u.np.speed * this.night * (1 + FULL_MOON_POWER * this.moon)) : u.d.speed) * (1 + (u.itemSpeed || 0) + (u.rallyT > this.time ? u.rallySpd : 0));
    const th = this.nBrambles ? this.thornSlow(u) : 0; // Kreupelhout
    // the Getijdenkust: faster through shallow water, swimming as fast as walking (#56)
    const wet = u.wet === 1 ? 1 + u.d.amph.wade : u.wet === 2 ? u.d.amph.swim : 1;
    const fl = u.floodT > this.time ? 1 + u.floodS : 1; // Springvloed: enemies slower, own units faster (#117)
    return (u.slowT > 0 ? s * (1 - u.slowS) : s) * (1 - th) * (u.beeT > this.time ? 1 - u.beeS : 1) * wet * fl;
  }
  dmgMul(u) {
    let m = u.np ? 1 + u.np.dmg * this.night * (1 + FULL_MOON_POWER * this.moon) + u.np.dayDmg * (1 - this.night) : 1;
    const F = u.d.forest; // the Mosreus: stronger among trees, weaker in the open
    if (F) m *= u.moss ? 1 + F.per * u.moss : 1 + F.bare;
    if (u.forgeT > this.time) m *= 1 + u.forgeDmg; // Smeedvuur
    if (u.hotT > this.time) m *= 1 + u.hotDmg; // Heet ijzer
    return u.rallyT > this.time ? m * (1 + u.rallyDmg) : m; // the bell tower's call to arms
  }
  // teams: allies never fight each other and share what they see
  isEnemy(a, b) { return hostile(this.players, a, b); }
  allied(a, b) { return allied(this.players, a, b); }
  // invisible units are only seen by towers and heroes close by (your own or your allies')
  detected(o, pid) {
    for (const e of this.list) {
      if (e.removed || e.dead || !this.allied(e.owner, pid)) continue;
      if ((e.kind === 'building' && e.d.attack && e.progress >= 1) || (e.kind === 'unit' && e.d.hero)) {
        if (hypot(e.x - o.x, e.z - o.z) < 6) return true;
      }
      if (e.kind === 'unit' && e.d.trueSight && hypot(e.x - o.x, e.z - o.z) < e.d.sight) return true; // Valkenoog
    }
    return false;
  }
  hiddenFrom(o, pid) { return o.invisT > this.time && !this.detected(o, pid); }
  // Flying units can only be hit by ranged attackers, other fliers and towers.
  canHit(a, t) {
    if (a.frogT > this.time) return false; // a hero turned into a frog by the wishing well
    if (t.wet && a.kind === 'unit' && !a.d.amph && !a.d.air && !a.d.projectile && !this.shoreReach(a, t)) return false; // too far out for a sword
    if (a.d && a.d.noAttack) return false; // the druid as an owl, the falcon
    if (t && t.d && t.d.untargetable) return false;
    if (!t || !t.d || !t.d.air || t.netT > this.time || t.downT > this.time) return true; // Vangnet, Lokroep: a flier is down on the ground
    if (a.kind === 'building') return !!a.d.attack;
    return !!(a.d.air || a.d.projectile || a.d.antiAir);
  }
  // a unit that cannot go into the water still reaches one in it from the shore: is there dry land close enough?
  shoreReach(a, t) {
    const reach = a.d.range + a.r + t.r + 0.2, G = this.grid;
    const x0 = Math.floor(t.x - reach), x1 = Math.floor(t.x + reach), z0 = Math.floor(t.z - reach), z1 = Math.floor(t.z + reach);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      if (G.blocked(i, j)) continue;
      const dx = Math.max(i - t.x, 0, t.x - i - 1), dz = Math.max(j - t.z, 0, t.z - j - 1);
      if (dx * dx + dz * dz <= reach * reach) return true;
    }
    return false;
  }
  setIdle(u) { u.order = IDLE(); this.resetNav(u); u.anim = 'idle'; }
  // the current order is finished (or failed): continue with the next queued order, if any
  done(u) {
    if (u.queued.length) { u.order = u.queued.shift(); this.resetNav(u); u.anim = 'idle'; }
    else this.setIdle(u);
  }
  faceTo(u, dx, dz, t) {
    if (dx * dx + dz * dz < 1e-6) return;
    u.rot = lerpAngle(u.rot, atan2(dx, dz), t);
  }

  // ---------- movement ----------
  navigate(u, gx, gz, rect, dt) {
    if (u.d.air) return this.fly(u, gx, gz, rect, dt);
    const key = rect ? -(1 + rect.ox * 1000 + rect.oz) : Math.round(gx * 20) * 100000 + Math.round(gz * 20);
    if (u.navKey !== key) {
      if (this.pathBudget <= 0) { u.anim = 'idle'; return 0; }
      this.pathBudget--;
      u.path = (u.d.amph ? this.pfA : this.pf).find(u.x, u.z, gx, gz, rect);
      u.pi = 0; u.navKey = key; u.chkT = 0; u.chkX = u.x; u.chkZ = u.z;
      if (!u.path) return -1;
    }
    return this.followPath(u, dt);
  }
  followPath(u, dt) {
    const p = u.path;
    if (!p) return -1;
    while (u.pi < p.length) {
      const w = p[u.pi];
      const dx = w.x - u.x, dz = w.z - u.z;
      const dist = hypot(dx, dz);
      const last = u.pi === p.length - 1;
      if (dist < (last ? 0.1 : 0.3)) { u.pi++; continue; }
      const step = this.speedOf(u) * dt;
      const s = Math.min(step, dist) / dist;
      u.x += dx * s; u.z += dz * s;
      this.faceTo(u, dx, dz, Math.min(1, dt * 14));
      u.moving = true; u.anim = 'walk';
      // stuck detection
      u.chkT += dt;
      if (u.chkT > 0.6) {
        const moved = hypot(u.x - u.chkX, u.z - u.chkZ);
        u.chkT = 0; u.chkX = u.x; u.chkZ = u.z;
        if (moved < this.speedOf(u) * 0.6 * 0.3) {
          u.stuck++;
          const fin = p[p.length - 1];
          if (hypot(fin.x - u.x, fin.z - u.z) < 1.2 + u.stuck * 0.4) { u.pi = p.length; u.stuck = 0; return 1; }
          if (u.stuck === 3 || u.stuck === 6) u.navKey = null;
          if (u.stuck > 8) { u.stuck = 0; return -1; }
        } else u.stuck = 0;
      }
      return 0;
    }
    return 1;
  }
  // fliers ignore trees, cliffs and buildings: a straight line to the goal
  fly(u, gx, gz, rect, dt) {
    const N = this.N;
    gx = clamp(gx, 0.5, N - 0.5); gz = clamp(gz, 0.5, N - 0.5);
    const d = rect ? rectDist(u.x, u.z, rect) : hypot(gx - u.x, gz - u.z);
    if (d < (rect ? 0.4 : 0.12)) return 1;
    this.stepToward(u, gx, gz, dt);
    return 0;
  }
  stepToward(u, x, z, dt) {
    const dx = x - u.x, dz = z - u.z, dist = hypot(dx, dz);
    if (dist < 1e-3) return;
    const s = Math.min(this.speedOf(u) * dt, dist) / dist;
    u.x += dx * s; u.z += dz * s;
    this.faceTo(u, dx, dz, Math.min(1, dt * 14));
    u.moving = true; u.anim = 'walk';
  }
  chase(u, t, dt) {
    if (t.kind !== 'unit') { this.navigate(u, t.x, t.z, t.fp, dt); return; }
    if (u.d.air) { this.stepToward(u, t.x, t.z, dt); return; }
    const dist = hypot(t.x - u.x, t.z - u.z);
    if (dist < 10 && this.grid.los(u.x, u.z, t.x, t.z, 0.25, !!u.d.amph)) {
      this.resetNav(u);
      this.stepToward(u, t.x, t.z, dt);
      return;
    }
    u.repathT = (u.repathT || 0) - dt;
    if (u.repathT <= 0 || u.chX === undefined || hypot(u.chX - t.x, u.chZ - t.z) > 2) {
      u.chX = t.x; u.chZ = t.z; u.repathT = 0.8;
    }
    this.navigate(u, u.chX, u.chZ, null, dt);
  }
  pushWeight(u) {
    if (u.d.rooted) return 0.01; // the tentacles stand where they rose
    if (u.stun > 0) return 0.5;
    if (u.wind > 0) return 0.12;
    const o = u.order.type;
    if (o === 'hold' || o === 'construct') return 0.08;
    if (u.anim === 'work') return 0.08;
    if (u.moving) return 0.35;
    return 1;
  }
  separate() {
    const B = this.buckets, W = this.hashW;
    for (const u of this.list) {
      if (u.kind !== 'unit' || u.dead || u.inside || u.removed) continue;
      const ug = u.order.type === 'gather';
      const bx = clamp((u.x / HASH) | 0, 0, W - 1), bz = clamp((u.z / HASH) | 0, 0, W - 1);
      for (let j = Math.max(0, bz - 1); j <= Math.min(W - 1, bz + 1); j++) {
        for (let i = Math.max(0, bx - 1); i <= Math.min(W - 1, bx + 1); i++) {
          for (const o of B[j * W + i]) {
            if (o.id <= u.id || o.dead || o.inside || o.removed) continue;
            if (ug && o.order.type === 'gather') continue;
            if (!u.d.air !== !o.d.air) continue; // fliers only bump into fliers
            const dx = o.x - u.x, dz = o.z - u.z, min = u.r + o.r;
            const d2 = dx * dx + dz * dz;
            if (d2 >= min * min) continue;
            let d = Math.sqrt(d2), nx, nz;
            if (d < 1e-4) { const a = u.id * 7.13 + o.id * 3.7; nx = cos(a); nz = sin(a); d = 0; }
            else { nx = dx / d; nz = dz / d; }
            const ov = min - d;
            const wu = this.pushWeight(u), wo = this.pushWeight(o), tot = wu + wo;
            const pu = ov * (wu / tot) * 0.5, po = ov * (wo / tot) * 0.5;
            u.x -= nx * pu; u.z -= nz * pu; o.x += nx * po; o.z += nz * po;
          }
        }
      }
    }
  }
  resolveStatic() {
    const G = this.grid, N = this.N;
    for (const u of this.list) {
      if (u.kind !== 'unit' || u.dead || u.inside || u.removed) continue;
      u.x = clamp(u.x, 0.3, N - 0.3); u.z = clamp(u.z, 0.3, N - 0.3);
      if (u.d.air) continue;
      const A = !!u.d.amph; // the Getijdenkust: water is no obstacle
      if (G.blockedAt(u.x, u.z, A)) {
        if (!G.blockedAt(u.x, u.pz, A)) u.z = u.pz;
        else if (!G.blockedAt(u.px, u.z, A)) u.x = u.px;
        else if (!G.blockedAt(u.px, u.pz, A)) { u.x = u.px; u.z = u.pz; }
        else {
          const f = G.nearestFree(Math.floor(u.x), Math.floor(u.z), 8, undefined, undefined, A);
          if (f) { u.x = f[0] + 0.5; u.z = f[1] + 0.5; }
        }
      }
      // keep a little distance from blocked neighbour cells
      const cx = Math.floor(u.x), cz = Math.floor(u.z);
      const fx = u.x - cx, fz = u.z - cz, m = Math.min(0.42, u.r * 0.85);
      if (fx < m && G.blocked(cx - 1, cz, A)) u.x = cx + m;
      else if (fx > 1 - m && G.blocked(cx + 1, cz, A)) u.x = cx + 1 - m;
      if (fz < m && G.blocked(cx, cz - 1, A)) u.z = cz + m;
      else if (fz > 1 - m && G.blocked(cx, cz + 1, A)) u.z = cz + 1 - m;
      if (A) u.wet = G.wetAt(u.x, u.z);
    }
  }

  // ---------- main tick ----------
  tick(dt) {
    this.time += dt;
    this.tickN++;
    this.night = this.skyNight();
    this.moon = this.held ? this.held.moon : fullMoonAt(this.time, this.night);
    if (this.moon > 0.5 !== this.wolfMoon && (this.moon > 0.5 || this.moon < 0.3)) this.turnWolves(this.moon > 0.5);
    if (this.wolfMoon && this.tickN % 10 === 0) this.howls();
    if (this.pending.length) this.updPending();
    if (this.map.bridges && this.map.bridges.length && this.tickN % 10 === 5) this.tolls();
    if (this.tickN % 5 === 2) this.dragons();
    if (this.nBrambles && this.tickN % 10 === 3) this.witherOld();
    this.pathBudget = 14;
    for (const e of this.list) { e.px = e.x; e.pz = e.z; e.prot = e.rot; }
    this.rebuildHash();
    if (this.roots.length && this.tickN % 10 === 7) this.roots = this.roots.filter((r) => !this.rerootTree(r.tree, r.wood) && this.time < r.until);
    if (this.zones.length) this.updZones(dt);
    const L = this.list;
    for (let i = 0; i < L.length; i++) { const e = L[i]; if (e.kind === 'unit' && !e.removed) this.updUnit(e, dt); }
    this.separate();
    this.resolveStatic();
    for (let i = 0; i < L.length; i++) { const e = L[i]; if (e.kind === 'building' && !e.removed) this.updBuilding(e, dt); }
    this.updProjectiles(dt);
    this.updFood();
    if (this.tickN % 20 === 0) { this.wonderClock(); this.checkWin(); }
    if (this.dirty) { this.list = this.list.filter((e) => !e.removed); this.dirty = false; }
  }

  updUnit(u, dt) {
    if (u.dead) { u.deathT -= dt; if (u.deathT <= 0) this.remove(u); return; }
    const d = u.d;
    if (u.blindT > 0) u.blindT -= dt;
    if (u.slowT > 0) u.slowT -= d.sturdy ? dt / d.sturdy : dt; // (Stevig: half as long)
    if (u.dotT > 0) { u.dotT -= dt; this.applyDamage(u, u.dotDps * dt, this.entities.get(u.dotSrc) || null, true); if (u.dead) return; }
    if (u.sleep && !(u.stun > 0)) u.sleep = false;
    if (u.maxMana && u.mana < u.maxMana) u.mana = Math.min(u.maxMana, u.mana + d.mana.regen * dt);
    if (u.growT > this.time && u.hp < u.maxHp) this.growHeal(u, dt); // Groeikracht
    if (d.forest && !(u.mossT > this.time)) this.mossGrow(u); // the Mosreus
    if (u.summon && this.time >= u.expire) { this.unsummon(u); return; }
    if (u.illusion && this.time >= u.expire) { this.emit({ type: 'poof', x: u.x, z: u.z }); u.removed = true; this.entities.delete(u.id); this.dirty = true; return; }
    if (u.invisT) u.hidden = u.invisT > this.time && !this.pids.some((p) => this.isEnemy(p, u.owner) && this.detected(u, p)); // hidden from every opponent
    if (u.abil && !d.hero) for (const k in u.abil) if (u.abil[k] > 0) u.abil[k] = Math.max(0, u.abil[k] - dt);
    if (u.cd > 0) u.cd -= dt;
    if (d.hero) {
      if (this.items.length && !u.illusion) this.pickUp(u);
      if (u.hp < u.maxHp && !u.inside) u.hp = Math.min(u.maxHp, u.hp + (d.regen + 0.25 * (u.level - 1)) * dt); // (nobody heals in a tunnel)
      for (const k in u.abil) if (u.abil[k] > 0) u.abil[k] = Math.max(0, u.abil[k] - dt);
    }
    if (u.order.type === 'leash') u.hp = Math.min(u.maxHp, u.hp + u.maxHp * (u.d.leashHeal ?? 0.1) * dt); // creeps heal on the way home (the dragon slowly)
    if (u.stun > 0) { u.stun -= d.sturdy ? dt / d.sturdy : dt; u.moving = false; u.anim = 'idle'; u.wind = 0; return; }
    if (d.sturdy && u.walkT > this.time) u.walkT -= dt * (1 / d.sturdy - 1); // Stevig: the Sporenwolk and the Lokroep too
    if (u.walkT > this.time) { if (u.lure) this.lured(u, dt); else this.sleepwalk(u, dt); return; } // Sporenwolk, Lokroep: not fighting
    if (u.rush) { this.doRush(u, dt); return; } // Stormloop
    if (u.auto) { u.castT -= dt; if (u.castT <= 0) { u.castT = 0.3; this.autoCast(u); } }
    if (u.wind > 0) {
      u.wind -= dt; u.moving = false;
      const t = this.entities.get(u.windTarget);
      if (t) this.faceTo(u, t.x - u.x, t.z - u.z, 0.5);
      if (u.wind <= 0) this.finishAttack(u);
      return;
    }
    u.moving = false;
    if (d.rooted && u.order.type !== 'hold') { u.order = { type: 'hold' }; u.queued.length = 0; } // a tentacle cannot walk
    const o = u.order;
    switch (o.type) {
      case 'idle': this.doIdle(u, dt); break;
      case 'move': if (this.navigate(u, o.x, o.z, null, dt) !== 0) this.done(u); break;
      case 'amove': this.doAmove(u, o, dt); break;
      case 'patrol': this.doPatrol(u, o, dt); break;
      case 'attack': this.doAttack(u, o, dt); break;
      case 'hold': this.doHold(u, dt); break;
      case 'gather': this.doGather(u, o, dt); break;
      case 'build': this.doBuild(u, o, dt); break;
      case 'construct': this.doConstruct(u, o, dt); break;
      case 'channel': this.doChannel(u, o, dt); break;
      case 'cast': this.doCast(u, o, dt); break;
      case 'shift': this.doShift(u, o, dt); break;
      case 'tunnel': this.doTunnel(u, o, dt); break;
      case 'leash':
        if (this.navigate(u, o.x, o.z, null, dt) !== 0) this.done(u);
        break;
    }
    if (!u.moving && u.anim === 'walk') u.anim = 'idle';
    if (d.charge) {
      if (u.moving) {
        const mx = u.x - u.px, mz = u.z - u.pz;
        if (d.charge.straight && (mx || mz)) { // Rammen: only riding straight on counts; a turn starts the run-up again
          const a = atan2(mx, mz);
          let da = Math.abs(a - (u.runA ?? a));
          if (da > Math.PI) da = 2 * Math.PI - da;
          if (u.runA === undefined || da > d.charge.turn) { u.runA = a; u.run = 0; }
        }
        u.run = (u.run || 0) + hypot(mx, mz);
      } else if (!(u.wind > 0)) { u.run = 0; u.runA = undefined; }
    }
  }

  doIdle(u, dt) {
    u.anim = 'idle';
    if (u.d.worker) return;
    u.acqT -= dt;
    if (u.acqT > 0) return;
    u.acqT = 0.35 + this.rng.next() * 0.2;
    if (u.leader) { // De Wilde Jacht: the wolves keep up with their hero (and fight whatever they meet on the way)
      const L = this.entities.get(u.leader);
      if (L && !L.dead && !L.removed && hypot(L.x - u.x, L.z - u.z) > 4) { u.order = { type: 'amove', x: L.x, z: L.z }; this.resetNav(u); return; }
    }
    if (u.home && hypot(u.x - u.home.x, u.z - u.home.z) > 1.5) {
      u.order = { type: 'leash', x: u.home.x, z: u.home.z };
      return;
    }
    // (`guardR`: a mission's sentry looks and chases no further than this from its post; Sibrand's towers, missie 9)
    const t = this.acquire(u, u.guardR ? Math.min(u.d.acquire, u.guardR) : u.d.acquire, !u.home);
    if (t) {
      u.order = { type: 'attack', target: t.id, auto: true, ox: u.home ? u.home.x : u.x, oz: u.home ? u.home.z : u.z };
    }
  }
  doAmove(u, o, dt) {
    u.acqT -= dt;
    if (u.acqT <= 0) {
      u.acqT = 0.3;
      const t = this.acquire(u, u.d.worker ? 2 : u.d.acquire, true);
      if (t) {
        u.order = { type: 'attack', target: t.id, then: o };
        this.doAttack(u, u.order, dt);
        return;
      }
      // nobody to fight: an attack-move hacks through the enemy brambles in its way, without stopping for them
      if (this.nBrambles && u.cd <= 0 && !u.d.worker && !u.d.air && !u.d.noAttack && !u.illusion) this.hackBramble(u, o.x, o.z);
    }
    if (this.navigate(u, o.x, o.z, null, dt) !== 0) this.done(u);
  }
  // walk back and forth between two points, attacking anything that comes in range
  doPatrol(u, o, dt) {
    if (!u.d.worker) {
      u.acqT -= dt;
      if (u.acqT <= 0) {
        u.acqT = 0.3;
        const t = this.acquire(u, u.d.acquire, true);
        if (t) {
          u.order = { type: 'attack', target: t.id, then: o };
          this.resetNav(u);
          this.doAttack(u, u.order, dt);
          return;
        }
      }
    }
    const tx = o.leg ? o.bx : o.ax, tz = o.leg ? o.bz : o.az;
    const r = this.navigate(u, tx, tz, null, dt);
    if (r !== 0) {
      if (r === -1) { o.fails = (o.fails || 0) + 1; if (o.fails > 4) { this.done(u); return; } } else o.fails = 0;
      o.leg ^= 1;
      this.resetNav(u);
    }
  }
  doAttack(u, o, dt) {
    const t = this.entities.get(o.target);
    // (a target can also stop being an enemy: a tamed beast changes sides)
    if (!t || t.removed || t.dead || t.inside || t.kind === 'mine' || !this.canHit(u, t) || !this.isEnemy(u.owner, t.owner) || (t.invisT > this.time && this.hiddenFrom(t, u.owner))) {
      if (o.then) { u.order = o.then; this.resetNav(u); }
      else if (u.home) u.order = { type: 'leash', x: u.home.x, z: u.home.z };
      else this.done(u);
      return;
    }
    // a swimmer just out of reach of the shore: a sword waits there a few seconds at most, then lets it go (#56)
    if (t.wet && !u.d.amph && !u.d.air && !u.d.projectile) {
      if (this.edgeDist(u, t) > u.d.range + 0.05) o.shore = (o.shore || 0) + dt; else o.shore = 0;
      if (o.shore > SHORE_WAIT) {
        u.skipId = t.id; u.skipT = this.time + SHORE_WAIT; // (and does not pick it again straight away)
        if (o.then) { u.order = o.then; this.resetNav(u); } else if (u.home) u.order = { type: 'leash', x: u.home.x, z: u.home.z }; else this.done(u);
        return;
      }
    }
    if (o.auto) {
      const lim = u.home ? (u.guardR || u.d.leash || 9) : 14;
      if (hypot(u.x - o.ox, u.z - o.oz) > lim) {
        if (u.home) u.order = { type: 'leash', x: u.home.x, z: u.home.z };
        else u.order = { type: 'move', x: o.ox, z: o.oz };
        this.resetNav(u);
        return;
      }
    }
    // prefer units over buildings (and brambles) while auto-fighting / attack-moving
    if ((t.kind === 'building' || t.kind === 'bramble') && (o.auto || o.then)) {
      u.acqT -= dt;
      if (u.acqT <= 0) {
        u.acqT = 0.5;
        const nt = this.acquire(u, u.d.acquire || 6, false);
        if (nt) { o.target = nt.id; this.resetNav(u); return; }
      }
    }
    this.engage(u, t, dt, true);
  }
  doHold(u, dt) {
    u.anim = 'idle';
    if (u.d.worker) return;
    u.acqT -= dt;
    let t = u.holdT ? this.entities.get(u.holdT) : null;
    if (!t || t.dead || t.removed || t.inside || this.edgeDist(u, t) > u.d.range + 0.1) {
      t = null;
      if (u.acqT <= 0) {
        u.acqT = 0.3;
        t = this.acquire(u, u.d.range + 1.5, true);
        if (t && this.edgeDist(u, t) > u.d.range + 0.05) t = null;
      }
      u.holdT = t ? t.id : 0;
    }
    if (t) this.engage(u, t, dt, false);
  }
  engage(u, t, dt, canMove) {
    const ed = this.edgeDist(u, t);
    // swimming in deep water: no fighting (the Kraken does), first out of the deep (#56)
    if (u.wet === 2 && !u.d.seaFighter) { if (canMove) this.chase(u, t, dt); return false; }
    if (ed <= u.d.range + 0.05) {
      this.resetNav(u);
      this.faceTo(u, t.x - u.x, t.z - u.z, 0.6);
      u.anim = 'idle';
      if (u.cd <= 0) {
        u.wind = u.d.windup; u.windTarget = t.id; u.animSeq++; u.cd = u.d.cooldown * (u.slowT > 0 ? 1 + u.slowA : 1);
        const R = u.d.rage; // Razernij: a wounded berserker strikes faster
        if (R && u.hp < u.maxHp * R.below) u.cd /= 1 + R.speed;
        if (u.d.charge) { u.charging = (u.run || 0) >= u.d.charge.run; u.run = 0; } // Doorstoot: a hit straight from a sprint
      }
      return true;
    }
    if (canMove) this.chase(u, t, dt);
    return false;
  }
  finishAttack(u) {
    const t = this.entities.get(u.windTarget);
    if (!t || t.dead || t.removed || t.inside || !this.isEnemy(u.owner, t.owner)) return;
    if (this.edgeDist(u, t) > u.d.range + 1.2) return;
    u.invisT = 0; // attacking breaks the veil
    let dmg = (u.dmgMin + this.rng.next() * (u.dmgMax - u.dmgMin)) * this.dmgMul(u);
    if (t.kind === 'building' && u.d.vsBuildings) dmg *= u.d.vsBuildings; // the Runenwachter breaks walls
    if (u.d.vsAir && t.d.air) dmg *= u.d.vsAir; // the spear throwers' answer to fliers
    const charge = u.charging; u.charging = false;
    if (charge) dmg *= u.d.charge.mul;
    if (u.illusion) dmg = 0;
    if (u.blindT > 0 && this.rng.next() < 0.5) { this.emit({ type: 'miss', x: t.x, z: t.z }); return; }
    if (u.d.projectile && this.zones.length) { const m = this.smokeMiss(u, t); if (m && this.rng.next() < m) { this.emit({ type: 'miss', x: t.x, z: t.z }); return; } } // (Rookwolk)
    if (u.d.projectile) this.fire(u, t, u.d.projectile, dmg);
    else {
      this.applyDamage(t, dmg, u);
      const P = u.d.pinch; // Krabbenschaar
      if (P && t.kind === 'unit' && !t.dead) { t.pinchN = Math.min(P.max, (t.pinchT > this.time ? t.pinchN : 0) + P.armor); t.pinchT = this.time + P.dur; }
      if (u.d.cleave && !u.illusion) this.cleave(u, t, t.kind === 'building' && u.d.vsBuildings ? dmg / u.d.vsBuildings : dmg);
      if (charge && t.kind === 'unit' && !t.dead) {
        const C = u.d.charge;
        if (C.stun) { t.stun = Math.max(t.stun, C.stun); t.wind = 0; }
        if (C.push && !t.d.air) { const l = hypot(t.x - u.x, t.z - u.z) || 1; this.shove(t, (t.x - u.x) / l * C.push, (t.z - u.z) / l * C.push, false); } // Rammen
      }
      this.emit({ type: 'hit', x: t.x, z: t.z, k: charge ? 'charge' : u.type === 'wolf' ? 'bite' : t.kind === 'building' ? 'build' : 'melee' });
    }
  }
  // the Kraken's tentacles: the nearest other enemies close to the target get half a blow
  cleave(u, t, dmg) {
    const C = u.d.cleave, near = [];
    this.queryUnits(t.x, t.z, C.r, (o) => { if (o !== t && !o.dead && this.isEnemy(u.owner, o.owner) && this.canHit(u, o) && !(o.invisT > this.time && this.hiddenFrom(o, u.owner))) near.push(o); });
    near.sort((a, b) => hypot(a.x - t.x, a.z - t.z) - hypot(b.x - t.x, b.z - t.z) || a.id - b.id);
    for (const o of near.slice(0, C.n)) this.applyDamage(o, dmg * C.mul, u);
  }
  fire(src, t, kind, dmg, fx = null) {
    const h = this.map.heightAt;
    const sy = h(src.x, src.z) + (src.kind === 'building' ? src.d.height * 0.82 : 1.1 + (src.d.fly || 0));
    const ty = h(t.x, t.z) + (t.kind === 'unit' ? 0.8 + (t.d.fly || 0) : t.kind === 'bramble' ? 0.4 : 1.5);
    const dist = hypot(t.x - src.x, t.z - src.z);
    this.projectiles.push({
      id: this.nextProj++, kind, sx: src.x, sy, sz: src.z, x: src.x, y: sy, z: src.z, px: src.x, py: sy, pz: src.z,
      tx: t.x, ty, tz: t.z, tgt: t.id, t: 0, T: Math.max(0.2, dist / 20), arc: Math.min(2.2, dist * 0.1),
      dmg, src: src.id, owner: src.owner, blind: src.kind === 'building' && src.d.attack ? src.d.attack.blind || 0 : 0,
      stun: fx ? fx.stun || 0 : 0, splash: fx ? fx.splash || 0 : (src.kind === 'unit' ? src.d.splash : src.d.attack && src.d.attack.splash) || 0, big: fx ? !!fx.big : false, fire: kind === 'fire',
      spell: !!fx, barb: src.kind === 'unit' && src.d.barb ? src.d.barb : null, // (Schelpschild only stops plain shots; Weerhaak)
    });
    this.emit({ type: 'shoot', x: src.x, z: src.z });
  }
  updProjectiles(dt) {
    const h = this.map.heightAt;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.px = p.x; p.py = p.y; p.pz = p.z;
      p.t += dt;
      const t = this.entities.get(p.tgt);
      const alive = t && !t.dead && !t.removed && !t.inside && this.isEnemy(p.owner, t.owner);
      if (alive) { p.tx = t.x; p.tz = t.z; p.ty = h(t.x, t.z) + (t.kind === 'unit' ? 0.8 + (t.d.fly || 0) : t.kind === 'bramble' ? 0.4 : 1.5); }
      const s = Math.min(1, p.t / p.T);
      p.x = p.sx + (p.tx - p.sx) * s;
      p.z = p.sz + (p.tz - p.sz) * s;
      p.y = p.sy + (p.ty - p.sy) * s + 4 * p.arc * s * (1 - s);
      if (s >= 1) {
        if (alive) {
          if (p.blind && t.kind === 'unit') t.blindT = Math.max(t.blindT || 0, p.blind);
          const src = this.entities.get(p.src) || null;
          if (p.stun && t.kind === 'unit') { t.stun = Math.max(t.stun, p.stun); t.wind = 0; }
          if (p.splash) {
            // Vuurbal: half damage to other enemies close to the target
            // (a bomb on a building: round its walls)
            const near = [];
            this.queryUnits(t.x, t.z, p.splash + (t.kind === 'building' ? t.r : 0), (o) => { if (o !== t && this.isEnemy(p.owner, o.owner) && !o.dead) near.push(o); });
            for (const o of near) this.applyDamage(o, p.dmg * 0.5 * (!p.spell && o.d.shell ? 1 - o.d.shell : 1), src, false, p.fire);
            this.hurtBrambles(p.owner, t.x, t.z, p.splash, p.dmg * 0.5, src, p.fire, t);
          }
          this.applyDamage(t, p.dmg * (!p.spell && t.d.shell ? 1 - t.d.shell : 1), src, false, p.fire);
          if (p.barb && t.kind === 'unit' && !t.dead) this.barb(t, p.barb);
          this.emit({ type: 'hit', x: p.x, z: p.z, k: p.big ? (p.fire ? 'fire' : 'zap') : p.kind === 'bomb' || p.kind === 'cannonball' ? 'boom' : 'arrow' });
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  // Weerhaak: a short slow that does not stack (and does not undo a stronger one)
  barb(t, B) {
    if (t.slowT > 0 && (t.slowS > B.slow || (t.slowS === B.slow && t.slowA))) return;
    t.slowT = Math.max(t.slowT > 0 ? t.slowT : 0, B.dur); t.slowS = B.slow; t.slowA = 0;
  }
  // fire: Woudclan buildings burn a quarter harder (d.burn), brambles twice as hard
  applyDamage(t, raw, src, reflected = false, fire = false) {
    if (t.kind === 'mine' || t.dead || t.removed || t.invulnerable) return;
    if (fire) raw *= t.kind === 'bramble' ? 2 : t.d.burn || 1;
    if (raw > 0) t.hitT = this.time; // (woudherstel waits until a building has not been hit for a while)
    const buffed = t.buffT > this.time;
    const pinched = t.pinchT > this.time ? t.pinchN : 0; // Krabbenschaar
    let dmg = raw * (1 - armorReduction((t.armor || 0) + (buffed ? t.buffArmor : 0) + (t.forgeT > this.time ? t.forgeArm : 0) - pinched)); // (Smeedvuur)
    if (t.illusion) dmg *= 3;
    // a crowned one (Sibrand in missie 9): only a hero's blow gets through in full (`crown`: the share of anyone else's)
    if (t.d.crown && !(src && src.d && src.d.hero)) dmg *= t.d.crown;
    // Bubbelschild: the bubble takes the damage first
    if (t.bubble > 0 && dmg > 0) {
      if (t.bubbleT > this.time) {
        const a = Math.min(t.bubble, dmg);
        t.bubble -= a; dmg -= a;
        if (t.bubble <= 0) this.emit({ type: 'pop', x: t.x, z: t.z });
      } else t.bubble = 0;
    }
    t.hp -= dmg;
    if (t.sleep && dmg > 0 && !reflected) { t.sleep = false; t.stun = 0; } // damage wakes a sleeper
    // thorns: melee attackers get part of the damage back
    const thorns = Math.max(t.d.thorns || 0, buffed ? t.buffThorns : 0);
    if (!reflected && thorns && src && src.kind === 'unit' && !src.d.projectile && !src.dead && dmg > 0 &&
        hypot(src.x - t.x, src.z - t.z) < 2) this.applyDamage(src, dmg * thorns, t, true);
    if (t.angry && src && isPlayer(src.owner)) t.angry[src.owner] = this.time + TOLL.angry; // hit the troll and he hits back
    if (t.hp <= 0 && t.spared) t.hp = 1; // (a mission's: he is beaten, not killed; Sibrand, missie 9)
    if (t.hp <= 0) { this.kill(t, src); return; }
    if (t.kind === 'unit' && src) this.onAttacked(t, src);
    const P = this.players[t.owner];
    if (P && isPlayer(t.owner) && this.time - P.lastAlarm > 12 && (t.kind === 'building' || t.d.worker)) {
      P.lastAlarm = this.time;
      this.emit({ type: 'alarm', p: t.owner, x: t.x, z: t.z });
    }
  }
  onAttacked(v, a) {
    if (!a || a.removed || a.dead || a.kind === 'mine') return;
    const respond = (u) => {
      if (u.dead || u.inside || u.d.worker || u.stun > 0 || !this.canHit(u, a)) return;
      const ot = u.order.type;
      if (ot === 'idle' || (ot === 'hold' && false)) {
        u.order = { type: 'attack', target: a.id, auto: true, ox: u.home ? u.home.x : u.x, oz: u.home ? u.home.z : u.z };
        this.resetNav(u);
      }
    };
    respond(v);
    const helpR = v.home ? 7 : 6;
    // (creeps only come to the aid of their own camp)
    this.queryUnits(v.x, v.z, helpR, (o) => {
      if (o !== v && o.owner === v.owner && (o.camp === undefined || v.camp === undefined || o.camp === v.camp)) respond(o);
    });
  }
  kill(e, src) {
    if (e.kind === 'unit' && e.illusion) {
      this.emit({ type: 'poof', x: e.x, z: e.z });
      e.removed = true; this.entities.delete(e.id); this.dirty = true;
      return;
    }
    if (e.kind === 'unit') {
      if (e.guardOf) { const f = this.entities.get(e.guardOf); if (f) { f.guardId = 0; f.guardReady = this.time + 90; } }
      e.dead = true; e.hp = 0; e.anim = 'dead'; e.deathT = 4.5; e.order = IDLE(); e.path = null;
      e.wind = 0; e.moving = false; e.carry = null;
      const killerOwner = src ? src.owner : -1;
      const KP = this.players[killerOwner];
      if (KP && isPlayer(killerOwner)) {
        KP.stats.kills++;
        const xp = e.d.hero ? 100 + 50 * e.level : (e.d.xp || 20);
        const heroes = [];
        this.queryUnits(e.x, e.z, 15, (o) => { if (o.d.hero && o.owner === killerOwner && !o.dead) heroes.push(o); });
        for (const hh of heroes) this.gainXp(hh, xp / heroes.length);
        if (e.owner === NEUTRAL && e.d.bounty) {
          KP.gold += e.d.bounty;
          this.emit({ type: 'bounty', p: killerOwner, amt: e.d.bounty, x: e.x, z: e.z });
        }
        // the last creep of a camp leaves an item behind
        if (e.owner === NEUTRAL && e.camp !== undefined && !this.list.some((o) => o !== e && o.camp === e.camp && o.kind === 'unit' && !o.dead && !o.removed)) {
          const table = CAMP_LOOT[this.map.camps[e.camp].props];
          if (table) this.dropItem(table[Math.floor(this.rng.next() * table.length)], e.x, e.z);
        }
      }
      // the bridge troll drops his toll chest and comes back later
      if ((e.type === 'dragon' || e.type === 'dragonsky') && e.camp !== undefined) {
        this.dropItem('dragonegg', e.x, e.z);
        this.emit({ type: 'dragonDown', x: e.x, z: e.z, p: killerOwner });
      }
      if (e.type === 'troll' && e.camp !== undefined) {
        const it = this.dropItem('tollchest', e.x, e.z);
        it.gold = Math.min(TOLL.chestMax, TOLL.chest + e.collected);
        this.trollBack.push({ at: this.time + TOLL.back, camp: e.camp });
        this.emit({ type: 'trollDown', x: e.x, z: e.z, gold: it.gold, p: killerOwner });
      }
      const VP = this.players[e.owner];
      if (VP && VP.stats) VP.stats.lost = (VP.stats.lost || 0) + 1;
      if (e.d.hero && VP && !e.illusion) {
        const h = VP.heroes[e.type];
        if (h) { h.dead = true; h.level = e.level; h.xp = e.xp; h.id = 0; }
        this.emit({ type: 'heroDied', p: e.owner, x: e.x, z: e.z, unit: e.type });
      }
      this.emit({ type: 'death', id: e.id, x: e.x, z: e.z, unit: e.type });
    } else if (e.kind === 'bramble') this.witherBramble(e);
    else if (e.kind === 'building') {
      this.grid.setRect(e.fp.ox, e.fp.oz, e.fp.w, e.fp.h, 0);
      if (e.egg) this.dropItem('dragonegg', e.x, e.z); // the egg survives its keeper
      if (e.d.wonder) this.emit({ type: 'wonder', phase: 'lost', who: e.owner, btype: e.type, id: e.id, x: e.x, z: e.z, by: src ? src.owner : -1 });
      this.emit({ type: 'destroyed', x: e.x, z: e.z, size: e.d.size, owner: e.owner });
      this.remove(e);
      if (src && this.players[src.owner] && isPlayer(src.owner)) this.players[src.owner].stats.kills++;
    }
  }
  gainXp(h, amt) {
    if (h.level >= HERO_MAX_LEVEL) return;
    h.xp += amt;
    let up = false;
    while (h.level < HERO_MAX_LEVEL && h.xp >= HERO_XP[h.level]) {
      h.level++;
      const old = h.maxHp;
      this.applyHero(h);
      h.hp += h.maxHp - old;
      up = true;
    }
    const R = this.players[h.owner].heroes[h.type];
    if (R) {
      if (h.level > R.level) R.pts += h.level - R.level; // a skill point per level
      R.level = h.level; R.xp = h.xp;
    }
    if (up) this.emit({ type: 'levelup', id: h.id, x: h.x, z: h.z, p: h.owner, level: h.level, unit: h.type });
  }

  // ---------- economy ----------
  orderGather(u, res, target) {
    if (u.carry && u.carry !== res) { u.carry = null; u.carryAmt = 0; }
    u.order = { type: 'gather', res, target, phase: 'go' };
    u.lastGather = { res, target };
    this.resetNav(u);
  }
  orderReturn(u) {
    if (!u.carryAmt) return;
    const lg = u.lastGather;
    let target = lg && lg.res === u.carry ? lg.target : undefined;
    if (target === undefined) {
      if (u.carry === 'gold') { const m = this.nearestMine(u.x, u.z); target = m ? m.id : 0; }
      else target = this.findTreeNear(u.x, u.z, u.x, u.z);
    }
    u.order = { type: 'gather', res: u.carry, target, phase: 'drop' };
    this.resetNav(u);
  }
  // how much a worker carries: the Woudclans' woodcutters less wood, except while their forest blooms
  carryCap(u, res) {
    const c = (u.d.carry && u.d.carry[res]) || WORKER.carry;
    const B = res === 'wood' && FACTIONS[u.d.faction] && FACTIONS[u.d.faction].bloom;
    return B && this.blooming(B) ? B.wood : c;
  }
  doGather(u, o, dt) {
    const cap = this.carryCap(u, o.res);
    if (o.phase === 'drop' || (o.phase === 'go' && u.carryAmt >= cap && u.carry === o.res)) {
      o.phase = 'drop';
      this.doDrop(u, o, dt);
      return;
    }
    if (o.res === 'gold') {
      const m = this.entities.get(o.target);
      if (!m || m.removed || m.kind !== 'mine') {
        const nm = this.nearestMine(u.x, u.z, 25);
        if (nm) { o.target = nm.id; u.lastGather = { res: 'gold', target: nm.id }; }
        else if (u.carryAmt > 0) o.phase = 'drop';
        else this.done(u);
        return;
      }
      if (o.phase === 'inside') {
        o.t -= dt;
        if (o.t <= 0) {
          const amt = Math.min(cap, m.gold);
          m.gold -= amt;
          u.carry = 'gold'; u.carryAmt = amt;
          u.inside = false; m.occupant = 0; u.anim = 'idle';
          const dr = this.nearestDrop(u.owner, m.x, m.z);
          const p = this.exitPoint(m, dr ? dr.x : u.x, dr ? dr.z : u.z + 3);
          u.x = u.px = p.x; u.z = u.pz = p.z;
          if (dr) u.rot = u.prot = atan2(dr.x - u.x, dr.z - u.z);
          if (m.gold <= 0) this.depleteMine(m);
          o.phase = 'drop';
          this.resetNav(u);
        }
        return;
      }
      const ed = rectDist(u.x, u.z, m.fp) - u.r;
      if (ed <= 0.6) {
        const occ = m.occupant ? this.entities.get(m.occupant) : null;
        if (!occ || !occ.inside) {
          m.occupant = u.id; u.inside = true; u.anim = 'inside'; o.phase = 'inside'; o.t = WORKER.mine;
          this.resetNav(u);
        } else { u.anim = 'idle'; this.faceTo(u, m.x - u.x, m.z - u.z, 0.3); }
        return;
      }
      const r = this.navigate(u, m.x, m.z, m.fp, dt);
      if (r === -1) this.done(u);
    } else {
      let t = this.trees[o.target];
      if (!t || t.wood <= 0) {
        const nt = this.findTreeNear(t ? t.x : u.x, t ? t.z : u.z, u.x, u.z);
        if (nt < 0) { if (u.carryAmt > 0) o.phase = 'drop'; else this.done(u); return; }
        o.target = nt; o.phase = 'go'; u.lastGather = { res: 'wood', target: nt };
        t = this.trees[nt]; this.resetNav(u);
      }
      if (o.phase === 'chop') {
        u.anim = 'work';
        this.faceTo(u, t.x - u.x, t.z - u.z, 0.5);
        o.t -= dt; o.hit -= dt;
        if (o.hit <= 0) { o.hit = 0.75; u.animSeq++; this.emit({ type: 'chop', x: t.x, z: t.z, tree: t.i }); }
        if (o.t <= 0) {
          const amt = Math.min(cap, t.wood);
          t.wood -= amt;
          u.carry = 'wood'; u.carryAmt = amt;
          this.treeEvents.push([t.i, t.wood]);
          if (t.wood <= 0) this.removeTree(t);
          o.phase = 'drop';
          this.resetNav(u);
        }
        return;
      }
      const fp = { ox: t.cx, oz: t.cz, w: 1, h: 1 };
      const ed = rectDist(u.x, u.z, fp) - u.r;
      if (ed <= 0.55) { o.phase = 'chop'; o.t = u.d.chop || WORKER.chop; o.hit = 0.3; this.resetNav(u); return; }
      const r = this.navigate(u, t.x, t.z, fp, dt);
      if (r !== 0) {
        if (r === 1 && ed < 1.3) { o.phase = 'chop'; o.t = u.d.chop || WORKER.chop; o.hit = 0.3; this.resetNav(u); return; }
        const nt = this.findTreeNear(u.x, u.z, u.x, u.z, t.i, 6);
        if (nt >= 0) { o.target = nt; this.resetNav(u); } else this.done(u);
      }
    }
  }
  doDrop(u, o, dt) {
    const dr = this.nearestDrop(u.owner, u.x, u.z);
    if (!dr) { this.done(u); return; }
    const ed = rectDist(u.x, u.z, dr.fp) - u.r;
    if (ed <= 0.7) {
      const P = this.players[u.owner];
      // gatherMul: a resource bonus (used by the hardest computer opponent)
      const amt = P.gatherMul ? Math.round(u.carryAmt * P.gatherMul) : u.carryAmt;
      if (u.carry === 'gold') { P.gold += amt; P.stats.gold += amt; }
      else if (u.carry === 'wood') { P.lumber += amt; P.stats.lumber += amt; }
      if (u.carryAmt > 0) this.emit({ type: 'deposit', p: u.owner, res: u.carry, amt: u.carryAmt, x: dr.x, z: dr.z });
      u.carry = null; u.carryAmt = 0;
      o.phase = 'go';
      this.resetNav(u);
      return;
    }
    if (this.navigate(u, dr.x, dr.z, dr.fp, dt) === -1) this.done(u);
  }
  depleteMine(m) {
    this.grid.setRect(m.fp.ox, m.fp.oz, m.fp.w, m.fp.h, 0);
    this.emit({ type: 'mineGone', x: m.x, z: m.z });
    this.remove(m);
  }
  removeTree(t) {
    t.wood = 0;
    this.grid.b[t.cz * this.N + t.cx] = 0;
    this.emit({ type: 'treeFall', tree: t.i, x: t.x, z: t.z });
  }

  doBuild(u, o, dt) {
    const def = BUILDINGS[o.btype];
    const fp = footprint(def.size, o.x, o.z);
    const ed = rectDist(u.x, u.z, fp) - u.r;
    if (ed <= 0.8) {
      const chk = placementCheck(this.grid, o.btype, o.x, o.z, this.list, u.owner, this.map, (p) => this.isEnemy(u.owner, p));
      if (!chk.ok) { this.msg(u.owner, chk.reason === 'mine' || chk.reason === 'enemy' ? placeMsg(o.btype, chk.reason) : 'Kan hier niet bouwen.'); this.done(u); return; }
      const P = this.players[u.owner];
      const why = def.wonder ? wonderBlock(this, u.owner) : '';
      if (why) { this.msg(u.owner, why); this.done(u); return; }
      if (P.gold < def.cost.gold || P.lumber < def.cost.lumber || (def.cost.stardust || 0) > P.stardust) {
        this.msg(u.owner, P.gold < def.cost.gold ? 'Niet genoeg goud.' : P.lumber < def.cost.lumber ? 'Niet genoeg hout.' : 'Niet genoeg sterrenstof.');
        this.done(u); return;
      }
      P.gold -= def.cost.gold; P.lumber -= def.cost.lumber; P.stardust -= def.cost.stardust || 0;
      const b = this.spawnBuilding(o.btype, u.owner, fp.cx, fp.cz, false);
      u.order = { type: 'construct', target: b.id, prev: o.prev };
      this.resetNav(u);
      this.emit({ type: 'placed', x: b.x, z: b.z, p: u.owner });
      if (def.wonder) this.emit({ type: 'wonder', phase: 'start', who: u.owner, btype: o.btype, id: b.id, x: b.x, z: b.z }); // everyone hears it (#59)
      return;
    }
    const r = this.navigate(u, fp.cx, fp.cz, fp, dt);
    if (r === -1 || (r === 1 && ed > 1.6)) { this.msg(u.owner, 'Bouwplaats onbereikbaar.'); this.done(u); }
  }
  doConstruct(u, o, dt) {
    const b = this.entities.get(o.target);
    // a planted building grows by itself: the worker goes back to what it was doing
    if (!b || b.removed || b.progress >= 1 || b.planted) {
      if (u.queued.length) {
        const nx = u.queued[0];
        if (nx.type === 'build' && !nx.prev) nx.prev = o.prev;
        this.done(u);
      } else if (o.prev) { u.order = o.prev; this.resetNav(u); } else this.done(u);
      return;
    }
    const ed = rectDist(u.x, u.z, b.fp) - u.r;
    if (ed <= 0.9) {
      u.anim = 'work'; this.resetNav(u);
      this.faceTo(u, b.x - u.x, b.z - u.z, 0.5);
      b.builders++;
      o.hit = (o.hit || 0) - dt;
      if (o.hit <= 0) { o.hit = 0.7; u.animSeq++; this.emit({ type: b.d.grow ? 'dig' : 'hammer', x: b.x, z: b.z }); }
      return;
    }
    if (this.navigate(u, b.x, b.z, b.fp, dt) === -1) this.done(u);
  }

  updBuilding(b, dt) {
    const d = b.d;
    if (d.ley && b.progress >= 1) { const P = this.players[b.owner], s = dt / STARDUST.every; P.stardust += s; P.stats.stardust += s; }
    if (b.egg && this.time >= b.egg) {
      b.egg = 0;
      const p = this.exitPoint(b, b.x + 3, b.z + 3), u = this.spawnUnit('youngdragon', b.owner, p.x, p.z);
      this.players[b.owner].stats.trained++;
      this.emit({ type: 'hatched', p: b.owner, x: u.x, z: u.z, id: u.id, unit: 'youngdragon' });
    }
    if (b.abil) for (const k in b.abil) if (b.abil[k] > 0) b.abil[k] = Math.max(0, b.abil[k] - dt);
    if (b.auto && b.progress >= 1) { b.castT -= dt; if (b.castT <= 0) { b.castT = 0.3; this.autoCast(b); } }
    if (d.guardian && b.progress >= 1) this.updGuardian(b);
    if (d.swarm && b.progress >= 1 && !(b.swarmT > this.time)) this.totemSwarm(b);
    if (b.stock) {
      b.restockT -= dt;
      if (b.restockT <= 0) {
        b.restockT = d.restock;
        for (const k in d.shop) if (b.stock[k] < d.shop[k]) b.stock[k]++;
      }
      return;
    }
    if (b.progress < 1) {
      // planted (De Woudclans): a worker digs in the seed, then the building grows on its own at one pace
      let rate = 0;
      if (d.grow && !b.planted) {
        if (b.builders > 0 && (b.plantT = (b.plantT || 0) + dt) >= d.grow.plant) {
          b.planted = true;
          this.emit({ type: 'planted', id: b.id, x: b.x, z: b.z, p: b.owner, size: d.size });
        }
      } else if (d.grow) rate = 1 / d.time;
      else if (b.builders > 0) rate = (d.wonder ? 1 : 1 + 0.6 * (b.builders - 1)) / d.time; // (a wonder: one pace, #59)
      if (rate > 0) {
        const dp = Math.min(rate * dt, 1 - b.progress);
        b.progress += dp;
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * dp);
        if (b.progress >= 0.9999) {
          b.progress = 1;
          this.players[b.owner].stats.built++;
          this.emit({ type: 'built', id: b.id, x: b.x, z: b.z, p: b.owner, btype: b.type, size: d.size, grow: d.grow ? 1 : 0 });
          if (d.wonder) { b.wonderAt = this.time + WONDER.hold; this.emit({ type: 'wonder', phase: 'done', who: b.owner, btype: b.type, id: b.id, x: b.x, z: b.z, at: b.wonderAt }); }
        }
      }
      b.builders = 0;
      return;
    }
    if (d.forestHeal) this.forestHeal(b, dt);
    const q = b.queue[0];
    if (q) {
      const B = d.faction && FACTIONS[d.faction] && FACTIONS[d.faction].bloom;
      q.t += (B && this.blooming(B) ? dt * (1 + B.speed) : dt) * (d.oven ? this.ovenFire(b, dt) : 1); // Bloeiseizoen, Ovenvuur
      if (q.t >= q.total) {
        b.queue.shift();
        if (q.type === 'research') this.finishResearch(b, q.key);
        else if (q.type === 'morph') this.morph(b, q.to);
        else this.produce(b, q.type, q);
      }
    }
    if (d.attack) {
      const A = d.attack;
      b.cd -= dt; b.acqT -= dt;
      let t = b.tgt ? this.entities.get(b.tgt) : null;
      if (!t || t.dead || t.removed || t.inside || !this.isEnemy(b.owner, t.owner) || rectDist(t.x, t.z, b.fp) - t.r > A.range) {
        t = null;
        if (b.acqT <= 0) {
          b.acqT = 0.3;
          let bd = 1e9;
          this.queryUnits(b.x, b.z, A.range + b.r, (o) => {
            if (!this.isEnemy(b.owner, o.owner)) return;
            const dd = rectDist(o.x, o.z, b.fp) - o.r;
            if (dd <= A.range && dd < bd) { bd = dd; t = o; }
          });
        }
        b.tgt = t ? t.id : 0;
      }
      if (t && b.cd <= 0) {
        b.cd = A.cooldown;
        b.animSeq++;
        this.fire(b, t, A.projectile, A.dmg[0] + this.rng.next() * (A.dmg[1] - A.dmg[0]));
      }
    }
  }
  // Ovenvuur (Het Smidsvolk, #58): a workshop burns lumber while it works; without lumber it works slower (the factor)
  ovenFire(b, dt) {
    const O = FACTIONS[b.d.faction].oven, P = this.players[b.owner], need = (O.perMin / 60) * dt;
    if (P.lumber >= need) { P.lumber -= need; P.stats.burnt = (P.stats.burnt || 0) + need; b.burning = 1; return 1; }
    b.burning = 2;
    return O.slow;
  }
  // a farm's scarecrow wakes up at night, guards the yard and turns back into straw at dawn
  updGuardian(b) {
    const g = b.guardId ? this.entities.get(b.guardId) : null;
    if (b.guardId && (!g || g.removed || g.dead)) b.guardId = 0;
    if (this.night > 0.6 && !b.guardId && this.time >= (b.guardReady || 0)) {
      const p = this.exitPoint(b, b.x + 1.5, b.z + b.fp.h);
      const u = this.spawnUnit(b.d.guardian, b.owner, p.x, p.z);
      u.home = { x: u.x, z: u.z }; u.guardOf = b.id;
      b.guardId = u.id;
      this.emit({ type: 'awaken', p: b.owner, x: u.x, z: u.z });
    } else if (this.night < 0.3 && g && !g.dead) {
      this.emit({ type: 'poof', x: g.x, z: g.z });
      g.removed = true; this.entities.delete(g.id); this.dirty = true;
      b.guardId = 0;
    }
  }
  finishResearch(b, key) {
    const P = this.players[b.owner];
    P.up[key] = (P.up[key] || 0) + 1;
    for (const e of this.list) if (e.kind === 'unit' && e.owner === b.owner && !e.removed) this.applyUpgrades(e);
    this.emit({ type: 'researched', p: b.owner, key, level: P.up[key], x: b.x, z: b.z });
  }
  // a building turns into its upgrade (Burcht -> Kasteel); health keeps its share
  morph(b, to) {
    const d = BUILDINGS[to], f = b.hp / b.maxHp;
    b.type = to; b.d = d; b.maxHp = d.hp; b.hp = d.hp * f; b.armor = d.armor; b.animSeq++;
    this.emit({ type: 'upgraded', p: b.owner, id: b.id, btype: to, x: b.x, z: b.z, size: d.size });
  }
  produce(b, type, q = {}) {
    const rp = b.rally;
    const tx = rp ? rp.x : b.x, tz = rp ? rp.z : b.z + b.fp.h;
    const sp = this.exitPoint(b, tx, tz);
    const u = this.spawnUnit(type === 'revive' ? q.hero || factionOf(this.players[b.owner].faction).hero : type, b.owner, sp.x, sp.z);
    u.rot = u.prot = atan2(tx - b.x, tz - b.z);
    if (type !== 'revive') this.players[b.owner].stats.trained++;
    this.emit({ type: type === 'revive' ? 'revived' : 'ready', p: b.owner, unit: u.type, x: u.x, z: u.z, id: u.id });
    if (rp) {
      if (u.d.worker && rp.mine && this.entities.get(rp.mine)) this.orderGather(u, 'gold', rp.mine);
      else if (u.d.worker && rp.tree != null && this.trees[rp.tree] && this.trees[rp.tree].wood > 0) this.orderGather(u, 'wood', rp.tree);
      else u.order = { type: 'move', x: rp.x, z: rp.z };
    }
  }

  updFood() {
    for (const P of this.players) { P.food = 0; P.foodCap = 0; P.oven = 0; }
    for (const e of this.list) {
      if (e.removed) continue;
      const P = this.players[e.owner];
      if (!P) continue;
      if (e.kind === 'unit') { if (!e.dead && !e.illusion && !e.summon) P.food += e.d.food || 0; }
      else if (e.kind === 'building') {
        if (e.progress >= 1) P.foodCap += e.d.food || 0;
        if (e.d.oven && e.queue.length && e.progress >= 1) P.oven = Math.max(P.oven, e.burning || 1); // (1 burning, 2 out of lumber)
        for (const q of e.queue) if (UNITS[q.type]) P.food += UNITS[q.type].food;
      }
    }
    for (const P of this.players) P.foodCap = Math.min(MAX_FOOD, P.foodCap);
  }
  // Wonders (#59): a finished wonder that stands `hold` seconds wins the game for its builder and their team;
  // everyone hears when a minute is left
  wonderClock() {
    if (this.winner >= 0) return;
    for (const b of this.list) {
      if (b.kind !== 'building' || !b.d.wonder || b.removed || b.progress < 1 || !(b.wonderAt > 0)) continue;
      const left = b.wonderAt - this.time;
      if (left <= WONDER.warn && !b.wonderWarned) { b.wonderWarned = true; this.emit({ type: 'wonder', phase: 'minute', who: b.owner, btype: b.type, id: b.id, x: b.x, z: b.z }); }
      if (left <= 0) {
        this.winner = b.owner; // (with teams: one of the winning team, see allied())
        this.emit({ type: 'wonder', phase: 'won', who: b.owner, btype: b.type, id: b.id, x: b.x, z: b.z });
        this.emit({ type: 'gameover', winner: this.winner, wonder: b.type });
        return;
      }
    }
  }
  checkWin() {
    for (const p of this.pids) {
      const P = this.players[p];
      if (!P.alive) continue;
      if (!this.list.some((e) => e.kind === 'building' && e.owner === p && !e.removed)) P.alive = false;
    }
    const alive = this.pids.filter((p) => this.players[p].alive);
    // the match is over when everyone still standing is on one team
    const teams = new Set(alive.map((p) => this.players[p].team));
    // with more than two players the others play on: the fallen kingdom's army leaves the field
    if (this.pids.length > 2 && teams.size > 1) {
      for (const p of this.pids) {
        const P = this.players[p];
        if (P.alive || P.out) continue;
        P.out = true;
        for (const e of this.list) if (e.kind === 'unit' && e.owner === p && !e.dead && !e.removed) this.kill(e, null);
        this.emit({ type: 'eliminated', p });
      }
    }
    if (teams.size < 2 && this.winner < 0) {
      this.winner = alive.length ? alive[0] : NEUTRAL; // with teams: one of the winning team (see allied())
      this.emit({ type: 'gameover', winner: this.winner });
    }
  }

  // ---------- abilities ----------
  // a valid target for a spell that is cast on one unit (null if not)
  spellTarget(u, A, id) {
    const t = this.entities.get(id);
    if (!t || t.kind !== 'unit' || t.dead || t.removed || t.inside || t.d.untargetable) return null;
    if (A.targets === 'tame') return t.owner === NEUTRAL && t.d.tame && t.hp < t.maxHp * A.below ? t : null;
    if (A.targets === 'ally' ? t.owner !== u.owner : !this.isEnemy(u.owner, t.owner)) return null;
    if (A.targets === 'enemy' && t.invisT > this.time && this.hiddenFrom(t, u.owner)) return null;
    return t;
  }
  // the level a unit has in a spell: heroes learn levels with skill points, other casters always have level 1
  spellLevel(u, key) {
    const A = ABILITIES[key];
    if (!A || !(A.levels || A.ult)) return 1;
    return (u.skill && u.skill[key]) || 0;
  }
  castAbility(u, key, c = {}) {
    const A = ABILITIES[key];
    if (!A || !u.abil || !(key in u.abil) || u.abil[key] > 0 || u.dead || u.inside || u.stun > 0 || u.illusion || u.frogT > this.time || u.walkT > this.time) return false; // (inside: under the ground, #121)
    if (u.wet === 2 && !u.d.seaFighter) { if (!u.auto || !u.auto[key]) this.msg(u.owner, 'Zwemmend kan dat niet: eerst naar ondiep water of de kant.'); return false; } // (#56)
    const L = this.spellLevel(u, key);
    if (L < 1) return false;
    const V = (f) => spellVal(A[f], L);
    // (Vloedgolf only takes a direction from the point)
    const aim = A.effect === 'wave' || A.effect === 'fissure'; // (Vloedgolf, Lavaspleet: only a direction from the point)
    if (A.target === 'point' && (c.x === undefined || (!aim && hypot(c.x - u.x, c.z - u.z) > V('range') + 0.5))) return false;
    if (aim && hypot(c.x - u.x, c.z - u.z) < 0.1) return false;
    if (u.kind === 'building' && u.progress < 1) return false;
    let t = null;
    if (A.target === 'unit') {
      t = this.spellTarget(u, A, c.target) || (A.buildings ? this.repairTarget(u, c.target) : null); // (Oplappen: buildings too)
      if (!t || (t.kind === 'building' ? rectDist(u.x, u.z, t.fp) : hypot(t.x - u.x, t.z - u.z) - t.r) > V('range') + 0.5) return false;
    } else if (A.target === 'building') {
      t = this.entities.get(c.target);
      if (!t || t.kind !== 'building' || t.owner !== u.owner || t.removed || t.progress < 1) return false;
      if (A.effect === 'burrow' && !this.isEntrance(t, u.owner)) { this.msg(u.owner, 'Kies een eigen tunnelingang of de Grote Smidse.'); return false; } // (Graafgang)
    }
    if (A.effect === 'tame') {
      const P = this.players[u.owner];
      if (this.list.filter((e) => e.tamed && e.owner === u.owner && !e.dead && !e.removed).length >= A.max) { this.msg(u.owner, `Je hebt al ${A.max} getemde beesten.`); return false; }
      if (P.food + (t.d.food || 0) > P.foodCap) { this.msg(u.owner, 'Niet genoeg voedsel voor nog een beest.'); return false; }
    }
    // Stormloop: on a ground unit, with a free way to it
    if (A.effect === 'rush' && (t.d.air || !this.rushFree(u, t))) { if (!u.auto || !u.auto[key]) this.msg(u.owner, 'Geen vrije weg om naartoe te stormen.'); return false; }
    if (A.effect === 'shift' && (u.order.type === 'shift' || u.rush)) return false;
    // a hero just out of the spores or a net is wide awake for a while: no new net
    if (A.effect === 'net' && t.d.hero && t.walkImm > this.time) { if (!u.auto || !u.auto[key]) this.msg(u.owner, 'Die held is nog klaarwakker.'); return false; }
    // ultimates draw on stardust from the ley lines
    const SP = this.players[u.owner];
    if (A.stardust && SP.stardust < A.stardust) { if (!u.auto || !u.auto[key]) this.msg(u.owner, `Niet genoeg sterrenstof (${A.stardust} nodig): bouw een leytoren op een knooppunt.`); return false; }
    if (A.mana) { if ((u.mana || 0) < A.mana) return false; u.mana -= A.mana; }
    if (A.stardust) SP.stardust -= A.stardust;
    u.abil[key] = V('cooldown');
    u.animSeq++; u.wind = 0;
    u.invisT = 0; // casting breaks the veil (the veil itself sets it again below)
    if (A.ult) this.emit({ type: 'ultimate', by: u.owner, unit: u.type, key, x: c.x ?? u.x, z: c.z ?? u.z });
    const enemiesAt = (x, z, r, fn) => this.queryUnits(x, z, r, (o) => { if (this.isEnemy(u.owner, o.owner) && !o.dead) fn(o); });
    // what a spell does comes from its effect type, so factions can reuse effects as data
    if (A.effect === 'stunNova') {
      const dmg = V('dmg'), st = V('stun'), hits = [];
      enemiesAt(u.x, u.z, A.radius, (o) => hits.push(o));
      for (const o of hits) { o.stun = Math.max(o.stun, st); o.wind = 0; this.applyDamage(o, dmg, u); }
      this.hurtBrambles(u.owner, u.x, u.z, A.radius, dmg, u, A.fire);
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius });
    } else if (A.effect === 'blindNova') {
      const dmg = V('dmg'), hits = [];
      enemiesAt(u.x, u.z, A.radius, (o) => { if (this.canHit(u, o)) hits.push(o); });
      for (const o of hits) { o.blindT = Math.max(o.blindT || 0, A.blind); this.applyDamage(o, dmg, u); }
      this.hurtBrambles(u.owner, u.x, u.z, A.radius, dmg, u, A.fire);
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius });
    } else if (A.effect === 'healNova') {
      const heal = V('heal'), ids = [];
      this.queryUnits(u.x, u.z, A.radius, (o) => {
        if (o.owner !== u.owner) return;
        o.hp = Math.min(o.maxHp, o.hp + heal);
        ids.push(o.id);
      });
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'song') {
      // Getijdenlied: the most wounded own units close by, at most a few
      const hurt = [];
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === u.owner && !o.dead && !o.illusion && o.hp < o.maxHp && !o.d.untargetable) hurt.push(o); });
      hurt.sort((a, b) => (b.maxHp - b.hp) - (a.maxHp - a.hp) || a.id - b.id);
      const ids = [];
      for (const o of hurt.slice(0, A.max)) { o.hp = Math.min(o.maxHp, o.hp + V('heal')); ids.push(o.id); }
      this.emit({ type: key, effect: 'song', x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'wave') {
      // Vloedgolf: a wave rolls forward from the hero, hurting and pushing back every enemy in its way
      const L = A.length, W = A.width / 2, d = hypot(c.x - u.x, c.z - u.z), dx = (c.x - u.x) / d, dz = (c.z - u.z) / d, hits = [];
      this.queryUnits(u.x + dx * L / 2, u.z + dz * L / 2, L / 2 + W + 1, (o) => {
        if (!this.isEnemy(u.owner, o.owner) || o.dead || o.d.untargetable) return;
        const along = (o.x - u.x) * dx + (o.z - u.z) * dz, side = Math.abs((o.x - u.x) * dz - (o.z - u.z) * dx);
        if (along >= -0.5 && along <= L + o.r && side <= W + o.r) hits.push(o);
      });
      const dmg = V('dmg'), st = A.stun ? V('stun') : 0;
      for (const o of hits) {
        if (st) { o.stun = Math.max(o.stun, st); o.wind = 0; } // knocked over by the wave
        this.applyDamage(o, dmg, u);
        if (!o.dead && !o.d.air && A.push) this.shove(o, dx * A.push, dz * A.push, false);
      }
      this.faceTo(u, dx, dz, 1);
      this.emit({ type: key, x: u.x, z: u.z, dx, dz, len: L, w: A.width });
    } else if (A.effect === 'bubble') {
      // Bubbelschild: one bubble per unit, a new one replaces the old. On one unit, or (without a target) round the own
      // soldiers close to the hero, the hero too (the most valuable first, at most `max`)
      const at = t || u, ids = [];
      if (t) ids.push(t.id);
      else {
        const near = [];
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === u.owner && !o.dead && !o.illusion && !o.d.untargetable && !o.d.worker) near.push(o); });
        near.sort((a, b) => (b.d.hero ? 1e4 : b.maxHp) - (a.d.hero ? 1e4 : a.maxHp) || a.id - b.id);
        for (const o of near.slice(0, A.max)) ids.push(o.id);
      }
      for (const id of ids) { const o = this.entities.get(id); o.bubble = V('absorb'); o.bubbleT = this.time + V('duration'); }
      if (t) this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.emit({ type: key, x: at.x, z: at.z, sx: u.x, sz: u.z, id: at.id, ids, r: t ? 0 : A.radius });
    } else if (A.effect === 'maelstrom') {
      // Draaikolk: a whirlpool pulls enemies to its middle for a while (see updZones)
      this.zones.push({ owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, until: this.time + A.duration, dps: A.dps, slow: 0, pull: A.pull });
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, dur: A.duration });
    } else if (A.effect === 'heal') {
      t.hp = Math.min(t.maxHp, t.hp + V('heal') * (t.d.wonder ? WONDER.mend : 1)); // (a wonder: half, #59)
      this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.emit({ type: key, effect: 'heal', x: t.x, z: t.z, sx: u.x, sz: u.z, id: t.id });
    } else if (A.effect === 'slow') {
      t.slowT = A.duration; t.slowS = A.speed; t.slowA = A.attack;
      this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.emit({ type: key, effect: 'slow', x: t.x, z: t.z, sx: u.x, sz: u.z, id: t.id });
    } else if (A.effect === 'bolt') {
      // a projectile that stuns on impact and splashes onto enemies close by
      this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.fire(u, t, A.proj || 'fire', V('dmg'), { stun: A.stun, splash: A.splash, big: true });
      this.emit({ type: key, x: u.x, z: u.z });
    } else if (A.effect === 'root') {
      const dur = V('duration');
      t.stun = Math.max(t.stun, dur); t.wind = 0; t.sleep = false;
      t.dotT = dur; t.dotDps = A.dps; t.dotSrc = u.id;
      this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.emit({ type: key, effect: 'root', x: t.x, z: t.z, sx: u.x, sz: u.z, id: t.id, dur });
    } else if (A.effect === 'buffNova') {
      const ids = [], until = this.time + A.duration;
      this.queryUnits(u.x, u.z, A.radius, (o) => {
        if (o.owner !== u.owner || o.dead) return;
        o.buffT = until; o.buffArmor = V('armor'); o.buffThorns = A.thorns; ids.push(o.id);
      });
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'sleepNova') {
      const x = A.target === 'point' ? c.x : u.x, z = A.target === 'point' ? c.z : u.z, dur = V('duration'), ids = [];
      enemiesAt(x, z, A.radius, (o) => {
        if (o.d.hero && A.ult) { o.stun = Math.max(o.stun, dur * 0.5); o.sleep = true; } // heroes sleep shorter
        else { o.stun = Math.max(o.stun, dur); o.sleep = true; }
        o.wind = 0; ids.push(o.id);
      });
      this.emit({ type: key, effect: 'sleep', x, z, r: A.radius, ids, dur });
    } else if (A.effect === 'meteor') {
      // something falls from the sky and lands after a short delay
      this.pending.push({ at: this.time + A.delay, key, owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, dmg: V('dmg'), stun: V('stun') || 0, bld: A.buildings || 0, fire: !!A.fire });
      this.emit({ type: 'incoming', key, x: c.x, z: c.z, r: A.radius, delay: A.delay });
    } else if (A.effect === 'rain') {
      for (let i = 0; i < A.waves; i++) {
        this.pending.push({ at: this.time + 0.4 + i, key, owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, dmg: V('dmg'), stun: 0, bld: A.buildings || 0, wave: i, fire: !!A.fire });
      }
      this.emit({ type: 'incoming', key, x: c.x, z: c.z, r: A.radius, delay: A.waves + 0.4 });
    } else if (A.effect === 'sky') {
      // Dageraad turns night into day, Eeuwige Nacht the other way round
      this.sky = { mode: A.sky, until: this.time + V('duration'), from: this.time, by: u.owner, sight: A.sight || 0 };
      this.emit({ type: key, effect: 'sky', mode: A.sky, by: u.owner, x: u.x, z: u.z });
    } else if (A.effect === 'thicket') {
      this.plantBrambles(u, A, c.x, c.z);
    } else if (A.effect === 'shift') {
      // the druid takes another shape: it stands still for a moment (an order of its own: a new order breaks it off)
      u.order = { type: 'shift', to: A.to, t: A.time, T: A.time }; u.queued.length = 0;
      this.resetNav(u);
      this.emit({ type: 'shifting', id: u.id, x: u.x, z: u.z, to: A.to, dur: A.time });
    } else if (A.effect === 'sleepwalk') {
      const ids = [];
      enemiesAt(c.x, c.z, A.radius, (o) => {
        if (o.d.untargetable || o.kind !== 'unit' || o.walkImm > this.time) return;
        o.walkT = this.time + (o.d.hero ? A.heroDuration : A.duration); o.wind = 0; o.walkC = 0; o.lure = 0;
        o.walkImm = o.walkT + (A.immune || 0); // wide awake for a while after: no chain of clouds (on a hero no net either)
        ids.push(o.id);
      });
      this.faceTo(u, c.x - u.x, c.z - u.z, 1);
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, sx: u.x, sz: u.z, ids, dur: A.duration });
    } else if (A.effect === 'rush') {
      u.rush = { tid: t.id, dmg: V('dmg'), stun: V('stun'), impact: A.impact || 0, hit: [], t: 0 };
      u.order = { type: 'attack', target: t.id }; u.queued.length = 0;
      this.resetNav(u);
      this.emit({ type: key, id: u.id, x: u.x, z: u.z, tx: t.x, tz: t.z });
    } else if (A.effect === 'herd') {
      // the spirit boars run from the hero towards the spot, over the whole length of the line
      const dx = c.x - u.x, dz = c.z - u.z, l = hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, hid = this.nextProj++;
      const x1 = u.x + ux * A.length, z1 = u.z + uz * A.length, seg = 2;
      for (let k = 0; k < A.length / seg; k++) {
        this.pending.push({ at: this.time + 0.15 + k * 0.1, key, owner: u.owner, src: u.id, line: hid, w: A.width, dmg: A.dmg, stun: A.stun, bld: A.buildings,
          ax: u.x + ux * k * seg, az: u.z + uz * k * seg, bx: u.x + ux * (k + 1) * seg, bz: u.z + uz * (k + 1) * seg,
          x: u.x + ux * (k + 0.5) * seg, z: u.z + uz * (k + 0.5) * seg, r: seg / 2 + A.width });
      }
      this.faceTo(u, dx, dz, 1);
      this.emit({ type: key, x: u.x, z: u.z, tx: x1, tz: z1, w: A.width, dur: 0.15 + (A.length / seg) * 0.1, by: u.owner });
    } else if (A.effect === 'swarm') {
      this.addZone(u, c.x, c.z, A.radius, V('duration'), V('dps'), A.slow, key);
      this.faceTo(u, c.x - u.x, c.z - u.z, 1);
    } else if (A.effect === 'growth') {
      const ids = [];
      this.queryUnits(u.x, u.z, A.radius, (o) => {
        if (o.owner !== u.owner || o.dead || o.illusion || o.d.untargetable) return;
        o.growT = this.time + V('duration'); o.growHps = V('hps'); o.growR = A.treeRange; o.growW = !!A.water; o.growTT = 0;
        ids.push(o.id);
      });
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'awaken') {
      this.wakeTrees(u, A);
    } else if (A.effect === 'hawkeye') {
      // the falcon flies to the spot and circles there; it sees everything near it, also what is hidden
      const f = this.spawnUnit(A.unit, u.owner, u.x, u.z);
      f.x = f.px = u.x; f.z = f.pz = u.z;
      f.summon = true; f.invulnerable = true;
      f.expire = this.time + hypot(c.x - u.x, c.z - u.z) / f.d.speed + V('duration');
      f.order = { type: 'move', x: c.x, z: c.z };
      this.emit({ type: key, id: f.id, x: u.x, z: u.z, tx: c.x, tz: c.z });
    } else if (A.effect === 'net') {
      // stuck in the net (a stun); a flier comes down and can be hit by everyone while it lasts
      const dur = V('duration');
      t.stun = Math.max(t.stun, dur); t.wind = 0; t.netT = this.time + dur;
      if (t.d.hero) t.walkImm = t.netT + A.heroImmune;
      this.faceTo(u, t.x - u.x, t.z - u.z, 1);
      this.emit({ type: key, id: t.id, x: t.x, z: t.z, sx: u.x, sz: u.z, dur, air: !!t.d.air });
    } else if (A.effect === 'hunt') {
      const ids = [];
      for (let i = 0; i < A.count; i++) {
        const a = (i / A.count) * Math.PI * 2, w = this.spawnUnit(A.unit, u.owner, u.x + cos(a) * 1.6, u.z + sin(a) * 1.6);
        w.summon = true; w.expire = this.time + A.duration; w.leader = u.id; w.rot = u.rot;
        ids.push(w.id);
      }
      this.emit({ type: key, x: u.x, z: u.z, ids });
    } else if (A.effect === 'rallyNova') {
      const ids = [], until = this.time + A.duration;
      this.queryUnits(u.x, u.z, A.radius, (o) => {
        if (o.owner !== u.owner || o.dead) return;
        o.rallyT = until; o.rallyDmg = A.dmg; o.rallySpd = A.speed; ids.push(o.id);
      });
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'tame') {
      // the beast changes sides: it keeps its health, forgets its camp and gets the team colour
      t.owner = u.owner; delete t.home; delete t.camp; t.tamed = true;
      this.setIdle(t); t.queued.length = 0;
      this.gainXp(u, (t.d.xp || 20) * 0.5);
      this.updFood();
      this.emit({ type: 'tamed', p: u.owner, x: t.x, z: t.z, unit: t.type, id: t.id });
    } else if (A.effect === 'massIllusion') {
      const src = [];
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === u.owner && !o.d.hero && !o.d.worker && !o.illusion && !o.dead) src.push(o); });
      src.sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z));
      for (const o of src.slice(0, A.max)) this.makeIllusion(o, A.duration, o.rot + Math.PI / 2);
      this.emit({ type: 'mirror', x: u.x, z: u.z, p: u.owner, big: true });
    } else if (A.effect === 'illusion') {
      // copies of the most valuable own soldier nearby (never a hero)
      let best = u, bv = -1;
      this.queryUnits(u.x, u.z, A.radius, (o) => {
        if (o.owner !== u.owner || o.d.hero || o.d.worker || o.illusion || o.dead) return;
        const c = o.d.cost || { gold: o.maxHp / 3, lumber: 0 }; // tamed beasts have no price
        const v = (c.gold || 0) + (c.lumber || 0);
        if (v > bv) { bv = v; best = o; }
      });
      for (let i = 0; i < A.count; i++) this.makeIllusion(best, A.duration, (i / A.count) * Math.PI * 2 + u.rot);
      this.emit({ type: 'mirror', x: best.x, z: best.z, p: u.owner });
    } else if (A.effect === 'veil') {
      const ids = [], group = new Set([u]);
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === u.owner && !o.dead) group.add(o); });
      for (const o of group) { o.invisT = this.time + V('duration'); ids.push(o.id); }
      this.emit({ type: 'veil', x: u.x, z: u.z, r: A.radius, ids, p: u.owner });
    } else if (A.effect === 'flood') {
      // Springvloed: sea water over a spot for a while (see updZones)
      const dur = V('duration');
      this.zones.push({ owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, until: this.time + dur, dps: 0, slow: A.slow, haste: A.haste, flood: true });
      this.faceTo(u, c.x - u.x, c.z - u.z, 1);
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, dur, sx: u.x, sz: u.z });
    } else if (A.effect === 'lure') {
      // Lokroep: enemies close to the spot walk to the queen and do not fight (see lured); a flier comes down
      const dur = V('duration'), ids = [];
      enemiesAt(c.x, c.z, A.radius, (o) => {
        if (o.d.untargetable || o.d.rooted || o.kind !== 'unit' || o.walkImm > this.time) return;
        o.walkT = this.time + (o.d.hero ? dur / 2 : dur); o.wind = 0; o.lure = u.id; o.lureX = u.x; o.lureZ = u.z;
        o.walkImm = o.walkT + A.immune; // wide awake for a while after, as after the Sporenwolk
        if (o.d.air) o.downT = o.walkT;
        this.resetNav(o);
        ids.push(o.id);
      });
      this.faceTo(u, c.x - u.x, c.z - u.z, 1);
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, sx: u.x, sz: u.z, ids, dur });
    } else if (A.effect === 'tentacles') {
      // Roep van de Diepte: tentacles rise round the spot, out of the ground or the water; they stand and fight (hold)
      const ids = [];
      for (let i = 0; i < A.count; i++) {
        const a = (i / A.count) * Math.PI * 2 + Math.PI / 4, w = this.spawnUnit(A.unit, u.owner, c.x + cos(a) * A.spread, c.z + sin(a) * A.spread);
        w.summon = true; w.expire = this.time + V('duration'); w.order = { type: 'hold' }; w.rot = a + Math.PI;
        ids.push(w.id);
      }
      this.emit({ type: key, x: c.x, z: c.z, r: A.spread + 0.8, ids });
    } else if (A.effect === 'temper') {
      // Heet ijzer: the nearest own soldiers whose weapons are not hot (for long) yet
      const near = [], ids = [];
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o !== u && o.owner === u.owner && !o.dead && !o.illusion && !o.d.worker && !o.d.untargetable && !(o.hotT > this.time + 2)) near.push(o); });
      near.sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z) || a.id - b.id);
      for (const o of near.slice(0, A.max)) { o.hotT = this.time + A.duration; o.hotDmg = A.dmg; ids.push(o.id); }
      this.emit({ type: key, x: u.x, z: u.z, ids });
    } else if (A.effect === 'forge') {
      // Smeedvuur: the hero and the nearest own soldiers are mended at once (#121) and fight harder for a while; a new one
      // replaces the old, so two Vuurbaarden never stack the buff (the mending does add up, like two Zegeningen)
      const near = [], ids = [], until = this.time + A.duration, dmg = V('dmg'), arm = V('armor');
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o !== u && o.owner === u.owner && !o.dead && !o.illusion && !o.d.worker && !o.d.untargetable) near.push(o); });
      near.sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z) || a.id - b.id);
      for (const o of [u, ...near.slice(0, A.max)]) {
        o.forgeT = until; o.forgeDmg = dmg; o.forgeArm = arm; ids.push(o.id);
        if (A.heal && !o.inside) o.hp = Math.min(o.maxHp, o.hp + V('heal'));
      }
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids });
    } else if (A.effect === 'fissure') {
      // Lavaspleet: a crack in a straight line from the hero; enemies on it burn once a second (see updZones)
      const l = hypot(c.x - u.x, c.z - u.z), dx = (c.x - u.x) / l, dz = (c.z - u.z) / l, L = A.length, ax = u.x + dx * 0.6, az = u.z + dz * 0.6;
      this.zones.push({ owner: u.owner, src: u.id, x: ax + dx * L / 2, z: az + dz * L / 2, r: L / 2 + A.width, until: this.time + A.duration, dps: V('dps'), slow: 0,
        fissure: { ax, az, dx, dz, len: L, w: A.width / 2 } });
      this.faceTo(u, dx, dz, 1);
      this.emit({ type: key, x: ax, z: az, dx, dz, len: L, w: A.width, dur: A.duration });
    } else if (A.effect === 'eruption') {
      // Uitbarsting: lava bombs one after another, each on a spot of its own within the radius
      const bombs = [];
      for (let i = 0; i < A.count; i++) {
        const a = this.rng.next() * Math.PI * 2, r = Math.sqrt(this.rng.next()) * (A.radius - A.splash * 0.5), x = c.x + cos(a) * r, z = c.z + sin(a) * r;
        const at = 0.6 + (i * A.time) / A.count;
        this.pending.push({ at: this.time + at, key, owner: u.owner, src: u.id, x, z, r: A.splash, dmg: A.dmg, stun: 0, bld: A.buildings, fire: true });
        bombs.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(at * 100) / 100]);
      }
      this.faceTo(u, c.x - u.x, c.z - u.z, 1);
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, bombs, sx: u.x, sz: u.z });
    } else if (A.effect === 'smoke') {
      // Rookwolk (#121): a cloud that blinds enemies in it and makes enemy shots across its edge miss (see smokeMiss)
      this.zones.push({ owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, until: this.time + V('duration'), dps: 0, slow: 0, smoke: { sight: A.sight, miss: V('miss') } });
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, dur: V('duration') });
    } else if (A.effect === 'quake') {
      // Aardbeving (#121): enemy buildings in it crumble, enemies on the ground walk slower (see updZones)
      this.zones.push({ owner: u.owner, src: u.id, x: c.x, z: c.z, r: A.radius, until: this.time + V('duration'), dps: 0, slow: A.slow, quake: { bdps: A.bdps } });
      this.emit({ type: key, x: c.x, z: c.z, r: A.radius, dur: V('duration') });
    } else if (A.effect === 'burrow') {
      // Graafgang (#121): the hero and the nearest own units go down here and come up at the entrance (through the tunnel code)
      const near = [], ids = [], at = this.time + A.time;
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o !== u && o.owner === u.owner && !o.dead && !o.inside && !o.d.air && !o.d.rooted && !o.d.untargetable) near.push(o); });
      near.sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z) || a.id - b.id);
      for (const o of [u, ...near.slice(0, V('max'))]) {
        o.queued.length = 0; this.resetNav(o);
        o.order = { type: 'tunnel', to: t.id, from: 0, phase: 'in', at };
        o.inside = true; o.anim = 'inside'; o.moving = false; o.wind = 0;
        ids.push(o.id);
      }
      this.emit({ type: key, x: u.x, z: u.z, r: A.radius, ids, bx: t.x, bz: t.z });
    } else if (A.effect === 'teleport' || A.effect === 'recall') {
      // Maanpoort: to a point nearby; Teleport: next to an own building anywhere
      const group = new Set([u]);
      this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === u.owner && !o.dead && !o.inside) group.add(o); });
      this.emit({ type: 'teleport', x: u.x, z: u.z });
      const ox = u.x, oz = u.z;
      const dx = A.effect === 'recall' ? t.x : c.x, dz = A.effect === 'recall' ? t.z + t.fp.h / 2 + 2 : c.z;
      for (const o of group) {
        const dest = o.d.air ? { x: dx + (o.x - ox), z: dz + (o.z - oz) } : this.freeSpot(dx + (o.x - ox), dz + (o.z - oz));
        o.x = o.px = clamp(dest.x, 0.5, this.N - 0.5); o.z = o.pz = clamp(dest.z, 0.5, this.N - 0.5);
        this.setIdle(o); o.queued.length = 0;
      }
      this.emit({ type: 'teleport', x: dx, z: dz });
    }
    return true;
  }
  makeIllusion(of, duration, a) {
    const cp = this.spawnUnit(of.type, of.owner, of.x + cos(a) * 1.2, of.z + sin(a) * 1.2);
    cp.illusion = true; cp.expire = this.time + duration; cp.hp = of.hp; cp.rot = of.rot;
    if (of.order.type === 'amove' || of.order.type === 'move') cp.order = { ...of.order };
    return cp;
  }
  // delayed spell effects: a falling star, the sky hammer, a meteor, each wave of a rain of fire
  updPending() {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (this.time < p.at) continue;
      this.pending.splice(i, 1);
      const src = this.entities.get(p.src) || { owner: p.owner, kind: 'spell', id: 0, x: p.x, z: p.z, d: {} };
      if (p.line) { this.herdHits(p, src); continue; }
      const hits = [];
      this.queryUnits(p.x, p.z, p.r, (o) => { if (this.isEnemy(p.owner, o.owner) && !o.dead) hits.push(o); });
      for (const o of hits) {
        if (p.stun) { o.stun = Math.max(o.stun, p.stun); o.wind = 0; }
        this.applyDamage(o, p.dmg, src, false, p.fire);
      }
      if (p.bld) {
        for (const e of this.list) {
          if (e.kind === 'building' && !e.removed && this.isEnemy(p.owner, e.owner) && rectDist(p.x, p.z, e.fp) <= p.r) this.applyDamage(e, p.dmg * p.bld, src, false, p.fire);
        }
      }
      this.hurtBrambles(p.owner, p.x, p.z, p.r, p.dmg, src, p.fire);
      this.emit({ type: 'impact', key: p.key, x: p.x, z: p.z, r: p.r, wave: p.wave });
    }
  }
  // ---------- De Woudclans ----------
  // Bloeiseizoen: from each real dawn (from the second day on) for a while; Eeuwige Nacht stops it
  blooming(B) { return bloomLeft(this.time, B.dur) > 0 && !(this.sky && this.sky.mode === 'night' && this.time < this.sky.until); }
  // Woudherstel: heals near trees once nothing has hit the building for a while (the trees are counted about once a second)
  forestHeal(b, dt) {
    const H = b.d.forestHeal;
    if (!(this.time < b.treeT)) { b.trees = treesNear(this.grid, b.fp, H.range); b.treeT = this.time + 1; }
    if (b.trees && b.hp < b.maxHp && this.time - (b.hitT ?? -1e9) >= H.after) b.hp = Math.min(b.maxHp, b.hp + Math.min(H.max, b.trees * H.perTree) * dt);
  }
  // Kreupelhout: how much brambles slow this unit (enemy ground units only; one bush slows as much as ten)
  thornSlow(u) {
    if (u.d.air || u.kind !== 'unit') return 0;
    const cx = Math.floor(u.x), cz = Math.floor(u.z);
    if (cx < 0 || cz < 0 || cx >= this.N || cz >= this.N) return 0;
    const id = this.brambleAt[cz * this.N + cx];
    if (!id) return 0;
    const b = this.entities.get(id);
    return b && this.isEnemy(b.owner, u.owner) ? (u.d.hero ? b.heroSlow : b.slow) : 0;
  }
  // an enemy bramble the unit stands in, or one just ahead on the way to (tx, tz)
  brambleAhead(u, tx, tz) {
    const dx = tx - u.x, dz = tz - u.z, l = hypot(dx, dz) || 1;
    for (const k of [0, 0.8, 1.5]) {
      if (k > l) break;
      const cx = Math.floor(u.x + (dx / l) * k), cz = Math.floor(u.z + (dz / l) * k);
      if (cx < 0 || cz < 0 || cx >= this.N || cz >= this.N) continue;
      const b = this.entities.get(this.brambleAt[cz * this.N + cx]);
      if (b && this.isEnemy(u.owner, b.owner)) return b;
    }
    return null;
  }
  // a swing (or a throw) at a bramble within reach on the way, while walking on
  hackBramble(u, tx, tz) {
    const b = this.brambleAhead(u, tx, tz);
    if (!b || this.edgeDist(u, b) > Math.min(u.d.range, 2) + 0.3) return;
    u.cd = u.d.cooldown; u.animSeq++;
    this.applyDamage(b, (u.dmgMin + this.rng.next() * (u.dmgMax - u.dmgMin)) * this.dmgMul(u), u);
    this.emit({ type: 'hit', x: b.x, z: b.z, k: 'melee' });
  }
  // area damage also hits the enemy brambles there (fire twice as hard); a cone when rot and angle are given
  hurtBrambles(owner, x, z, r, dmg, src, fire, except = null, rot = 0, angle = 0) {
    if (!this.nBrambles || !(dmg > 0)) return;
    const hit = [];
    for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
      if (i < 0 || j < 0 || i >= this.N || j >= this.N) continue;
      const b = this.entities.get(this.brambleAt[j * this.N + i]);
      if (!b || b === except || !this.isEnemy(owner, b.owner) || hypot(b.x - x, b.z - z) > r + b.r) continue;
      if (angle) {
        let da = atan2(b.x - x, b.z - z) - rot;
        while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > angle) continue;
      }
      hit.push(b);
    }
    for (const b of hit) this.applyDamage(b, dmg, src, false, fire);
  }
  // six bushes in a clump of about 3 by 3 cells, on free ground (not on buildings, trees or water, not on another bush)
  plantBrambles(u, A, x, z) {
    const P = this.players[u.owner], N = this.N, cells = [];
    const list = P.brambles || (P.brambles = []);
    for (let j = Math.floor(z) - 2; j <= Math.floor(z) + 2; j++) for (let i = Math.floor(x) - 2; i <= Math.floor(x) + 2; i++) {
      if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1 || this.grid.b[j * N + i] !== 0 || this.brambleAt[j * N + i]) continue;
      if (A.mineGap && this.list.some((m) => m.kind === 'mine' && !m.removed && rectDist(i + 0.5, j + 0.5, m.fp) < A.mineGap)) continue;
      cells.push({ i, j, d: hypot(i + 0.5 - x, j + 0.5 - z) + this.rng.next() * 0.9 });
    }
    cells.sort((a, b) => a.d - b.d);
    const ids = [];
    for (const c of cells.slice(0, A.count)) {
      const id = this.nextId++;
      const b = {
        id, kind: 'bramble', type: 'bramble', d: BRAMBLE, owner: u.owner, x: c.i + 0.5, z: c.j + 0.5, px: c.i + 0.5, pz: c.j + 0.5,
        rot: (id * 2.39996) % (Math.PI * 2), prot: 0, fp: footprint(1, c.i + 0.5, c.j + 0.5), r: 0.45,
        hp: A.hp, maxHp: A.hp, armor: 0, progress: 1, anim: 'idle', animSeq: 0, removed: false,
        expire: this.time + A.life, slow: A.slow, heroSlow: A.heroSlow,
      };
      b.prot = b.rot;
      this.brambleAt[c.j * N + c.i] = id;
      this.add(b);
      list.push(id); this.nBrambles++; ids.push(id);
    }
    // a player has at most so many: a new bush pushes out the oldest
    while (list.length > A.max) { const old = this.entities.get(list[0]); if (old) this.witherBramble(old); else list.shift(); }
    this.faceTo(u, x - u.x, z - u.z, 1);
    this.emit({ type: 'thicket', x, z, by: u.owner, ids }); // (no p: everyone who can see the spot sees the bushes come up)
  }
  witherBramble(b) {
    if (b.removed) return;
    const i = b.fp.oz * this.N + b.fp.ox;
    if (this.brambleAt[i] === b.id) this.brambleAt[i] = 0;
    const list = this.players[b.owner].brambles, k = list ? list.indexOf(b.id) : -1;
    if (k >= 0) list.splice(k, 1);
    this.nBrambles--;
    this.emit({ type: 'wither', x: b.x, z: b.z, id: b.id });
    this.remove(b);
  }
  witherOld() {
    for (const P of this.players) {
      const list = P && P.brambles;
      while (list && list.length) {
        const b = this.entities.get(list[0]);
        if (b && this.time < b.expire) break;
        if (b) this.witherBramble(b); else list.shift();
      }
    }
  }
  // ---------- De Woudclans: forest magic (#42) ----------
  // the druid's shapes: it stands still while the order counts down, then changes
  doShift(u, o, dt) {
    u.anim = 'idle';
    o.t -= dt;
    if (o.t <= 0) { this.shiftUnit(u, o.to); this.done(u); }
  }
  // the same unit in another shape: its share of health, its mana and its cooldowns stay (also those of the other shapes)
  shiftUnit(u, to) {
    const d = UNITS[to], frac = u.hp / u.maxHp, wasAir = !!u.d.air;
    const ends = u.cdEnd || (u.cdEnd = {});
    for (const k in u.abil || {}) ends[k] = this.time + u.abil[k];
    const autoAll = u.autoAll || (u.autoAll = {});
    Object.assign(autoAll, u.auto || {});
    u.type = to; u.d = d; u.r = d.radius;
    u.maxHp = d.hp; u.hp = Math.max(1, d.hp * frac);
    this.applyUpgrades(u);
    u.abil = Object.fromEntries((d.abilities || []).map((k) => [k, Math.max(0, (ends[k] || 0) - this.time)]));
    const auto = autoSpells(d);
    u.auto = auto.length ? Object.fromEntries(auto.map((k) => [k, k in autoAll ? autoAll[k] : this.autoOn(u.owner, k)])) : undefined;
    if (auto.length && !(u.castT >= 0)) u.castT = 0;
    u.cd = 0; u.wind = 0; u.moving = false; this.resetNav(u);
    if (wasAir && !d.air) { const p = this.freeSpot(u.x, u.z); u.x = u.px = p.x; u.z = u.pz = p.z; } // an owl lands on free ground
    this.emit({ type: 'shift', id: u.id, x: u.x, z: u.z, unit: to });
  }
  // Sporenwolk: a sleepwalker wanders about at half speed, turning now and then, and does not fight
  sleepwalk(u, dt) {
    u.wind = 0;
    u.walkC = (u.walkC || 0) - dt;
    if (u.walkC <= 0) { u.walkA = this.rng.next() * Math.PI * 2; u.walkC = 0.6 + this.rng.next() * 0.6; }
    const sp = this.speedOf(u) * 0.5 * dt, nx = u.x + sin(u.walkA) * sp, nz = u.z + cos(u.walkA) * sp;
    if (u.d.air || !this.grid.blockedAt(nx, nz)) {
      u.x = nx; u.z = nz; u.moving = true; u.anim = 'walk';
      this.faceTo(u, sin(u.walkA), cos(u.walkA), 0.2);
    } else { u.walkC = 0; u.anim = 'idle'; }
    if (u.walkT - this.time <= dt) this.resetNav(u); // waking up: find the way again from here
  }
  // Lokroep: a lured unit walks to the queen (where she was last, if she is gone) and stops close to her; it does not fight
  lured(u, dt) {
    u.wind = 0;
    const q = this.entities.get(u.lure);
    if (q && !q.dead && !q.removed) { u.lureX = q.x; u.lureZ = q.z; }
    if (hypot(u.lureX - u.x, u.lureZ - u.z) > u.r + 1.2) this.navigate(u, u.lureX, u.lureZ, null, dt);
    else u.anim = 'idle';
    if (u.walkT - this.time <= dt) { u.lure = 0; this.resetNav(u); } // awake again: find the way again from here
  }
  // Stormloop: a straight, free way to the target (not over water, cliffs, trees or buildings)
  rushFree(u, t) {
    const dx = t.x - u.x, dz = t.z - u.z, l = hypot(dx, dz) || 1, stop = Math.max(0, l - u.r - t.r);
    return this.grid.los(u.x, u.z, u.x + (dx / l) * stop, u.z + (dz / l) * stop, 0.25);
  }
  doRush(u, dt) {
    const R = u.rush, t = this.entities.get(R.tid);
    R.t += dt;
    if (!t || t.dead || t.removed || R.t > 1.6) { u.rush = null; return; }
    const dx = t.x - u.x, dz = t.z - u.z, l = hypot(dx, dz), reach = u.r + t.r + 0.2;
    const step = Math.min(RUSH_SPEED * dt, l - reach);
    if (step > 0) {
      const nx = u.x + (dx / l) * step, nz = u.z + (dz / l) * step;
      if (this.grid.blockedAt(nx, nz)) { u.rush = null; return; }
      u.x = nx; u.z = nz; u.moving = true; u.anim = 'walk';
      this.faceTo(u, dx, dz, 1);
    }
    // whoever stands on the way is run over, and the target too at the end
    const hits = [], arrived = l - reach <= 0.05 || step <= 0;
    this.queryUnits(u.x, u.z, u.r + 0.5, (o) => {
      if (o !== t && this.isEnemy(u.owner, o.owner) && !o.d.air && !o.d.untargetable && !R.hit.includes(o.id)) hits.push(o);
    });
    if (arrived && !R.hit.includes(t.id)) hits.push(t);
    // ... and the shock where it lands hits everyone close to the target
    if (arrived && R.impact) this.queryUnits(t.x, t.z, R.impact, (o) => {
      if (o !== t && this.isEnemy(u.owner, o.owner) && !o.dead && !o.d.air && !o.d.untargetable && !R.hit.includes(o.id) && !hits.includes(o)) hits.push(o);
    });
    for (const o of hits) { R.hit.push(o.id); o.stun = Math.max(o.stun, R.stun); o.wind = 0; this.applyDamage(o, R.dmg, u); }
    if (arrived) { u.rush = null; u.anim = 'idle'; this.emit({ type: 'rushHit', x: t.x, z: t.z, r: R.impact }); }
  }
  // Wilde Kudde: one stretch of the line; everyone on it is run over once (marked on the victim)
  herdHits(p, src) {
    const hits = [];
    this.queryUnits(p.x, p.z, p.r, (o) => {
      if (!this.isEnemy(p.owner, o.owner) || o.dead || o.herdHit === p.line || o.d.untargetable || (o.d.air && !(o.netT > this.time))) return;
      if (distSeg(o.x, o.z, p.ax, p.az, p.bx, p.bz) <= p.w + o.r) hits.push(o);
    });
    for (const o of hits) { o.herdHit = p.line; o.stun = Math.max(o.stun, p.stun); o.wind = 0; this.applyDamage(o, p.dmg, src); }
    if (p.bld) {
      for (const e of this.list) {
        if (e.kind !== 'building' || e.removed || e.herdHit === p.line || !this.isEnemy(p.owner, e.owner)) continue;
        if (rectDist(p.x, p.z, e.fp) <= p.r) { e.herdHit = p.line; this.applyDamage(e, p.dmg * p.bld, src); }
      }
    }
    this.hurtBrambles(p.owner, p.x, p.z, p.r, p.dmg, src, false);
  }
  // bee swarms: a spot that hurts every enemy in it (fliers too) a little each tick, and slows them
  addZone(u, x, z, r, dur, dps, slow, key) {
    this.zones.push({ owner: u.owner, src: u.id, x, z, r, until: this.time + dur, dps, slow });
    this.emit({ type: 'swarm', key, x, z, r, dur, sx: u.x, sz: u.z });
  }
  updZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const Z = this.zones[i];
      if (this.time >= Z.until) { this.zones.splice(i, 1); continue; }
      if (Z.flood) { this.flood(Z); continue; }
      const src = this.entities.get(Z.src) || null, hits = [];
      if (Z.fissure) { this.fissure(Z, src); continue; }
      if (Z.smoke) { this.queryUnits(Z.x, Z.z, Z.r, (o) => { if (this.isEnemy(Z.owner, o.owner)) { o.smokeT = this.time + 0.3; o.smokeSee = Z.smoke.sight; } }); continue; }
      if (Z.quake) { this.quake(Z, src, dt); continue; }
      this.queryUnits(Z.x, Z.z, Z.r, (o) => { if (this.isEnemy(Z.owner, o.owner) && !o.d.untargetable && !(Z.pull && o.d.air)) hits.push(o); });
      for (const o of hits) {
        if (Z.pull) { // Draaikolk: towards the middle (heroes half as hard), not through walls, trees or (for landlubbers) water
          const d = hypot(Z.x - o.x, Z.z - o.z), step = Math.min(d, Z.pull * dt * (o.d.hero ? 0.5 : 1));
          if (d > 0.05) this.shove(o, (Z.x - o.x) / d * step, (Z.z - o.z) / d * step, true);
        } else { o.beeT = this.time + 0.3; o.beeS = Z.slow; }
        this.applyDamage(o, Z.dps * dt, src, true);
      }
    }
  }
  // Aardbeving (#121): enemy buildings that the circle touches take damage, enemies on the ground walk slower
  quake(Z, src, dt) {
    this.queryUnits(Z.x, Z.z, Z.r, (o) => { if (this.isEnemy(Z.owner, o.owner) && !o.d.air && !o.d.untargetable) { o.beeT = this.time + 0.3; o.beeS = Z.slow; } });
    for (const b of this.list) if (b.kind === 'building' && !b.removed && !b.dead && this.isEnemy(Z.owner, b.owner) && rectDist(Z.x, Z.z, b.fp) <= Z.r) this.applyDamage(b, Z.quake.bdps * dt, src, true);
  }
  // Rookwolk (#121): the chance that a shot misses because it crosses the edge of an enemy smoke cloud (out of it or into it),
  // unless shooter and target are close enough to see each other in the smoke
  smokeMiss(u, t) {
    let m = 0;
    for (const Z of this.zones) {
      if (!Z.smoke || !this.isEnemy(Z.owner, u.owner)) continue;
      const inU = hypot(u.x - Z.x, u.z - Z.z) <= Z.r, inT = hypot(t.x - Z.x, t.z - Z.z) <= Z.r;
      if ((inU || inT) && hypot(t.x - u.x, t.z - u.z) > Z.smoke.sight) m = Math.max(m, Z.smoke.miss);
    }
    return m;
  }
  // Lavaspleet (#58): enemies on the ground on the crack burn, once a second each (also on two cracks); buildings do not
  fissure(Z, src) {
    const F = Z.fissure, hits = [];
    this.queryUnits(Z.x, Z.z, Z.r, (o) => {
      if (!this.isEnemy(Z.owner, o.owner) || o.d.untargetable || o.d.air || o.lavaT > this.time) return;
      const al = (o.x - F.ax) * F.dx + (o.z - F.az) * F.dz, sd = Math.abs((o.x - F.ax) * F.dz - (o.z - F.az) * F.dx);
      if (al >= -o.r && al <= F.len + o.r && sd <= F.w + o.r) hits.push(o);
    });
    for (const o of hits) { o.lavaT = this.time + 1; this.applyDamage(o, Z.dps, src, true, true); }
  }
  // Springvloed: enemies on the ground in it walk slower, own (and allied) units faster
  flood(Z) {
    this.queryUnits(Z.x, Z.z, Z.r, (o) => {
      if (o.dead || o.d.air || o.d.untargetable) return;
      if (this.isEnemy(Z.owner, o.owner)) { o.floodT = this.time + 0.3; o.floodS = -Z.slow; }
      else if (this.allied(Z.owner, o.owner)) { o.floodT = this.time + 0.3; o.floodS = Z.haste; }
    });
  }
  // is the unit in a Springvloed of its own side? (Getijdenbron counts it as water)
  inFlood(u) {
    for (const Z of this.zones) if (Z.flood && this.allied(Z.owner, u.owner) && hypot(Z.x - u.x, Z.z - u.z) <= Z.r) return true;
    return false;
  }
  // push or pull a unit: it slides until a wall, a tree or a building (and water: only a swimmer may go in, and only when
  // `water` allows it) stops it
  shove(o, dx, dz, water) {
    if (o.d.rooted) return;
    if (o.d.sturdy) { dx *= o.d.sturdy; dz *= o.d.sturdy; } // Stevig: half as far
    const len = hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.2)), G = this.grid, A = water && !!o.d.amph;
    let x = o.x, z = o.z;
    for (let i = 0; i < n; i++) {
      const nx = x + dx / n, nz = z + dz / n;
      if (G.blockedAt(nx, nz, A)) break;
      x = nx; z = nz;
    }
    if (x === o.x && z === o.z) return;
    o.x = x; o.z = z; o.px = x; o.pz = z;
    this.resetNav(o);
  }
  // the Bijentotem: every so often a swarm on the biggest group of enemies within reach
  totemSwarm(b) {
    const S = b.d.swarm;
    const p = this.cluster(b, S.range, S.radius, 1, (o) => this.isEnemy(b.owner, o.owner) && !o.dead && !o.inside && !o.d.untargetable &&
      !this.hiddenFrom(o, b.owner) && !(o.owner === NEUTRAL && (o.order.type === 'idle' || o.order.type === 'leash')));
    if (!p) { b.swarmT = this.time + 0.5; return; }
    b.swarmT = this.time + S.every;
    this.addZone(b, p.x, p.z, S.radius, S.dur, S.dps, S.slow, 'beetotem');
  }
  // Groeikracht: a little health every moment, twice as much next to a tree (looked at twice a second)
  growHeal(u, dt) {
    if (!(u.growTT > this.time)) {
      // Getijdenbron: in the water (or in an own Springvloed) instead of next to a tree
      u.growTree = u.growW ? this.grid.wetAt(u.x, u.z) > 0 || this.inFlood(u) : treesNear(this.grid, footprint(1, u.x, u.z), u.growR) > 0;
      u.growTT = this.time + 0.5;
    }
    u.hp = Math.min(u.maxHp, u.hp + u.growHps * (u.growTree ? 2 : 1) * dt);
  }
  // the Mosreus counts the trees around it once a second; its health grows and shrinks with them (its share stays the same)
  mossGrow(u) {
    const F = u.d.forest, N = this.N, R = F.range, cx = Math.floor(u.x), cz = Math.floor(u.z);
    u.mossT = this.time + 1;
    let n = 0;
    for (let j = Math.max(0, cz - R); j <= Math.min(N - 1, cz + R) && n < F.max; j++) {
      for (let i = Math.max(0, cx - R); i <= Math.min(N - 1, cx + R) && n < F.max; i++) {
        const dx = i + 0.5 - u.x, dz = j + 0.5 - u.z;
        if (this.grid.b[j * N + i] === 2 && dx * dx + dz * dz <= R * R) n++;
      }
    }
    if (n === u.moss) return;
    const frac = u.hp / u.maxHp;
    u.moss = n; u.maxHp = u.d.hp * (1 + F.per * n); u.hp = u.maxHp * frac;
  }
  // a summoned unit's time is up: it goes (a woudwachter stands as its tree again, as soon as its spot is free)
  unsummon(u) {
    this.emit({ type: 'poof', x: u.x, z: u.z, unit: u.type });
    if (u.tree !== undefined && !this.rerootTree(u.tree, u.treeWood, u)) this.roots.push({ tree: u.tree, wood: u.treeWood, until: this.time + 60 });
    u.removed = true; this.entities.delete(u.id); this.dirty = true;
  }
  // Het Woud Ontwaakt: the nearest trees step out of the ground as woudwachters
  wakeTrees(u, A) {
    const near = [];
    for (const t of this.trees) {
      if (t.wood <= 0) continue;
      const d = hypot(t.x - u.x, t.z - u.z);
      if (d <= A.radius) near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1].i - b[1].i);
    const ids = [];
    for (const [, t] of near.slice(0, A.count)) {
      const wood = t.wood;
      t.wood = 0; this.grid.b[t.cz * this.N + t.cx] = 0;
      this.treeEvents.push([t.i, 0]);
      const w = this.spawnUnit(A.unit, u.owner, t.x, t.z);
      w.summon = true; w.expire = this.time + A.duration; w.tree = t.i; w.treeWood = wood; w.rot = u.rot;
      ids.push(w.id);
      this.emit({ type: 'treeWake', tree: t.i, x: t.x, z: t.z, id: w.id });
    }
    this.emit({ type: 'awaken', x: u.x, z: u.z, r: A.radius, ids });
  }
  // false while its spot is taken: someone's body reaches into its cell (often the other woudwachters, who go a moment
  // later), or a bramble grows there. Then it tries again every half second, a minute long (#42)
  rerootTree(i, wood, self = null) {
    const t = this.trees[i];
    if (!t || t.wood > 0) return true;
    if (this.grid.b[t.cz * this.N + t.cx] !== 0) return false;
    let busy = false;
    this.queryUnits(t.x, t.z, 0.5, (o) => { if (o !== self && !o.removed && !o.dead && !o.d.air) busy = true; });
    if (busy) return false;
    t.wood = wood; this.grid.b[t.cz * this.N + t.cx] = 2;
    this.treeEvents.push([t.i, t.wood]);
    this.emit({ type: 'treeRoot', tree: t.i, x: t.x, z: t.z });
    return true;
  }
  // the night as the sim sees it: the day/night cycle, unless a spell holds the sky (fades in and out over a second)
  // The dragon: breathes fire in a cone at whatever it fights, and takes to the air when badly hurt.
  // Heroes carrying its egg hand it over at their main building, where it hatches.
  dragons() {
    for (const u of this.list) {
      if (u.kind !== 'unit' || u.dead || u.removed) continue;
      if (u.d.breath && u.order.type === 'attack') { // (the dragon of the nest, and Asvleugel in missie 8)
        if (u.type === 'dragon' && u.hp < u.maxHp * u.d.takeoff) this.morphUnit(u, 'dragonsky', 'takeoff');
        const B = u.d.breath, t = this.entities.get(u.order.target);
        if (t && !t.dead && (u.breathT || 0) <= this.time && hypot(t.x - u.x, t.z - u.z) < B.range) {
          u.breathT = this.time + B.cooldown;
          const rot = atan2(t.x - u.x, t.z - u.z);
          u.rot = rot;
          this.queryUnits(u.x, u.z, B.range, (o) => {
            if (o === u || !isPlayer(o.owner) || o.dead || !this.isEnemy(u.owner, o.owner)) return; // (a dragon on your side spares you)
            let da = atan2(o.x - u.x, o.z - u.z) - rot;
            while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
            if (Math.abs(da) <= B.angle) this.applyDamage(o, B.dmg, u, false, true);
          });
          this.hurtBrambles(u.owner, u.x, u.z, B.range, B.dmg, u, true, null, rot, B.angle);
          this.emit({ type: 'breath', id: u.id, x: u.x, z: u.z, rot, range: B.range, air: !!u.d.air });
        }
      }
      // a hero with the egg next to one of your main buildings: the egg goes in to hatch
      if (u.d.hero && u.inv && !u.illusion) {
        const s = u.inv.findIndex((it) => it && it.type === 'dragonegg');
        if (s < 0) continue;
        const halls = factionOf(this.players[u.owner].faction).halls;
        const hall = this.list.find((b) => b.kind === 'building' && b.owner === u.owner && !b.removed && b.progress >= 1 && halls.includes(b.type) && !b.egg &&
          rectDist(u.x, u.z, b.fp) < DRAGON_EGG.range);
        if (!hall) continue;
        u.inv[s] = null;
        this.refreshHero(u);
        hall.egg = this.time + DRAGON_EGG.hatch;
        this.emit({ type: 'eggLaid', p: u.owner, x: hall.x, z: hall.z, id: hall.id });
      }
    }
  }
  // a unit turning into another type (werewolf, dragon in flight), keeping its share of health
  morphUnit(u, to, ev) {
    const d = UNITS[to], frac = u.hp / u.maxHp;
    u.type = to; u.d = d; u.maxHp = d.hp; u.hp = Math.max(1, d.hp * frac);
    u.armor = d.armor; u.dmgMin = d.dmg[0]; u.dmgMax = d.dmg[1]; u.r = d.radius;
    this.resetNav(u);
    this.emit({ type: ev, id: u.id, x: u.x, z: u.z, unit: to });
  }
  // full moon: the wolves of the camps become werewolves, and turn back at dawn (keeping their share of health)
  turnWolves(on) {
    this.wolfMoon = on;
    const from = on ? 'wolf' : 'werewolf', to = on ? 'werewolf' : 'wolf';
    for (const u of this.list) {
      if (u.kind !== 'unit' || u.type !== from || u.owner !== NEUTRAL || u.camp === undefined || u.dead || u.removed) continue;
      const d = UNITS[to], frac = u.hp / u.maxHp;
      u.type = to; u.d = d; u.maxHp = d.hp; u.hp = Math.max(1, d.hp * frac);
      u.armor = d.armor; u.dmgMin = d.dmg[0]; u.dmgMax = d.dmg[1]; u.r = d.radius;
      this.emit({ type: 'transform', id: u.id, x: u.x, z: u.z, unit: to });
    }
    this.emit({ type: on ? 'fullMoon' : 'moonSet' });
  }
  // a werewolf in a fight howls: the whole pack around it hits harder and runs faster for a while
  howls() {
    for (const u of this.list) {
      if (u.type !== 'werewolf' || u.dead || u.removed || (u.howlT || 0) > this.time) continue;
      if (u.order.type !== 'attack' && u.order.type !== 'amove') continue;
      const H = u.d.howl, pack = [];
      this.queryUnits(u.x, u.z, H.radius, (o) => { if (o.owner === u.owner && !o.dead && (o.type === 'werewolf' || o.type === 'wolf')) pack.push(o); });
      for (const o of pack) {
        o.rallyT = this.time + H.dur; o.rallyDmg = H.dmg; o.rallySpd = H.speed;
        if (o.type === 'werewolf') o.howlT = this.time + H.cooldown; // one howl per pack
      }
      this.emit({ type: 'howl', id: u.id, x: u.x, z: u.z });
    }
  }
  skyNight() {
    const base = this.held ? this.held.night : nightAt(this.time), S = this.sky;
    if (!S) return base;
    if (this.time >= S.until) { this.sky = null; return base; }
    const k = Math.min(1, this.time - S.from, S.until - this.time);
    return base + ((S.mode === 'day' ? 0 : 1) - base) * Math.max(0, k);
  }
  // whether a spell starts out going by itself
  autoOn(pid, k) { return autoDefault(k) && (this.players[pid].autoSpells !== false || !!ABILITIES[k].autocast); }
  // Autocast: every spell that is switched on looks for a good moment by itself, one spell per check.
  autoCast(u) {
    if (u.dead || u.removed || u.inside || u.illusion || (u.order && u.order.type === 'cast')) return;
    for (const k in u.auto) {
      if (!u.auto[k] || u.abil[k] > 0 || this.spellLevel(u, k) < 1) continue;
      const A = ABILITIES[k];
      if (A.mana && u.mana < A.mana) continue;
      if (!A.autocast && u.invisT > this.time) continue; // a hero spell would break the veil
      const c = this.spellPlan(u, k, A);
      if (c && this.castAbility(u, k, c)) return;
    }
  }
  // When and where a spell is worth casting right now ({} for spells without a target), or null.
  // Only enemies in a fight count: no sleeping creeps, nothing hidden by a veil.
  spellPlan(u, k, A) {
    const me = u.owner, L = this.spellLevel(u, k), V = (f) => spellVal(A[f], L);
    const active = (o) => this.isEnemy(me, o.owner) && !o.dead && !o.inside && !this.hiddenFrom(o, me) &&
      !(o.owner === NEUTRAL && (o.order.type === 'idle' || o.order.type === 'leash'));
    const foes = (x, z, r) => { let n = 0; this.queryUnits(x, z, r, (o) => { if (active(o)) n += o.d.hero ? 2 : 1; }); return n; };
    const friends = (r) => { let n = 0; this.queryUnits(u.x, u.z, r, (o) => { if (o.owner === me && o !== u && !o.dead && !o.d.worker) n++; }); return n; };
    const value = (o) => (o.d.hero ? 1000 : o.d.cost ? o.d.cost.gold + o.d.cost.lumber : o.maxHp / 3);
    const self = (ok) => (ok ? {} : null);
    let best = null, bs = -1;
    switch (A.effect) {
      // healers: the most wounded ally in reach (Oplappen: with nobody wounded, the most damaged own building)
      case 'heal':
        this.queryUnits(u.x, u.z, A.range, (o) => {
          if (o.owner !== me || o.illusion) return;
          const miss = o.maxHp - o.hp;
          if (miss >= A.heal * 0.7 && miss > bs) { bs = miss; best = o; }
        });
        if (!best && A.buildings) {
          for (const b of this.list) {
            if (b.kind !== 'building' || b.owner !== me || b.removed || b.progress < 1 || b.maxHp - b.hp < A.heal * 0.7 || rectDist(u.x, u.z, b.fp) > A.range) continue;
            if (b.maxHp - b.hp > bs) { bs = b.maxHp - b.hp; best = b; }
          }
        }
        break;
      // slowers: the most valuable enemy that is not slowed yet
      case 'slow':
        this.queryUnits(u.x, u.z, A.range, (o) => {
          if (!this.isEnemy(me, o.owner) || o.slowT > 1.5 || !this.spellTarget(u, A, o.id)) return;
          if (o.owner === NEUTRAL && o.order.type === 'idle') return; // leave sleeping creeps alone
          const v = value(o);
          if (v > bs) { bs = v; best = o; }
        });
        break;
      case 'bolt': case 'root':
        this.queryUnits(u.x, u.z, V('range'), (o) => {
          if (!active(o) || o.stun > 0.5 || !this.spellTarget(u, A, o.id)) return;
          const v = value(o);
          if (v > bs) { bs = v; best = o; }
        });
        break;
      case 'stunNova': case 'blindNova': return self(foes(u.x, u.z, A.radius - 0.2) >= 2);
      // Getijdenlied: when two or more own units close by miss a good bit of health
      case 'song': {
        let n = 0;
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === me && !o.dead && !o.illusion && o.maxHp - o.hp >= A.heal) n++; });
        return self(n >= 2);
      }
      // Vloedgolf (and the Lavaspleet): towards the spot where the most enemies stand close to the hero, in a row
      case 'wave': case 'fissure': {
        const fs = [];
        this.queryUnits(u.x, u.z, A.length + 1, (o) => { if (active(o) && !o.d.air) fs.push(o); });
        let aim = null, an = 2; // (three or more, heroes counting double)
        for (const f of fs) {
          const d = hypot(f.x - u.x, f.z - u.z);
          if (d < 0.3) continue;
          const dx = (f.x - u.x) / d, dz = (f.z - u.z) / d;
          let n = 0;
          for (const o of fs) {
            const al = (o.x - u.x) * dx + (o.z - u.z) * dz, sd = Math.abs((o.x - u.x) * dz - (o.z - u.z) * dx);
            if (al >= -0.5 && al <= A.length && sd <= A.width / 2 + o.r) n += o.d.hero ? 2 : 1;
          }
          if (n > an) { an = n; aim = { x: f.x, z: f.z }; }
        }
        return aim;
      }
      // Bubbelschild round the hero: in a fight, with own soldiers close by that have no bubble yet
      case 'bubble':
        if (!A.target) {
          let bare = 0;
          this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === me && !o.dead && !o.illusion && !o.d.worker && !(o.bubbleT > this.time && o.bubble > 0)) bare++; });
          return self(foes(u.x, u.z, 7) >= 2 && bare >= 3);
        }
      // Bubbelschild: on the hero itself or a valuable own unit that is being hit, without a bubble
        this.queryUnits(u.x, u.z, V('range'), (o) => {
          if (o.owner !== me || o.dead || o.illusion || o.d.worker || o.bubbleT > this.time || this.time - (o.hitT || -9) > 1.5 || o.hp > o.maxHp * 0.85) return;
          const v = (o.d.hero ? 1000 : value(o)) * (2 - o.hp / o.maxHp);
          if (v > bs) { bs = v; best = o; }
        });
        break;
      case 'maelstrom': return this.cluster(u, V('range'), A.radius, 5, (o) => active(o) && !o.d.air);
      // Springvloed: on a group of enemies, where own soldiers fight them (and not on top of an own flood)
      case 'flood': {
        const p = this.cluster(u, V('range'), A.radius, 3, (o) => active(o) && !o.d.air);
        if (!p || this.zones.some((Z) => Z.flood && Z.owner === me && hypot(Z.x - p.x, Z.z - p.z) < A.radius)) return null;
        let mine = 0;
        this.queryUnits(p.x, p.z, A.radius + 3, (o) => { if (o.owner === me && !o.dead && !o.d.worker) mine++; });
        return mine >= 2 ? p : null;
      }
      // Lokroep: on a group that is not lured (or awake) yet, while own soldiers stand round the queen to meet them
      case 'lure':
        if (friends(5) < 3) return null;
        return this.cluster(u, V('range'), A.radius, 2, (o) => active(o) && o.kind === 'unit' && !o.d.untargetable && !o.d.rooted && !(o.walkImm > this.time) && !(o.stun > 0.5));
      case 'tentacles': {
        if (A.ult) return this.cluster(u, V('range'), 2.5, 5, (o) => active(o) && !o.d.air);
        // Stoomkanon (#121): two enemies (fliers too) within reach of a cannon; it stands a little in front of the hero
        const c = this.cluster(u, V('range') + 3, 2.5, 2, active);
        if (!c) return null;
        const d = hypot(c.x - u.x, c.z - u.z) || 1, f = Math.min(2.5, d) / d;
        return { x: u.x + (c.x - u.x) * f, z: u.z + (c.z - u.z) * f };
      }
      // Rookwolk (#121): on three or more enemies that shoot
      case 'smoke': return this.cluster(u, V('range'), A.radius, 3, (o) => active(o) && !!o.d.projectile);
      // Aardbeving (#121): on two or more enemy buildings, or else on a big group
      case 'quake': {
        for (const b of this.list) {
          if (b.kind !== 'building' || b.removed || !this.isEnemy(me, b.owner) || b.owner === NEUTRAL || this.hiddenFrom(b, me) || hypot(b.x - u.x, b.z - u.z) > V('range')) continue;
          let n = 0;
          for (const o of this.list) if (o.kind === 'building' && !o.removed && this.isEnemy(me, o.owner) && rectDist(b.x, b.z, o.fp) <= A.radius - 1) n++;
          if (n >= 2 && n > bs) { bs = n; best = b; }
        }
        if (best) return { x: best.x, z: best.z };
        return this.cluster(u, V('range'), A.radius, 6, (o) => active(o) && !o.d.air);
      }
      // Graafgang (#121): out of a lost fight, to an own entrance far away with no enemies near it
      case 'burrow': {
        if (u.hp > u.maxHp * 0.35 || foes(u.x, u.z, 6) < 2) return null;
        let bd = 1e9;
        for (const b of this.list) {
          if (!this.isEntrance(b, me)) continue;
          const d = hypot(b.x - u.x, b.z - u.z);
          if (d > 20 && d < bd && foes(b.x, b.z, 12) === 0) { bd = d; best = b; }
        }
        return best ? { target: best.id } : null;
      }
      case 'healNova': {
        let hurt = 0;
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === me && !o.dead && !o.illusion) hurt += o.maxHp - o.hp; });
        return self(hurt >= 260);
      }
      case 'buffNova': case 'massIllusion': return self(foes(u.x, u.z, 7) >= 4 && friends(A.radius) >= 3);
      case 'rallyNova': return self(foes(u.x, u.z, A.radius) >= 2 && friends(A.radius) >= 3);
      // Smeedvuur: in a fight, with three or more own soldiers round the hero
      case 'forge': return self(foes(u.x, u.z, 7) >= 2 && friends(A.radius) >= 3);
      // Heet ijzer: in a fight, with two or more own soldiers close by whose weapons are cold
      case 'temper': {
        let cold = 0;
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o !== u && o.owner === me && !o.dead && !o.illusion && !o.d.worker && !(o.hotT > this.time + 2)) cold++; });
        return self(cold >= 2 && foes(u.x, u.z, 8) >= 2);
      }
      case 'eruption': return this.cluster(u, V('range'), A.radius, 5, active);
      case 'illusion': {
        // one dancer at a time: wait while own mirror images are still walking around here
        let copies = 0;
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === me && o.illusion) copies++; });
        return self(copies < A.count && foes(u.x, u.z, 6) >= 2);
      }
      // Kreupelhout: under a group of enemies that is on the move (coming in or getting away), not yet in brambles
      case 'thicket':
        return this.cluster(u, V('range'), 1.5, 3, (o) => active(o) && !o.d.air && o.moving && !this.thornSlow(o));
      // Sporenwolk: on a group that is not sleepwalking (or stunned) yet
      case 'sleepwalk':
        return this.cluster(u, V('range'), A.radius, 2, (o) => active(o) && !o.d.untargetable && !(o.walkImm > this.time) && !(o.stun > 0.5));
      // Stormloop: on the biggest group close by; further away only into the thick of a fight where its own soldiers
      // already are (not deep behind the enemy's lines), and only with half its health or more
      case 'rush': {
        const R = A.impact || 2.5, far = u.hp >= u.maxHp * 0.5;
        this.queryUnits(u.x, u.z, V('range'), (o) => {
          if (!active(o) || o.d.air || o.stun > 0.5 || !this.spellTarget(u, A, o.id)) return;
          const n = foes(o.x, o.z, R), d = hypot(o.x - u.x, o.z - u.z);
          if (n < 2 || (d > 3 && !far)) return;
          // (further away: only where its own soldiers already fight)
          let mine = 0;
          if (d > 3) this.queryUnits(o.x, o.z, 5, (f) => { if (f.owner === me && f !== u && !f.dead && !f.d.worker) mine++; });
          if ((d > 3 && mine < 2) || !this.rushFree(u, o)) return;
          const v = n * 100 + value(o) * 0.05;
          if (v > bs) { bs = v; best = o; }
        });
        break;
      }
      case 'herd': return this.cluster(u, 10, 2, 5, (o) => active(o) && !o.d.air);
      case 'swarm': return this.cluster(u, V('range'), A.radius, 3, active);
      case 'growth': {
        let hurt = 0;
        this.queryUnits(u.x, u.z, A.radius, (o) => { if (o.owner === me && !o.dead && !o.illusion) hurt += o.maxHp - o.hp; });
        return self(hurt >= 300 && foes(u.x, u.z, 9) >= 2);
      }
      case 'awaken': {
        let trees = 0;
        for (const t of this.trees) if (t.wood > 0 && hypot(t.x - u.x, t.z - u.z) <= A.radius && ++trees >= 3) break;
        return self(trees >= 3 && foes(u.x, u.z, 9) >= 5);
      }
      // Vangnet: the most valuable enemy within reach, a flier counting double
      case 'net':
        this.queryUnits(u.x, u.z, V('range'), (o) => {
          if (!active(o) || o.stun > 0.5 || !this.spellTarget(u, A, o.id) || (o.d.hero && o.walkImm > this.time)) return;
          const v = value(o) * (o.d.air ? 2 : 1);
          if (v > bs) { bs = v; best = o; }
        });
        break;
      case 'hunt': return self(foes(u.x, u.z, 9) >= 4);
      case 'meteor': case 'rain': case 'sleepNova':
        if (A.target !== 'point') return self(foes(u.x, u.z, A.radius) >= (A.ult ? 6 : 3));
        return this.cluster(u, V('range'), A.radius, A.ult ? 5 : 3, active);
      case 'sky': {
        if (this.sky) return null;
        const f = foes(u.x, u.z, 10);
        const enemyNight = this.players.some((P, i) => isPlayer(i) && this.isEnemy(me, i) && FACTIONS[P.faction] && FACTIONS[P.faction].nightPower);
        return self(A.sky === 'day' ? this.night > 0.5 && enemyNight && f >= 3 : this.night < 0.3 && f >= 4);
      }
      // the veil helps a hero get away: only while the player pulls it back
      case 'veil': return self(u.hp < u.maxHp * 0.45 && u.order.type === 'move' && foes(u.x, u.z, 6) >= 1);
      case 'recall': {
        if (u.hp > u.maxHp * 0.3 || foes(u.x, u.z, 6) < 2) return null;
        let bd = 1e9;
        for (const b of this.list) {
          if (b.kind !== 'building' || b.owner !== me || b.removed || b.progress < 1 || !b.d.dropoff) continue;
          const d = hypot(b.x - u.x, b.z - u.z);
          if (d < 25) return null; // close to home: walking back is enough
          if (d < bd && foes(b.x, b.z, 12) === 0) { bd = d; best = b; }
        }
        break;
      }
      case 'tame': {
        this.queryUnits(u.x, u.z, A.range, (o) => { if (!best && this.spellTarget(u, A, o.id)) best = o; });
        if (!best) return null;
        const P = this.players[me];
        if (P.food + (best.d.food || 0) > P.foodCap) return null;
        if (this.list.filter((e) => e.tamed && e.owner === me && !e.dead && !e.removed).length >= A.max) return null;
        break;
      }
    }
    return best ? { target: best.id } : null;
  }
  // the spot within reach where an area spell hits the most enemies (null if fewer than `min`; heroes count double)
  cluster(u, range, radius, min, active) {
    const foes = [];
    this.queryUnits(u.x, u.z, range + radius, (o) => { if (active(o)) foes.push(o); });
    let best = null, bn = min - 1;
    for (const c of foes) {
      if (hypot(c.x - u.x, c.z - u.z) > range) continue;
      let n = 0;
      for (const o of foes) if (hypot(o.x - c.x, o.z - c.z) <= radius) n += o.d.hero ? 2 : 1;
      if (n > bn) { bn = n; best = c; }
    }
    return best ? { x: best.x, z: best.z } : null;
  }
  // walk into range of a single-target spell, then cast it
  doCast(u, o, dt) {
    const A = ABILITIES[o.key], t = this.spellTarget(u, A, o.target) || (A.buildings ? this.repairTarget(u, o.target) : null);
    if (!t) { this.done(u); return; }
    const bld = t.kind === 'building';
    if ((bld ? rectDist(u.x, u.z, t.fp) : hypot(t.x - u.x, t.z - u.z) - t.r) <= A.range && !(u.wet === 2 && !u.d.seaFighter)) { // (swimming: first out of the deep)
      this.resetNav(u);
      u.anim = 'idle';
      if (u.abil[o.key] > 0) return; // still cooling down: wait in range
      if (A.mana && u.mana < A.mana) { this.msg(u.owner, 'Niet genoeg mana.'); this.done(u); return; }
      this.castAbility(u, o.key, { target: t.id });
      if (u.order === o) this.done(u); // (unless the spell gave it an order of its own: Stormloop attacks its target)
      return;
    }
    if (bld) { if (this.navigate(u, t.x, t.z, t.fp, dt) === -1) this.done(u); } else this.chase(u, t, dt);
  }
  // Oplappen (#58): an own, finished building that is damaged
  repairTarget(u, id) {
    const b = id ? this.entities.get(id) : null;
    return b && b.kind === 'building' && !b.removed && b.owner === u.owner && b.progress >= 1 && b.hp < b.maxHp ? b : null;
  }

  // ---------- commands ----------
  issue(pid, c) {
    if (!c || typeof c !== 'object') return;
    if (this.rec) c = this.rec(pid, c); // recording the match (replay.js): every command, carried out or not, as it was written down
    if (this.winner >= 0) return;
    const P = this.players[pid];
    if (!P || P.neutral) return;
    const us = Array.isArray(c.ids) ? this.myUnits(pid, c.ids) : [];
    if (c.q && QUEUEABLE.has(c.c) && us.some((u) => !OPEN_ENDED.has(u.order.type) || u.queued.length)) { this.issueQueued(pid, c, us); return; }
    const before = us.map((u) => u.order);
    this.run(pid, c, P);
    // a new direct order replaces whatever was queued
    us.forEach((u, i) => { if (u.order !== before[i]) u.queued.length = 0; });
  }
  // a gathering bonus (the hardest computer opponent's): from outside the sim like a command, so it is recorded too
  setBonus(pid, mul) {
    if (this.rec) this.rec(pid, { c: '$bonus', v: mul || 0 });
    const P = this.players[pid];
    if (P && !P.neutral) P.gatherMul = mul || undefined;
  }
  // Shift-orders: run the command as usual, then move the new order of every busy unit
  // to the end of its queue and give it back the order it was working on.
  issueQueued(pid, c, us) {
    const keys = ['order', 'path', 'pi', 'navKey', 'carry', 'carryAmt', 'lastGather', 'wind', 'stuck', 'chkT', 'chkX', 'chkZ'];
    const saved = us.map((u) => Object.fromEntries(keys.map((k) => [k, u[k]])));
    this.run(pid, { ...c, q: false }, this.players[pid]);
    us.forEach((u, i) => {
      const s = saved[i], nw = u.order;
      if (nw === s.order) return;
      // idle units start right away, and so do units on an endless order (gathering, holding)
      if (OPEN_ENDED.has(s.order.type) && !u.queued.length) return;
      for (const k of keys) u[k] = s[k];
      if (nw.type === 'patrol') {
        const last = this.waypoints(u).filter((w) => w.k !== 3).pop();
        if (last) { nw.ax = last.x; nw.az = last.z; }
      }
      if (u.queued.length < 12) u.queued.push(nw);
    });
  }
  // Points a unit will visit (current order first), for drawing waypoints.
  // k: 0 move, 1 attack, 2 work (build/gather), 3 patrol
  waypoints(u) {
    const out = [];
    const add = (o) => {
      if (!o) return;
      switch (o.type) {
        case 'move': out.push({ x: o.x, z: o.z, k: 0 }); break;
        case 'amove': out.push({ x: o.x, z: o.z, k: 1 }); break;
        case 'attack': { const t = this.entities.get(o.target); if (t && !o.auto) out.push({ x: t.x, z: t.z, k: 1 }); add(o.then); break; }
        case 'build': out.push({ x: o.x, z: o.z, k: 2 }); break;
        case 'construct': { const b = this.entities.get(o.target); if (b) out.push({ x: b.x, z: b.z, k: 2 }); break; }
        case 'gather': {
          const t = o.res === 'gold' ? this.entities.get(o.target) : this.trees[o.target];
          if (t) out.push({ x: t.x, z: t.z, k: 2 });
          break;
        }
        case 'patrol':
          out.push({ x: o.leg ? o.bx : o.ax, z: o.leg ? o.bz : o.az, k: 3 }, { x: o.leg ? o.ax : o.bx, z: o.leg ? o.az : o.bz, k: 3 });
          break;
      }
    };
    add(u.order);
    for (const q of u.queued) add(q);
    return out;
  }
  // the units that may take a new order: not one that was just told to cast a spell on someone, in this same moment
  // (the computer gives its spells first and its army's orders after; the spell would never go off)
  free(us) { return us.filter((u) => !(u.castTick === this.tickN && u.order.type === 'cast')); }
  run(pid, c, P) {
    switch (c.c) {
      case 'smart': this.cmdSmart(pid, c); break;
      case 'move': case 'amove':
        this.groupMove(this.free(this.myUnits(pid, c.ids)), c.x, c.z, c.c === 'amove');
        break;
      case 'attack': {
        const t = this.entities.get(c.target);
        if (!t || t.kind === 'mine' || t.dead) return;
        for (const u of this.free(this.myUnits(pid, c.ids))) this.orderAttack(u, t);
        break;
      }
      case 'stop':
        for (const u of this.free(this.myUnits(pid, c.ids))) { this.setIdle(u); u.wind = 0; u.queued.length = 0; }
        break;
      case 'patrol': {
        const us = this.free(this.myUnits(pid, c.ids));
        this.groupMove(us, c.x, c.z, true);
        for (const u of us) {
          const o = u.order;
          u.order = { type: 'patrol', ax: u.x, az: u.z, bx: o.x, bz: o.z, leg: 1 };
        }
        break;
      }
      case 'hold':
        for (const u of this.free(this.myUnits(pid, c.ids))) { u.order = { type: 'hold' }; this.resetNav(u); }
        break;
      case 'gather': {
        const t = c.target ? this.entities.get(c.target) : null;
        for (const u of this.myUnits(pid, c.ids)) {
          if (!u.d.worker) continue;
          if (t && t.kind === 'mine') this.orderGather(u, 'gold', t.id);
          else if (c.tree != null && this.trees[c.tree] && this.trees[c.tree].wood > 0) this.orderGather(u, 'wood', c.tree);
        }
        break;
      }
      case 'return':
        for (const u of this.myUnits(pid, c.ids)) if (u.d.worker) this.orderReturn(u);
        break;
      case 'build': this.cmdBuild(pid, c); break;
      case 'train': this.cmdTrain(pid, c); break;
      case 'revive': this.cmdRevive(pid, c); break;
      case 'learn': this.cmdLearn(pid, c); break;
      case 'useItem': this.cmdUseItem(pid, c); break;
      case 'dropItem': this.cmdDropItem(pid, c); break;
      case 'buy': this.cmdBuy(pid, c); break;
      case 'research': this.cmdResearch(pid, c); break;
      case 'morph': this.cmdMorph(pid, c); break;
      case 'cancel': {
        const b = this.entities.get(c.id);
        if (!b || b.owner !== pid || b.kind !== 'building') return;
        const q = b.queue[c.index | 0];
        if (!q) return;
        b.queue.splice(c.index | 0, 1);
        const back = q.cost || UNITS[q.type].cost;
        P.gold += back.gold; P.lumber += back.lumber; P.stardust += back.stardust || 0;
        this.updFood();
        break;
      }
      case 'cancelBuild': {
        const b = this.entities.get(c.id);
        if (!b || b.owner !== pid || b.kind !== 'building' || b.progress >= 1) return;
        P.gold += Math.floor(b.d.cost.gold * 0.75); P.lumber += Math.floor(b.d.cost.lumber * 0.75); P.stardust += Math.floor((b.d.cost.stardust || 0) * 0.75);
        this.grid.setRect(b.fp.ox, b.fp.oz, b.fp.w, b.fp.h, 0);
        this.emit({ type: 'destroyed', x: b.x, z: b.z, size: b.d.size, owner: b.owner, cancel: true });
        if (b.d.wonder) this.emit({ type: 'wonder', phase: 'lost', who: b.owner, btype: b.type, id: b.id, x: b.x, z: b.z, by: pid, cancel: true });
        this.remove(b);
        this.updFood();
        break;
      }
      case 'rally': {
        const b = this.entities.get(c.id);
        if (!b || b.owner !== pid || b.kind !== 'building') return;
        const t = c.target ? this.entities.get(c.target) : null;
        b.rally = { x: c.x, z: c.z };
        if (t && t.kind === 'mine') b.rally.mine = t.id;
        if (c.tree != null) b.rally.tree = c.tree;
        break;
      }
      case 'ability': {
        const u = this.entities.get(c.id);
        if (!u || u.owner !== pid || !u.abil || !(c.key in u.abil)) return;
        const A = ABILITIES[c.key];
        if (A.target === 'unit') {
          const t = this.spellTarget(u, A, c.target) || (A.buildings ? this.repairTarget(u, c.target) : null);
          if (!t) return this.msg(pid, A.targets === 'tame' ? 'Kies een wolf, reuzenkikker of everzwijn met minder dan 30% levenspunten.' : A.buildings ? 'Kies een eigen eenheid of een beschadigd eigen gebouw.' : A.targets === 'ally' ? 'Kies een eigen eenheid.' : 'Kies een vijandelijke eenheid.');
          if (A.mana && u.mana < A.mana) return this.msg(pid, 'Niet genoeg mana.');
          u.order = { type: 'cast', key: c.key, target: t.id };
          u.castTick = this.tickN; // (an order for the same unit in the same moment does not undo it: see free())
          this.resetNav(u);
          break;
        }
        this.castAbility(u, c.key, c);
        break;
      }
      case 'autocast': // units and buildings (the bell tower)
        for (const id of c.ids || []) {
          const e = this.entities.get(id);
          if (e && e.owner === pid && e.auto && c.key in e.auto) e.auto[c.key] = !!c.on;
        }
        break;
      case 'toll': P.toll = c.pay ? 'pay' : 'fight'; break;
      case 'wish': this.cmdWish(pid, c); break;
      case 'autoSpells': {
        // all spells beyond healing and slowing on or off at once, also for units still to come (the computer uses this)
        P.autoSpells = !!c.on;
        const set = (auto) => { for (const k in auto) auto[k] = this.autoOn(pid, k); };
        for (const u of this.list) if (u.owner === pid && u.auto) set(u.auto);
        for (const t in P.heroes) if (P.heroes[t].auto) set(P.heroes[t].auto);
        break;
      }
      case 'moonpath': this.cmdMoonPath(pid, c); break;
      case 'tunnel': this.cmdTunnel(pid, c); break;
      case 'surrender':
        P.alive = false;
        this.checkWin();
        break;
    }
  }
  cmdSmart(pid, c) {
    const us = this.myUnits(pid, c.ids);
    if (!us.length) return;
    const t = c.target ? this.entities.get(c.target) : null;
    const movers = [];
    for (const u of us) {
      if (t && !t.removed) {
        if (t.kind === 'mine') {
          if (u.d.worker) { this.orderGather(u, 'gold', t.id); continue; }
        } else if (t.owner === pid && t.kind === 'building') {
          if (u.d.worker && t.progress < 1 && !t.planted) { u.order = { type: 'construct', target: t.id }; this.resetNav(u); continue; }
          if (u.d.worker && t.d.dropoff && u.carryAmt > 0) { this.orderReturn(u); continue; }
          if (t.d.tunnel && this.tunnelFaster(u, t)) { u.order = { type: 'tunnel', to: t.id, from: 0, phase: 'go' }; this.resetNav(u); continue; } // (#58)
        } else if (this.isEnemy(pid, t.owner) && !t.dead) { this.orderAttack(u, t); continue; }
      } else if (c.tree != null) {
        const tr = this.trees[c.tree];
        if (tr && tr.wood > 0 && u.d.worker) { this.orderGather(u, 'wood', c.tree); continue; }
      }
      movers.push(u);
    }
    if (movers.length) this.groupMove(movers, c.x, c.z, false);
  }
  orderAttack(u, t) {
    if (!this.canHit(u, t)) { u.order = { type: 'move', x: t.x, z: t.z }; this.resetNav(u); return; }
    if (u.order.type === 'attack' && u.order.target === t.id && !u.order.auto) return;
    u.order = { type: 'attack', target: t.id };
    this.resetNav(u);
  }
  groupMove(us, x, z, attack) {
    if (!us.length) return;
    x = clamp(x, 0.5, this.N - 0.5); z = clamp(z, 0.5, this.N - 0.5);
    // (a group that all swims, de Getijdenkust, may stand in the water too: otherwise it would be sent to the shore, #61)
    const slots = this.formation(x, z, us.length, us.every((u) => u.d.amph));
    let cx = 0, cz = 0;
    for (const u of us) { cx += u.x; cz += u.z; }
    cx /= us.length; cz /= us.length;
    const used = new Uint8Array(slots.length);
    // assign farthest units first so the formation stays coherent
    const order = us.slice().sort((a, b) => hypot(b.x - x, b.z - z) - hypot(a.x - x, a.z - z));
    for (const u of order) {
      const wx = x + (u.x - cx) * 0.35, wz = z + (u.z - cz) * 0.35;
      let bi = -1, bd = 1e9;
      for (let i = 0; i < slots.length; i++) {
        if (used[i]) continue;
        const d = (slots[i].x - wx) ** 2 + (slots[i].z - wz) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      const s = bi >= 0 ? slots[bi] : { x, z };
      if (bi >= 0) used[bi] = 1;
      u.order = { type: attack ? 'amove' : 'move', x: s.x, z: s.z };
      u.wind = 0;
      this.resetNav(u);
    }
  }
  formation(x, z, n, amph = false) {
    if (n === 1) return [{ x, z }];
    const sp = 1.15, slots = [];
    const want = Math.ceil(n * 1.4) + 2;
    for (let r = 0; r < 12 && slots.length < want; r++) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const sx = x + i * sp, sz = z + j * sp;
        if (!this.grid.blockedAt(sx, sz, amph)) slots.push({ x: sx, z: sz });
      }
    }
    slots.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z));
    return slots.length ? slots : [{ x, z }];
  }
  // Maanpad: units next to one of their rings step to another ring after a short channel
  cmdMoonPath(pid, c) {
    const F = factionOf(this.players[pid].faction), MP = F.moonPath;
    const to = this.entities.get(c.target);
    if (!MP || !to || to.owner !== pid || to.removed || to.progress < 1 || !MP.anchors.includes(to.type)) return;
    let any = false;
    for (const u of this.myUnits(pid, c.ids)) {
      let from = null, bd = MP.range;
      for (const e of this.list) {
        if (e === to || e.owner !== pid || e.removed || e.progress < 1 || !MP.anchors.includes(e.type)) continue;
        const d = rectDist(u.x, u.z, e.fp);
        if (d <= bd) { bd = d; from = e; }
      }
      if (!from || (from.mpReady || 0) > this.time) continue;
      u.order = { type: 'channel', t: MP.channel, to: to.id, from: from.id };
      this.resetNav(u);
      any = true;
    }
    if (!any) this.msg(pid, 'Ga eerst bij een eigen ring staan (of de ring laadt nog op).');
  }
  doChannel(u, o, dt) {
    u.anim = 'idle';
    o.t -= dt;
    if (o.t > 0) return;
    const to = this.entities.get(o.to), from = this.entities.get(o.from);
    if (!to || to.removed) { this.done(u); return; }
    const MP = factionOf(this.players[u.owner].faction).moonPath;
    if (from && !from.removed) from.mpReady = this.time + MP.cooldown;
    this.emit({ type: 'teleport', x: u.x, z: u.z });
    const p = u.d.air ? { x: to.x + (this.rng.next() - 0.5) * 3, z: to.z + to.fp.h / 2 + 1 } : this.exitPoint(to, to.x + (this.rng.next() - 0.5) * 3, to.z + to.fp.h);
    u.x = u.px = p.x; u.z = u.pz = p.z;
    this.emit({ type: 'teleport', x: u.x, z: u.z });
    this.done(u);
  }
  // ---------- Tunnels (Het Smidsvolk, #58) ----------
  // The units walk to the nearest own entrance, go down and come up at the entrance they were sent to (c.target).
  cmdTunnel(pid, c) {
    const T = factionOf(this.players[pid].faction).tunnels, to = this.entities.get(c.target);
    if (!T || !this.isEntrance(to, pid)) return;
    for (const u of this.free(this.myUnits(pid, c.ids))) {
      if (u.d.air || u.d.rooted) continue;
      u.order = { type: 'tunnel', to: to.id, from: 0, phase: 'go' }; u.queued.length = 0;
      this.resetNav(u);
    }
  }
  // a right click on a far own entrance goes through the tunnels when that is clearly quicker than walking
  tunnelFaster(u, to) {
    const T = factionOf(this.players[u.owner].faction).tunnels;
    if (!T || u.d.air || u.d.rooted || !this.isEntrance(to, u.owner)) return false;
    const from = this.nearestEntrance(u.owner, u.x, u.z);
    if (!from || from === to) return false;
    const walk = hypot(to.x - u.x, to.z - u.z) / u.d.speed, via = hypot(from.x - u.x, from.z - u.z) / u.d.speed + T.base + (T.per10 * hypot(to.x - from.x, to.z - from.z)) / 10;
    return via + 3 < walk;
  }
  isEntrance(b, pid) { return !!(b && b.kind === 'building' && !b.removed && b.owner === pid && b.progress >= 1 && b.d.tunnel); }
  nearestEntrance(pid, x, z, not = null) {
    let best = null, bd = 1e9;
    for (const e of this.list) {
      if (e === not || !this.isEntrance(e, pid)) continue;
      const d = hypot(e.x - x, e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // how much room a unit takes in the tunnel (heroes eat nothing, but they do take room)
  tunnelFood(u) { return u.d.food || (u.d.hero ? 5 : 1); }
  doTunnel(u, o, dt) {
    const T = factionOf(this.players[u.owner].faction).tunnels;
    if (o.phase === 'in') {
      u.anim = 'inside';
      if (this.time < o.at) return;
      // up again where it was sent; if that entrance is gone, where it went down; if that is gone too, at the nearest one left
      let b = this.entities.get(o.to);
      if (!this.isEntrance(b, u.owner)) b = this.entities.get(o.from);
      if (!this.isEntrance(b, u.owner)) b = this.nearestEntrance(u.owner, u.x, u.z);
      u.inside = false; u.anim = 'idle';
      const p = b ? this.exitPoint(b, b.x + (this.rng.next() - 0.5) * 2, b.z + b.fp.h) : this.freeSpot(u.x, u.z);
      u.x = u.px = p.x; u.z = u.pz = p.z;
      if (b) u.rot = u.prot = atan2(u.x - b.x, u.z - b.z);
      this.emit({ type: 'tunnelOut', x: u.x, z: u.z, id: u.id });
      this.done(u);
      return;
    }
    const to = this.entities.get(o.to);
    if (!T || !this.isEntrance(to, u.owner)) { this.done(u); return; }
    let from = this.entities.get(o.from);
    if (!this.isEntrance(from, u.owner)) { from = this.nearestEntrance(u.owner, u.x, u.z); o.from = from ? from.id : 0; }
    if (!from) { this.done(u); return; }
    const ed = rectDist(u.x, u.z, from.fp) - u.r;
    if (ed > 0.8) {
      const r = this.navigate(u, from.x, from.z, from.fp, dt);
      if (r === -1 || (r === 1 && ed > 1.6)) this.done(u);
      return;
    }
    this.resetNav(u);
    if (from === to) { this.done(u); return; } // (the entrance it was sent to was the nearest: it is there)
    u.anim = 'idle';
    this.faceTo(u, from.x - u.x, from.z - u.z, 0.5);
    // not to get away: whoever was hit in the last few seconds cannot go down (it waits at the shaft)
    if (this.time - (u.hitT ?? -1e9) < T.hurt) {
      if (!o.warned) { o.warned = true; this.msg(u.owner, `Wie de laatste ${T.hurt} s geraakt is, kan de schacht niet in.`); }
      return;
    }
    // at most so much food on its way up to one entrance at a time: the rest waits in line
    let food = 0;
    for (const e of this.list) if (e.kind === 'unit' && e.inside && !e.removed && e.order.type === 'tunnel' && e.order.to === to.id) food += this.tunnelFood(e);
    if (food > 0 && food + this.tunnelFood(u) > T.food) return;
    u.inside = true; u.anim = 'inside'; u.moving = false; u.wind = 0;
    o.phase = 'in'; o.from = from.id;
    o.at = this.time + T.base + (T.per10 * hypot(to.x - from.x, to.z - from.z)) / 10;
    this.emit({ type: 'tunnelIn', x: u.x, z: u.z, bx: from.x, bz: from.z, id: u.id });
  }
  cmdBuild(pid, c) {
    const def = BUILDINGS[c.type];
    if (!def || !factionOf(this.players[pid].faction).buildMenu.includes(c.type)) return;
    const P = this.players[pid];
    const workers = this.myUnits(pid, c.ids).filter((u) => u.d.worker);
    if (!workers.length) return;
    const s = snapBuilding(c.type, c.x, c.z, this.map);
    if (def.requires && !hasBuilding(this.list, pid, def.requires)) return this.msg(pid, `Vereist een ${BUILDINGS[def.requires].name}.`);
    if (def.wonder) { const why = wonderBlock(this, pid); if (why) return this.msg(pid, why); }
    if (P.gold < def.cost.gold) return this.msg(pid, 'Niet genoeg goud.');
    if (P.lumber < def.cost.lumber) return this.msg(pid, 'Niet genoeg hout.');
    if ((def.cost.stardust || 0) > P.stardust) return this.msg(pid, `Niet genoeg sterrenstof (${def.cost.stardust} nodig): bouw een leytoren op een knooppunt.`);
    // ring factions need the entity list here; others keep the plain check (units are checked on arrival)
    const pc = ringRule(c.type) || tunnelRule(c.type) ? placementCheck(this.grid, c.type, s.x, s.z, this.list, pid, this.map, (o) => this.isEnemy(pid, o)) : placementCheck(this.grid, c.type, s.x, s.z, null, -1, this.map);
    if (!pc.ok) return this.msg(pid, pc.reason === 'ley' ? 'Een leytoren kan alleen op een knooppunt van een leylijn staan.' : placeMsg(c.type, pc.reason));
    // queued builds stay with the worker that is already building
    const busy = (w) => (c.q && (w.order.type === 'build' || w.order.type === 'construct' || w.queued.some((o) => o.type === 'build')) ? 0 : 1000);
    workers.sort((a, b) => busy(a) + hypot(a.x - s.x, a.z - s.z) - busy(b) - hypot(b.x - s.x, b.z - s.z));
    const u = workers[0];
    const prev = u.order.type === 'gather' ? { type: 'gather', res: u.order.res, target: u.order.target, phase: 'go' } : null;
    u.order = { type: 'build', btype: c.type, x: s.x, z: s.z, prev };
    this.resetNav(u);
  }
  cmdTrain(pid, c) {
    const P = this.players[pid];
    const b = this.entities.get(c.id);
    if (!b || b.owner !== pid || b.kind !== 'building' || b.progress < 1) return;
    if (!b.d.trains || !b.d.trains.includes(c.type)) return;
    if (b.queue.length >= 5) return this.msg(pid, 'De wachtrij is vol.');
    const ud = UNITS[c.type];
    if (ud.requires && !hasBuilding(this.list, pid, ud.requires)) return this.msg(pid, `Vereist een ${BUILDINGS[ud.requires].name}.`);
    const capped = capBlock(this, pid, c.type); // de Kraken: at most one at a time
    if (capped) return this.msg(pid, capped);
    if (ud.hero) {
      const why = heroBlock(this, pid, c.type);
      if (why) return this.msg(pid, why);
      const cost = heroCost(this, pid);
      P.gold -= cost.gold; P.lumber -= cost.lumber || 0;
      b.queue.push({ type: c.type, t: 0, total: ud.time, cost: { gold: cost.gold, lumber: cost.lumber || 0 } });
      return;
    }
    if (P.gold < ud.cost.gold) return this.msg(pid, 'Niet genoeg goud.');
    if (P.lumber < ud.cost.lumber) return this.msg(pid, 'Niet genoeg hout.');
    if ((ud.cost.stardust || 0) > P.stardust) return this.msg(pid, `Niet genoeg sterrenstof (${ud.cost.stardust} nodig): bouw een leytoren op een knooppunt.`);
    if (P.food + ud.food > P.foodCap) {
      return this.msg(pid, P.foodCap >= MAX_FOOD ? 'Maximale voedsellimiet bereikt.' : 'Niet genoeg voedsel — bouw boerderijen.');
    }
    P.gold -= ud.cost.gold; P.lumber -= ud.cost.lumber; P.stardust -= ud.cost.stardust || 0;
    b.queue.push({ type: c.type, t: 0, total: ud.time });
    this.updFood();
  }
  cmdResearch(pid, c) {
    const P = this.players[pid], b = this.entities.get(c.id);
    if (!b || b.owner !== pid || b.kind !== 'building' || b.progress < 1) return;
    const why = researchBlock(this, pid, b, c.key);
    if (why) return this.msg(pid, why);
    if (b.queue.length >= 5) return this.msg(pid, 'De wachtrij is vol.');
    const L = UPGRADES[c.key].levels[P.up[c.key] || 0];
    P.gold -= L.cost.gold; P.lumber -= L.cost.lumber;
    b.queue.push({ type: 'research', key: c.key, t: 0, total: L.time, cost: L.cost });
  }
  cmdMorph(pid, c) {
    const P = this.players[pid], b = this.entities.get(c.id);
    if (!b || b.owner !== pid || b.kind !== 'building' || b.progress < 1) return;
    const why = morphBlock(this, pid, b);
    if (why) return this.msg(pid, why);
    if (b.queue.length >= 5) return this.msg(pid, 'De wachtrij is vol.');
    const d = BUILDINGS[b.d.upgradeTo];
    P.gold -= d.cost.gold; P.lumber -= d.cost.lumber;
    b.queue.push({ type: 'morph', to: b.d.upgradeTo, t: 0, total: d.time, cost: d.cost });
  }
  // revive a fallen hero at the main building or an altar
  cmdRevive(pid, c) {
    const P = this.players[pid];
    const b = this.entities.get(c.id);
    if (!b || b.owner !== pid || b.kind !== 'building' || b.progress < 1 || !(b.d.dropoff || b.d.altar)) return;
    const type = c.hero || Object.keys(P.heroes).find((t) => P.heroes[t].dead);
    const h = type && P.heroes[type];
    if (!h || !h.dead) return;
    for (const e of this.list) if (e.kind === 'building' && e.owner === pid && e.queue.some((q) => q.type === 'revive' && q.hero === type)) return;
    const cost = REVIVE.gold(h.level);
    if (P.gold < cost) return this.msg(pid, 'Niet genoeg goud.');
    if (b.queue.length >= 5) return this.msg(pid, 'De wachtrij is vol.');
    P.gold -= cost;
    b.queue.push({ type: 'revive', hero: type, t: 0, total: REVIVE.time, cost: { gold: cost, lumber: 0 } });
  }
  // ---------- items ----------
  dropItem(type, x, z, noPick = 0) {
    const p = this.freeSpot(x, z);
    const it = { id: this.nextItem++, type, x: p.x, z: p.z, noPick, noPickT: this.time + 4 };
    this.items.push(it);
    this.emit({ type: 'itemDrop', item: type, x: it.x, z: it.z });
    return it;
  }
  freeSlot(u) { return u.inv ? u.inv.indexOf(null) : -1; }
  giveItem(u, item) {
    const s = this.freeSlot(u);
    if (s < 0) return false;
    u.inv[s] = { type: item };
    this.refreshHero(u);
    return true;
  }
  // heroes pick up items they walk over (if they have room)
  pickUp(u) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (hypot(it.x - u.x, it.z - u.z) > 1.3) continue;
      if (it.noPick === u.id && this.time < it.noPickT) continue;
      if (ITEMS[it.type].gold) {
        // a chest of gold: straight into the treasury
        const P = this.players[u.owner];
        P.gold += it.gold || 0; P.stats.gold = (P.stats.gold || 0) + (it.gold || 0);
        this.items.splice(i, 1);
        this.emit({ type: 'bounty', p: u.owner, amt: it.gold || 0, x: it.x, z: it.z });
        this.emit({ type: 'itemPick', p: u.owner, item: it.type, x: it.x, z: it.z, unit: u.type, gold: it.gold || 0 });
        continue;
      }
      if (!this.giveItem(u, it.type)) { if (!u.fullMsg || this.time > u.fullMsg) { u.fullMsg = this.time + 8; this.msg(u.owner, 'De rugzak van je held is vol.'); } return; }
      this.items.splice(i, 1);
      this.emit({ type: 'itemPick', p: u.owner, item: it.type, x: it.x, z: it.z, unit: u.type });
    }
  }
  myHero(pid, id) {
    const u = this.entities.get(id);
    return u && u.owner === pid && u.d.hero && !u.dead && !u.removed && !u.illusion && u.inv ? u : null;
  }
  cmdUseItem(pid, c) {
    const u = this.myHero(pid, c.id), it = u && u.inv[c.slot | 0];
    if (!it || u.stun > 0) return;
    const I = ITEMS[it.type], U = I.use;
    if (!U) return this.msg(pid, `${I.name} werkt vanzelf.`);
    if (U.heal) {
      if (u.hp >= u.maxHp) return this.msg(pid, 'Je held is niet gewond.');
      u.hp = Math.min(u.maxHp, u.hp + U.heal);
      this.emit({ type: 'potion', x: u.x, z: u.z, r: 1, ids: [u.id] });
    } else if (U.healNova) {
      const ids = [];
      this.queryUnits(u.x, u.z, U.radius, (o) => { if (o.owner === pid) { o.hp = Math.min(o.maxHp, o.hp + U.healNova); ids.push(o.id); } });
      this.emit({ type: 'bless', x: u.x, z: u.z, r: U.radius, ids });
    } else if (U.recall) {
      const hall = this.list.find((e) => e.kind === 'building' && e.owner === pid && !e.removed && e.progress >= 1 && e.d.dropoff);
      if (!hall) return this.msg(pid, 'Je hebt geen hoofdgebouw om naar terug te keren.');
      const group = new Set([u]);
      this.queryUnits(u.x, u.z, U.recall, (o) => { if (o.owner === pid && !o.dead && !o.inside) group.add(o); });
      this.emit({ type: 'teleport', x: u.x, z: u.z });
      const ox = u.x, oz = u.z, dx = hall.x, dz = hall.z + hall.fp.h / 2 + 2;
      for (const o of group) {
        const dest = o.d.air ? { x: dx + (o.x - ox), z: dz + (o.z - oz) } : this.freeSpot(dx + (o.x - ox), dz + (o.z - oz));
        o.x = o.px = clamp(dest.x, 0.5, this.N - 0.5); o.z = o.pz = clamp(dest.z, 0.5, this.N - 0.5);
        this.setIdle(o); o.queued.length = 0;
      }
      this.emit({ type: 'teleport', x: dx, z: dz });
    }
    u.inv[c.slot | 0] = null; // used up
    this.refreshHero(u);
    this.emit({ type: 'itemUse', p: pid, item: it.type, x: u.x, z: u.z });
  }
  // hand an item to another own hero close by, or put it on the ground
  cmdDropItem(pid, c) {
    const u = this.myHero(pid, c.id), it = u && u.inv[c.slot | 0];
    if (!it) return;
    let to = null, bd = 6;
    for (const o of this.list) {
      if (o === u || o.kind !== 'unit' || o.owner !== pid || !o.d.hero || o.dead || o.illusion || !o.inv || this.freeSlot(o) < 0) continue;
      const d = hypot(o.x - u.x, o.z - u.z);
      if (d < bd) { bd = d; to = o; }
    }
    u.inv[c.slot | 0] = null;
    this.refreshHero(u);
    if (to) {
      this.giveItem(to, it.type);
      this.emit({ type: 'itemGive', p: pid, item: it.type, x: to.x, z: to.z, from: u.type, unit: to.type });
    } else this.dropItem(it.type, u.x + sin(u.rot) * 0.9, u.z + cos(u.rot) * 0.9, u.id);
  }
  // buy at the merchant: the nearest own hero with room gets the item
  cmdBuy(pid, c) {
    const b = this.entities.get(c.id), I = ITEMS[c.item], P = this.players[pid];
    if (!b || !b.stock || !I || !(c.item in b.stock)) return;
    if (b.stock[c.item] <= 0) return this.msg(pid, 'Uitverkocht: de voorraad vult zich langzaam aan.');
    let h = null, bd = 7;
    for (const o of this.list) {
      if (o.kind !== 'unit' || o.owner !== pid || !o.d.hero || o.dead || o.illusion || !o.inv) continue;
      const d = rectDist(o.x, o.z, b.fp);
      if (d < bd && this.freeSlot(o) >= 0) { bd = d; h = o; }
    }
    if (!h) return this.msg(pid, 'Breng een held (met plek in zijn rugzak) naar de marskramer.');
    if (P.gold < I.cost) return this.msg(pid, 'Niet genoeg goud.');
    P.gold -= I.cost;
    b.stock[c.item]--;
    this.giveItem(h, c.item);
    this.emit({ type: 'itemBuy', p: pid, item: c.item, x: b.x, z: b.z, unit: h.type });
  }
  // learn (or improve) a hero spell with a skill point
  cmdLearn(pid, c) {
    const u = this.entities.get(c.id);
    if (!u || u.owner !== pid || !u.d.hero || u.dead) return;
    const why = learnBlock(this, u, c.key);
    if (why) return this.msg(pid, why);
    const R = this.players[pid].heroes[u.type];
    R.skill[c.key] = (R.skill[c.key] || 0) + 1;
    R.pts--;
    this.emit({ type: 'learned', p: pid, id: u.id, key: c.key, level: R.skill[c.key] });
  }
}
