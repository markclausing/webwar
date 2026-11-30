#!/usr/bin/env node
// Pathfinding-test: groepen door smalle doorgangen.
//
//   node tools/pathtest.mjs            # alle scenario's, rapport in de terminal
//   node tools/pathtest.mjs --strict   # exitcode 1 als een scenario faalt
//
// Elk scenario bouwt een muur met een gat van een paar cellen breed op een lege kaart,
// stuurt een groep eenheden naar de overkant en meet of iedereen aankomt, hoe lang dat
// duurt en of eenheden na aankomst blijven "dansen".
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const imp = (f) => import(pathToFileURL(path.join(root, 'js', f)).href);
const [{ generateMap, MAP_IDS }, { Sim }] = await Promise.all([imp('map.js'), imp('sim.js')]);
const strict = process.argv.includes('--strict');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// An empty, flat arena: all entities removed and the grid cleared, then a wall with a gap.
// gapX moves the gap sideways; depth > 2 turns it into a corridor (a path through a forest).
function arena(gap, { wallLen = 30, gapX = 48, depth = 2 } = {}) {
  const sim = new Sim(generateMap(1), [{ name: 'A' }, { name: 'B' }]);
  for (const e of sim.list) e.removed = true;
  sim.list = []; sim.entities.clear();
  sim.grid.b.fill(0);
  sim.players[0].alive = sim.players[1].alive = true;
  sim.checkWin = () => {};
  const N = sim.N, wz = 48;
  for (let x = 48 - wallLen; x < 48 + wallLen; x++) {
    if (x >= gapX - (gap >> 1) && x < gapX - (gap >> 1) + gap) continue;
    for (let z = wz; z < wz + depth; z++) if (x >= 0 && x < N) sim.grid.b[z * N + x] = 2;
  }
  return sim;
}

function run({ name, gap, units, type = 'swordsman', mixed = false, attack = false, limit = 60, gapX = 48, depth = 2, oncoming = 0, blockers = 0 }) {
  Math.random = mulberry32(gap * 100 + units + gapX + depth * 7 + oncoming * 13 + blockers * 17);
  const sim = arena(gap, { gapX, depth });
  const wallEnd = 48 + depth;
  const us = [];
  const types = mixed ? ['swordsman', 'bowman', 'knight', 'peasant'] : [type];
  const cols = Math.ceil(Math.sqrt(units));
  for (let i = 0; i < units; i++) {
    const x = 48 + ((i % cols) - cols / 2) * 1.3, z = 38 - Math.floor(i / cols) * 1.3;
    us.push(sim.spawnUnit(types[i % types.length], 0, x, z));
  }
  const ids = us.map((u) => u.id);
  const tx = 48, tz = wallEnd + 12;
  // a second group coming the other way through the same gap
  const other = [];
  for (let i = 0; i < oncoming; i++) {
    other.push(sim.spawnUnit(types[i % types.length], 0, 48 + ((i % 4) - 2) * 1.3, tz + 2 + Math.floor(i / 4) * 1.3));
  }
  // idle friendly units standing in the corridor
  for (let i = 0; i < blockers; i++) sim.spawnUnit('swordsman', 0, gapX - 0.5 + (i % 2), 48 + 0.5 + Math.floor(i / 2) * 1.2);
  sim.issue(0, { c: attack ? 'amove' : 'move', ids, x: tx, z: tz });
  if (other.length) sim.issue(0, { c: 'move', ids: other.map((u) => u.id), x: 48, z: 36 });
  let t = 0, allIdle = -1;
  const dt = 0.05;
  for (; t < limit; t += dt) {
    sim.tick(dt);
    sim.drainEvents();
    if (allIdle < 0 && us.every((u) => u.order.type === 'idle') && other.every((u) => u.order.type === 'idle')) allIdle = t;
    if (allIdle >= 0 && t > allIdle + 4) break;
  }
  // dancing: movement during the last 3 s while everybody is idle
  let dance = 0;
  const before = us.map((u) => [u.x, u.z]);
  for (let k = 0; k < 60; k++) { sim.tick(dt); sim.drainEvents(); }
  us.forEach((u, i) => { dance = Math.max(dance, Math.hypot(u.x - before[i][0], u.z - before[i][1])); });
  const across = us.filter((u) => u.z > wallEnd).length + other.filter((u) => u.z < 48).length;
  const n = units + other.length;
  const near = us.filter((u) => Math.hypot(u.x - tx, u.z - tz) < 2 + Math.sqrt(units) * 0.9).length +
    other.filter((u) => Math.hypot(u.x - 48, u.z - 36) < 2 + Math.sqrt(oncoming) * 0.9).length;
  const gaveUp = n - across;
  const ok = across === n && near === n && dance < 0.3 && allIdle >= 0;
  units = n;
  return { name, ok, across, near, gaveUp, units, time: allIdle >= 0 ? allIdle : null, dance };
}

const SCENARIOS = [
  { name: '20 zwaardvechters, gat van 2', gap: 2, units: 20 },
  { name: '20 gemengd, gat van 2', gap: 2, units: 20, mixed: true },
  { name: '12 ridders, gat van 2', gap: 2, units: 12, type: 'knight' },
  { name: '30 gemengd, gat van 3', gap: 3, units: 30, mixed: true },
  { name: '20 gemengd, aanvalsbeweging, gat van 2', gap: 2, units: 20, mixed: true, attack: true },
  { name: '20 gemengd, gat opzij', gap: 2, units: 20, mixed: true, gapX: 30 },
  { name: '20 gemengd, bospad 2 breed en 10 lang', gap: 2, units: 20, mixed: true, depth: 10, gapX: 40 },
  { name: '12 + 12 tegemoetkomend, gat van 2', gap: 2, units: 12, mixed: true, oncoming: 12 },
  { name: '16 door eigen wachtende eenheden', gap: 2, units: 16, mixed: true, depth: 6, blockers: 4 },
  { name: '40 gemengd, gat van 2', gap: 2, units: 40, mixed: true },
  { name: '20 + 20 tegemoetkomend, bospad van 10', gap: 2, units: 20, mixed: true, oncoming: 20, depth: 10 },
  { name: '30 door 6 wachtenden in bospad', gap: 2, units: 30, mixed: true, depth: 8, blockers: 6 },
  { name: '20 gemengd, open veld', gap: 60, units: 20, mixed: true },
];

let fail = 0;
console.log('Scenario'.padEnd(42), 'Ok ', 'Overkant', 'Bij doel', 'Tijd (s)', 'Dansen');
for (const s of SCENARIOS) {
  const r = run(s);
  if (!r.ok) fail++;
  console.log(r.name.padEnd(42), r.ok ? '✅ ' : '❌ ', `${r.across}/${r.units}`.padEnd(8), `${r.near}/${r.units}`.padEnd(8),
    (r.time == null ? '–' : r.time.toFixed(1)).padEnd(8), r.dance.toFixed(2));
}

// Random group moves on real generated maps (no enemies, so nobody stops to fight): every map of the pool in turn.
function realMaps(maps = MAP_IDS.length, trials = 16) {
  let total = 0, arrived = 0, moves = 0, time = 0;
  for (let m = 1; m <= maps; m++) {
    for (let k = 0; k < trials; k++) {
      Math.random = mulberry32(m * 100 + k);
      const R = mulberry32(m * 999 + k);
      const sim = new Sim(generateMap(m * 37 + 1, MAP_IDS[(m - 1) % MAP_IDS.length]), [{ name: 'A' }, { name: 'B' }]);
      sim.list = sim.list.filter((e) => e.kind !== 'unit');
      for (const [id, e] of sim.entities) if (e.kind === 'unit') sim.entities.delete(id);
      for (const e of sim.list) if (e.kind === 'building') e.owner = 0;
      sim.checkWin = () => {};
      const pick = () => {
        for (;;) {
          const c = sim.grid.nearestFree((4 + R() * 88) | 0, (4 + R() * 88) | 0, 3);
          if (c) return { x: c[0] + 0.5, z: c[1] + 0.5 };
        }
      };
      const a = pick(), b = pick();
      const types = ['swordsman', 'bowman', 'knight', 'peasant', 'swordsman'];
      const us = [];
      for (let i = 0; i < 20; i++) us.push(sim.spawnUnit(types[i % 5], 0, a.x + (i % 5) - 2, a.z + Math.floor(i / 5) - 2));
      // skip trials where a unit starts in a pocket it cannot leave
      const reach = (u) => { const p = sim.pf.find(u.x, u.z, b.x, b.z, null, 20000); const l = p && p[p.length - 1]; return l && Math.hypot(l.x - b.x, l.z - b.z) < 2; };
      if (!us.every(reach)) continue;
      moves++;
      sim.issue(0, { c: 'move', ids: us.map((u) => u.id), x: b.x, z: b.z });
      let t = 0;
      for (; t < 90; t += 0.05) { sim.tick(0.05); sim.drainEvents(); if (us.every((u) => u.order.type === 'idle')) break; }
      time += t;
      total += us.length;
      arrived += us.filter((u) => Math.hypot(u.x - b.x, u.z - b.z) < 7).length;
    }
  }
  return { moves, total, arrived, time: time / moves };
}
const rm = realMaps();
const rmOk = rm.arrived / rm.total >= 0.99;
if (!rmOk) fail++;
console.log(`Echte kaarten: ${rm.moves} groepsbewegingen van 20 eenheden, ${rm.arrived}/${rm.total} aangekomen ` +
  `(${(100 * rm.arrived / rm.total).toFixed(1)}%), gemiddeld ${rm.time.toFixed(1)} s. ${rmOk ? '✅' : '❌'}`);
if (strict && fail) process.exit(1);
