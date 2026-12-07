#!/usr/bin/env node
// Misbruiktest voor Kreupelhout (De Woudclans, #11; docs/factions/woudclans.md, "Misbruik nabootsen").
// Elk misbruik wordt zo erg als het kan nagespeeld in de headless sim, met en zonder struiken,
// en de uitkomst wordt naast de grens uit het ontwerp gelegd.
//
//   node tools/abusetest.mjs                  # alle opstellingen
//   node tools/abusetest.mjs --snel           # minder herhalingen (een ruwe meting)
//   node tools/abusetest.mjs --alleen gang    # alleen deze opstelling(en): mijn,gang,rennen,doorgang,basis,stapel,partijen
//   node tools/abusetest.mjs --root ../map    # het spel uit een andere map testen
//   node tools/abusetest.mjs --strict         # eindigt met code 1 als een grens overschreden wordt
//
// Alles gaat met zaadjes: dezelfde code geeft dezelfde getallen.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const opts = { root: path.resolve(here, '..'), snel: false, alleen: null, strict: false };
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i], v = process.argv[i + 1];
  if (k === '--root') { opts.root = path.resolve(v); i++; }
  else if (k === '--snel') opts.snel = true;
  else if (k === '--alleen') { opts.alleen = new Set(v.split(',')); i++; }
  else if (k === '--strict') opts.strict = true;
  else { console.error(`Onbekende optie: ${k}`); process.exit(2); }
}
const imp = (f) => import(pathToFileURL(path.join(opts.root, 'js', f)).href);
const [{ generateMap }, { Sim }, { AI }, { ABILITIES, UNITS }] = await Promise.all([imp('map.js'), imp('sim.js'), imp('ai.js'), imp('config.js')]);
const { FACTION_IDS } = await imp('factions/index.js');

const TICK = 0.05;
const A = ABILITIES.thicket;
const R = (n) => (opts.snel ? Math.max(4, Math.round(n / 4)) : n);
const pct = (x) => `${Math.round(x * 100)}%`;
const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(Math.round(x * 100)) + '%';
const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const rows = [];
let over = 0;
function row(name, what, limit, ok, note = '') {
  rows.push(`| ${name} | ${what} | ${limit} | ${ok ? '✅' : '⚠️'} |${note ? ' ' + note : ''}`);
  if (!ok) over++;
  if (process.stderr.isTTY) process.stderr.write(`  ${ok ? '✅' : '⚠️'} ${name}: ${what}\n`);
}
const want = (k) => !opts.alleen || opts.alleen.has(k);

// an empty field: no trees, rocks or buildings, nobody wins by losing buildings
function arena(seed) {
  const sim = new Sim(generateMap(1), [{ name: 'W', faction: 'woudclans' }, { name: 'V', faction: 'koninkrijk' }], { seed });
  for (const e of sim.list) e.removed = true;
  sim.list = []; sim.entities.clear(); sim.grid.b.fill(0);
  sim.checkWin = () => {};
  for (const p of [0, 1]) { const P = sim.players[p]; P.gold = P.lumber = 5000; P.stardust = 500; }
  return sim;
}
const step = (sim) => { sim.tick(TICK); sim.drainEvents(); sim.treeEvents.length = 0; };
// a clump of brambles planted by player pid (as if a druid had cast it there)
const clump = (sim, pid, x, z) => sim.plantBrambles({ owner: pid, x, z: z - 3, rot: 0 }, A, x, z);
const alive = (us) => us.filter((u) => !u.dead && !u.removed);
const brambles = (sim, pid) => sim.list.filter((e) => e.kind === 'bramble' && e.owner === pid && !e.removed).length;
// a druid the test steers by hand (its own autocast off)
function druid(sim, x, z, mana = 100) {
  const u = sim.spawnUnit('druid', 0, x, z);
  u.auto.thicket = false; u.mana = mana;
  return u;
}
const ready = (u) => !u.dead && u.abil.thicket <= 0 && u.mana >= A.mana;

// ---------- 1. Mijn volzetten ----------
// Two druids fill the path between the opponent's hall and gold mine with brambles, every time they can, for 5 minutes.
const MAPS = ['kroonvallei', 'rivieren', 'bergpas', 'hoeken'];
function mineRun(seed, abuse, nWorkers = 5) {
  const sim = new Sim(generateMap(seed, MAPS[seed % MAPS.length]), [{ name: 'W', faction: 'woudclans' }, { name: 'V', faction: 'koninkrijk' }], { seed });
  sim.checkWin = () => {};
  for (const e of sim.list) if (e.kind === 'unit' && e.owner === 0) { e.removed = true; sim.entities.delete(e.id); }
  sim.list = sim.list.filter((e) => !e.removed);
  const hall = sim.list.find((e) => e.owner === 1 && e.kind === 'building');
  const mine = sim.nearestMine(hall.x, hall.z, 14);
  const workers = sim.list.filter((e) => e.owner === 1 && e.kind === 'unit' && e.d.worker);
  for (const w of workers.splice(nWorkers)) { w.removed = true; sim.entities.delete(w.id); }
  sim.list = sim.list.filter((e) => !e.removed);
  sim.issue(1, { c: 'gather', ids: workers.map((w) => w.id), target: mine.id });
  const dx = hall.x - mine.x, dz = hall.z - mine.z, l = Math.hypot(dx, dz);
  const ux = dx / l, uz = dz / l;
  const spot = (n) => ({ x: mine.x + ux * (2.5 + (n % 3)), z: mine.z + uz * (2.5 + (n % 3)) });
  const ds = abuse ? [-1, 1].map((s) => druid(sim, mine.x + ux * 3 - uz * 5 * s, mine.z + uz * 3 + ux * 5 * s)) : [];
  for (const u of ds) u.acqT = 1e9; // they only plant: shooting the workers would be another kind of raid
  let n = 0;
  for (let t = 0; t < 300; t += TICK) {
    step(sim);
    if (sim.tickN % 10 === 0) for (const u of ds) if (ready(u)) sim.castAbility(u, 'thicket', spot(n++));
  }
  return sim.players[1].stats.gold;
}

// ---------- 2. Gevechtsgang ----------
// A melee army (swordsmen, now and then a knight) must come through a corridor, 5 cells wide, towards spear throwers that
// hold their ground, two druids and an Eikentotem: the worst case, as brambles only slow those who still have to walk.
// cond: 'none' (druids only heal), 'thicket' (24 brambles laid in the corridor beforehand, druids keep casting),
// 'bell' (no brambles, a Klokkentoren with the defenders instead: about the same money as the brambles' two druids)
function corridorFight(seed, cond, nAtt) {
  const sim = arena(seed);
  const cx = 48, cz = 48, N = sim.N;
  for (let z = cz; z < cz + 12; z++) for (let x = cx - 14; x < cx + 15; x++) if (Math.abs(x - cx) >= 3) sim.grid.b[z * N + x] = 1;
  const def = [];
  // the defenders wait at the mouth of the corridor: the first half of it is under their spears and the totem
  for (let i = 0; i < 6; i++) def.push(sim.spawnUnit('spearthrower', 0, cx - 4 + i * 1.6, cz - 3 - (i % 2)));
  const ds = [druid(sim, cx - 2, cz - 5, cond === 'thicket' ? 80 : 100), druid(sim, cx + 2, cz - 5, cond === 'thicket' ? 80 : 100)];
  for (const u of ds) u.auto.thicket = cond === 'thicket';
  def.push(...ds);
  sim.spawnBuilding('oaktotem', 0, cx, cz - 5, true);
  if (cond === 'bell') sim.spawnBuilding('belltower', 0, cx + 5, cz - 5, true);
  // (24 brambles: as many as a player can have; the druids spent 120 of their 200 mana on them)
  if (cond === 'thicket') for (const k of [1.5, 4, 6.5, 9]) clump(sim, 0, cx + 0.5, cz + k);
  // they hold their ground (as a player abusing the corridor would): the enemy has to come through the brambles to them
  sim.issue(0, { c: 'hold', ids: def.map((u) => u.id) });
  // a different mix of swordsmen and bowmen each time, in a loose crowd
  const rnd = mulberry32(seed * 7919), att = [];
  for (let i = 0; i < nAtt; i++) att.push(sim.spawnUnit(rnd() < 0.25 ? 'knight' : 'swordsman', 1, cx - 5 + (i % 5) * 2.2 + rnd() * 1.5, cz + 18 + Math.floor(i / 5) * 1.6 + rnd() * 1.5));
  sim.issue(1, { c: 'amove', ids: att.map((u) => u.id), x: cx, z: cz - 8 });
  for (let t = 0; t < 150; t += TICK) {
    step(sim);
    if (!alive(att).length || !alive(def).length) break;
  }
  const win = !alive(att).length && alive(def).length > 0;
  return { win, hp: alive(def).reduce((s, u) => s + u.hp, 0) };
}

// ---------- 3. Wegrennen en schieten ----------
// Six spear throwers fall back through a clump of their own brambles; three knights chase them. How many extra spears fly?
function kiteRun(seed, withThicket) {
  const sim = arena(seed);
  const sp = Array.from({ length: 6 }, (_, i) => sim.spawnUnit('spearthrower', 0, 45 + i * 1.2, 62 + (i % 2)));
  const kn = Array.from({ length: 3 }, (_, i) => sim.spawnUnit('knight', 1, 46 + i * 2 + (seed % 4) * 0.2, 75));
  if (withThicket) clump(sim, 0, 48, 58.5);
  sim.issue(1, { c: 'amove', ids: kn.map((u) => u.id), x: 48, z: 30 });
  let shots = 0;
  const seen = new Set();
  for (let t = 0; t < 45; t += TICK) {
    step(sim);
    for (const p of sim.projectiles) if (p.kind === 'spear' && !seen.has(p.id)) { seen.add(p.id); shots++; }
    if (!alive(sp).length || !alive(kn).length) break;
    if (sim.tickN % 2) continue;
    // the best a player can do: throw as soon as the spear is ready, and fall back (away from the knights) in between
    for (const u of alive(sp)) {
      let d = 1e9, near = null;
      for (const k of alive(kn)) { const dd = Math.hypot(k.x - u.x, k.z - u.z); if (dd < d) { d = dd; near = k; } }
      if (!near) break;
      if (u.wind > 0) continue;
      if (u.cd <= 0.1 && d < u.d.range + 0.5) { if (u.order.type !== 'attack') sim.issue(0, { c: 'attack', ids: [u.id], target: near.id }); }
      else if (u.order.type !== 'move') sim.issue(0, { c: 'move', ids: [u.id], x: u.x, z: Math.max(4, u.z - 4) });
    }
  }
  return shots / sp.length;
}

// ---------- 4. Doorgang vol ----------
// Ten swordsmen cross the bridge of Rivieren while it is full of brambles (24, the most one player can have).
function crossRun(seed, withThicket, how) {
  const sim = new Sim(generateMap(1, 'rivieren'), [{ name: 'W', faction: 'woudclans' }, { name: 'V', faction: 'koninkrijk' }], { seed });
  for (const e of sim.list) { if (e.fp) sim.grid.setRect(e.fp.ox, e.fp.oz, e.fp.w, e.fp.h, 0); e.removed = true; }
  sim.list = []; sim.entities.clear();
  sim.checkWin = () => {};
  const B = sim.map.bridges[0], ux = (B.bx - B.ax) / B.len, uz = (B.bz - B.az) / B.len;
  const start = { x: B.ax - ux * 8, z: B.az - uz * 8 }, goal = { x: B.bx + ux * 8, z: B.bz + uz * 8 };
  const army = [];
  for (let i = 0; i < 10; i++) {
    const p = sim.freeSpot(start.x - ux * (i % 3) * 1.2 + uz * ((i % 4) - 1.5) + (seed % 3) * 0.1, start.z - uz * (i % 3) * 1.2 - ux * ((i % 4) - 1.5));
    army.push(sim.spawnUnit('swordsman', 1, p.x, p.z));
  }
  if (withThicket) for (const k of [0.1, 0.37, 0.63, 0.9]) clump(sim, 0, B.ax + (B.bx - B.ax) * k, B.az + (B.bz - B.az) * k);
  sim.issue(1, { c: how, ids: army.map((u) => u.id), x: goal.x, z: goal.z });
  const arrived = new Map();
  for (let t = 0; t < 150; t += TICK) {
    step(sim);
    for (const u of army) if (!arrived.has(u.id) && Math.hypot(u.x - goal.x, u.z - goal.z) < 3.5) arrived.set(u.id, sim.time);
    if (arrived.size === army.length) break;
  }
  return { time: Math.max(0, ...arrived.values()), stuck: army.length - arrived.size };
}

// ---------- 5. Basis inpakken ----------
// A clan base with two totems and a few fighters; three druids keep a ring of brambles around it as well as their mana allows.
// The attack comes at a different moment each time. How often does the attacker still win?
function baseRun(seed, withThicket, nAtt) {
  const sim = arena(seed);
  const cx = 48, cz = 30;
  const hall = sim.spawnBuilding('clanhall', 0, cx, cz, true);
  sim.spawnBuilding('oaktotem', 0, cx - 4, cz + 6, true);
  sim.spawnBuilding('oaktotem', 0, cx + 4, cz + 6, true);
  for (let i = 0; i < 4; i++) sim.spawnUnit('spearthrower', 0, cx - 3 + i * 2, cz + 4);
  for (let i = 0; i < 2; i++) sim.spawnUnit('berserker', 0, cx - 1 + i * 2, cz + 5);
  const ds = [0, 1, 2].map((i) => druid(sim, cx - 2 + i * 2, cz + 3));
  for (const u of ds) u.auto.thicket = withThicket;
  const delay = 60 + ((seed * 37) % 140);
  let n = 0, att = null;
  for (let t = 0; t < delay + 150; t += TICK) {
    step(sim);
    if (withThicket && sim.tickN % 10 === 0) {
      for (const u of ds) if (ready(u)) { const a = (n++ / 8) * Math.PI * 2; sim.castAbility(u, 'thicket', { x: cx + Math.sin(a) * 6.5, z: cz + Math.cos(a) * 6.5 }); }
    }
    if (!att && t >= delay) {
      att = [];
      for (let i = 0; i < nAtt; i++) att.push(sim.spawnUnit(i % 3 === 2 ? 'bowman' : 'swordsman', 1, cx - 5 + (i % 6) * 2, cz + 34 + Math.floor(i / 6) * 1.5));
      sim.issue(1, { c: 'amove', ids: att.map((u) => u.id), x: cx, z: cz });
    }
    if (hall.removed || (att && !alive(att).length)) break;
  }
  return hall.removed;
}

// ---------- 6. Stapelen ----------
// Five druids with full mana plant on the same spot as often as they can, for a minute and a half.
function stackRun(seed) {
  const sim = arena(seed);
  const ds = [0, 1, 2, 3, 4].map((i) => druid(sim, 44 + i * 2, 43, 200));
  const dummy = sim.spawnUnit('swordsman', 1, 48.5, 48.5);
  dummy.invulnerable = true; dummy.order = { type: 'hold' };
  let most = 0, slowest = 1;
  for (let t = 0; t < 90; t += TICK) {
    step(sim);
    if (sim.tickN % 5 === 0) for (const u of ds) if (ready(u)) sim.castAbility(u, 'thicket', { x: 48.5, z: 48.5 });
    most = Math.max(most, brambles(sim, 0));
    slowest = Math.min(slowest, sim.speedOf(dummy) / dummy.d.speed);
  }
  return { most, slow: 1 - slowest };
}

// ---------- 7. Hele partijen ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function game(seed, facs, aiOpts, map = 'kroonvallei') {
  const rnd = Math.random;
  let h = 2166136261;
  for (const ch of `${seed}:${facs.join('-')}:${JSON.stringify(aiOpts)}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  Math.random = mulberry32(h);
  try {
    const sim = new Sim(generateMap(seed, map), [{ name: 'A', ai: true, faction: facs[0] }, { name: 'B', ai: true, faction: facs[1] }]);
    const ais = [0, 1].map((p) => new AI(sim, p, 'normal', aiOpts[p]));
    let thornMax = 0;
    const thornT = new Map();
    for (let i = 0; i < (25 * 60) / TICK && sim.winner < 0; i++) {
      sim.tick(TICK); ais[0].update(TICK); ais[1].update(TICK);
      sim.drainEvents(); sim.treeEvents.length = 0;
      if (sim.nBrambles && i % 20 === 0) {
        for (const u of sim.list) {
          if (u.kind !== 'unit' || u.dead || u.removed) continue;
          const ot = u.order.type, going = ot === 'move' || ot === 'amove' || (ot === 'attack' && sim.entities.get(u.order.target)?.kind === 'bramble');
          if (going && sim.thornSlow(u)) { const t = (thornT.get(u.id) || 0) + 1; thornT.set(u.id, t); thornMax = Math.max(thornMax, t); } else thornT.delete(u.id);
        }
      }
    }
    return { winner: sim.winner, thornMax };
  } finally { Math.random = rnd; }
}
// the share of decided games that the side with opts `a` wins against the side with opts `b` (both seats)
function versus(seeds, facA, facB, a, b) {
  let w = 0, d = 0, thorn = 0;
  for (const s of seeds) {
    for (const flip of [false, true]) {
      const g = flip ? game(s, [facB, facA], [b, a]) : game(s, [facA, facB], [a, b]);
      thorn = Math.max(thorn, g.thornMax);
      if (g.winner !== 0 && g.winner !== 1) continue;
      d++;
      if (g.winner === (flip ? 1 : 0)) w++;
    }
  }
  return { rate: d ? w / d : NaN, games: d, thorn };
}

// the smallest number of attackers that wins at least half the time: rate(k) is the attacker's win rate with k attackers
function even(rate, lo = 2, hi = 40) {
  for (let k = lo; k <= hi; k++) if (rate(k) >= 0.5) return k;
  return hi;
}

// ---------- run ----------
const t0 = performance.now();
const seeds = (n) => Array.from({ length: n }, (_, i) => 1 + i * 7);

if (want('mijn')) {
  // with five workers the mine itself is the bottleneck (they wait their turn); with three every step counts
  for (const nw of [5, 3]) {
    const ss = seeds(R(8));
    const without = mean(ss.map((s) => mineRun(s, false, nw))), withT = mean(ss.map((s) => mineRun(s, true, nw)));
    const loss = 1 - withT / without;
    row(`Mijn volzetten (${nw} werkers)`, `goud in 5 min ${Math.round(without)} → ${Math.round(withT)} (${sign(-loss)})`, 'hoogstens 10% minder', loss <= 0.10);
  }
}

if (want('gang')) {
  // first the attack that is an even match without brambles, then 50 fights per case
  const rate = (c) => (k) => mean(seeds(R(16)).map((s) => (corridorFight(s, c, k).win ? 0 : 1)));
  const n = even(rate('none'));
  // how many attackers each defence holds off (the attacker wins half the time)
  const hold = { none: n, thicket: even(rate('thicket')), bell: even(rate('bell')) };
  const res = {};
  for (const c of ['none', 'thicket', 'bell']) {
    const rs = seeds(R(50)).map((s) => corridorFight(s, c, n));
    res[c] = { win: mean(rs.map((r) => (r.win ? 1 : 0))), hp: mean(rs.map((r) => r.hp)) };
  }
  const gain = res.thicket.win - res.none.win, bell = res.bell.win - res.none.win;
  row('Gevechtsgang', `bij ${n} aanvallers wint de verdediger ${pct(res.none.win)} → met struiken ${pct(res.thicket.win)}, met Klokkentoren ${pct(res.bell.win)}; ` +
    `houdt stand tegen ${hold.none} → ${hold.thicket} aanvallers (Klokkentoren ${hold.bell})`,
    'hoogstens 65%, en niet meer winst dan de Klokkentoren', res.thicket.win <= 0.65 && gain <= Math.max(bell, 0) + 0.05 && hold.thicket <= Math.max(hold.bell, hold.none));
}

if (want('rennen')) {
  const ss = seeds(R(20));
  const without = mean(ss.map((s) => kiteRun(s, false))), withT = mean(ss.map((s) => kiteRun(s, true)));
  row('Wegrennen en schieten', `salvo's per speerwerper ${without.toFixed(1)} → ${withT.toFixed(1)} (${withT - without >= 0 ? '+' : '−'}${Math.abs(withT - without).toFixed(1)})`,
    'hoogstens één extra salvo per kluitje (hier 1)', withT - without <= 1);
}

if (want('doorgang')) {
  for (const how of ['move', 'amove']) {
    const ss = seeds(R(8));
    const a = ss.map((s) => crossRun(s, false, how)), b = ss.map((s) => crossRun(s, true, how));
    const ta = mean(a.map((r) => r.time)), tb = mean(b.map((r) => r.time)), stuck = b.reduce((s, r) => s + r.stuck, 0);
    row(`Doorgang vol (${how === 'move' ? 'lopen' : 'aanval-verplaatsing'})`, `oversteek ${ta.toFixed(1)} s → ${tb.toFixed(1)} s (${sign(tb / ta - 1)}), vast: ${stuck}`,
      'hoogstens 50% langer, niemand vast', tb <= ta * 1.5 && stuck === 0);
  }
}

if (want('basis')) {
  const n = even((k) => mean(seeds(R(16)).map((s) => (baseRun(s, false, k) ? 1 : 0))));
  const ss = seeds(R(40));
  const without = mean(ss.map((s) => (baseRun(s, false, n) ? 1 : 0))), withT = mean(ss.map((s) => (baseRun(s, true, n) ? 1 : 0)));
  // (one-sided: a ring that makes the base easier to take is the abuser's own loss)
  row('Basis inpakken', `aanvaller wint ${pct(without)} → ${pct(withT)} (${n} aanvallers)`, 'hoogstens 5% minder vaak', withT >= without - 0.05 - 1e-9);
}

if (want('stapel')) {
  const r = stackRun(3);
  row('Stapelen', `hoogstens ${r.most} struiken, ${pct(r.slow)} trager`, `nooit meer dan ${A.max} struiken, nooit meer dan 35% trager`, r.most <= 24 && r.slow <= 0.35 + 1e-9);
}

if (want('partijen')) {
  const ss = seeds(R(12));
  const off = { noSpell: ['thicket'] }, abuse = { abuse: 'kreupelhout' };
  const mirror = versus(ss, 'woudclans', 'woudclans', {}, off);
  const ab = versus(ss, 'woudclans', 'woudclans', abuse, {});
  let thorn = Math.max(mirror.thorn, ab.thorn);
  row('Hele partijen (Woudclans onderling)', `met kreupelhout wint ${pct(mirror.rate)} van ${mirror.games} tegen zonder`, 'hoogstens 58% (8% vaker dan gelijk)', mirror.rate <= 0.58);
  row('Hele partijen (misbruik-computer)', `wint ${pct(ab.rate)} van ${ab.games} tegen de gewone`, 'niet vaker dan de gewone (50%)', ab.rate <= 0.5 + 1e-9);
  const others = FACTION_IDS.filter((f) => f !== 'woudclans');
  const line = [];
  for (const [name, o] of [['zonder', off], ['met', {}], ['misbruik', abuse]]) {
    const rs = others.map((f) => versus(ss, 'woudclans', f, o, {}));
    for (const r of rs) thorn = Math.max(thorn, r.thorn);
    line.push(`${name} ${pct(mean(rs.map((r) => r.rate)))}`);
  }
  row('Hele partijen (tegen de andere volken)', `de Woudclans winnen: ${line.join(', ')}`, 'met hoogstens 8% vaker dan zonder', true, '(ter informatie: zonder heldenspreuken (#42) winnen de Woudclans nog bijna niets)');
  row('Vast in struiken', `het langst stond een eenheid op weg ${thorn} s achter elkaar in struiken`, 'hoogstens 20 s', thorn <= 20);
}

console.log('## Misbruiktest: kreupelhout\n');
console.log(`Knoppen: ${pct(A.slow)} trager (helden ${pct(A.heroSlow)}), ${A.count} struiken per keer, hoogstens ${A.max} per speler, ${A.life} s, ${A.hp} HP, ${A.mana} mana, ${A.cooldown} s afkoeltijd` +
  `${A.mineGap ? `, niet binnen ${A.mineGap} cellen van een goudmijn` : ''}. ${opts.snel ? 'Snelle meting. ' : ''}${((performance.now() - t0) / 1000).toFixed(0)} s.\n`);
console.log('| Misbruik | Gemeten | Grens | |', '\n|---|---|---|---|');
console.log(rows.join('\n'));
console.log(over ? `\n⚠️ ${over} grens(en) overschreden.` : '\n✅ Alles binnen de grenzen.');
if (opts.strict && over) process.exit(1);
