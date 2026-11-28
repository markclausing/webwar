#!/usr/bin/env node
// Kleine tests van de simulatie: bevelen in de wachtrij, patrouilleren en bouwen.
//
//   node tools/simtest.mjs
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (f) => import(pathToFileURL(path.join(root, 'js', f)).href);
const [{ generateMap }, { Sim }, { AI }, cfg, { KONINKRIJK }] = await Promise.all([imp('map.js'), imp('sim.js'), imp('ai.js'), imp('config.js'), imp('factions/koninkrijk.js')]);

let failed = 0;
function test(name, fn) {
  try { fn(); console.log(`✅ ${name}`); } catch (e) { failed++; console.log(`❌ ${name}\n   ${e.message}`); }
}
function assert(c, msg) { if (!c) throw new Error(msg); }

// empty flat arena with a keep for player 0
function arena() {
  const sim = new Sim(generateMap(1), [{ name: 'A' }, { name: 'B' }]);
  for (const e of sim.list) e.removed = true;
  sim.list = []; sim.entities.clear();
  sim.grid.b.fill(0);
  sim.checkWin = () => {};
  sim.spawnBuilding('keep', 0, 20, 20, true);
  sim.players[0].gold = sim.players[0].lumber = 5000;
  return sim;
}
const run = (sim, sec) => { for (let t = 0; t < sec; t += 0.05) { sim.tick(0.05); sim.drainEvents(); } };
const near = (u, x, z, d = 1.2) => Math.hypot(u.x - x, u.z - z) < d;

test('Shift-bevelen worden na elkaar uitgevoerd', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  const seen = [];
  sim.issue(0, { c: 'move', ids: [u.id], x: 50, z: 40 });
  sim.issue(0, { c: 'move', ids: [u.id], x: 50, z: 50, q: true });
  sim.issue(0, { c: 'move', ids: [u.id], x: 40, z: 50, q: true });
  assert(u.queued.length === 2, `verwacht 2 bevelen in de wachtrij, kreeg ${u.queued.length}`);
  for (let t = 0; t < 20; t += 0.05) {
    sim.tick(0.05);
    for (const [x, z] of [[50, 40], [50, 50], [40, 50]]) if (near(u, x, z) && !seen.some((p) => p[0] === x && p[1] === z)) seen.push([x, z]);
  }
  assert(seen.length === 3 && seen[0][1] === 40 && seen[1][0] === 50 && seen[2][0] === 40, `volgorde ${JSON.stringify(seen)}`);
  assert(u.order.type === 'idle' && near(u, 40, 50), 'eindigt niet bij het laatste punt');
});

test('Een gewoon bevel wist de wachtrij', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  sim.issue(0, { c: 'move', ids: [u.id], x: 60, z: 40 });
  sim.issue(0, { c: 'move', ids: [u.id], x: 60, z: 60, q: true });
  sim.issue(0, { c: 'move', ids: [u.id], x: 30, z: 30 });
  assert(u.queued.length === 0, 'wachtrij niet leeg');
  run(sim, 12);
  assert(near(u, 30, 30), `staat op ${u.x.toFixed(1)},${u.z.toFixed(1)}`);
});

test('Stoppen wist de wachtrij', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  sim.issue(0, { c: 'move', ids: [u.id], x: 60, z: 40 });
  sim.issue(0, { c: 'move', ids: [u.id], x: 60, z: 60, q: true });
  sim.issue(0, { c: 'stop', ids: [u.id] });
  assert(u.queued.length === 0 && u.order.type === 'idle', 'niet gestopt');
});

test('Shift op een stilstaande eenheid voert het bevel meteen uit', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  sim.issue(0, { c: 'move', ids: [u.id], x: 45, z: 40, q: true });
  assert(u.order.type === 'move' && u.queued.length === 0, `order ${u.order.type}, wachtrij ${u.queued.length}`);
});

test('Een boer bouwt twee boerderijen achter elkaar', () => {
  const sim = arena();
  const w = sim.spawnUnit('peasant', 0, 30, 30);
  const w2 = sim.spawnUnit('peasant', 0, 31, 30);
  sim.issue(0, { c: 'build', ids: [w.id, w2.id], type: 'farm', x: 34, z: 34 });
  const builder = [w, w2].find((x) => x.order.type === 'build');
  sim.issue(0, { c: 'build', ids: [w.id, w2.id], type: 'farm', x: 38, z: 34, q: true });
  assert(builder.queued.length === 1, 'tweede boerderij niet bij dezelfde boer in de wachtrij');
  run(sim, 60);
  const farms = sim.list.filter((e) => e.type === 'farm');
  assert(farms.length === 2 && farms.every((f) => f.progress >= 1), `boerderijen: ${farms.map((f) => f.progress.toFixed(2)).join(', ')}`);
});

test('Shift-bouwen met een verzamelende boer begint meteen en gaat daarna verder met verzamelen', () => {
  const sim = arena();
  const mine = sim.spawnMine(28, 14);
  const w = sim.spawnUnit('peasant', 0, 26, 20);
  sim.issue(0, { c: 'gather', ids: [w.id], target: mine.id });
  run(sim, 2);
  while (w.inside) run(sim, 0.05);
  sim.issue(0, { c: 'build', ids: [w.id], type: 'farm', x: 34, z: 26, q: true });
  sim.issue(0, { c: 'build', ids: [w.id], type: 'farm', x: 37, z: 26, q: true });
  assert(w.order.type === 'build' && w.queued.length === 1, `order ${w.order.type}, wachtrij ${w.queued.length}`);
  run(sim, 60);
  const farms = sim.list.filter((e) => e.type === 'farm' && e.progress >= 1);
  assert(farms.length === 2, `${farms.length} boerderijen af`);
  assert(w.order.type === 'gather', `daarna ${w.order.type}`);
});

test('Patrouilleren loopt heen en weer', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  sim.issue(0, { c: 'patrol', ids: [u.id], x: 50, z: 40 });
  let atB = 0, backA = 0;
  for (let t = 0; t < 14; t += 0.05) {
    sim.tick(0.05);
    if (!atB && near(u, 50, 40)) atB = t;
    if (atB && !backA && near(u, 40, 40)) backA = t;
  }
  assert(atB && backA, `heen ${atB}, terug ${backA}`);
  assert(u.order.type === 'patrol', `order is ${u.order.type}`);
});

test('Een patrouille valt vijanden onderweg aan en loopt daarna verder', () => {
  const sim = arena();
  const u = sim.spawnUnit('knight', 0, 40, 40);
  const foe = sim.spawnUnit('peasant', 1, 46, 40);
  sim.issue(0, { c: 'patrol', ids: [u.id], x: 56, z: 40 });
  run(sim, 25);
  assert(foe.dead || foe.removed, 'vijand leeft nog');
  assert(u.order.type === 'patrol', `order is ${u.order.type}`);
});

test('Patrouille in de wachtrij begint bij het vorige punt', () => {
  const sim = arena();
  const u = sim.spawnUnit('swordsman', 0, 40, 40);
  sim.issue(0, { c: 'move', ids: [u.id], x: 50, z: 40 });
  sim.issue(0, { c: 'patrol', ids: [u.id], x: 50, z: 50, q: true });
  const p = u.queued[0];
  assert(p && p.type === 'patrol' && Math.abs(p.ax - 50) < 0.6 && Math.abs(p.az - 40) < 0.6, JSON.stringify(p));
  const wp = sim.waypoints(u);
  assert(wp.length === 3 && wp[0].k === 0 && wp[1].k === 3, `waypoints ${JSON.stringify(wp)}`);
});

test('Een nieuwe factie is alleen data: de sim en de AI spelen hem zonder codewijziging', () => {
  // a renamed copy of the Kingdom: every type gets a new name
  const ren = (t) => 'x_' + t;
  const remap = (obj) => Object.fromEntries(Object.entries(obj).map(([k, d]) => [ren(k), { ...d, trains: d.trains && d.trains.map(ren) }]));
  const K = KONINKRIJK;
  const F = {
    ...K, id: 'testvolk', name: 'Testvolk', hall: ren(K.hall), worker: ren(K.worker), hero: ren(K.hero),
    buildMenu: K.buildMenu.map(ren), units: remap(K.units), buildings: remap(K.buildings), abilities: {},
    ai: { ...K.ai, farm: ren(K.ai.farm), barracks: ren(K.ai.barracks), tower: ren(K.ai.tower), melee: ren(K.ai.melee), ranged: ren(K.ai.ranged), heavy: ren(K.ai.heavy) },
  };
  cfg.registerFaction(F);
  const sim = new Sim(generateMap(5), [{ name: 'A', faction: 'koninkrijk' }, { name: 'B', faction: 'testvolk' }]);
  const start = new Set(sim.list.filter((e) => e.owner === 1).map((e) => e.type));
  assert(start.has('x_keep') && start.has('x_peasant') && start.has('x_champion'), `start: ${[...start].join(', ')}`);
  const ais = [new AI(sim, 0, 'normal'), new AI(sim, 1, 'normal')];
  for (let t = 0; t < 360 && sim.winner < 0; t += 0.05) { sim.tick(0.05); ais[0].update(0.05); ais[1].update(0.05); sim.drainEvents(); sim.treeEvents.length = 0; }
  const mine = sim.list.filter((e) => e.owner === 1 && !e.removed);
  const types = new Set(mine.map((e) => e.type));
  assert(types.has('x_barracks') && types.has('x_farm'), `gebouwd: ${[...types].join(', ')}`);
  assert([...types].some((t) => t === 'x_swordsman' || t === 'x_bowman' || t === 'x_knight'), `soldaten: ${[...types].join(', ')}`);
  assert(mine.every((e) => e.type.startsWith('x_')), 'eenheid van een andere factie');
});

if (failed) { console.log(`\n${failed} test(s) mislukt`); process.exit(1); }
