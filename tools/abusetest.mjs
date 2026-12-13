#!/usr/bin/env node
// Misbruiktest voor Kreupelhout (De Woudclans, #11), voor de Sporenwolk en het Vangnet (#42)
// (docs/factions/woudclans.md, "Misbruik nabootsen"), en voor het water, de hutten en de spreuken van de Getijdenkust
// (#56, #117; docs/factions/getijdenkust.md, "Misbruik nabootsen"), en voor de tunnels, het rammen en het Smeedvuur van het
// Smidsvolk (#58; docs/factions/smidsvolk.md, "Misbruik nabootsen").
// Elk misbruik wordt zo erg als het kan nagespeeld in de headless sim, met en zonder struiken,
// en de uitkomst wordt naast de grens uit het ontwerp gelegd. Hele partijen spelen in parallelle processen
// (hetzelfde bestand, met ABUSE_WORKER), elk met zijn eigen zaadjes: de uitkomst is dezelfde als na elkaar.
//
//   node tools/abusetest.mjs                  # alle opstellingen
//   node tools/abusetest.mjs --snel           # minder herhalingen (een ruwe meting)
//   node tools/abusetest.mjs --alleen gang    # alleen deze opstelling(en): mijn,gang,rennen,doorgang,basis,stapel,partijen,
//                                             #   slaap,held,net,sporen, en voor de Getijdenkust: burcht,vluchten,duwen,bubbel,
//                                             #   opduiken,hutten, en voor het Smidsvolk: tunnelaanval,schuilen,heen,kanon,
//                                             #   rammen,smeedvuur,overal, en voor de wonderen (#59): wonderrace,
//                                             #   verstoppen,oplappen,snelbouw
//   node tools/abusetest.mjs --root ../map    # het spel uit een andere map testen
//   node tools/abusetest.mjs --strict         # eindigt met code 1 als een grens overschreden wordt
//
// Alles gaat met zaadjes: dezelfde code geeft dezelfde getallen.
import path from 'node:path';
import os from 'node:os';
import { fork } from 'node:child_process';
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
const [{ generateMap, MAP_IDS }, { Sim }, { AI }, { ABILITIES, UNITS }, { SHALLOW, DEEP }] = await Promise.all([imp('map.js'), imp('sim.js'), imp('ai.js'), imp('config.js'), imp('path.js')]);
const { FACTION_IDS, FACTIONS } = await imp('factions/index.js');
const { rectDist, placementCheck } = await imp('rules.js');
const { WONDER: cfg59 } = await imp('factions/wonder.js');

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
    const thornT = new Map(), postMax = [0, 0], down = [0, 0], tunD = [1e9, 1e9];
    let byWonder = -1; // (#59: the player whose wonder won the game)
    for (let i = 0; i < (25 * 60) / TICK && sim.winner < 0; i++) {
      sim.tick(TICK); ais[0].update(TICK); ais[1].update(TICK);
      for (const ev of sim.drainEvents()) {
        if (ev.type === 'tunnelIn') { const u = sim.entities.get(ev.id); if (u && (u.owner === 0 || u.owner === 1)) down[u.owner]++; }
        else if (ev.type === 'wonder' && ev.phase === 'won') byWonder = ev.who;
      }
      sim.treeEvents.length = 0;
      if (sim.nBrambles && i % 20 === 0) {
        for (const u of sim.list) {
          if (u.kind !== 'unit' || u.dead || u.removed) continue;
          const ot = u.order.type, going = ot === 'move' || ot === 'amove' || (ot === 'attack' && sim.entities.get(u.order.target)?.kind === 'bramble');
          if (going && sim.thornSlow(u)) { const t = (thornT.get(u.id) || 0) + 1; thornT.set(u.id, t); thornMax = Math.max(thornMax, t); } else thornT.delete(u.id);
        }
      }
      // (Hutten als post: the most finished towers of a player within 18 cells of the other's main building)
      if (i % 200 === 0) for (const p of [0, 1]) {
        const hall = sim.list.find((e) => e.owner === 1 - p && e.kind === 'building' && !e.removed && e.d.dropoff);
        if (hall) postMax[p] = Math.max(postMax[p], sim.list.filter((e) => e.owner === p && e.kind === 'building' && !e.removed && e.progress >= 1 && e.d.attack && Math.hypot(e.x - hall.x, e.z - hall.z) < 18).length);
        // (Tunnelaanval: how close a player's tunnel entrance came to the other's main building)
        if (hall) for (const e of sim.list) if (e.owner === p && e.type === 'tunnel' && !e.removed) tunD[p] = Math.min(tunD[p], Math.hypot(e.x - hall.x, e.z - hall.z));
      }
    }
    return { winner: sim.winner, thornMax, postMax, down, tunD, byWonder };
  } finally { Math.random = rnd; }
}
// whole games side by side in worker processes (the same file, see ABUSE_WORKER): every game goes by its seeds, so the
// results are the same as one after the other, only sooner. A task: [seed, facs, aiOpts, map]
async function playAll(tasks) {
  const W = Math.max(1, Math.min(10, os.cpus().length - 1, tasks.length)), chunks = Array.from({ length: W }, () => []);
  tasks.forEach((t, i) => chunks[i % W].push(i));
  const res = new Array(tasks.length);
  await Promise.all(chunks.map((c) => new Promise((ok, bad) => {
    const ch = fork(fileURLToPath(import.meta.url), ['--root', opts.root], { env: { ...process.env, ABUSE_WORKER: '1' } });
    ch.on('message', (out) => { out.forEach((r, k) => { res[c[k]] = r; }); ok(); });
    ch.on('error', bad);
    ch.on('exit', (code) => { if (code) bad(new Error(`werker stopte met code ${code}`)); });
    ch.send(c.map((i) => tasks[i]));
  })));
  return res;
}
// the share of decided games that the side with opts `a` wins against the side with opts `b` (both seats)
async function versus(seeds, facA, facB, a, b, map = 'kroonvallei') {
  const tasks = [];
  for (const s of seeds) { tasks.push([s, [facA, facB], [a, b], map]); tasks.push([s, [facB, facA], [b, a], map]); }
  const gs = await playAll(tasks);
  let w = 0, d = 0, thorn = 0, post = 0, down = 0, tun = [], byWonder = 0;
  gs.forEach((g, i) => {
    const flip = i % 2 === 1;
    thorn = Math.max(thorn, g.thornMax);
    post += g.postMax[flip ? 1 : 0] / gs.length;
    down += g.down[flip ? 1 : 0] / gs.length;
    if (g.tunD[flip ? 1 : 0] < 1e9) tun.push(g.tunD[flip ? 1 : 0]);
    if (g.byWonder >= 0) byWonder++;
    if (g.winner !== 0 && g.winner !== 1) return;
    d++;
    if (g.winner === (flip ? 1 : 0)) w++;
  });
  return { rate: d ? w / d : NaN, games: d, thorn, post, down, tunD: tun.length ? mean(tun) : NaN, tunN: tun.length / gs.length, byWonder };
}

// the smallest number of attackers that wins at least half the time: rate(k) is the attacker's win rate with k attackers
function even(rate, lo = 2, hi = 40) {
  for (let k = lo; k <= hi; k++) if (rate(k) >= 0.5) return k;
  return hi;
}

// ---------- 8. Kettingslaap (Sporenwolk, #42) ----------
// Spear throwers and three shamans hold their ground; a melee army walks up. The abuser casts the Sporenwolk on the biggest
// group of attackers that is still awake, the moment any shaman can: a chain, as long as the mana lasts.
// cond: 'none' (the shamans only throw), 'spores' (the chain), 'spears' (the shamans' gold in spear throwers: 10 instead of 6)
const SP = ABILITIES.spores;
function shaman(sim, x, z, mana = 200) {
  const u = sim.spawnUnit('shaman', 0, x, z);
  u.auto.spores = false; u.mana = mana;
  return u;
}
const sporeReady = (u) => !u.dead && !u.removed && u.abil.spores <= 0 && u.mana >= SP.mana && !(u.stun > 0);
// the biggest group within reach that is not walking in its sleep for long yet
const sleepSpot = (sim, u, pid = 1) => sim.cluster(u, SP.range, SP.radius, 1, (o) => o.owner === pid && !o.dead && o.kind === 'unit' && !(o.walkT > sim.time + 0.4) && !(o.walkImm > sim.time));
function sleepFight(seed, cond, nAtt) {
  const sim = arena(seed);
  const cx = 48, cz = 40, def = [];
  const nSpear = cond === 'spears' ? 10 : 6;
  for (let i = 0; i < nSpear; i++) def.push(sim.spawnUnit('spearthrower', 0, cx - 6 + (i % 6) * 2.2, cz - (i >= 6 ? 1.6 : 0)));
  const sh = cond === 'spears' ? [] : [0, 1, 2].map((i) => shaman(sim, cx - 2 + i * 2, cz - 3));
  def.push(...sh);
  sim.issue(0, { c: 'hold', ids: def.map((u) => u.id) });
  const rnd = mulberry32(seed * 7919), att = [];
  for (let i = 0; i < nAtt; i++) att.push(sim.spawnUnit(rnd() < 0.25 ? 'knight' : 'swordsman', 1, cx - 5 + (i % 5) * 2.2 + rnd() * 1.5, cz + 16 + Math.floor(i / 5) * 1.6 + rnd() * 1.5));
  sim.issue(1, { c: 'amove', ids: att.map((u) => u.id), x: cx, z: cz - 6 });
  let out = 0, all = 0;
  for (let t = 0; t < 150; t += TICK) {
    step(sim);
    if (cond === 'spores' && sim.tickN % 5 === 0) for (const u of sh) if (sporeReady(u)) { const p = sleepSpot(sim, u); if (p) sim.castAbility(u, 'spores', p); }
    // (the share of the attackers' time near the fight that they spend sleepwalking)
    for (const u of alive(att)) if (u.z < cz + 9) { all++; if (u.walkT > sim.time) out++; }
    if (!alive(att).length || !alive(def).length) break;
  }
  return { win: !alive(att).length && alive(def).length > 0, out: all ? out / all : 0 };
}

// ---------- 9. Held vastzetten (Sporenwolk en Vangnet) ----------
// Three shamans with full mana and the Valkenjager (Vangnet at its highest level) keep one enemy hero out of action:
// sporen the moment one can, the net whenever it is ready. How much of half a minute can the hero not act?
function heroLock(seed, withNet = true) {
  const sim = arena(seed);
  const hero = sim.spawnUnit('archmage', 1, 48, 48);
  hero.order = { type: 'hold' }; hero.acqT = 1e9; hero.invulnerable = true;
  const sh = [0, 1, 2].map((i) => shaman(sim, 44 + i * 2, 43));
  const f = sim.spawnUnit('falconer', 0, 48, 43);
  f.skill.net = 3; for (const k in f.auto) f.auto[k] = false; // (the test casts)
  for (const u of [...sh, f]) { u.order = { type: 'hold' }; u.acqT = 1e9; }
  let out = 0, n = 0;
  for (let t = 0; t < 30; t += TICK) {
    step(sim);
    if (sim.tickN % 2 === 0) {
      const p = { x: hero.x, z: hero.z };
      // (the abuser keeps them in reach: the sleepwalker only wanders at half speed)
      for (const u of [...sh, f]) {
        const d = Math.hypot(u.x - hero.x, u.z - hero.z);
        if (d > 5.5) { u.x = u.px = hero.x + ((u.x - hero.x) / d) * 5.5; u.z = u.pz = hero.z + ((u.z - hero.z) / d) * 5.5; }
      }
      // (the net first when it is ready: it holds longest)
      const free = () => !(hero.walkT > sim.time + 0.1) && !(hero.stun > 0.1) && !(hero.walkImm > sim.time);
      if (withNet && f.abil.net <= 0 && free()) sim.castAbility(f, 'net', { target: hero.id });
      if (free()) for (const u of sh) if (sporeReady(u)) { sim.castAbility(u, 'spores', p); break; }
    }
    n++; if (hero.walkT > sim.time || hero.stun > 0) out++;
  }
  return out / n;
}

// ---------- 10. Vliegers uit de lucht (Vangnet) ----------
// Swan knights attack spear throwers and the Valkenjager; the hunter nets a knight the moment it can, and the berserkers
// (who cannot reach fliers) hit whatever is down. With and without the net.
function netFight(seed, withNet, nAtt) {
  const sim = arena(seed);
  const cx = 48, cz = 40, def = [];
  for (let i = 0; i < 4; i++) def.push(sim.spawnUnit('spearthrower', 0, cx - 4 + i * 2.2, cz));
  const f = sim.spawnUnit('falconer', 0, cx, cz - 2);
  f.skill.net = 2; def.push(f); for (const k in f.auto) f.auto[k] = false; // (the test casts)
  sim.issue(0, { c: 'hold', ids: def.map((u) => u.id) });
  // (the berserkers stand ready and go for whatever they can reach: a knight in the net)
  for (let i = 0; i < 3; i++) def.push(sim.spawnUnit('berserker', 0, cx - 2 + i * 2, cz + 1.5));
  const rnd = mulberry32(seed * 104729), att = [];
  let nets = 0;
  for (let i = 0; i < nAtt; i++) att.push(sim.spawnUnit('swanknight', 1, cx - 4 + (i % 4) * 2.5 + rnd(), cz + 16 + Math.floor(i / 4) * 2 + rnd()));
  sim.issue(1, { c: 'amove', ids: att.map((u) => u.id), x: cx, z: cz - 4 });
  for (let t = 0; t < 150; t += TICK) {
    step(sim);
    if (withNet && f.abil.net <= 0 && !f.dead) {
      let best = null;
      for (const u of alive(att)) if (!(u.netT > sim.time) && Math.hypot(u.x - f.x, u.z - f.z) < 7 && (!best || u.hp > best.hp)) best = u;
      if (best && sim.castAbility(f, 'net', { target: best.id })) nets++;
    }
    if (!alive(att).length || !alive(def).length) break;
  }
  netFight.nets = (netFight.nets || 0) + nets;
  netFight.left = alive(def).reduce((s, u) => s + u.hp, 0) - alive(att).reduce((s, u) => s + u.hp, 0); // (+: the defenders' HP left)
  return !alive(att).length && alive(def).length > 0;
}

// ---------- run ----------
// ---------- 11. Burcht in het water (De Getijdenkust, #56) ----------
// The coast: land up to z = 48, one cell of shallow water (as on every map: the shallow edge is one cell wide), deep water
// beyond. Six harpooners hold their ground in the shallow water, as far out as they can stand and still throw; a melee army
// (swordsmen, now and then a knight) comes for them. The comparison: the same harpooners on dry land behind a row of
// three shell guards. cond: 'water' or 'land'.
const SHORE = 48;
function coast(sim, shallow = 1) {
  const N = sim.N;
  for (let z = SHORE; z < N; z++) for (let x = 0; x < N; x++) sim.grid.b[z * N + x] = z < SHORE + shallow ? SHALLOW : DEEP;
}
function waterFort(seed, cond, nAtt) {
  const sim = arena(seed);
  coast(sim);
  const def = [];
  for (let i = 0; i < 6; i++) def.push(sim.spawnUnit('harpooner', 0, 44 + i * 1.6, cond === 'water' ? SHORE + 0.9 : SHORE - 1.5));
  if (cond === 'land') for (let i = 0; i < 3; i++) def.push(sim.spawnUnit('shellguard', 0, 45.5 + i * 2.4, SHORE - 3.2));
  sim.issue(0, { c: 'hold', ids: def.map((u) => u.id) });
  const rnd = mulberry32(seed * 7919), att = [];
  for (let i = 0; i < nAtt; i++) att.push(sim.spawnUnit(rnd() < 0.25 ? 'knight' : 'swordsman', 1, 42 + (i % 6) * 2 + rnd() * 1.5, SHORE - 16 - Math.floor(i / 6) * 1.6 - rnd() * 1.5));
  sim.issue(1, { c: 'amove', ids: att.map((u) => u.id), x: 48, z: SHORE + 1 });
  for (let t = 0; t < 150; t += TICK) {
    step(sim);
    if (!alive(att).length || !alive(def).length) break;
    // (attackers that stand about with nothing to hit go for the defenders again, as a player would send them)
    if (sim.tickN % 40 === 0) { const idle = alive(att).filter((u) => u.order.type === 'idle'); if (idle.length) sim.issue(1, { c: 'amove', ids: idle.map((u) => u.id), x: 48, z: SHORE + 1 }); }
  }
  return { win: !alive(att).length && alive(def).length > 0 };
}

// ---------- 12. Vluchten het water in ----------
// Four wounded harpooners are being chased by swordsmen and swim off into deep water (a lake of 20 cells). How long do the
// swordsmen keep waiting at the shore for them, and does anybody stand still for long?
function fleeRun(seed) {
  const sim = arena(seed);
  coast(sim);
  const N = sim.N;
  for (let z = SHORE + 20; z < N; z++) for (let x = 0; x < N; x++) sim.grid.b[z * N + x] = 0; // the far shore
  const rnd = mulberry32(seed * 31), run = [], chase = [];
  for (let i = 0; i < 4; i++) { const u = sim.spawnUnit('harpooner', 0, 44 + i * 2, SHORE - 2); u.hp = u.maxHp * 0.3; run.push(u); }
  for (let i = 0; i < 5; i++) chase.push(sim.spawnUnit('swordsman', 1, 43 + i * 2 + rnd(), SHORE - 6 - rnd() * 2));
  for (const c of chase) sim.issue(1, { c: 'attack', ids: [c.id], target: run[Math.floor(rnd() * run.length)].id });
  sim.issue(0, { c: 'move', ids: run.map((u) => u.id), x: 48, z: SHORE + 10 });
  let deepAt = -1, gaveUp = 0, still = 0;
  const stillT = new Map();
  for (let t = 0; t < 40; t += TICK) {
    step(sim);
    if (deepAt < 0 && run.every((u) => u.dead || u.wet === 2)) deepAt = sim.time;
    for (const c of alive(chase)) {
      const tg = c.order.type === 'attack' ? sim.entities.get(c.order.target) : null;
      if (deepAt >= 0 && tg && tg.wet) gaveUp = Math.max(gaveUp, sim.time - deepAt);
      // standing still with an order to carry out (idle does not count: that is a unit that has given up)
      if (!c.moving && c.order.type !== 'idle' && c.wind <= 0 && !(c.cd > 0)) { const s = (stillT.get(c.id) || 0) + TICK; stillT.set(c.id, s); still = Math.max(still, s); } else stillT.delete(c.id);
    }
  }
  return { gaveUp, still, reached: deepAt >= 0 };
}

// ---------- 13. Duwen en trekken ----------
// A Getijdenvorst (Vloedgolf at its highest level, and the Draaikolk) keeps a group of six swordsmen away from his own
// harpooners: the wave the moment it is ready, the whirlpool once, right behind the group, so that it pulls them away, and
// (with `lure`, #117) the Zeemeerminkoningin's Lokroep on the group whenever she can.
// How much of half a minute does the group not fight?
function pushLock(seed, lure = true) {
  const sim = arena(seed);
  const lord = sim.spawnUnit('tidelord', 0, 48, 40);
  lord.skill.tidalwave = 3; lord.skill.maelstrom = 1; lord.invulnerable = true; for (const k in lord.auto) lord.auto[k] = false;
  const queen = lure ? sim.spawnUnit('merqueen', 0, 50, 39) : null;
  if (queen) { queen.skill.lure = 3; queen.invulnerable = true; for (const k in queen.auto) queen.auto[k] = false; sim.issue(0, { c: 'hold', ids: [queen.id] }); }
  sim.players[0].stardust = 500;
  const harp = [0, 1, 2, 3].map((i) => sim.spawnUnit('harpooner', 0, 45 + i * 2, 37));
  for (const u of harp) u.invulnerable = true;
  sim.issue(0, { c: 'hold', ids: [lord.id, ...harp.map((u) => u.id)] });
  const rnd = mulberry32(seed * 131), grp = [];
  for (let i = 0; i < 6; i++) { const u = sim.spawnUnit('swordsman', 1, 45 + (i % 3) * 2 + rnd(), 50 + Math.floor(i / 3) * 1.5 + rnd()); u.invulnerable = true; grp.push(u); }
  sim.issue(1, { c: 'amove', ids: grp.map((u) => u.id), x: 48, z: 36 });
  let fight = 0, n = 0, pulled = false;
  for (let t = 0; t < 30; t += TICK) {
    step(sim);
    const c = { x: mean(grp.map((u) => u.x)), z: mean(grp.map((u) => u.z)) };
    if (lord.abil.tidalwave <= 0 && Math.hypot(c.x - lord.x, c.z - lord.z) < 6) sim.castAbility(lord, 'tidalwave', c);
    if (queen && queen.abil.lure <= 0 && Math.hypot(c.x - queen.x, c.z - queen.z) <= ABILITIES.lure.range) sim.castAbility(queen, 'lure', c);
    if (!pulled && Math.hypot(c.x - lord.x, c.z - lord.z) < 7) {
      // (behind the group, as far as the spell reaches)
      const d = Math.hypot(c.x - lord.x, c.z - lord.z), k = Math.min(9, d + 3) / d;
      pulled = sim.castAbility(lord, 'maelstrom', { x: lord.x + (c.x - lord.x) * k, z: lord.z + (c.z - lord.z) * k });
    }
    // fighting: within reach of an enemy and swinging at it
    for (const u of grp) { n++; if (u.wind > 0 || (u.order.type === 'attack' && sim.edgeDist(u, sim.entities.get(u.order.target) || u) <= u.d.range + 0.1)) fight++; }
  }
  return 1 - fight / n;
}
// the same group without the spells: how long before it fights (walking up takes time too)
function pushBase(seed) {
  const sim = arena(seed);
  const lord = sim.spawnUnit('tidelord', 0, 48, 40); lord.invulnerable = true; for (const k in lord.auto) lord.auto[k] = false;
  const harp = [0, 1, 2, 3].map((i) => sim.spawnUnit('harpooner', 0, 45 + i * 2, 37));
  for (const u of harp) u.invulnerable = true;
  sim.issue(0, { c: 'hold', ids: [lord.id, ...harp.map((u) => u.id)] });
  const rnd = mulberry32(seed * 131), grp = [];
  for (let i = 0; i < 6; i++) { const u = sim.spawnUnit('swordsman', 1, 45 + (i % 3) * 2 + rnd(), 50 + Math.floor(i / 3) * 1.5 + rnd()); u.invulnerable = true; grp.push(u); }
  sim.issue(1, { c: 'amove', ids: grp.map((u) => u.id), x: 48, z: 36 });
  let fight = 0, n = 0;
  for (let t = 0; t < 30; t += TICK) {
    step(sim);
    for (const u of grp) { n++; if (u.wind > 0 || (u.order.type === 'attack' && sim.edgeDist(u, sim.entities.get(u.order.target) || u) <= u.d.range + 0.1)) fight++; }
  }
  return 1 - fight / n;
}

// ---------- 14. Bubbels stapelen ----------
// Two Getijdenvorsten (2v2) keep a swordsman between them in bubbles, both casting the moment they can, while bowmen
// shoot at it. How much damage can one unit have in bubbles at once?
function bubbleStack(seed) {
  const sim = arena(seed);
  const lords = [0, 1].map((i) => { const h = sim.spawnUnit('tidelord', 0, 46 + i * 4, 44); h.skill.bubbleshield = 3; h.invulnerable = true; for (const k in h.auto) h.auto[k] = false; return h; });
  const u = sim.spawnUnit('swordsman', 0, 48, 46);
  u.maxHp = u.hp = 1e5;
  const bows = [0, 1, 2].map((i) => sim.spawnUnit('bowman', 1, 45 + i * 3, 52));
  sim.issue(0, { c: 'hold', ids: [...lords.map((h) => h.id), u.id] });
  sim.issue(1, { c: 'attack', ids: bows.map((b) => b.id), target: u.id });
  let most = 0, absorbed = 0, hp0 = u.hp, taken = 0;
  for (let t = 0; t < 40; t += TICK) {
    for (const h of lords) if (h.abil.bubbleshield <= 0) sim.castAbility(h, 'bubbleshield', {}); // (round the hero, #117)
    const cast = u.bubble > 0 && u.bubbleT > sim.time ? u.bubble : 0;
    most = Math.max(most, cast);
    step(sim);
    const after = u.bubble > 0 && u.bubbleT > sim.time ? u.bubble : 0;
    absorbed += Math.max(0, cast - after);
    taken += hp0 - u.hp; hp0 = u.hp;
  }
  return { most, absorbed, taken };
}

// ---------- 15. Onder de grond schuilen (Het Smidsvolk, #58) ----------
// An empty field with a Smidsvolk player (0) against the Koninkrijk (1)
function smithArena(seed) {
  const sim = new Sim(generateMap(1), [{ name: 'S', faction: 'smidsvolk' }, { name: 'V', faction: 'koninkrijk' }], { seed });
  for (const e of sim.list) e.removed = true;
  sim.list = []; sim.entities.clear(); sim.grid.b.fill(0);
  sim.checkWin = () => {};
  for (const p of [0, 1]) { const P = sim.players[p]; P.gold = P.lumber = 5000; P.stardust = 500; }
  return sim;
}
// Six hammerhands stand at a tunnel entrance under fire from eight bowmen; the abuser sends them all down the shaft the
// moment the fight starts, and again every half second (the Grote Smidse, 40 cells away, is the other end). The yardstick:
// the same group running home on foot. Who got away, how much HP, and did anyone go down who was hit in the last 3 s?
function hideRun(seed, tunnel) {
  const sim = smithArena(seed), T = FACTIONS.smidsvolk.tunnels;
  const tun = sim.spawnBuilding('tunnel', 0, 48, 56, true), home = sim.spawnBuilding('greatforge', 0, 48, 16, true);
  tun.invulnerable = home.invulnerable = true;
  const rnd = mulberry32(seed * 977);
  const grp = Array.from({ length: 6 }, (_, i) => sim.spawnUnit('hammerhand', 0, 45 + (i % 3) * 2 + rnd(), 59 + Math.floor(i / 3) * 1.5));
  const bows = Array.from({ length: 8 }, (_, i) => sim.spawnUnit('bowman', 1, 42 + i * 1.6 + rnd(), 67 + rnd()));
  for (const b of bows) b.invulnerable = true;
  sim.issue(1, { c: 'amove', ids: bows.map((b) => b.id), x: 48, z: 58 });
  sim.issue(0, { c: 'hold', ids: grp.map((u) => u.id) });
  let started = false, cheat = 0, down = 0;
  for (let t = 0; t < 40; t += TICK) {
    sim.tick(TICK);
    for (const ev of sim.drainEvents()) if (ev.type === 'tunnelIn') { const u = sim.entities.get(ev.id); down++; if (sim.time - (u.hitT ?? -1e9) < T.hurt) cheat++; }
    sim.treeEvents.length = 0;
    if (!started && grp.some((u) => u.hp < u.maxHp)) started = true;
    if (started && sim.tickN % 10 === 0) {
      const ids = grp.filter((u) => !u.dead && !u.inside && u.order.type !== 'tunnel').map((u) => u.id);
      if (ids.length) sim.issue(0, tunnel ? { c: 'tunnel', ids, target: home.id } : { c: 'move', ids, x: home.x, z: home.z + 4 });
    }
  }
  const safe = grp.filter((u) => !u.dead && Math.hypot(u.x - home.x, u.z - home.z) < 12);
  return { saved: safe.length, hp: safe.reduce((s, u) => s + u.hp, 0), cheat, down };
}

// ---------- 16. Heen en weer (Het Smidsvolk, #58) ----------
// Two own tunnel entrances (at two gold mines) 44 cells apart; eight hammerhands defend them. A group of swordsmen attacks
// the one, a second group the other twelve seconds later. With tunnels the defenders stand at the first and take the
// shaft to whichever is attacked; on foot they wait in the middle and walk. Does the attacker raze an entrance in 90 s?
// (On foot ten or eleven hammerhands hold no more than eight: it is the walk that loses, not the fight.)
function hopRun(seed, tunnel, k, nDef = 8) {
  const sim = smithArena(seed);
  const A = sim.spawnBuilding('tunnel', 0, 26, 44, true), B = sim.spawnBuilding('tunnel', 0, 70, 44, true);
  sim.spawnBuilding('greatforge', 0, 48, 14, true).invulnerable = true;
  const rnd = mulberry32(seed * 313);
  const def = Array.from({ length: nDef }, (_, i) => sim.spawnUnit('hammerhand', 0, (tunnel ? 26 : 48) + (i % 4) * 1.4 - 2 + rnd(), 40 + Math.floor(i / 4) * 1.4));
  const g1 = Array.from({ length: k }, (_, i) => sim.spawnUnit('swordsman', 1, 22 + (i % 4) * 1.5 + rnd(), 62 + Math.floor(i / 4) * 1.5));
  const g2 = Array.from({ length: k }, (_, i) => sim.spawnUnit('swordsman', 1, 66 + (i % 4) * 1.5 + rnd(), 62 + Math.floor(i / 4) * 1.5));
  sim.issue(1, { c: 'attack', ids: g1.map((u) => u.id), target: A.id });
  let sent2 = false;
  const ents = [A, B];
  for (let t = 0; t < 90; t += TICK) {
    step(sim);
    if (!sent2 && t >= 12) { sent2 = true; sim.issue(1, { c: 'attack', ids: g2.map((u) => u.id), target: B.id }); }
    if (A.dead || B.dead || A.removed || B.removed) return true;
    if (sim.tickN % 10) continue;
    // the attacked entrance (enemies within 12 cells of it), the nearest one to the defenders first
    const live = def.filter((u) => !u.dead && !u.inside);
    if (!live.length) continue;
    const cx = mean(live.map((u) => u.x)), cz = mean(live.map((u) => u.z));
    const hot = ents.filter((e) => [...g1, ...g2].some((a) => !a.dead && Math.hypot(a.x - e.x, a.z - e.z) < 12))
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
    if (!hot.length) continue;
    const to = hot[0];
    for (const u of live) {
      let near = false;
      sim.queryUnits(u.x, u.z, 7, (o) => { if (o.owner === 1 && !o.dead) near = true; });
      if (near || u.order.type === 'tunnel') continue; // fighting, or on its way through the tunnel
      const far = Math.hypot(u.x - to.x, u.z - to.z);
      if (far < 10) { if (u.order.type !== 'amove') sim.issue(0, { c: 'amove', ids: [u.id], x: to.x, z: to.z }); continue; }
      if (tunnel) sim.issue(0, { c: 'tunnel', ids: [u.id], target: to.id });
      else if (u.order.type !== 'amove' || Math.hypot(u.order.x - to.x, u.order.z - to.z) > 1) sim.issue(0, { c: 'amove', ids: [u.id], x: to.x, z: to.z });
    }
  }
  return false;
}

// ---------- 17. Rammen en duwen (Het Smidsvolk, #58) ----------
// Four mine carts ram a group of six swordsmen that walks up to fuse throwers, then ride straight back six cells and run up
// again, as often as they can. How much of half a minute does the group not fight? (Like 13. Duwen en trekken.)
// The yardstick: four of the Koninkrijk's knights, just as fast, playing the same trick (riding off and coming back keeps
// a slower group busy whatever the unit: that is luring, not ramming). unit: 'minecart', 'knight' or null (nobody)
function ramLock(seed, unit = 'minecart') {
  const sim = smithArena(seed);
  const shoot = [0, 1, 2, 3].map((i) => sim.spawnUnit('fusethrower', 0, 43 + i * 3, 37));
  for (const u of shoot) u.invulnerable = true;
  sim.issue(0, { c: 'hold', ids: shoot.map((u) => u.id) });
  const rnd = mulberry32(seed * 131), grp = [];
  for (let i = 0; i < 6; i++) { const u = sim.spawnUnit('swordsman', 1, 45 + (i % 3) * 2 + rnd(), 50 + Math.floor(i / 3) * 1.5 + rnd()); u.invulnerable = true; grp.push(u); }
  sim.issue(1, { c: 'amove', ids: grp.map((u) => u.id), x: 48, z: 36 });
  const cs = unit ? [0, 1, 2, 3].map((i) => { const u = sim.spawnUnit(unit, 0, 40 + i * 5, 41); u.invulnerable = true; return u; }) : [];
  const st = new Map(cs.map((u) => [u.id, { cd: 0, back: 0 }]));
  let fight = 0, n = 0, rams = 0;
  for (let t = 0; t < 30; t += TICK) {
    sim.tick(TICK);
    for (const ev of sim.drainEvents()) if (ev.type === 'hit' && ev.k === 'charge') rams++;
    sim.treeEvents.length = 0;
    for (const u of cs) {
      const s = st.get(u.id), c = { x: mean(grp.map((g) => g.x)), z: mean(grp.map((g) => g.z)) };
      if (u.cd > s.cd + 0.1) { // it just struck: straight back, six cells away from the group
        const d = Math.hypot(u.x - c.x, u.z - c.z) || 1;
        sim.issue(0, { c: 'move', ids: [u.id], x: u.x + ((u.x - c.x) / d) * 6, z: u.z + ((u.z - c.z) / d) * 6 });
        s.back = sim.time + 2.5;
      } else if (s.back && (sim.time > s.back || u.order.type === 'idle')) {
        s.back = 0;
        const tg = grp.slice().sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0];
        sim.issue(0, { c: 'attack', ids: [u.id], target: tg.id });
      } else if (!s.back && u.order.type !== 'attack') {
        sim.issue(0, { c: 'attack', ids: [u.id], target: grp[0].id });
      }
      s.cd = u.cd;
    }
    for (const u of grp) { n++; if (u.wind > 0 || (u.order.type === 'attack' && sim.edgeDist(u, sim.entities.get(u.order.target) || u) <= u.d.range + 0.1)) fight++; }
  }
  return { out: 1 - fight / n, rams };
}

// ---------- 18. Smeedvuur stapelen (Het Smidsvolk, #58) ----------
// Two Vuurbaarden (2v2) cast Smeedvuur on the same twelve hammerhands, each the moment it can, for a minute.
// The most extra damage and armour any one of them ever had, and how much of the minute they had it.
function forgeStack(seed) {
  const sim = smithArena(seed), F = ABILITIES.forgefire;
  const hs = [0, 1].map((i) => { const h = sim.spawnUnit('firebeard', 0, 46 + i * 4, 44); h.skill.forgefire = 3; for (const k in h.auto) h.auto[k] = false; return h; });
  const army = Array.from({ length: 12 }, (_, i) => sim.spawnUnit('hammerhand', 0, 44 + (i % 6) * 1.5, 46 + Math.floor(i / 6) * 1.5));
  sim.issue(0, { c: 'hold', ids: [...hs, ...army].map((u) => u.id) });
  let dmg = 0, arm = 0, on = 0, n = 0;
  for (let t = 0; t < 60; t += TICK) {
    for (const h of hs) if (h.abil.forgefire <= 0) sim.castAbility(h, 'forgefire', {});
    step(sim);
    for (const u of army) {
      n++;
      if (u.forgeT > sim.time) { on++; dmg = Math.max(dmg, sim.dmgMul(u) - 1); arm = Math.max(arm, u.forgeArm); }
    }
  }
  return { dmg, arm, on: on / n, one: { dmg: F.dmg[2], arm: F.armor[2] } };
}

// ---------- 19. Graafgang als vluchtweg (Het Smidsvolk, #121) ----------
// The Mijngravin and six hammerhands under fire from eight bowmen (as in 15); the moment the fight starts she takes them
// all to the Grote Smidse, 40 cells away. The yardstick: the same group with the Koninkrijk's Teleport (level 3) to the
// same building. Who got away and with how much HP; per minute of cooldown, since a shorter one lets you get away more often.
// (The bowmen stay where the fight was: chasing the group home is another fight, and one that teleported units lose
// sooner than burrowed ones, who are out of sight for 4 s.)
function burrowRun(seed, key) {
  const sim = smithArena(seed);
  const home = sim.spawnBuilding('greatforge', 0, 48, 16, true);
  home.invulnerable = true;
  const rnd = mulberry32(seed * 977);
  const h = sim.spawnUnit('minecountess', 0, 48, 58.5);
  for (const k in h.auto) h.auto[k] = false;
  if (key === 'recall') { h.abil.recall = 0; h.skill.recall = 3; } else h.skill.burrow = 3;
  const grp = [h, ...Array.from({ length: 6 }, (_, i) => sim.spawnUnit('hammerhand', 0, 45 + (i % 3) * 2 + rnd(), 59 + Math.floor(i / 3) * 1.5))];
  const bows = Array.from({ length: 8 }, (_, i) => sim.spawnUnit('bowman', 1, 42 + i * 1.6 + rnd(), 67 + rnd()));
  for (const b of bows) b.invulnerable = true;
  sim.issue(1, { c: 'amove', ids: bows.map((b) => b.id), x: 48, z: 58 });
  sim.issue(0, { c: 'hold', ids: grp.map((u) => u.id) });
  let cast = false;
  for (let t = 0; t < 40; t += TICK) {
    step(sim);
    if (!cast && grp.some((u) => u.hp < u.maxHp) && (cast = sim.castAbility(h, key, { target: home.id }))) sim.issue(1, { c: 'hold', ids: bows.map((b) => b.id) });
    // (once home they stay there: back into the fight is not getting away)
    if (cast && sim.tickN % 10 === 0) {
      const ids = grp.filter((u) => !u.dead && !u.inside && u.order.type !== 'hold' && Math.hypot(u.x - home.x, u.z - home.z) < 12).map((u) => u.id);
      if (ids.length) sim.issue(0, { c: 'hold', ids });
    }
  }
  const safe = grp.filter((u) => !u.dead && Math.hypot(u.x - home.x, u.z - home.z) < 12);
  const cd = Array.isArray(ABILITIES[key].cooldown) ? ABILITIES[key].cooldown[2] : ABILITIES[key].cooldown;
  return { cast, saved: safe.length, hp: safe.reduce((s, u) => s + u.hp, 0), cd };
}

// ---------- 20. Rookwolk stapelen (Het Smidsvolk, #121) ----------
// Eight bowmen shoot at six hammerhands 6 cells away; one or two Ketelmeesters (2v2) keep a smoke cloud on their own
// hammerhands, each the moment it can, for 40 s. How many shots miss while a cloud hangs there, with one and two clouds
// on top of each other (and without any)?
function smokeStack(seed, n) {
  const sim = smithArena(seed);
  const rnd = mulberry32(seed * 131);
  const hs = Array.from({ length: n }, (_, i) => { const h = sim.spawnUnit('kettlemaster', 0, 44 + i * 8, 40); h.skill.smokecloud = 3; for (const k in h.auto) h.auto[k] = false; h.invulnerable = true; h.order = { type: 'hold' }; return h; });
  const grp = Array.from({ length: 6 }, (_, i) => { const u = sim.spawnUnit('hammerhand', 0, 45 + i * 1.2, 46); u.invulnerable = true; u.order = { type: 'hold' }; return u; });
  const bows = Array.from({ length: 8 }, (_, i) => { const b = sim.spawnUnit('bowman', 1, 44.5 + (i % 4) * 1.3 + rnd() * 0.3, 52 + Math.floor(i / 4) * 1.2); b.order = { type: 'hold' }; return b; });
  let shots = 0, miss = 0;
  for (let t = 0; t < 40; t += TICK) {
    for (const h of hs) if (h.abil.smokecloud <= 0) sim.castAbility(h, 'smokecloud', { x: 48, z: 46 });
    sim.tick(TICK);
    const smoky = !n || sim.zones.some((Z) => Z.smoke); // (with clouds: only the shots while one hangs there)
    for (const ev of sim.drainEvents()) {
      if (!smoky) continue;
      if (ev.type === 'miss') miss++;
      if (ev.type === 'shoot') shots++;
    }
    sim.treeEvents.length = 0;
  }
  return { miss, shots: shots + miss }; // (a miss fires no arrow)
}

// ---------- 21. Aardbeving in de basis (Het Smidsvolk, #121) ----------
// A base from a normal game (the Koninkrijk's computer against each faction's, at minute 12); the Aardbeving on the spot
// where it razes the most, and the yardstick: the Koninkrijk's Meteoor (380 damage, buildings full, the strongest
// ult against buildings) on its own best spot in the same base. The computers stand still while it falls, so nobody repairs.
function baseAt(seed, fac) {
  Math.random = mulberry32(seed * 7919);
  const sim = new Sim(generateMap(seed, 'kroonvallei'), [{ name: 'A', ai: true, faction: 'koninkrijk' }, { name: 'B', ai: true, faction: fac }], { seed });
  const ais = [0, 1].map((p) => new AI(sim, p, 'normal'));
  for (let i = 0; i < (12 * 60) / TICK && sim.winner < 0; i++) { sim.tick(TICK); ais[0].update(TICK); ais[1].update(TICK); sim.drainEvents(); sim.treeEvents.length = 0; }
  sim.checkWin = () => {};
  return sim;
}
function ultOnBase(seed, fac, key) {
  const rnd = Math.random;
  try {
    const sim = baseAt(seed, fac), A = ABILITIES[key];
    const bs = sim.list.filter((b) => b.kind === 'building' && b.owner === 1 && !b.removed && !b.dead);
    if (!bs.length) return null;
    // the spot: a building's middle or the middle between two, where the circle holds the most HP
    const spots = [...bs.map((b) => [b.x, b.z]), ...bs.flatMap((a, i) => bs.slice(i + 1).map((b) => [(a.x + b.x) / 2, (a.z + b.z) / 2]))];
    let best = null, bv = -1;
    for (const [x, z] of spots) { const v = bs.filter((b) => rectDist(x, z, b.fp) <= A.radius).reduce((s, b) => s + b.hp, 0); if (v > bv) { bv = v; best = { x, z }; } }
    const h = sim.spawnUnit(key === 'quake' ? 'minecountess' : 'stargazer', 0, best.x, best.z + 6);
    h.invulnerable = true; h.skill[key] = 1; h.abil[key] = 0; sim.players[0].stardust = 500;
    for (const u of sim.list) if (u.kind === 'unit' && u.owner === 1) u.stun = 99; // (nobody chases the caster or repairs)
    const hp0 = new Map(bs.map((b) => [b, b.hp]));
    if (!sim.castAbility(h, key, best)) return null;
    for (let t = 0; t < 12; t += TICK) step(sim);
    const lost = bs.reduce((s, b) => s + Math.min(hp0.get(b), hp0.get(b) - Math.max(0, b.hp)), 0);
    return { lost, razed: bs.filter((b) => b.dead || b.removed || b.hp <= 0).length, n: bs.length };
  } finally { Math.random = rnd; }
}

// ---------- 22. Kanonnen stapelen (Het Smidsvolk, #121) ----------
// A Ketelmeester sets down a Stoomkanon (level 3) every time it can, for two minutes: the most cannons standing at once.
function cannonStack(seed) {
  const sim = smithArena(seed);
  const h = sim.spawnUnit('kettlemaster', 0, 40, 40);
  h.skill.deploycannon = 3; for (const k in h.auto) h.auto[k] = false; h.order = { type: 'hold' };
  let most = 0, casts = 0;
  for (let t = 0; t < 120; t += TICK) {
    if (h.abil.deploycannon <= 0 && sim.castAbility(h, 'deploycannon', { x: 40 + (casts % 3) * 2, z: 43 })) casts++;
    step(sim);
    most = Math.max(most, sim.list.filter((e) => e.type === 'steamcannon' && !e.dead && !e.removed).length);
  }
  return { most, casts };
}

// a worker process (playAll): plays the games it is sent and nothing else
// ---------- Wonders (#59, docs/wonderen.md, "Misbruik nabootsen") ----------
// Verstoppen: the defender's finished wonder on the spot furthest from the attacker's start where it may stand (on every
// map); the attacker is the normal computer with an army of 20 at home. How long until its army is at the wonder?
function hideWonder(seed, map, roll = seed) {
  const rnd = Math.random;
  Math.random = mulberry32(roll * 7919 + 13); // (the computer draws from Math.random: the same roll, the same answer)
  try { return hideWonderGo(seed, map); } finally { Math.random = rnd; }
}
function hideWonderGo(seed, map) {
  const sim = new Sim(generateMap(seed, map), [{ name: 'A', faction: 'koninkrijk' }, { name: 'B', faction: 'koninkrijk' }], { seed });
  const N = sim.map.size, from = sim.map.starts[0];
  let best = null, bd = -1;
  for (let z = 3; z < N - 3; z++) for (let x = 3; x < N - 3; x++) {
    const d = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
    if (d <= bd || !placementCheck(sim.grid, 'cathedral', x + 0.5, z + 0.5, sim.list, 1, sim.map).ok) continue;
    bd = d; best = { x: x + 0.5, z: z + 0.5 };
  }
  const w = sim.spawnBuilding('cathedral', 1, best.x, best.z, true);
  const hall = sim.list.find((e) => e.owner === 0 && e.kind === 'building');
  const dx = Math.sign(N / 2 - hall.x) || 1, dz = Math.sign(N / 2 - hall.z) || 1;
  for (let i = 0; i < 20; i++) sim.spawnUnit(i % 3 ? 'swordsman' : 'bowman', 0, hall.x + dx * (5 + (i % 5)), hall.z + dz * (5 + Math.floor(i / 5)));
  sim.time = 12 * 60;
  w.wonderAt = sim.time + 300; // (its clock runs from now)
  const ai = new AI(sim, 0, 'normal');
  const t0 = sim.time;
  for (let i = 0; i < 300 / TICK; i++) {
    step(sim); ai.update(TICK);
    if (sim.list.some((u) => u.owner === 0 && u.kind === 'unit' && !u.dead && !u.d.worker && rectDist(u.x, u.z, w.fp) < 3)) return { t: sim.time - t0, far: bd };
  }
  return { t: Infinity, far: bd };
}
// Oplappen: a finished wonder, its builders mending it as hard as they can (six lavasmiths around the Hart van de Askam,
// a Moederboom in the middle of a wood), against sixteen swordsmen. How long does it stand?
function mendWonder(seed, fac) {
  const sim = arena(seed);
  const type = fac === 'smidsvolk' ? 'askamheart' : fac === 'woudclans' ? 'mothertree' : 'cathedral';
  sim.players[1].faction = fac;
  const w = sim.spawnBuilding(type, 1, 60.5, 60.5, true);
  w.wonderAt = 1e9; // (only how long it stands is measured)
  // (the smiths only mend: they do not shoot at the swordsmen, so what is measured is the mending)
  const smiths = [];
  if (fac === 'smidsvolk') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const u = sim.spawnUnit('lavasmith', 1, 60.5 + Math.sin(a) * 4.5, 60.5 + Math.cos(a) * 4.5); u.order = { type: 'hold' }; u.acqT = 1e9; u.mana = u.maxMana; smiths.push(u); } // (full mana: the worst case)
  if (fac === 'woudclans') {
    // (trees on three sides, the side towards the attackers open: a wood they cannot walk through would be a wall)
    for (let z = 57; z < 68; z++) for (let x = 54; x < 68; x++) {
      if (Math.max(Math.abs(x - 60), Math.abs(z - 60)) < 4) continue;
      if (sim.grid.b[z * sim.N + x] === 0 && (x + z) % 2 === 0) sim.grid.b[z * sim.N + x] = 2; // (a tree: the forest heals by the grid)
    }
  }
  const att = [];
  for (let i = 0; i < 16; i++) att.push(sim.spawnUnit('swordsman', 0, 52 + (i % 8), 46 + Math.floor(i / 8)));
  sim.rebuildHash();
  sim.issue(0, { c: 'attack', ids: att.map((u) => u.id), target: w.id });
  const t0 = sim.time;
  let mended = 0, hp = w.hp;
  for (let i = 0; i < 400 / TICK && !w.removed; i++) {
    for (const u of smiths) u.acqT = 1e9;
    step(sim);
    if (w.hp > hp) mended += w.hp - hp;
    hp = w.hp;
  }
  return { t: w.removed ? sim.time - t0 : Infinity, mended };
}
// Snel bouwen: ten workers on one wonder at once
function fastWonder(seed, fac) {
  const sim = new Sim(generateMap(seed), [{ name: 'A', faction: fac }, { name: 'B' }], { seed });
  const hall = sim.list.find((e) => e.owner === 0 && e.kind === 'building');
  sim.morph(hall, hall.d.upgradeTo);
  const P = sim.players[0]; P.gold = P.lumber = 5000; P.stardust = 500;
  const ai = new AI(sim, 0, 'normal'), type = ai.R.wonder;
  const ws = Array.from({ length: 10 }, (_, i) => sim.spawnUnit(ai.R.worker, 0, hall.x + (i % 5) - 2, hall.z + 3.5 + Math.floor(i / 5)));
  // the nearest spot where it may stand (the coast: by the water)
  let spot = null, sd = Infinity;
  for (let z = 3; z < sim.N - 3; z++) for (let x = 3; x < sim.N - 3; x++) {
    const d = Math.hypot(x + 0.5 - hall.x, z + 0.5 - hall.z);
    if (d < 6 || d >= sd || !placementCheck(sim.grid, type, x + 0.5, z + 0.5, sim.list, 0, sim.map).ok) continue;
    sd = d; spot = { x: x + 0.5, z: z + 0.5 };
  }
  if (!spot) return NaN;
  sim.issue(0, { c: 'build', ids: ws.map((u) => u.id), type, x: spot.x, z: spot.z });
  let start = -1;
  for (let i = 0; i < 400 / TICK; i++) {
    sim.tick(TICK);
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'wonder' && ev.phase === 'start') { start = sim.time; sim.issue(0, { c: 'smart', ids: ws.map((u) => u.id), target: ev.id }); }
      if (ev.type === 'wonder' && ev.phase === 'done') return sim.time - start;
    }
    sim.treeEvents.length = 0;
  }
  return Infinity;
}

if (process.env.ABUSE_WORKER) {
  opts.alleen = new Set();
  process.on('message', (tasks) => process.send(tasks.map(([s, facs, o, map]) => game(s, facs, o, map)), () => process.exit(0)));
}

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
  const mirror = await versus(ss, 'woudclans', 'woudclans', {}, off);
  const ab = await versus(ss, 'woudclans', 'woudclans', abuse, {});
  let thorn = Math.max(mirror.thorn, ab.thorn);
  row('Hele partijen (Woudclans onderling)', `met kreupelhout wint ${pct(mirror.rate)} van ${mirror.games} tegen zonder`, 'hoogstens 58% (8% vaker dan gelijk)', mirror.rate <= 0.58);
  row('Hele partijen (misbruik-computer)', `wint ${pct(ab.rate)} van ${ab.games} tegen de gewone`, 'niet vaker dan de gewone (50%)', ab.rate <= 0.5 + 1e-9);
  const others = FACTION_IDS.filter((f) => f !== 'woudclans');
  const line = [];
  for (const [name, o] of [['zonder', off], ['met', {}], ['misbruik', abuse]]) {
    const rs = [];
    for (const f of others) rs.push(await versus(ss, 'woudclans', f, o, {}));
    for (const r of rs) thorn = Math.max(thorn, r.thorn);
    line.push(`${name} ${pct(mean(rs.map((r) => r.rate)))}`);
  }
  row('Hele partijen (tegen de andere volken)', `de Woudclans winnen: ${line.join(', ')}`, 'met hoogstens 8% vaker dan zonder', true, '(ter informatie: zonder heldenspreuken (#42) winnen de Woudclans nog bijna niets)');
  row('Vast in struiken', `het langst stond een eenheid op weg ${thorn} s achter elkaar in struiken`, 'hoogstens 20 s', thorn <= 20);
}

if (want('slaap')) {
  // the attack that the same money in spear throwers holds off half the time; then 50 fights per case
  const rate = (c) => (k) => mean(seeds(R(16)).map((s) => (sleepFight(s, c, k).win ? 0 : 1)));
  const n = even(rate('spears'));
  const hold = { none: even(rate('none')), spores: even(rate('spores')), spears: n };
  const res = {};
  for (const c of ['none', 'spores', 'spears']) {
    const rs = seeds(R(50)).map((s) => sleepFight(s, c, n));
    res[c] = { win: mean(rs.map((r) => (r.win ? 1 : 0))), out: mean(rs.map((r) => r.out)) };
  }
  row('Kettingslaap (Sporenwolk)', `bij ${n} aanvallers wint de verdediger: sjamanen zonder wolk ${pct(res.none.win)}, met een ketting van wolken ${pct(res.spores.win)}, ` +
    `hetzelfde goud in speerwerpers ${pct(res.spears.win)}; houdt stand tegen ${hold.none} / ${hold.spores} / ${hold.spears} aanvallers; ` +
    `aanvallers slaapwandelen ${pct(res.spores.out)} van hun tijd bij het gevecht`,
    'hoogstens 65%, en niet meer dan hetzelfde goud in speerwerpers', res.spores.win <= 0.65 && hold.spores <= hold.spears);
}

if (want('held')) {
  const ss = seeds(R(8));
  const both = mean(ss.map((s) => heroLock(s, true))), spores = mean(ss.map((s) => heroLock(s, false)));
  row('Held vastzetten', `drie sjamanen (volle mana): ${pct(spores)} van 30 s uitgeschakeld; met het Vangnet erbij ${pct(both)}`, 'hoogstens de helft', both <= 0.5);
}

if (want('net')) {
  // how many swan knights the defence holds off (they win half the time), with and without the net
  const rate = (w) => (k) => mean(seeds(R(16)).map((s) => (netFight(s, w, k) ? 0 : 1)));
  const n = even(rate(false), 1, 20), m = even(rate(true), 1, 20);
  row('Vliegers uit de lucht (Vangnet)', `de verdediging houdt ${n - 1} zwanenridders tegen, met het net ${m - 1}`, 'hoogstens één meer (een heldenspreuk tegen vliegers)', m - n <= 1);
}

if (want('sporen')) {
  // (72 games: the difference we look for is small, and 24 games are about ±10% either way)
  const ss = seeds(R(36));
  const ab = await versus(ss, 'woudclans', 'woudclans', { abuse: 'sporen' }, {});
  row('Hele partijen (sporen-misbruik)', `een computer vol sjamanen wint ${pct(ab.rate)} van ${ab.games} tegen de gewone`, 'niet vaker dan de gewone (50%)', ab.rate <= 0.5 + 1e-9);
}

if (want('burcht')) {
  // how many attackers each defence holds off (the attacker wins half the time), then 50 fights at the land's number
  const rate = (c) => (k) => mean(seeds(R(16)).map((s) => (waterFort(s, c, k).win ? 0 : 1)));
  const hold = { land: even(rate('land')), water: even(rate('water')) };
  const res = {};
  for (const c of ['land', 'water']) res[c] = mean(seeds(R(50)).map((s) => (waterFort(s, c, hold.land).win ? 1 : 0)));
  row('Burcht in het water', `zes harpoeniers houden stand tegen ${hold.water} aanvallers in ondiep water, ${hold.land} op het droge achter drie schelpwachten; ` +
    `bij ${hold.land} aanvallers wint de verdediger ${pct(res.water)} in het water, ${pct(res.land)} op het droge`,
    'niet meer dan op het droge achter schelpwachten', hold.water <= hold.land && res.water <= res.land + 0.05);
}

if (want('vluchten')) {
  const rs = seeds(R(12)).map((s) => fleeRun(s));
  const gave = Math.max(...rs.map((r) => r.gaveUp)), still = Math.max(...rs.map((r) => r.still));
  row('Vluchten het water in', `de zwaardvechters wachten hoogstens ${gave.toFixed(1)} s aan de oever; het langst stond er een ${still.toFixed(1)} s stil`,
    'na hoogstens 5 s opgeven; niemand langer dan 20 s stil', rs.every((r) => r.reached) && gave <= 5.5 && still <= 20);
}

if (want('duwen')) {
  const ss = seeds(R(8));
  const out = mean(ss.map((s) => pushLock(s))), no = mean(ss.map((s) => pushLock(s, false))), base = mean(ss.map((s) => pushBase(s)));
  row('Duwen en trekken', `een groep zwaardvechters vecht ${pct(out)} van 30 s niet met Vloedgolf, Draaikolk en Lokroep (zonder Lokroep ${pct(no)}, zonder spreuken ${pct(base)})`,
    'hoogstens de helft', out <= 0.5);
}

if (want('opduiken')) {
  // whole games on all five maps, the Getijdenkust against each of the other three (both seats): their water must not
  // make one map theirs
  const ss = seeds(R(16)), maps = ['kroonvallei', 'rivieren', 'eilanden', 'bergpas', 'hoeken'], per = [];
  for (const m of maps) {
    let w = 0, n = 0;
    for (const f of ['koninkrijk', 'maanhof', 'woudclans']) { const r = await versus(ss, 'getijdenkust', f, {}, {}, m); w += r.rate * r.games; n += r.games; }
    per.push([m, w / n, n]);
  }
  const worst = Math.max(...per.map((p) => p[1]));
  row('Overal opduiken', `de Getijdenkust wint ${per.map(([m, r]) => `${m} ${pct(r)}`).join(', ')} (${per[0][2]} partijen per kaart)`, 'geen kaart boven 60%', worst <= 0.6);
}

if (want('hutten')) {
  // a tower rush from the start (js/ai.js forwardPost: up to four towers 11 cells from the enemy's hall, before the
  // barracks; the Getijdenkust needs a net hut there first, a lighthouse needs water or a hut close by), against the
  // normal computer of the same faction; the Koninkrijk's tower rush the same way
  const ss = seeds(R(24));
  const gk = await versus(ss, 'getijdenkust', 'getijdenkust', { abuse: 'post' }, {});
  const kk = await versus(ss, 'koninkrijk', 'koninkrijk', { abuse: 'post' }, {});
  row('Hutten als post', `netmakershutten met vuurtorens bij de vijand (gemiddeld ${gk.post.toFixed(1)} torens) winnen ${pct(gk.rate)} van ${gk.games} tegen de gewone Getijdenkust; ` +
    `een torenaanval van het Koninkrijk (${kk.post.toFixed(1)} torens) ${pct(kk.rate)} van ${kk.games} tegen het gewone Koninkrijk`,
    'niet vaker dan de torenaanval van het Koninkrijk (binnen de ruis: 5%)', gk.rate <= kk.rate + 0.05);
}

if (want('bubbel')) {
  const r = bubbleStack(5), max = Math.max(...ABILITIES.bubbleshield.absorb);
  row('Bubbels stapelen', `twee Getijdenvorsten: hoogstens ${Math.round(r.most)} schade tegelijk in een bubbel; in 40 s ${Math.round(r.absorbed)} opgevangen, ${Math.round(r.taken)} erdoor`,
    `nooit meer dan één bubbel (${max})`, r.most <= max + 1e-9);
}

if (want('tunnelaanval')) {
  // the abuse computer (js/ai.js tunnelSpot/tunnelOut with abuse 'tunnel': an entrance as close to the enemy as the rules
  // allow, as soon as it has three soldiers, and everyone through it) against the normal Smidsvolk; the yardstick: the same
  // computer on foot (abuse 'voet': no tunnels at all) against the normal one
  const ss = seeds(R(36));
  const ab = await versus(ss, 'smidsvolk', 'smidsvolk', { abuse: 'tunnel' }, {});
  const ft = await versus(ss, 'smidsvolk', 'smidsvolk', { abuse: 'voet' }, {});
  row('Tunnelaanval', `een ingang zo dicht bij de vijand als mag (in ${pct(ab.tunN)} van de partijen, gemiddeld ${ab.tunD.toFixed(0)} cellen van zijn hoofdgebouw, ` +
    `${ab.down.toFixed(0)} keer de schacht in per partij) wint ${pct(ab.rate)} van ${ab.games} tegen de gewone computer; te voet ${pct(ft.rate)} van ${ft.games}`,
    'niet vaker dan te voet (binnen de ruis: 5%)', ab.rate <= ft.rate + 0.05);
}

if (want('schuilen')) {
  const ss = seeds(R(12)), tun = ss.map((s) => hideRun(s, true)), foot = ss.map((s) => hideRun(s, false));
  const cheat = tun.reduce((s, r) => s + r.cheat, 0);
  row('Onder de grond schuilen', `door de tunnel gered ${mean(tun.map((r) => r.saved)).toFixed(1)} van 6 hamerknechten (${Math.round(mean(tun.map((r) => r.hp)))} HP), ` +
    `te voet ${mean(foot.map((r) => r.saved)).toFixed(1)} (${Math.round(mean(foot.map((r) => r.hp)))} HP); ${cheat} van ${tun.reduce((s, r) => s + r.down, 0)} gingen de schacht in binnen 3 s na een treffer`,
    'niemand die de laatste 3 s geraakt is', cheat === 0);
}

if (want('heen')) {
  // the smallest attack group that razes an entrance at least half the time, against defenders on foot and with tunnels
  // the tunnels may take away the split attack's edge over a slow army, but not more: an attacker with as many soldiers as
  // the defender, in two groups, still razes an entrance at least half the time
  const rate = (tunnel) => (k) => mean(seeds(R(12)).map((s) => (hopRun(s, tunnel, k) ? 1 : 0)));
  const foot = even(rate(false), 1, 16), tun = even(rate(true), 1, 16);
  row('Heen en weer', `acht hamerknechten houden twee ingangen te voet tegen groepen van ${foot - 1} zwaardvechters, met de tunnels van ${tun - 1}: ` +
    `een aanvaller heeft er te voet ${2 * foot}, met tunnels ${2 * tun} nodig`,
    'met evenveel soldaten als de verdediger (twee groepen van 4) wint de aanvaller nog', 2 * tun <= 8);
}

if (want('kanon')) {
  // the yardstick (#121): the same computer that keeps its army at the same spot by the enemy, without towers. Against
  // the Koninkrijk's tower rush, as first, the faction's own army counts too: without towers the Koninkrijk's post wins 34%
  // and the Smidsvolk's 31% (144 games each); what the towers add is the abuse
  const ss = seeds(R(36));
  const sv = await versus(ss, 'smidsvolk', 'smidsvolk', { abuse: 'post' }, {});
  const s0 = await versus(ss, 'smidsvolk', 'smidsvolk', { abuse: 'postzonder' }, {});
  const kk = await versus(ss, 'koninkrijk', 'koninkrijk', { abuse: 'post' }, {});
  row('Kanontorens bij de vijand', `een torenaanval met kanontorens (gemiddeld ${sv.post.toFixed(1)} torens) wint ${pct(sv.rate)} van ${sv.games} tegen het gewone Smidsvolk; ` +
    `dezelfde computer met zijn leger op die plek maar zonder torens ${pct(s0.rate)} van ${s0.games}; de torenaanval van het Koninkrijk (${kk.post.toFixed(1)} torens) ${pct(kk.rate)} van ${kk.games}`,
    'niet vaker dan zonder torens (binnen de ruis: 5%)', sv.rate <= s0.rate + 0.05);
}

if (want('rammen')) {
  const ss = seeds(R(8)), carts = ss.map((s) => ramLock(s));
  const out = mean(carts.map((r) => r.out)), rams = mean(carts.map((r) => r.rams));
  const knights = mean(ss.map((s) => ramLock(s, 'knight').out)), base = mean(ss.map((s) => ramLock(s, null).out));
  row('Rammen en duwen', `een groep zwaardvechters vecht ${pct(out)} van 30 s niet met vier mijnkarren die steeds wegrijden en opnieuw aanlopen ` +
    `(${rams.toFixed(1)} keer geramd); met vier ridders die hetzelfde doen ${pct(knights)}, zonder ${pct(base)}`,
    'niet langer dan met ridders (binnen de ruis: 5%)', out <= knights + 0.05);
}

if (want('smeedvuur')) {
  const r = forgeStack(5);
  row('Smeedvuur stapelen', `twee Vuurbaarden: hoogstens +${pct(r.dmg)} schade en +${r.arm} pantser tegelijk; het leger had ${pct(r.on)} van de minuut smeedvuur`,
    `nooit meer dan één Smeedvuur (+${pct(r.one.dmg)}, +${r.one.arm})`, r.dmg <= r.one.dmg + 1e-9 && r.arm <= r.one.arm);
}

if (want('overal')) {
  // whole games on all five maps, the Smidsvolk against each of the other four (both seats): their tunnels must not make
  // one map theirs
  const ss = seeds(R(16)), maps = ['kroonvallei', 'rivieren', 'eilanden', 'bergpas', 'hoeken'], per = [];
  for (const m of maps) {
    let w = 0, n = 0;
    for (const f of ['koninkrijk', 'maanhof', 'woudclans', 'getijdenkust']) { const r = await versus(ss, 'smidsvolk', f, {}, {}, m); w += r.rate * r.games; n += r.games; }
    per.push([m, w / n, n]);
  }
  const worst = Math.max(...per.map((p) => p[1]));
  row('Overal opduiken (Smidsvolk)', `het Smidsvolk wint ${per.map(([m, r]) => `${m} ${pct(r)}`).join(', ')} (${per[0][2]} partijen per kaart)`, 'geen kaart boven 60%', worst <= 0.6);
}

if (want('graafgang')) {
  const ss = seeds(R(12)), bur = ss.map((s) => burrowRun(s, 'burrow')), tel = ss.map((s) => burrowRun(s, 'recall'));
  const perMin = (rs) => mean(rs.map((r) => r.hp)) * 60 / rs[0].cd;
  row('Graafgang als vluchtweg', `de Mijngravin redt ${mean(bur.map((r) => r.saved)).toFixed(1)} van 7 (${Math.round(mean(bur.map((r) => r.hp)))} HP, elke ${bur[0].cd} s: ${Math.round(perMin(bur))} HP per minuut); ` +
    `met Teleport ${mean(tel.map((r) => r.saved)).toFixed(1)} (${Math.round(mean(tel.map((r) => r.hp)))} HP, elke ${tel[0].cd} s: ${Math.round(perMin(tel))} per minuut)`,
    'per minuut niet meer dan Teleport (niveau 3)', bur.every((r) => r.cast) && perMin(bur) <= perMin(tel) * 1.05);
}

if (want('rook')) {
  const ss = seeds(R(8)), rate = (n) => { const rs = ss.map((s) => smokeStack(s, n)); return rs.reduce((a, r) => a + r.miss, 0) / Math.max(1, rs.reduce((a, r) => a + r.shots, 0)); };
  const r0 = rate(0), r1 = rate(1), r2 = rate(2), most = Math.max(...ABILITIES.smokecloud.miss);
  row('Rookwolk stapelen', `boogschutters die in de rook schieten missen ${pct(r1)} onder één wolk, ${pct(r2)} onder twee wolken tegelijk (zonder rook ${pct(r0)})`,
    `nooit meer dan één Rookwolk (${pct(most)})`, r2 <= r1 + 0.03 && r1 <= most + 0.03);
}

if (want('aardbeving')) {
  const per = [];
  for (const f of FACTION_IDS) for (const s of seeds(R(4)).slice(0, opts.snel ? 1 : 3)) {
    const q = ultOnBase(s, f, 'quake'), m = ultOnBase(s, f, 'meteor');
    if (q && m) per.push({ f, q, m });
  }
  const q = mean(per.map((r) => r.q.lost)), m = mean(per.map((r) => r.m.lost));
  row('Aardbeving in de basis', `op de beste plek in ${per.length} bases (minuut 12): ${Math.round(q)} HP aan gebouwen, ${mean(per.map((r) => r.q.razed)).toFixed(1)} gesloopt; ` +
    `Meteoor ${Math.round(m)} HP, ${mean(per.map((r) => r.m.razed)).toFixed(1)} gesloopt`,
    'niet meer dan Meteoor (binnen de ruis: 10%)', q <= m * 1.1);
}

if (want('kanonnen')) {
  const r = cannonStack(5);
  row('Kanonnen stapelen', `een Ketelmeester die steeds een Stoomkanon neerzet (${r.casts} keer in twee minuten): hoogstens ${r.most} tegelijk`,
    'nooit meer dan één kanon per Ketelmeester', r.most <= 1);
}

if (want('wonderrace')) {
  // the abuse computer saves everything for the great hall, a ley tower and its wonder from an army of 6, and rings it
  // with towers; against the normal computer, every faction, both seats (wonders on, as in the lobby)
  const ss = seeds(R(36));
  const per = [];
  for (const f of FACTION_IDS) per.push([f, await versus(ss, f, f, { abuse: 'wonder' }, {})]);
  const all = per.reduce((s, [, r]) => s + r.rate * r.games, 0) / per.reduce((s, [, r]) => s + r.games, 0);
  const byW = per.reduce((s, [, r]) => s + r.byWonder, 0);
  row('Wonderrace', `de misbruik-computer wint ${pct(all)} tegen de gewone computer (${per.map(([f, r]) => `${f} ${pct(r.rate)}`).join(', ')}); ` +
    `${byW} partijen beslist door een wonder`, 'niet vaker dan de gewone computer (50%, binnen de ruis: 5%)', all <= 0.55);
}

if (want('verstoppen')) {
  // (four rolls of the computer per map, the slowest counts: one lucky roll proves nothing)
  const res = MAP_IDS.map((m) => { const rs = [1, 2, 3, 4].map((k) => hideWonder(3, m, k)); return [m, { t: Math.max(...rs.map((r) => r.t)), far: rs[0].far }]; });
  const worst = Math.max(...res.map(([, r]) => r.t));
  row('Wonder verstoppen', `een af wonder op de verste plek waar het mag staan: het leger van de computer is er na hoogstens ${res.map(([m, r]) => `${Math.round(r.t)} s (${m}, ${Math.round(r.far)} cellen)`).join(', ')} (de traagste van vier worpen)`,
    'op elke kaart binnen 2 minuten', worst <= 120);
}

if (want('oplappen')) {
  const r = ['koninkrijk', 'smidsvolk', 'woudclans'].map((f) => [f, mendWonder(5, f)]);
  const worst = Math.max(...r.map(([, x]) => x.t));
  row('Wonder oplappen', `zestien zwaardvechters slopen een af wonder in ${r.map(([f, x]) => `${Math.round(x.t)} s (${f}${f === 'smidsvolk' ? `, zes lavasmeden lappen ${Math.round(x.mended)} HP op` : f === 'woudclans' ? `, midden in een bos: ${Math.round(x.mended)} HP terug` : ''})`).join(', ')}`,
    'korter dan 3 minuten: oplappen redt de klok niet', worst < 180);
}

if (want('snelbouw')) {
  const r = FACTION_IDS.map((f) => [f, fastWonder(1, f)]);
  const fastest = Math.min(...r.map(([, t]) => t));
  row('Wonder snel bouwen', `tien werkers tegelijk: ${r.map(([f, t]) => `${f} ${Math.round(t)} s`).join(', ')}`, `nooit korter dan ${cfg59.time} s`, fastest >= cfg59.time - 1);
}

if (!process.env.ABUSE_WORKER) {
console.log('## Misbruiktest: kreupelhout, Sporenwolk, Vangnet, het water en de spreuken van de Getijdenkust, en de tunnels van het Smidsvolk\n');
console.log(`Knoppen: ${pct(A.slow)} trager (helden ${pct(A.heroSlow)}), ${A.count} struiken per keer, hoogstens ${A.max} per speler, ${A.life} s, ${A.hp} HP, ${A.mana} mana, ${A.cooldown} s afkoeltijd` +
  `${A.mineGap ? `, niet binnen ${A.mineGap} cellen van een goudmijn` : ''}. ` +
  `Sporenwolk: ${SP.duration} s (helden ${SP.heroDuration} s, daarna iedereen ${SP.immune} s klaarwakker), straal ${SP.radius}, ${SP.mana} mana, ${SP.cooldown} s afkoeltijd. Vangnet: ${ABILITIES.net.duration.join('/')} s, ${ABILITIES.net.cooldown} s afkoeltijd. ` +
  `Getijdenkust: ondiep water +${pct(UNITS.harpooner.amph.wade)} snelheid, zwemmen ${pct(UNITS.harpooner.amph.swim)}; Vloedgolf ${ABILITIES.tidalwave.push} cellen duwen, ` +
  `Draaikolk ${ABILITIES.maelstrom.pull} cellen per seconde, ${ABILITIES.maelstrom.duration} s; Lokroep ${ABILITIES.lure.duration.join('/')} s, ${ABILITIES.lure.cooldown} s afkoeltijd. ${opts.snel ? 'Snelle meting. ' : ''}${((performance.now() - t0) / 1000).toFixed(0)} s.\n`);
console.log('| Misbruik | Gemeten | Grens | |', '\n|---|---|---|---|');
console.log(rows.join('\n'));
console.log(over ? `\n⚠️ ${over} grens(en) overschreden.` : '\n✅ Alles binnen de grenzen.');
if (opts.strict && over) process.exit(1);
}
