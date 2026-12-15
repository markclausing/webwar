// Computer opponent. Uses exactly the same command interface as a human player.
import { UNITS, BUILDINGS, UPGRADES, ABILITIES, ITEMS, NEUTRAL } from './config.js';
import { footprint, placementCheck, armorReduction, rectDist, ringRule, inRing, capBlock, researchBlock, morphBlock, hasBuilding, learnBlock, heroBlock, heroCost, spellVal, isPlayer, pidSeat, wonderBlock } from './rules.js';
import { FACTIONS } from './factions/index.js';
import { distSeg } from './util.js';
import { factionOf } from './factions/index.js';

// edge: how much stronger the army must be than the enemy's before attacking (0 = attack on the wave timer)
// retreat: pull back when the local fight drops below this share of the enemy's strength (0 = never)
// group: reinforcements wait at home until this many can walk to the front together
// focus: soldiers pick the weakest enemy within reach instead of the nearest one
// bonus: gathering multiplier (hard gets 20% more; the menu says so)
// miners: workers per gold mine (a mine fits one worker at a time, so ~5 saturate it)
// smith: build a smithy and research upgrades; castle: upgrade the main building (Burcht -> Kasteel) after this many seconds
// casters: build a caster building and keep a few healers/slowers (their spells cast themselves)
// heroes: how many heroes to field (extra heroes come from the altar)
export const DIFF = {
  // easy is meant for beginners: slow economy, no creeping (its hero stays level 1), no spells,
  // and the first, small attack only after about seven minutes
  easy: { think: 2.0, miners: 3, wood: 3, wave: 6, grow: 1, towers: 0, barracks: 1, creepArmy: 99, creepEdge: 1.2, attackAt: 700, knights: 0, edge: 0, retreat: 0, group: 1, smartDefend: false, spells: false, maxArmy: 6, heroes: 1 },
  normal: { think: 0.8, miners: 5, wood: 5, wave: 9, grow: 2, towers: 1, barracks: 1, creepArmy: 6, creepEdge: 1.2, attackAt: 420, knights: 0.15, edge: 1.1, retreat: 0.6, group: 3, smartDefend: true, air: true, smith: true, castle: 480, casters: true, heroes: 2 },
  hard: { think: 0.25, miners: 5, wood: 6, wave: 9, grow: 2, towers: 1, barracks: 2, creepArmy: 6, creepEdge: 1.2, attackAt: 420, knights: 0.4, edge: 1.25, retreat: 0.9, group: 3, smartDefend: true, focus: true, air: true, bonus: 1.2, smith: true, castle: 420, casters: true, heroes: 3 },
};

// Rough fighting strength of a group (Lanchester: total health x total damage per second).
export function armyPower(units) {
  let hp = 0, dps = 0;
  for (const u of units) {
    if (u.kind === 'building') {
      const A = u.d.attack;
      if (!A || u.progress < 1) continue;
      hp += u.hp; dps += (A.dmg[0] + A.dmg[1]) / 2 / A.cooldown;
    } else {
      hp += u.hp / (1 - armorReduction(u.armor || 0));
      dps += (u.dmgMin + u.dmgMax) / 2 / u.d.cooldown;
    }
  }
  return hp * dps;
}

// whether this player's faction has a spell
const F_has = (sim, pid, key) => Object.values(factionOf(sim.players[pid].faction).units).some((d) => (d.abilities || []).includes(key));

export class AI {
  // opts (for tests and the tournament): noSpell = spells it never casts; abuse = one trick done as often as it can
  // ('kreupelhout': many druids, brambles on every enemy within reach and on the enemy's gold mine)
  constructor(sim, pid, difficulty = 'normal', opts = {}) {
    this.sim = sim;
    this.pid = pid;
    this.cfg = DIFF[difficulty] || DIFF.normal;
    this.noSpell = new Set(opts.noSpell || []);
    this.abuse = opts.abuse === 'kreupelhout' && F_has(sim, pid, 'thicket') ? 'kreupelhout'
      : opts.abuse === 'sporen' && F_has(sim, pid, 'spores') ? 'sporen' : null; // ('sporen': as many shamans as it can)
    // the faction's roles: which building is the farm, which unit is the melee soldier, ...
    const F = this.F = factionOf(sim.players[pid].faction);
    this.R = { hall: F.hall, worker: F.worker, ...F.ai };
    // 'post': towers right next to the enemy's base (for the Getijdenkust a net hut first: Hutten als post, #117);
    // 'postzonder' (the yardstick for that, #121): the same computer with its army at the same spot, but no towers
    this.post = (opts.abuse === 'post' || opts.abuse === 'postzonder') && !!this.R.tower;
    this.postTowers = opts.abuse === 'post';
    // 'tunnel': a tunnel entrance as close to the enemy as the rules allow, and every soldier through it (Het Smidsvolk, #58)
    this.tunnelAbuse = opts.abuse === 'tunnel' && !!this.R.tunnel;
    if (opts.abuse === 'voet') delete this.R.tunnel; // (the yardstick for that: the same computer without tunnels, on foot)
    // the faction's wonder (#59); 'wonder': the abuse computer that races for it from the start (tools/abusetest.mjs)
    this.R.wonder = F.buildMenu.find((t) => BUILDINGS[t] && BUILDINGS[t].wonder) || null;
    this.wonderRace = opts.abuse === 'wonder';
    this.saveStar = 0; // stardust kept back for the wonder
    this.R.altar = F.buildMenu.find((t) => BUILDINGS[t] && BUILDINGS[t].altar) || null;
    // the computer picks its own moments for hero spells, taming and mirror images (military),
    // so for its units only the healers' and slowers' spells go by themselves
    this.cmd({ c: 'autoSpells', on: false });
    this.t = 1;
    this.wave = this.cfg.wave;
    this.mode = 'grow';      // grow | creep | attack
    this.campTarget = -1;
    this.armyCap = this.cfg.maxArmy || Infinity;
    if (this.cfg.bonus) sim.setBonus(pid, this.cfg.bonus); // easy keeps its army small; it grows a little after each attack
    this.attackTarget = null;
    // a mission can steer an allied computer (#62): `guard` { x, z, r }, a spot it defends as if it were its base (the
    // dragon's nest); `target`, what it attacks when it attacks (a ley tower, a camp); `hold`, it does not attack (yet).
    // In a normal match all three stay off
    this.guard = null;
    this.target = null;
    this.hold = false;
    this.defendR = 13; // (how close to its buildings an enemy counts as an attack on its town)
    this.rallyD = 9;    // (how far from its hall, towards the middle of the map, its new soldiers gather)
    this.buildR = 16;   // (how far from its hall it builds at most)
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
        if (e.dead || e.illusion || e.d.guard || e.d.rooted) continue; // illusions, scarecrows and tentacles fight on their own
        if (e.d.worker) workers.push(e);
        else if (e.order.type === 'tunnel') continue; // on its way through the tunnels (Het Smidsvolk): leave it be
        else { army.push(e); if (e.d.hero && (!hero || e.type === this.F.hero)) hero = e; }
      } else if (e.kind === 'building') buildings.push(e);
    }
    for (const h of army) if (h.d.hero) this.learn(h);
    const halls = this.F.halls;
    const keep = buildings.find((b) => halls.includes(b.type) && b.progress >= 1) || buildings.find((b) => halls.includes(b.type));
    this.keep = keep;
    if (keep) {
      this.bases = this.findBases(buildings);
      this.economy(P, workers, keep);
      this.production(P, workers, army, buildings, keep);
    }
    this.military(P, army, hero, buildings, keep);
  }

  // completed keeps with a gold mine next to them
  findBases(buildings) {
    const S = this.sim, out = [];
    for (const k of buildings) {
      if (!this.F.halls.includes(k.type) || k.progress < 1) continue;
      const m = S.nearestMine(k.x, k.z, 12);
      if (m) out.push({ keep: k, mine: m, miners: 0 });
    }
    return out;
  }
  wantWorkers(P) {
    const cfg = this.cfg;
    const wood = P.lumber > 600 ? Math.max(2, cfg.wood - 2) : cfg.wood;
    return Math.max(1, this.bases.length) * cfg.miners + wood;
  }

  economy(P, workers, keep) {
    const S = this.sim, bases = this.bases;
    const woodies = [], idle = [];
    for (const w of workers) {
      const o = w.order;
      if (o.type === 'gather') {
        if (o.res === 'gold') { const b = bases.find((bb) => bb.mine.id === o.target); if (b) b.miners++; }
        else woodies.push(w);
      } else if (o.type === 'idle') idle.push(w);
    }
    const near = (w) => (a, b) => Math.hypot(a.keep.x - w.x, a.keep.z - w.z) - Math.hypot(b.keep.x - w.x, b.keep.z - w.z);
    for (const w of idle) {
      const open = bases.filter((b) => b.miners < this.cfg.miners).sort(near(w));
      if (open.length) { this.cmd({ c: 'gather', ids: [w.id], target: open[0].mine.id }); open[0].miners++; continue; }
      const t = S.findTreeNear(keep.x, keep.z, w.x, w.z, -1, 22);
      if (t >= 0) { this.cmd({ c: 'gather', ids: [w.id], tree: t }); woodies.push(w); }
      else if (bases.length) this.cmd({ c: 'gather', ids: [w.id], target: bases[0].mine.id });
    }
    // a new base gets a few lumberjacks moved over to its mine
    for (const b of bases) {
      if (b.miners >= 2 || woodies.length <= 2) continue;
      woodies.sort((a, c) => Math.hypot(a.x - b.keep.x, a.z - b.keep.z) - Math.hypot(c.x - b.keep.x, c.z - b.keep.z));
      const move = woodies.splice(0, Math.min(3, woodies.length - 2));
      if (move.length) this.cmd({ c: 'gather', ids: move.map((w) => w.id), target: b.mine.id });
      b.miners += move.length;
    }
  }

  production(P, workers, army, buildings, keep) {
    const S = this.sim, cfg = this.cfg;
    const count = (t) => buildings.filter((b) => b.type === t).length;
    const building = (t) => buildings.some((b) => b.type === t && b.progress < 1) ||
      workers.some((w) => w.order.type === 'build' && w.order.btype === t);
    const R = this.R, cost = (t) => (UNITS[t] || BUILDINGS[t]).cost;
    const barracks = buildings.filter((b) => b.type === R.barracks);
    const doneBarracks = barracks.filter((b) => b.progress >= 1);

    // hero revival
    for (const t in P.heroes) {
      if (!P.heroes[t].dead || keep.progress < 1 || buildings.some((b) => b.queue.some((q) => q.type === 'revive' && q.hero === t))) continue;
      this.cmd({ c: 'revive', id: keep.id, hero: t });
    }
    // an altar and extra heroes, once the army stands
    if (this.altarAndHeroes(P, workers, army, buildings, keep, building)) return;
    // food
    // (planted buildings grow slower, but free the worker: such a faction plants its farms sooner)
    const spare = P.foodCap - P.food;
    if (spare <= 4 + doneBarracks.length * 2 + (this.F.grow ? 4 : 0) && P.foodCap < 100 && !building(R.farm) && P.gold >= cost(R.farm).gold && P.lumber >= cost(R.farm).lumber) {
      if (this.build(R.farm, workers, keep)) return;
    }
    // the abuse computer's tower rush: up to four towers next to the enemy's base, before its barracks
    if (this.post && this.forwardPost(P, workers, keep, building)) return;
    // a tunnel entrance at a gold mine towards the enemy (Het Smidsvolk)
    if (this.R.tunnel && doneBarracks.length && this.buildTunnel(P, workers, army, buildings, keep, building)) return;
    // barracks: a second one only once gold piles up (one barracks spends a single mine's income)
    const wantBarracks = Math.min(cfg.barracks, this.bases.length + (P.gold > 450 ? 1 : 0));
    if (barracks.length < Math.max(1, wantBarracks) && !building(R.barracks) && workers.length >= Math.min(7, this.wantWorkers(P)) &&
        (barracks.length === 0 || army.length >= 5) && P.gold >= cost(R.barracks).gold && P.lumber >= cost(R.barracks).lumber) {
      if (this.build(R.barracks, workers, keep)) return;
    }
    // towers
    // a tower only with some gold to spare
    if (count(R.tower) < cfg.towers && doneBarracks.length && !building(R.tower) && P.gold >= cost(R.tower).gold + 130 && P.lumber >= cost(R.tower).lumber + 30) {
      this.build(R.tower, workers, keep);
    }
    // a second kind of tower (the Woudclans' Bijentotem), once the army stands and the great hall is up
    const T2 = R.tower2 && BUILDINGS[R.tower2];
    if (T2 && cfg.towers && count(R.tower2) < cfg.towers && army.length >= 10 && !building(R.tower2) && (!T2.requires || hasBuilding(S.list, this.pid, T2.requires)) &&
        P.gold >= T2.cost.gold + 150 && P.lumber >= T2.cost.lumber + 30) {
      if (this.build(R.tower2, workers, keep)) return;
    }
    // smithy, upgrades and the castle: only with gold to spare, so the army keeps growing
    if (this.upgrades(P, workers, army, buildings, keep, doneBarracks, building)) return;
    // a wonder (#59), once the army stands and the gold piles up
    if (this.wonderPlan(P, workers, army, buildings, keep, building)) return;
    // spell casters: a building once the army is decent, then a few healers and slowers
    const casterB = R.casterBuilding ? buildings.filter((b) => b.type === R.casterBuilding) : [];
    if (cfg.casters && R.casterBuilding && !casterB.length && !building(R.casterBuilding) && doneBarracks.length && army.length >= (this.abuse ? 2 : 8) &&
        P.gold >= cost(R.casterBuilding).gold + 100 && P.lumber >= cost(R.casterBuilding).lumber + 30) {
      if (this.build(R.casterBuilding, workers, keep)) return;
    }
    // fliers: a nest/pond once the army is decent, and answer enemy fliers with ranged units
    let enemyAir = 0;
    for (const e of S.list) if (e.kind === 'unit' && !e.dead && !e.removed && e.d.air && isPlayer(e.owner) && this.sim.isEnemy(this.pid, e.owner)) enemyAir++;
    const airB = R.airBuilding ? buildings.filter((b) => b.type === R.airBuilding) : [];
    if (cfg.air && R.airBuilding && !airB.length && !building(R.airBuilding) && doneBarracks.length && army.length >= 7 &&
        P.gold >= cost(R.airBuilding).gold + 100 && P.lumber >= cost(R.airBuilding).lumber + 40) {
      if (this.build(R.airBuilding, workers, keep)) return;
    }
    // heavy units from a building of their own (the Woudclans' boar pen), once the army stands
    const heavyB = R.heavyBuilding ? buildings.filter((b) => b.type === R.heavyBuilding) : [];
    if (R.heavyBuilding && cfg.knights && !heavyB.length && !building(R.heavyBuilding) && doneBarracks.length && army.length >= 6 &&
        P.gold >= cost(R.heavyBuilding).gold + 100 && P.lumber >= cost(R.heavyBuilding).lumber + 40) {
      if (this.build(R.heavyBuilding, workers, keep)) return;
    }
    // ley towers for stardust (the fliers, the siege golem and every ultimate need it): one near home, later a second
    const leyType = this.F.buildMenu.find((t) => BUILDINGS[t] && BUILDINGS[t].ley);
    if (leyType && cfg.air && doneBarracks.length && !building(leyType)) {
      const leys = buildings.filter((b) => b.type === leyType).length;
      // only once stardust will be used (fliers, or a hero close to its ultimate), so the gold is not missed early on
      const ult = this.F.heroes.some((t) => (UNITS[t].abilities || []).some((k) => ABILITIES[k] && ABILITIES[k].ult));
      // (a faction without fliers: also for its siege unit, once it could train one)
      const siegeStar = !R.airBuilding && R.siege && UNITS[R.siege].cost.stardust && casterB.length && (!UNITS[R.siege].requires || hasBuilding(S.list, this.pid, UNITS[R.siege].requires));
      const useStar = airB.length || siegeStar || this.saveStar || (ult && Object.values(P.heroes || {}).some((h) => h.level >= 5));
      if (useStar && leys < 2 && army.length >= (leys ? 14 : 8) && P.gold >= cost(leyType).gold + 80 && P.lumber >= cost(leyType).lumber + 20) {
        if (this.build(leyType, workers, keep)) return;
      }
    }
    // (the post computer keeps the gold for the post while a worker walks there: it pays when it starts building)
    if (this.post && this.postAt) {
      const pc = BUILDINGS[R.tower].cost;
      if (workers.some((w) => w.order.type === 'build' && Math.hypot(w.order.x - this.postAt.x, w.order.z - this.postAt.z) < 10) && P.gold < pc.gold + 120) return;
    }
    // army
    let soldiers = army.filter((u) => !u.d.hero).length;
    for (const b of doneBarracks) soldiers += b.queue.length;
    const fliers = army.filter((u) => u.d.air).length;
    for (const b of airB) {
      if (b.progress < 1 || b.queue.length >= 1 || soldiers >= this.armyCap || fliers > soldiers * (cfg.airShare ?? 0.35)) continue;
      if (!b.rally) this.setRally(b, keep);
      const ud = UNITS[R.air];
      if (P.gold >= ud.cost.gold + 60 && P.lumber >= ud.cost.lumber && P.stardust >= (ud.cost.stardust || 0) + this.saveStar && P.food + ud.food <= P.foodCap) {
        this.cmd({ c: 'train', id: b.id, type: R.air });
        soldiers++;
      }
    }
    const nHeal = army.filter((u) => u.type === R.healer).length, nSlow = army.filter((u) => u.type === R.slower).length;
    for (const b of casterB) {
      if (b.progress < 1 || b.queue.length >= 1 || soldiers >= this.armyCap) continue;
      if (!b.rally) this.setRally(b, keep);
      const nSiege = R.siege ? army.filter((u) => u.type === R.siege).length : 0;
      const siegeOk = R.siege && (!UNITS[R.siege].requires || hasBuilding(S.list, this.pid, UNITS[R.siege].requires)) && !capBlock(S, this.pid, R.siege);
      const type = siegeOk && nSiege < 1 + Math.floor(soldiers / 8) && nHeal >= 2 && P.stardust >= (UNITS[R.siege].cost.stardust || 0) + this.saveStar ? R.siege
        : this.abuse === 'sporen' ? (nSlow < 4 + Math.floor(soldiers / 4) ? R.slower : nHeal < 2 ? R.healer : null)
        : nHeal < (this.abuse ? 4 + Math.floor(soldiers / 4) : 2 + Math.floor(soldiers / 10)) ? R.healer : nSlow < 2 ? R.slower : null;
      const ud = type && UNITS[type];
      if (ud && P.gold >= ud.cost.gold + 40 && P.lumber >= ud.cost.lumber && P.food + ud.food <= P.foodCap) {
        this.cmd({ c: 'train', id: b.id, type });
        soldiers++;
      }
    }
    // the heavy-unit building keeps the heavies at their share of the army (the barracks' random pick, as a count);
    // when one is due, the barracks wait until the gold is there (else they spend it first, every time)
    const heavies = army.filter((u) => u.type === R.heavy).length;
    let saveForHeavy = false;
    for (const b of heavyB) {
      if (b.progress < 1 || b.queue.length >= 1 || soldiers >= this.armyCap || enemyAir >= 2) continue;
      if (!b.rally) this.setRally(b, keep);
      const ud = UNITS[R.heavy];
      if (heavies + 1 > (soldiers + 1) * (cfg.knights + (P.lumber > 400 ? 0.2 : 0)) || P.food + ud.food > P.foodCap || P.lumber < ud.cost.lumber) continue;
      if (P.gold >= ud.cost.gold) {
        this.cmd({ c: 'train', id: b.id, type: R.heavy });
        soldiers++;
      } else saveForHeavy = true;
    }
    for (const b of doneBarracks) {
      if (saveForHeavy) break;
      if (!b.rally) this.setRally(b, keep);
      if (b.queue.length >= 2 || soldiers >= this.armyCap) continue;
      let type = R.melee;
      const r = Math.random();
      // gold is the bottleneck, so lean on the lumber-heavy units when wood piles up
      const kn = cfg.knights ? cfg.knights + (P.lumber > 400 ? 0.2 : 0) : 0;
      const rangedShare = enemyAir >= 2 ? Math.max(0.85, cfg.ranged ?? 0.6) : (cfg.ranged ?? 0.6);
      if (R.heavy && !R.heavyBuilding && enemyAir < 2 && P.gold >= cost(R.heavy).gold && P.lumber >= cost(R.heavy).lumber && r < kn) type = R.heavy;
      else if (P.lumber >= cost(R.ranged).lumber && r < rangedShare) type = R.ranged;
      const ud = UNITS[type];
      if (P.gold >= ud.cost.gold && P.lumber >= ud.cost.lumber && P.food + ud.food <= P.foodCap) {
        this.cmd({ c: 'train', id: b.id, type });
        soldiers++;
      }
    }
    // workers, trained at the base whose mine needs them most
    let queued = 0;
    for (const b of this.bases) queued += b.keep.queue.filter((q) => q.type === R.worker).length;
    const reserve = barracks.length === 0 && workers.length >= Math.min(7, this.wantWorkers(P)) ? 140 : 0;
    if (workers.length + queued < this.wantWorkers(P) && P.gold >= 75 + reserve && P.food + 1 <= P.foodCap) {
      const at = this.bases.slice().sort((a, b) => a.miners - b.miners).find((b) => b.keep.queue.length < 2);
      if (at) this.cmd({ c: 'train', id: at.keep.id, type: R.worker });
    }
  }

  altarAndHeroes(P, workers, army, buildings, keep, building) {
    const S = this.sim, cfg = this.cfg, R = this.R;
    if (!R.altar || (cfg.heroes || 1) < 2 || Object.keys(P.heroes).length >= cfg.heroes || army.length < 6 || S.time < 240) return false;
    if (!(R.heroOrder || this.F.heroes).some((t) => !P.heroes[t])) return false; // no hero left to call (a faction still being built)
    const altars = buildings.filter((b) => b.type === R.altar);
    if (!altars.length) {
      const c = BUILDINGS[R.altar].cost;
      if (!building(R.altar) && P.gold >= c.gold + (R.altarMargin ?? 150) && P.lumber >= c.lumber + 30) return this.build(R.altar, workers, keep);
      return false;
    }
    const altar = altars.find((b) => b.progress >= 1 && !b.queue.length);
    const type = altar && (R.heroOrder || this.F.heroes).find((t) => heroBlock(S, this.pid, t) !== 'Deze held heb je al.');
    const c = heroCost(S, this.pid);
    if (!altar || !c || !type || (c.requires && !hasBuilding(S.list, this.pid, c.requires))) return false;
    if (!heroBlock(S, this.pid, type)) { this.cmd({ c: 'train', id: altar.id, type }); return true; }
    // save up for the hero: hold back soldiers for a while
    return P.gold >= c.gold * 0.4;
  }
  // spend skill points in the order the hero's data suggests (skipping what needs a higher level for now)
  learn(h) {
    const R = this.sim.players[this.pid].heroes[h.type];
    if (!R || !(R.pts > 0) || !h.d.aiLearn) return;
    const seen = {};
    for (const k of h.d.aiLearn) {
      seen[k] = (seen[k] || 0) + 1;
      if (seen[k] <= (R.skill[k] || 0)) continue;
      if (!learnBlock(this.sim, h, k)) { this.cmd({ c: 'learn', id: h.id, key: k }); return; }
    }
  }
  // Every hero casts what fits the moment, judged by the spell's effect type.
  heroSpells(h) {
    const S = this.sim, pid = this.pid;
    const foesNear = (x, z, r) => { let n = 0; S.queryUnits(x, z, r, (o) => { if (this.sim.isEnemy(pid, o.owner) && !o.dead) n += o.d.hero ? 2 : 1; }); return n; };
    const friendsNear = (r) => { let n = 0; S.queryUnits(h.x, h.z, r, (o) => { if (o.owner === pid && !o.d.worker) n++; }); return n; };
    for (const k of h.d.abilities || []) {
      const A = ABILITIES[k], L = S.spellLevel(h, k);
      if (!A || L < 1 || (h.abil[k] || 0) > 0) continue;
      const V = (f) => spellVal(A[f], L), cast = (extra = {}) => this.cmd({ c: 'ability', id: h.id, key: k, ...extra });
      switch (A.effect) {
        case 'stunNova': case 'blindNova':
          if (foesNear(h.x, h.z, A.radius - 0.2) >= 2) return cast();
          break;
        case 'healNova': {
          let hurt = 0;
          S.queryUnits(h.x, h.z, A.radius, (o) => { if (o.owner === pid) hurt += o.maxHp - o.hp; });
          if (hurt >= 260) return cast();
          break;
        }
        case 'buffNova': case 'massIllusion':
          if (foesNear(h.x, h.z, 7) >= 4 && friendsNear(A.radius) >= 3) return cast();
          break;
        case 'bolt': case 'root': {
          const t = this.spellTargetFor(h, V('range'));
          if (t) return cast({ target: t.id });
          break;
        }
        case 'meteor': case 'rain': case 'sleepNova': {
          if (A.target !== 'point') { if (foesNear(h.x, h.z, A.radius) >= (A.ult ? 6 : 3)) return cast(); break; }
          const p = this.cluster(h, V('range'), A.radius, A.ult ? 5 : 3);
          if (p) return cast({ x: p.x, z: p.z });
          break;
        }
        case 'sky': {
          const foes = foesNear(h.x, h.z, 10);
          const enemyNight = S.players.some((P, i) => isPlayer(i) && S.isEnemy(pid, i) && FACTIONS[P.faction] && FACTIONS[P.faction].nightPower);
          if (A.sky === 'day' ? S.night > 0.5 && enemyNight && foes >= 3 : S.night < 0.3 && foes >= 4) return cast();
          break;
        }
        case 'veil':
          if (h.hp < h.maxHp * 0.45 && foesNear(h.x, h.z, 5) >= 1) return cast();
          break;
        case 'recall':
          if (this.keep && h.hp < h.maxHp * 0.3 && foesNear(h.x, h.z, 6) >= 2 && Math.hypot(h.x - this.keep.x, h.z - this.keep.z) > 25) return cast({ target: this.keep.id });
          break;
        default: { // the other spells: the same judgement as a player's autocast (De Woudclans)
          const c = S.spellPlan(h, k, A);
          if (c) return cast(c);
        }
      }
    }
  }
  // The abuse computer's Kreupelhout: under any enemy on the ground within reach; with nobody around, the druid walks to
  // the enemy's gold mine and fills the path between mine and hall (tools/abusetest.mjs measures what that costs them).
  abuseSpot(u, A) {
    const S = this.sim;
    let best = null, bd = 1e9;
    S.queryUnits(u.x, u.z, A.range, (o) => {
      if (!isPlayer(o.owner) || !S.isEnemy(this.pid, o.owner) || o.dead || o.d.air || S.thornSlow(o)) return;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      if (d < bd) { bd = d; best = o; }
    });
    if (best) return { x: best.x, z: best.z };
    const spot = this.mineSpot();
    if (!spot) return null;
    if (Math.hypot(spot.x - u.x, spot.z - u.z) <= A.range) return spot;
    if (u.order.type !== 'move' || Math.hypot(u.order.x - spot.x, u.order.z - spot.z) > 3) this.cmd({ c: 'move', ids: [u.id], x: spot.x, z: spot.z });
    return null;
  }
  // between an enemy main building and its gold mine, where the workers walk (a different spot each time)
  mineSpot() {
    const S = this.sim;
    const halls = S.list.filter((e) => e.kind === 'building' && !e.removed && isPlayer(e.owner) && S.isEnemy(this.pid, e.owner) && e.d.dropoff);
    if (!halls.length) return null;
    const h = halls[(this.spotN = (this.spotN || 0) + 1) % halls.length], m = S.nearestMine(h.x, h.z, 14);
    if (!m) return null;
    const dx = h.x - m.x, dz = h.z - m.z, l = Math.hypot(dx, dz) || 1, k = 2.5 + (this.spotN % 3);
    return { x: m.x + (dx / l) * k, z: m.z + (dz / l) * k };
  }
  // tame a weakened beast during a creep fight (a hero that fights from afar walks up to it)
  tryTame(h) {
    const S = this.sim, A = ABILITIES.tame;
    if (!h.abil || h.abil.tame > 0 || h.order.type === 'cast') return;
    let best = null;
    S.queryUnits(h.x, h.z, A.range + 5, (o) => { if (!best && S.spellTarget(h, A, o.id)) best = o; });
    if (best) this.cmd({ c: 'ability', id: h.id, key: 'tame', target: best.id });
  }
  // drink a potion in trouble; walk over to loot lying close by when nothing is going on
  heroItems(h) {
    const S = this.sim;
    if (h.hp < h.maxHp * 0.35) {
      const s = h.inv.findIndex((it) => it && ITEMS[it.type].use && (ITEMS[it.type].use.heal || ITEMS[it.type].use.healNova));
      if (s >= 0) { this.cmd({ c: 'useItem', id: h.id, slot: s }); return; }
    }
    // a dragon egg goes home to hatch
    if (this.keep && !S.nestEgg && h.inv.some((it) => it && it.type === 'dragonegg') && h.order.type !== 'attack' &&
      !(h.order.type === 'move' && Math.hypot(h.order.x - this.keep.x, h.order.z - this.keep.z) < 3)) {
      this.cmd({ c: 'move', ids: [h.id], x: this.keep.x, z: this.keep.z + 3 });
      return;
    }
    if (!S.items.length || h.order.type === 'attack' || h.inv.indexOf(null) < 0) return;
    // loot close by, or a dragon egg a bit further away
    let best = null, bd = 12;
    for (const it of S.items) {
      if (it.type === 'dragonegg' && S.nestEgg) continue; // (a mission's egg is not for the taking: Asvleugel's, #62)
      const d = Math.hypot(it.x - h.x, it.z - h.z) * (it.type === 'dragonegg' ? 0.35 : 1); if (d < bd) { bd = d; best = it; }
    }
    if (!best) return;
    let foes = 0;
    S.queryUnits(h.x, h.z, 8, (o) => { if (this.sim.isEnemy(this.pid, o.owner) && !o.dead) foes++; });
    if (!foes && !(h.order.type === 'move' && Math.hypot(h.order.x - best.x, h.order.z - best.z) < 0.5)) this.cmd({ c: 'move', ids: [h.id], x: best.x, z: best.z });
  }
  // the enemy worth a single-target spell: a hero first, otherwise the most expensive unit in reach
  spellTargetFor(h, range) {
    const S = this.sim;
    let best = null, bv = 0;
    S.queryUnits(h.x, h.z, range, (o) => {
      if (!this.sim.isEnemy(this.pid, o.owner) || o.dead || !isPlayer(o.owner) || (o.stun > 0.5)) return;
      const v = o.d.hero ? 1000 : (o.d.cost ? o.d.cost.gold + o.d.cost.lumber : 0);
      if (v > bv) { bv = v; best = o; }
    });
    return best;
  }
  // the spot within reach where an area spell hits the most enemies (null if fewer than `min`)
  cluster(h, range, radius, min) {
    const S = this.sim, foes = [];
    S.queryUnits(h.x, h.z, range + radius, (o) => { if (this.sim.isEnemy(this.pid, o.owner) && !o.dead) foes.push(o); });
    let best = null, bn = min - 1;
    for (const c of foes) {
      if (Math.hypot(c.x - h.x, c.z - h.z) > range) continue;
      let n = 0;
      for (const o of foes) if (Math.hypot(o.x - c.x, o.z - c.z) <= radius) n += o.d.hero ? 2 : 1;
      if (n > bn) { bn = n; best = c; }
    }
    return best ? { x: best.x, z: best.z } : null;
  }
  upgrades(P, workers, army, buildings, keep, doneBarracks, building) {
    const S = this.sim, cfg = this.cfg, R = this.R;
    if (!cfg.smith || !R.smith || !doneBarracks.length) return false;
    const smiths = buildings.filter((b) => b.type === R.smith);
    const sc = BUILDINGS[R.smith].cost;
    if (!smiths.length) {
      if (army.length >= 5 && !building(R.smith) && P.gold >= sc.gold + 120 && P.lumber >= sc.lumber + 40) return this.build(R.smith, workers, keep);
      return false;
    }
    // research: the cheapest open upgrade, one at a time
    const smith = smiths.find((b) => b.progress >= 1 && !b.queue.length);
    if (smith && army.length >= 4) {
      let best = null, bc = 1e9;
      for (const k of smith.d.researches) {
        const L = UPGRADES[k].levels[P.up[k] || 0];
        if (!L || (L.requires && !hasBuilding(S.list, this.pid, L.requires))) continue;
        if (L.cost.gold < bc) { bc = L.cost.gold; best = k; }
      }
      if (best) {
        const L = UPGRADES[best].levels[P.up[best] || 0];
        // (a faction whose army spends every coin of gold can set a smaller margin in its profile)
        if (P.gold >= L.cost.gold + (R.smithMargin ?? 110) && P.lumber >= L.cost.lumber && !researchBlock(S, this.pid, smith, best)) this.cmd({ c: 'research', id: smith.id, key: best });
      }
    }
    // a war bell once the castle stands
    const wb = R.warBuilding;
    if (wb && !buildings.some((b) => b.type === wb) && !building(wb) && army.length >= 8 && (!BUILDINGS[wb].requires || hasBuilding(S.list, this.pid, BUILDINGS[wb].requires))) {
      const c = BUILDINGS[wb].cost;
      if (P.gold >= c.gold + 150 && P.lumber >= c.lumber + 40 && this.build(wb, workers, keep)) return true;
    }
    // the castle unlocks the higher upgrade levels
    if (cfg.castle && S.time > cfg.castle && keep.progress >= 1 && keep.d.upgradeTo && army.length >= 6 && !keep.queue.length) {
      const c = BUILDINGS[keep.d.upgradeTo].cost;
      if (P.gold >= c.gold + 120 && P.lumber >= c.lumber && !morphBlock(S, this.pid, keep)) this.cmd({ c: 'morph', id: keep.id });
    }
    return false;
  }

  // Wonders (#59): once the match is long (12 minutes) and its army stands (16), the computer saves for a wonder: the
  // great hall first, a ley tower for the stardust, then the wonder behind its main building, away from the enemy.
  // While it saves (`true`: the rest of production waits) it trains nothing; it keeps saving until its army falls under
  // 10, then trains again. The abuse computer ('wonder') does the same from the start, with an army of 10, and rings its
  // wonder with towers.
  wonderPlan(P, workers, army, buildings, keep, building) {
    const S = this.sim, W = this.R.wonder, rush = this.wonderRace;
    this.saveStar = 0;
    if (!W || !S.wonders) return false;
    const d = BUILDINGS[W], mine = buildings.find((b) => b.type === W);
    if (mine) {
      // its builder fell: another worker goes on with it (a planted wonder grows by itself)
      if (mine.progress < 1 && !(this.F.grow && mine.planted) && !workers.some((w) => w.order.type === 'construct' && w.order.target === mine.id)) {
        const w = workers.filter((x) => !x.inside && x.order.type !== 'build' && x.order.type !== 'construct').sort((a, b) => Math.hypot(a.x - mine.x, a.z - mine.z) - Math.hypot(b.x - mine.x, b.z - mine.z))[0];
        if (w) this.cmd({ c: 'smart', ids: [w.id], target: mine.id });
      }
      // the abuse computer rings it with towers
      if (rush && this.R.tower && mine.progress >= 0.2) {
        const near = buildings.filter((b) => b.type === this.R.tower && Math.hypot(b.x - mine.x, b.z - mine.z) < 9).length;
        const c = BUILDINGS[this.R.tower].cost;
        if (near < 4 && !building(this.R.tower) && P.gold >= c.gold && P.lumber >= c.lumber) return this.build(this.R.tower, workers, keep, mine);
      }
      return false;
    }
    this.wonderSave = rush ? army.length >= 10 : S.time >= 720 && army.length >= (this.wonderSave ? 10 : 16);
    if (!this.wonderSave) return false;
    this.saveStar = d.cost.stardust;
    // a ley tower for the stardust
    const ley = this.F.buildMenu.find((t) => BUILDINGS[t] && BUILDINGS[t].ley), lc = ley && BUILDINGS[ley].cost;
    if (ley && P.stardust < d.cost.stardust && !buildings.some((b) => b.type === ley) && !building(ley)) {
      if (P.gold >= lc.gold && P.lumber >= lc.lumber && this.build(ley, workers, keep)) return true;
    }
    // the great hall
    if (!hasBuilding(S.list, this.pid, d.requires)) {
      if (keep.progress >= 1 && keep.d.upgradeTo && !keep.queue.length && !morphBlock(S, this.pid, keep)) {
        const c = BUILDINGS[keep.d.upgradeTo].cost;
        if (P.gold >= c.gold && P.lumber >= c.lumber) this.cmd({ c: 'morph', id: keep.id });
      }
      return true;
    }
    // its builder has not laid the first stone after 40 s (stuck behind a building that went up in its way): try again
    const go = workers.find((w) => w.order.type === 'build' && w.order.btype === W);
    if (go && this.wonderGo && this.wonderGo.id === go.id && S.time - this.wonderGo.t > 40) { this.cmd({ c: 'stop', ids: [go.id] }); this.wonderGo = null; return true; }
    if (building(W) || wonderBlock(S, this.pid)) return true;
    if (P.gold < d.cost.gold || P.lumber < d.cost.lumber || P.stardust < d.cost.stardust) return true;
    // behind the main building: of the spots around it (straight behind, a little to the side, beside it), the one
    // furthest from the enemy (the coast and the rings leave some of them out)
    const foe = this.enemyTarget() || { x: S.N / 2, z: S.N / 2 };
    const a0 = Math.atan2(keep.x - foe.x, keep.z - foe.z);
    // (not on a spot where one of its workers is about to build something else)
    const planned = workers.filter((w) => w.order.type === 'build').map((w) => footprint(BUILDINGS[w.order.btype].size, w.order.x, w.order.z));
    const free = (p) => { const f = footprint(d.size, p.x, p.z); return !planned.some((q) => q.ox < f.ox + f.w + 1 && f.ox < q.ox + q.w + 1 && q.oz < f.oz + f.h + 1 && f.oz < q.oz + q.h + 1); };
    let best = null, bd = -1;
    for (const da of [0, 0.7, -0.7, 1.4, -1.4]) {
      const at = { x: keep.x + Math.sin(a0 + da) * 9, z: keep.z + Math.cos(a0 + da) * 9 }, p = this.findSpot(W, at, 1);
      const dd = p && free(p) ? Math.hypot(p.x - foe.x, p.z - foe.z) : -1;
      if (dd > bd) { bd = dd; best = at; }
    }
    const ok = best ? this.build(W, workers, keep, best) : this.build(W, workers, keep);
    if (ok) this.wonderGo = { id: this.lastBuild, t: S.time };
    return ok;
  }

  setRally(b, keep) {
    const N = this.sim.N;
    const dx = N / 2 - keep.x, dz = N / 2 - keep.z, l = Math.hypot(dx, dz) || 1;
    this.cmd({ c: 'rally', id: b.id, x: keep.x + (dx / l) * this.rallyD, z: keep.z + (dz / l) * this.rallyD });
  }

  findSpot(type, keep, minR = 5) {
    const S = this.sim, G = S.grid, size = BUILDINGS[type].size;
    if (BUILDINGS[type].ley) {
      // the nearest free ley node that no enemy building guards
      const nodes = (S.map.ley ? S.map.ley.nodes : []).slice().sort((a, b) => Math.hypot(a.x - keep.x, a.z - keep.z) - Math.hypot(b.x - keep.x, b.z - keep.z));
      for (const n of nodes) {
        if (!placementCheck(G, type, n.x, n.z, S.list, this.pid, S.map).ok) continue;
        if (S.list.some((e) => e.kind === 'building' && !e.removed && isPlayer(e.owner) && this.sim.isEnemy(this.pid, e.owner) && Math.hypot(e.x - n.x, e.z - n.z) < 12)) continue;
        return { x: n.x, z: n.z };
      }
      return null;
    }
    const mine = S.nearestMine(keep.x, keep.z, 30);
    const a0 = Math.random() * Math.PI * 2;
    for (let r = minR; r <= this.buildR; r++) {
      const steps = 10 + r * 2;
      for (let k = 0; k < steps; k++) {
        const a = a0 + (k / steps) * Math.PI * 2;
        const fp = footprint(size, keep.x + Math.cos(a) * r, keep.z + Math.sin(a) * r);
        if (mine && distSeg(fp.cx, fp.cz, keep.x, keep.z, mine.x, mine.z) < 3 + size / 2) continue;
        const ring = ringRule(type);
        if (ring && !inRing(ring, fp.cx, fp.cz, S.list, this.pid, S.map, size)) continue;
        let ok = true;
        for (let j = fp.oz - 1; j <= fp.oz + size && ok; j++) {
          for (let i = fp.ox - 1; i <= fp.ox + size; i++) { if (G.blocked(i, j)) { ok = false; break; } }
        }
        if (ok) return { x: fp.cx, z: fp.cz };
      }
    }
    return null;
  }

  // The abuse computer's post: a tower rush, towers 11 cells from the nearest enemy hall (on its own side) from the
  // start, with the army waiting there once it has one (tools/abusetest.mjs measures
  // whether the Getijdenkust's net huts make that worse than the Koninkrijk's tower rush). Returns true when it builds.
  forwardPost(P, workers, keep, building) {
    const S = this.sim, R = this.R, tc = BUILDINGS[R.tower].cost;
    if (P.gold < tc.gold || P.lumber < tc.lumber || building(R.tower)) return false;
    if (!this.postAt) {
      let foe = null, bd = 1e9;
      for (const e of S.list) {
        if (e.kind !== 'building' || e.removed || !e.d.dropoff || !isPlayer(e.owner) || !S.isEnemy(this.pid, e.owner)) continue;
        const d = Math.hypot(e.x - keep.x, e.z - keep.z);
        if (d < bd) { bd = d; foe = e; }
      }
      if (!foe) return false;
      const dx = keep.x - foe.x, dz = keep.z - foe.z, l = Math.hypot(dx, dz) || 1;
      this.postAt = { x: foe.x + (dx / l) * 11, z: foe.z + (dz / l) * 11 };
    }
    const at = this.postAt;
    if (!this.postTowers) return false;
    if (S.list.filter((b) => b.type === R.tower && b.owner === this.pid && !b.removed && Math.hypot(b.x - at.x, b.z - at.z) < 8).length >= 4) return false;
    return this.build(R.tower, workers, keep, at);
  }
  // ---------- Tunnels (Het Smidsvolk, #58) ----------
  // One entrance at a gold mine about halfway to the enemy, on its own side, away from creep camps (the abuse computer:
  // as close to the enemy as the rules allow, and early). The Grote Smidse is the other end. Returns true when it builds.
  buildTunnel(P, workers, army, buildings, keep, building) {
    const R = this.R, c = BUILDINGS[R.tunnel].cost;
    if (buildings.some((b) => b.type === R.tunnel) || building(R.tunnel)) return false;
    // (the normal computer only once the army stands: an entrance at 8 soldiers cost it a worker's walk and the gold of
    // two soldiers just before the first fight, and 8 points in the balance matrix, #121)
    if (army.length < (this.tunnelAbuse ? 3 : 12) || P.gold < c.gold + (this.tunnelAbuse ? 0 : 100) || P.lumber < c.lumber + 20) return false;
    if (this.tunnelT > this.sim.time) return false;
    const spot = this.tunnelSpot(keep);
    if (!spot) { this.tunnelT = this.sim.time + 30; return false; } // (nowhere yet: look again in a while)
    const cands = workers.filter((w) => !w.inside && w.order.type !== 'build' && w.order.type !== 'construct');
    if (!cands.length) return false;
    cands.sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z));
    this.cmd({ c: 'build', ids: [cands[0].id], type: R.tunnel, x: spot.x, z: spot.z });
    return true;
  }
  tunnelSpot(keep) {
    const S = this.sim, type = this.R.tunnel, size = BUILDINGS[type].size, T = this.F.tunnels, foe = this.enemyTarget();
    if (!foe) return null;
    const camps = this.liveCamps();
    const mines = S.list.filter((m) => m.kind === 'mine' && !m.removed && Math.hypot(m.x - keep.x, m.z - keep.z) > 18 &&
      !camps.some((cc) => Math.hypot(cc.x - m.x, cc.z - m.z) < 12));
    const score = (m) => {
      const de = Math.hypot(m.x - foe.x, m.z - foe.z), dk = Math.hypot(m.x - keep.x, m.z - keep.z);
      return this.tunnelAbuse ? de : Math.abs(dk - de) + (de < dk ? 30 : 0);
    };
    mines.sort((a, b) => score(a) - score(b));
    for (const m of mines.slice(0, 5)) {
      // round the mine, the side towards home first
      const a0 = Math.atan2(keep.z - m.z, keep.x - m.x);
      for (let r = 3; r <= 2 + T.mine; r++) {
        for (let k = 0; k < 12; k++) {
          const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
          const fp = footprint(size, m.x + Math.cos(a) * r, m.z + Math.sin(a) * r);
          if (!placementCheck(S.grid, type, fp.cx, fp.cz, S.list, this.pid, S.map, (o) => S.isEnemy(this.pid, o)).ok) continue;
          let free = true;
          for (let j = fp.oz - 1; j <= fp.oz + size && free; j++) for (let i = fp.ox - 1; i <= fp.ox + size; i++) if (S.grid.blocked(i, j)) { free = false; break; }
          if (free) return { x: fp.cx, z: fp.cz };
        }
      }
    }
    return null;
  }
  // the entrance away from home, finished
  forwardTunnel() {
    const R = this.R;
    return R.tunnel ? this.sim.list.find((b) => b.type === R.tunnel && b.owner === this.pid && !b.removed && b.progress >= 1) || null : null;
  }
  // A base under attack: soldiers far from home but close to the forward entrance come home through the tunnel.
  // Returns the defenders that still have to walk.
  tunnelHome(defenders, keep) {
    const fwd = this.forwardTunnel();
    if (!fwd || !keep || !this.sim.isEntrance(keep, this.pid)) return defenders;
    const go = defenders.filter((u) => !u.d.air && Math.hypot(u.x - keep.x, u.z - keep.z) > 30 && Math.hypot(u.x - fwd.x, u.z - fwd.z) < 14);
    if (go.length) this.cmd({ c: 'tunnel', ids: go.map((u) => u.id), target: keep.id });
    return defenders.filter((u) => !go.includes(u));
  }
  // An attack: soldiers still at home take the tunnel to the forward entrance when that is much closer to the target
  // (the abuse computer: everyone who is further from the target than the entrance)
  tunnelOut(army, keep, tgt) {
    const fwd = this.forwardTunnel();
    if (!fwd || !keep || !tgt || !this.sim.isEntrance(keep, this.pid)) return;
    const dk = Math.hypot(keep.x - tgt.x, keep.z - tgt.z), df = Math.hypot(fwd.x - tgt.x, fwd.z - tgt.z);
    if (df + 20 > dk) return;
    const lazy = (u) => u.order.type === 'idle' || u.order.type === 'move' || u.order.type === 'amove';
    const go = army.filter((u) => !u.d.air && lazy(u) && (this.tunnelAbuse ? Math.hypot(u.x - tgt.x, u.z - tgt.z) > df + 12 : Math.hypot(u.x - keep.x, u.z - keep.z) < 16));
    if (go.length >= (this.tunnelAbuse ? 1 : 2)) this.cmd({ c: 'tunnel', ids: go.map((u) => u.id), target: fwd.id });
  }
  // Returns true when a worker was sent to build (near the keep, or near `at`).
  build(type, workers, keep, at = null) {
    let spot = at ? this.findSpot(type, at, 1) : this.findSpot(type, keep);
    if (!spot) {
      // ring factions: no room left near the rings, so first plant a new ring a little further out
      const ring = ringRule(type);
      const anchor = ring && ring.free.find((t) => t !== this.R.hall && !this.F.halls.includes(t));
      if (!anchor || workers.some((w) => w.order.type === 'build' && w.order.btype === anchor)) return false;
      if (this.sim.list.some((b) => b.type === anchor && b.owner === this.pid && b.progress < 1)) return false;
      const P = this.sim.players[this.pid], c = BUILDINGS[anchor].cost;
      if (P.gold < c.gold || P.lumber < c.lumber) return false;
      type = anchor;
      spot = at ? this.findSpot(anchor, at, 1) : this.findSpot(anchor, keep, 10);
      if (!spot) return false;
    }
    const cands = workers.filter((w) => !w.inside && w.order.type !== 'build' && w.order.type !== 'construct');
    if (!cands.length) return false;
    cands.sort((a, b) => {
      const wa = a.order.res === 'wood' ? 0 : 3, wb = b.order.res === 'wood' ? 0 : 3;
      return wa + Math.hypot(a.x - spot.x, a.z - spot.z) * 0.1 - (wb + Math.hypot(b.x - spot.x, b.z - spot.z) * 0.1);
    });
    this.cmd({ c: 'build', ids: [cands[0].id], type, x: spot.x, z: spot.z });
    this.lastBuild = cands[0].id;
    return true;
  }

  military(P, army, hero, buildings, keep) {
    const S = this.sim, cfg = this.cfg;
    if (cfg.focus) this.focusFire(army);
    // hero spells: every hero, by what its spells do
    if (cfg.spells !== false) for (const h of army) if (h.d.hero && h.abil) this.heroSpells(h);
    for (const h of army) if (h.d.hero && h.inv) this.heroItems(h);
    if (cfg.spells !== false) for (const h of army) if (h.d.hero) this.tryTame(h);
    // Maanhof spells: mirror images when enemies are close, and the veil when the hero is in trouble
    const ill = this.R.illusionSpell;
    if (ill) {
      for (const u of army) {
        if (!u.abil || !(ill in u.abil) || u.abil[ill] > 0 || u.illusion) continue;
        let near = 0;
        S.queryUnits(u.x, u.z, 6, (o) => { if (isPlayer(o.owner) && this.sim.isEnemy(this.pid, o.owner)) near++; });
        if (near >= 2) { this.cmd({ c: 'ability', id: u.id, key: ill }); break; }
      }
    }

    // a spell that non-hero casters put on the ground (the druids' Kreupelhout): the sim's own autocast plan picks the spot
    const gs = this.R.groundSpell;
    if (gs && cfg.spells !== false && !this.noSpell.has(gs)) {
      const A = ABILITIES[gs];
      for (const u of army) {
        if (!u.abil || !(gs in u.abil) || u.abil[gs] > 0 || (u.mana || 0) < A.mana || u.order.type === 'cast') continue;
        const c = this.abuse === 'kreupelhout' ? this.abuseSpot(u, A) : S.spellPlan(u, gs, A);
        if (c) this.cmd({ c: 'ability', id: u.id, key: gs, x: c.x, z: c.z });
      }
    }
    // buildings with a spell (the bell tower): ring when a fight comes close
    for (const b of buildings) {
      if (!b.abil || b.progress < 1) continue;
      for (const k in b.abil) {
        if (b.abil[k] > 0) continue;
        let foes = 0, friends = 0;
        S.queryUnits(b.x, b.z, ABILITIES[k].radius, (o) => { if (o.owner === this.pid && !o.d.worker) friends++; else if (isPlayer(o.owner) && this.sim.isEnemy(this.pid, o.owner)) foes++; });
        if (foes >= 2 && friends >= 3) this.cmd({ c: 'ability', id: b.id, key: k });
      }
    }
    // defend the base
    const threats = new Set();
    for (const b of buildings) {
      // (a mission's sentry at its post, `guardR`, is no raid on the town)
      S.queryUnits(b.x, b.z, this.defendR, (o) => { if (isPlayer(o.owner) && this.sim.isEnemy(this.pid, o.owner) && !(o.guardR && o.order.type !== 'attack')) threats.add(o); });
    }
    const G = this.guard;
    if (G) S.queryUnits(G.x, G.z, G.r, (o) => { if (isPlayer(o.owner) && this.sim.isEnemy(this.pid, o.owner) && !o.dead) threats.add(o); });
    const ids = army.map((u) => u.id);
    if (threats.size) {
      const threat = threats.values().next().value;
      let defenders = army.filter((u) => u.order.type !== 'attack');
      if (cfg.smartDefend && this.mode === 'attack' && keep) {
        // only call the attack off when the raid is serious; otherwise defend with what is at home
        const home = army.filter((u) => Math.hypot(u.x - keep.x, u.z - keep.z) < 24);
        const away = army.filter((u) => !home.includes(u));
        const tp = armyPower([...threats]);
        if (tp > armyPower(home) && tp > armyPower(away) * 0.4) { this.mode = 'grow'; defenders = army; }
        else defenders = home.filter((u) => u.order.type !== 'attack');
      }
      if (this.R.tunnel) defenders = this.tunnelHome(defenders, keep); // (Het Smidsvolk)
      if (defenders.length) this.cmd({ c: 'amove', ids: defenders.map((u) => u.id), x: threat.x, z: threat.z });
      if (!cfg.smartDefend || this.mode !== 'attack') return;
    }
    // retreat wounded heroes
    for (const h of army) {
      if (h.d.hero && h.hp < h.maxHp * 0.28 && keep && this.mode !== 'grow') this.cmd({ c: 'move', ids: [h.id], x: keep.x + 3, z: keep.z + 3 });
    }
    const soldiers = army.filter((u) => !u.d.hero);
    const camps = this.liveCamps();
    // a finished enemy wonder (#59): everything goes at it, whatever the odds
    const ew = this.enemyWonder(), wonderDue = !!(ew && ew.progress >= 1);

    if (this.mode === 'attack') {
      // pull back from a fight that looks lost, but only before most of the army is committed:
      // running away from the decisive battle costs more than fighting it out
      const engaged = army.filter((u) => u.order.type === 'attack').length / Math.max(1, army.length);
      // (against a finished wonder there is no pulling back: its clock runs, #59)
      if (!wonderDue && (soldiers.length < Math.max(2, this.launched * 0.35) || (cfg.retreat && engaged < (cfg.commit ?? 1.01) && this.losing(army)))) {
        this.mode = 'grow'; this.cooldown = S.time + 25; this.regroup(army, keep); return;
      }
      const tgt = this.enemyTarget();
      if (!tgt) return;
      if (this.R.tunnel) { this.tunnelOut(army, keep, tgt); army = army.filter((u) => u.order.type !== 'tunnel'); } // (Het Smidsvolk)
      if (cfg.group > 1) { this.march(army, hero, tgt); return; }
      const idle = army.filter((u) => u.order.type === 'idle' || (u.order.type === 'move' && u.d.hero && hero.hp > hero.maxHp * 0.6));
      if (idle.length) this.cmd({ c: 'amove', ids: idle.map((u) => u.id), x: tgt.x, z: tgt.z });
      return;
    }
    const ready = !this.hold && soldiers.length >= this.wave && S.time > cfg.attackAt * 0.6 && S.time > (this.cooldown || 0);
    const maxed = P.foodCap >= 90 && P.food >= P.foodCap - 3;
    if (!this.hold && (ready || maxed || (wonderDue && soldiers.length >= 6))) {
      const tgt = this.enemyTarget();
      const mine = armyPower(army);
      const theirs = cfg.edge ? this.enemyPower(tgt) : 0;
      if (!cfg.edge || wonderDue || mine >= theirs * cfg.edge || (maxed && mine >= theirs * 0.8)) {
        this.mode = 'attack';
        this.launched = soldiers.length;
        this.wave += cfg.grow;
        this.armyCap += 2;
        this.route = null;
        if (tgt && cfg.group > 1) this.march(army, hero, tgt);
        else if (tgt) this.cmd({ c: 'amove', ids, x: tgt.x, z: tgt.z });
        return;
      }
    }
    if (this.mode === 'creep') {
      const c = camps.find((cc) => cc.index === this.campTarget);
      if (!c || !hero || army.length < 2 || armyPower(army) < c.power * 0.8 || hero.hp < hero.maxHp * 0.3) { this.mode = 'grow'; this.regroup(army, keep); return; }
      const idle = army.filter((u) => u.order.type === 'idle');
      if (idle.length) this.creepCmd(idle.map((u) => u.id), c);
      return;
    }
    // the post computer keeps its army at its post, to cover the towers going up there (no creeping)
    if (this.post && this.postAt && soldiers.length >= 3) {
      const idle = army.filter((u) => u.order.type === 'idle' && Math.hypot(u.x - this.postAt.x, u.z - this.postAt.z) > 5);
      if (idle.length) this.cmd({ c: 'amove', ids: idle.map((u) => u.id), x: this.postAt.x, z: this.postAt.z });
      return;
    }
    // grow: maybe go creeping (the dragon only with a big army, enough archers and a seasoned hero)
    const ranged = army.filter((u) => u.d.projectile || u.d.air).length;
    const dragonOk = army.length >= 18 && ranged >= 6 && hero && hero.level >= 4;
    const campsOk = camps.filter((c) => dragonOk || !c.units.some((u) => u.type === 'dragon' || u.type === 'dragonsky'));
    if (!this.hold && hero && army.length >= cfg.creepArmy && campsOk.length && hero.hp > hero.maxHp * 0.7) {
      campsOk.sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) * (a.strength) - Math.hypot(b.x - hero.x, b.z - hero.z) * (b.strength));
      const c = campsOk[0];
      if (armyPower(army) >= c.power * cfg.creepEdge && army.length >= 4) {
        this.mode = 'creep';
        this.campTarget = c.index;
        this.creepCmd(ids, c);
        return;
      }
    }
    // gather idle army at the front of the base
    if (keep) {
      const idle = army.filter((u) => u.order.type === 'idle' && Math.hypot(u.x - keep.x, u.z - keep.z) > 14);
      if (idle.length) this.regroup(idle, keep);
    }
  }
  // walk to a camp and fight; the bridge troll and the sleeping dragon have to be attacked outright
  creepCmd(ids, c) {
    const troll = c.units.find((u) => u.type === 'troll' || u.type === 'dragon' || u.type === 'dragonsky');
    if (troll) this.cmd({ c: 'attack', ids, target: troll.id });
    else this.cmd({ c: 'amove', ids, x: c.x, z: c.z });
  }
  regroup(units, keep) {
    if (!keep || !units.length) return;
    const N = this.sim.N;
    const dx = N / 2 - keep.x, dz = N / 2 - keep.z, l = Math.hypot(dx, dz) || 1;
    this.cmd({ c: 'move', ids: units.map((u) => u.id), x: keep.x + (dx / l) * 9, z: keep.z + (dz / l) * 9 });
  }
  // Every fighting soldier switches to the enemy within reach that dies soonest.
  focusFire(army) {
    const S = this.sim;
    for (const u of army) {
      const o = u.order;
      if (u.stun > 0 || (o.type !== 'attack' && o.type !== 'amove')) continue;
      const reach = u.d.range + (u.d.projectile ? 0.8 : 1.0);
      let best = null, bs = 1e9;
      S.queryUnits(u.x, u.z, reach + 1.5, (e) => {
        if (!this.sim.isEnemy(this.pid, e.owner) || e.dead || !S.canHit(u, e)) return;
        if (S.edgeDist(u, e) > reach) return;
        // leave a sleeping dragon and a peaceful bridge troll alone
        if ((e.type === 'dragon' && e.order.type === 'idle') || (e.type === 'troll' && e.angry && !S.trollAngry(e, this.pid))) return;
        const score = e.hp / (1 - armorReduction(e.armor || 0)) - (e.d.hero ? 120 : 0);
        if (score < bs) { bs = score; best = e; }
      });
      if (!best) continue;
      const cur = o.type === 'attack' ? S.entities.get(o.target) : null;
      if (cur && cur.kind === 'unit' && !cur.dead && (cur === best || cur.hp <= best.hp * 1.3 && S.edgeDist(u, cur) <= reach)) continue;
      this.cmd({ c: 'attack', ids: [u.id], target: best.id });
    }
  }
  // Move the army as one group along a planned route: everyone heads for a point a little
  // ahead of the group's centre, so fast units wait for slow ones and nobody arrives alone.
  march(army, hero, tgt) {
    const S = this.sim;
    const main = army.filter((u) => !(u.d.hero && u.order.type === 'move' && u.hp < u.maxHp * 0.6));
    if (!main.length) return;
    const fighters = main.filter((u) => u.order.type === 'attack');
    // the group = units near the median position; far-away reinforcements gather first
    const mx = main.map((u) => u.x).sort((a, b) => a - b)[main.length >> 1];
    const mz = main.map((u) => u.z).sort((a, b) => a - b)[main.length >> 1];
    const group = main.filter((u) => Math.hypot(u.x - mx, u.z - mz) < 16);
    const rear = main.filter((u) => !group.includes(u) && u.order.type !== 'attack');
    let cx = 0, cz = 0;
    for (const u of group) { cx += u.x; cz += u.z; }
    cx /= group.length; cz /= group.length;
    let px, pz;
    if (fighters.length) {
      // join the fight
      let fx = 0, fz = 0;
      for (const u of fighters) { fx += u.x; fz += u.z; }
      px = fx / fighters.length; pz = fz / fighters.length;
    } else {
      if (!this.route || this.routeTgt !== tgt.id) {
        // (an amphibious army takes the way through the water: De Getijdenkust)
        const pf = this.F.water ? S.pfA : S.pf;
        let p = pf.find(cx, cz, tgt.x, tgt.z, tgt.fp || null, 12000) || [];
        if (tgt.d && tgt.d.wonder) p = this.pastDragon(pf, cx, cz, tgt, p); // (#59)
        this.route = [{ x: cx, z: cz }, ...p, { x: tgt.x, z: tgt.z }];
        this.routeTgt = tgt.id;
      }
      const pt = this.along(this.route, cx, cz, 8);
      px = pt.x; pz = pt.z;
    }
    const free = group.filter((u) => u.order.type !== 'attack');
    const moved = !this.marchPt || Math.hypot(this.marchPt.x - px, this.marchPt.z - pz) > 1.5;
    const lazy = free.filter((u) => u.order.type === 'idle' || u.order.type === 'move');
    if (free.length && (moved || lazy.length)) {
      this.cmd({ c: 'amove', ids: (moved ? free : lazy).map((u) => u.id), x: px, z: pz });
      this.marchPt = { x: px, z: pz };
    }
    // stragglers walk up in small groups
    const idleRear = rear.filter((u) => u.order.type === 'idle' || u.order.type === 'move');
    if (idleRear.length >= this.cfg.group) this.cmd({ c: 'amove', ids: idleRear.map((u) => u.id), x: cx, z: cz });
  }
  // On the way to a wonder (#59): around the sleeping dragon instead of past it. An army brushing past pushes it off its
  // nest, and a dragon walking back home counts as awake, so the soldiers start on it and the march ends there; a wonder
  // hidden behind the dragon would win that way. The way round: via a point beside the nest, the shorter side.
  pastDragon(pf, cx, cz, tgt, p) {
    const S = this.sim, R = 8;
    const dr = S.list.find((e) => e.type === 'dragon' && e.owner === NEUTRAL && !e.dead && !e.removed && e.order.type === 'idle');
    if (!dr) return p;
    const len = (q) => q.reduce((s, a, i) => s + (i ? Math.hypot(a.x - q[i - 1].x, a.z - q[i - 1].z) : 0), 0);
    const near = (q) => q.some((a, i) => i && distSeg(dr.x, dr.z, q[i - 1].x, q[i - 1].z, a.x, a.z) < R);
    if (!near([{ x: cx, z: cz }, ...p])) return p;
    const dx = tgt.x - cx, dz = tgt.z - cz, l = Math.hypot(dx, dz) || 1;
    let best = null, bl = Infinity;
    for (const side of [1, -1]) for (const off of [R + 5, R + 10, R + 16, R + 22]) { // (the path finder cuts corners: also further out)
      const wx = dr.x - (dz / l) * side * off, wz = dr.z + (dx / l) * side * off;
      if (wx < 2 || wz < 2 || wx > S.N - 2 || wz > S.N - 2) continue;
      const a = pf.find(cx, cz, wx, wz, null, 12000), b = a && a.length && pf.find(wx, wz, tgt.x, tgt.z, tgt.fp || null, 12000);
      if (!b) continue;
      const q = [...a, ...b];
      if (near([{ x: cx, z: cz }, ...q])) continue;
      const ql = len([{ x: cx, z: cz }, ...q]);
      if (ql < bl) { bl = ql; best = q; }
    }
    return best || p;
  }
  // the point `ahead` cells further along a polyline than the projection of (x, z)
  along(route, x, z, ahead) {
    let best = 1e9, bs = 0, acc = 0;
    const segs = [];
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i], b = route[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      segs.push(len);
      if (len > 1e-6) {
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (len * len)));
        const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
        if (d < best) { best = d; bs = acc + t * len; }
      }
      acc += len;
    }
    let goal = bs + ahead;
    for (let i = 0; i < segs.length; i++) {
      if (goal <= segs[i]) {
        const a = route[i], b = route[i + 1], t = segs[i] > 0 ? goal / segs[i] : 0;
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      }
      goal -= segs[i];
    }
    return route[route.length - 1];
  }
  // centre of the soldiers that are furthest along (closest to the enemy)
  front(army) {
    const tgt = this.enemyTarget();
    if (!tgt || !army.length) return null;
    const sorted = army.slice().sort((a, b) => Math.hypot(a.x - tgt.x, a.z - tgt.z) - Math.hypot(b.x - tgt.x, b.z - tgt.z));
    const lead = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
    let x = 0, z = 0;
    for (const u of lead) { x += u.x; z += u.z; }
    return { x: x / lead.length, z: z / lead.length };
  }
  // is the fight at the front going badly?
  losing(army) {
    const S = this.sim, f = this.front(army);
    if (!f) return false;
    const mine = [], theirs = [];
    S.queryUnits(f.x, f.z, 12, (o) => {
      if (o.owner === this.pid && !o.d.worker) mine.push(o);
      else if (isPlayer(o.owner) && this.sim.isEnemy(this.pid, o.owner) && !o.d.worker) theirs.push(o);
    });
    for (const e of S.list) {
      if (e.kind === 'building' && !e.removed && e.d.attack && this.sim.isEnemy(this.pid, e.owner) && rectDist(f.x, f.z, e.fp) < e.d.attack.range + 4) theirs.push(e);
    }
    if (!theirs.length) return false;
    return armyPower(mine) < armyPower(theirs) * this.cfg.retreat;
  }
  // strength of the enemy army plus the towers guarding the target (with more players: only the target's owner)
  enemyPower(tgt) {
    const S = this.sim, foes = [];
    for (const e of S.list) {
      if (e.removed || !isPlayer(e.owner) || !this.sim.isEnemy(this.pid, e.owner) || (tgt && e.owner !== tgt.owner)) continue;
      if (e.kind === 'unit' && !e.dead && !e.d.worker) foes.push(e);
      else if (tgt && e.kind === 'building' && e.d.attack && Math.hypot(e.x - tgt.x, e.z - tgt.z) < 14) foes.push(e);
    }
    return armyPower(foes);
  }
  liveCamps() {
    const S = this.sim, out = new Map();
    for (const e of S.list) {
      if (e.kind !== 'unit' || e.dead || e.removed || e.owner !== NEUTRAL || e.camp === undefined) continue;
      const c = S.map.camps[e.camp];
      if (!out.has(e.camp)) out.set(e.camp, { index: e.camp, x: c.x, z: c.z, strength: 0, units: [] });
      const cc = out.get(e.camp);
      cc.strength += e.maxHp / 250;
      cc.units.push(e);
    }
    // the dragon's fire breath and its flight are worth more than its plain numbers say
    for (const c of out.values()) c.power = armyPower(c.units) * (c.units.some((u) => u.type === 'dragon' || u.type === 'dragonsky') ? 4 : 1);
    return [...out.values()];
  }
  // the enemy wonder to go for (#59): from its first stone; the one that wins first (finished), else the furthest along
  enemyWonder() {
    let best = null, bk = Infinity;
    for (const e of this.sim.list) {
      if (e.kind !== 'building' || !e.d.wonder || e.removed || !this.sim.isEnemy(this.pid, e.owner)) continue;
      const k = e.progress >= 1 ? e.wonderAt : 1e6 + (1 - e.progress) * 1000;
      if (k < bk) { bk = k; best = e; }
    }
    return best;
  }
  enemyTarget() {
    const S = this.sim, T = this.target;
    if (T && !T.dead && !T.removed) return T;
    const w = this.enemyWonder();
    if (w) return w;
    let best = null, bd = 1e9;
    const k = this.keep || S.map.starts[pidSeat(this.pid)];
    for (const e of S.list) {
      if (e.removed || e.kind !== 'building' || !this.sim.isEnemy(this.pid, e.owner) || !isPlayer(e.owner)) continue;
      const d = Math.hypot(e.x - k.x, e.z - k.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
}
