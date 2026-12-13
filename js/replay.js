// Replays. A match is its start (map, players, the seed of its chance) plus every command at the tick it
// came in: the computer's, every player's, a guest's from far away. The simulation is deterministic (its own
// seeded RNG, dmath.js for the math browsers disagree on), so the same commands give the same match again,
// in any browser. A replay of a quarter of an hour is some 10 to 20 kB: small enough for a link.
import { Sim } from './sim.js';
import { PathFinder } from './path.js';
import { generateMap, MAP_IDS } from './map.js';
import { buildCustomMap, decodeDoc, b64, unb64, pipe } from './custommap.js';
import * as CONFIG from './config.js';
import { FACTIONS } from './factions/index.js';

export const REPLAY_V = 1;
const MARK_EVERY = 200;   // a fingerprint of the match every 10 seconds: to notice a replay going its own way
const CP_EVERY = 600;     // while watching, a copy of the match every 30 seconds: to jump back without starting over
const MAX_CP = 40;        // (a long match: then one every minute, and so on)
export const MAX_TICKS = 20 * 60 * 150; // two and a half hours

// ---------- fingerprint ----------
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
export function fingerprint(sim) {
  let h = 2166136261;
  const num = (v) => { f64[0] = +v || 0; h = Math.imul(h ^ u32[0], 16777619); h = Math.imul(h ^ u32[1], 16777619); };
  num(sim.rng.s); num(sim.time); num(sim.list.length);
  for (const e of sim.list) { num(e.id); num(e.x); num(e.z); num(e.hp); num(e.rot); num(e.mana); num(e.removed ? 1 : 0); }
  for (const p of sim.pids) { const P = sim.players[p]; num(P.gold); num(P.lumber); num(P.stardust); num(P.food); }
  return h >>> 0;
}

// ---------- recording ----------
// a command as the sim gets it: through JSON (as a guest's does), with ground positions to the centimetre
const tidy = (k, v) => ((k === 'x' || k === 'z') && typeof v === 'number' ? Math.round(v * 100) / 100 : v);

export class Recorder {
  // head: { map, seed, landscape, custom, me, online }; the players and the seed come from the sim
  constructor(sim, head) {
    this.sim = sim;
    this.cmds = []; // [ticks since the previous command, pid, command]
    this.marks = [];
    this.last = 0;
    this.rep = null;
    this.head = {
      v: REPLAY_V, at: Date.now(), ...head, simSeed: sim.seed, wonders: sim.wonders ? 1 : 0,
      players: sim.pids.map((p) => { const P = sim.players[p]; return { n: P.name, f: P.faction, t: P.team, ai: P.ai ? 1 : 0 }; }),
    };
    // the sim hands every command (and the computer's gathering bonus) to us first and carries out our copy:
    // so what it does is exactly what is written down
    sim.rec = (pid, c) => {
      const s = JSON.stringify(c, tidy);
      this.cmds.push([sim.tickN - this.last, pid, JSON.parse(s)]);
      this.last = sim.tickN;
      return JSON.parse(s);
    };
  }
  // after every tick (before the commands for the next one)
  tick() { if (this.sim.tickN % MARK_EVERY === 0) this.marks.push(fingerprint(this.sim)); }
  // the replay so far; `final` when the match is over (the recording stops)
  finish(final = true) {
    const S = this.sim;
    if (final) S.rec = null;
    const rep = { ...this.head, ticks: S.tickN, winner: S.winner, cmds: this.cmds.slice(), marks: this.marks.slice() };
    if (final) this.rep = rep;
    return rep;
  }
}

// ---------- a replay as text: for a link or a file ----------
export async function encodeReplay(rep) {
  const bytes = new TextEncoder().encode(JSON.stringify(rep));
  return 'WWR1.' + b64(await pipe(bytes, new CompressionStream('deflate-raw')));
}
// (a replay comes from someone else: check everything the game will use)
export async function decodeReplay(code) {
  const m = /WWR1\.([A-Za-z0-9_-]+)/.exec(code || '');
  if (!m) throw new Error('Dit is geen replay van WebWar.');
  let rep;
  try { rep = JSON.parse(new TextDecoder().decode(await pipe(unb64(m[1]), new DecompressionStream('deflate-raw')))); }
  catch (e) { throw new Error('De replay is beschadigd: misschien is de link niet helemaal meegekomen.'); }
  if (!rep || rep.v !== REPLAY_V) throw new Error('Deze replay komt uit een andere versie van het spel.');
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const ok = Array.isArray(rep.players) && rep.players.length >= 2 && rep.players.length <= 4 && int(rep.ticks, 0, MAX_TICKS) && int(rep.simSeed, 0, 0xffffffff)
    && Array.isArray(rep.cmds) && rep.cmds.length <= 400000 && Array.isArray(rep.marks)
    && (rep.custom ? typeof rep.custom === 'string' : MAP_IDS.includes(rep.map) && Number.isFinite(rep.seed));
  if (!ok) throw new Error('De replay is beschadigd.');
  rep.players = rep.players.map((p, s) => ({ n: String(p && p.n || `Speler ${s + 1}`).slice(0, 24), f: FACTIONS[p && p.f] ? p.f : undefined, t: int(p && p.t, 0, 9) ? p.t : undefined, ai: p && p.ai ? 1 : 0 }));
  rep.cmds = rep.cmds.filter((c) => Array.isArray(c) && int(c[0], 0, MAX_TICKS) && int(c[1], 0, 4) && c[2] && typeof c[2] === 'object');
  rep.marks = rep.marks.filter((h) => int(h, 0, 0xffffffff));
  rep.me = int(rep.me, 0, 4) ? rep.me : 0;
  rep.winner = Number.isInteger(rep.winner) ? rep.winner : -1;
  return rep;
}
export async function replayMap(rep) {
  if (rep.custom) return buildCustomMap(await decodeDoc(rep.custom), rep.custom);
  return generateMap(rep.seed, rep.map, rep.landscape || null);
}
export const replaySim = (rep, map) => new Sim(map, rep.players.map((p) => ({ name: p.n, faction: p.f, team: p.t, ai: !!p.ai })), { seed: rep.simSeed, wonders: rep.wonders !== 0 }); // (wonders: #59)

// ---------- a copy of a match ----------
// Everything in the sim is copied, except what never changes during a match: the map and the game's data
// (unit types, spells, factions), which the copy shares. The path finder is only scratch paper: a copy that
// is going to play gets a clean one.
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  SHARED = new WeakSet();
  const mark = (o) => {
    if (!o || (typeof o !== 'object' && typeof o !== 'function') || SHARED.has(o)) return;
    SHARED.add(o);
    if (ArrayBuffer.isView(o)) return;
    for (const k of Object.keys(o)) mark(o[k]);
  };
  for (const k of Object.keys(CONFIG)) mark(CONFIG[k]);
  mark(FACTIONS);
  return SHARED;
}
export function cloneSim(sim, play = false) {
  const S = shared(), memo = new Map();
  const copy = (v) => {
    if (v === null || typeof v !== 'object' || S.has(v) || v === sim.map) return v;
    let c = memo.get(v);
    if (c) return c;
    if (Array.isArray(v)) {
      c = new Array(v.length); memo.set(v, c);
      for (let i = 0; i < v.length; i++) if (i in v) c[i] = copy(v[i]);
      return c;
    }
    if (ArrayBuffer.isView(v)) { c = v.slice(); memo.set(v, c); return c; }
    if (v instanceof Map) { c = new Map(); memo.set(v, c); for (const [k, x] of v) c.set(copy(k), copy(x)); return c; }
    if (v instanceof Set) { c = new Set(); memo.set(v, c); for (const x of v) c.add(copy(x)); return c; }
    c = Object.create(Object.getPrototypeOf(v)); memo.set(v, c);
    for (const k of Object.keys(v)) c[k] = copy(v[k]);
    return c;
  };
  const { pf, pfA, rec } = sim;
  sim.pf = null; sim.pfA = null; sim.rec = null;
  let c;
  try { c = copy(sim); } finally { sim.pf = pf; sim.pfA = pfA; sim.rec = rec; }
  c.events = []; c.treeEvents = [];
  if (play) { c.pf = new PathFinder(c.grid); c.pfA = new PathFinder(c.grid, true); }
  return c;
}

// ---------- watching ----------
// Plays a replay tick by tick; jumps to any moment (back: from the nearest copy before it).
const apply = (sim, pid, c) => {
  c = JSON.parse(JSON.stringify(c)); // the sim may keep parts of a command: every playing gets its own
  if (c.c === '$bonus') sim.setBonus(pid, Math.max(0, Math.min(3, +c.v || 0)));
  else sim.issue(pid, c);
};
export class ReplayPlayer {
  constructor(rep, map) {
    this.rep = rep;
    this.end = rep.ticks;
    this.at = new Float64Array(rep.cmds.length); // the tick of every command
    let t = 0;
    rep.cmds.forEach((c, i) => { t += c[0]; this.at[i] = t; });
    this.sim = replaySim(rep, map);
    this.k = 0;          // the next command
    this.off = -1;       // the first tick at which the match went another way than the recorded one
    this.cpEvery = CP_EVERY;
    this.cps = [{ tick: 0, k: 0, sim: cloneSim(this.sim) }];
  }
  get tick() { return this.sim.tickN; }
  get done() { return this.sim.tickN >= this.end; }
  // one tick: first the commands that came in before it
  step() {
    const S = this.sim, C = this.rep.cmds;
    while (this.k < C.length && this.at[this.k] <= S.tickN) { apply(S, C[this.k][1], C[this.k][2]); this.k++; }
    S.tick(CONFIG.TICK);
    S.treeEvents.length = 0;
    const n = S.tickN;
    if (n % MARK_EVERY === 0 && this.off < 0) {
      const want = this.rep.marks[n / MARK_EVERY - 1];
      if (want !== undefined && fingerprint(S) !== want) this.off = n;
    }
    if (n % this.cpEvery === 0 && !this.cps.some((c) => c.tick === n)) this.keep();
  }
  keep() {
    this.cps.push({ tick: this.sim.tickN, k: this.k, sim: cloneSim(this.sim) });
    this.cps.sort((a, b) => a.tick - b.tick);
    if (this.cps.length > MAX_CP) {
      this.cpEvery *= 2;
      this.cps = this.cps.filter((c) => c.tick % this.cpEvery === 0);
    }
  }
  // to `tick`: from the nearest copy before it when that saves work (always when going back).
  // Returns true when the sim was replaced (whoever shows it has to look at the new one).
  jump(tick) {
    tick = Math.max(0, Math.min(this.end, tick | 0));
    let cp = null;
    for (const c of this.cps) if (c.tick <= tick) cp = c;
    if (tick >= this.sim.tickN && (!cp || cp.tick <= this.sim.tickN)) { this.target = tick; return false; }
    this.sim = cloneSim(cp.sim, true);
    this.k = cp.k;
    this.target = tick;
    return true;
  }
  // play on towards the target of jump() for at most `ms` milliseconds; true when there
  advance(ms) {
    const t0 = performance.now();
    while (this.sim.tickN < this.target) {
      this.step();
      this.sim.events.length = 0;
      if ((this.sim.tickN & 15) === 0 && performance.now() - t0 > ms) return false;
    }
    return true;
  }
}

// ---------- the replays of your last matches, in this browser ----------
const KEY = 'ww_replays', KEEP = 15, BUDGET = 1500000; // characters in localStorage
export function listReplays() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
// (`foreign`: someone else's, opened from a link or a file)
export function keepReplay(rep, code, foreign = false) {
  const id = `${rep.at}-${rep.simSeed}`;
  const had = listReplays().find((r) => r.id === id);
  if (had && !had.foreign) foreign = false; // your own, opened again from its file or link
  let list = listReplays().filter((r) => r.id !== id);
  list.unshift({ id, at: rep.at, map: rep.custom ? 'eigen' : rep.map, names: rep.players.map((p) => p.n), teams: rep.players.map((p) => p.t), me: rep.me, winner: rep.winner, ticks: rep.ticks, foreign: foreign ? 1 : 0, code });
  list = list.slice(0, KEEP);
  while (list.length > 1 && JSON.stringify(list).length > BUDGET) list.pop();
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { console.warn('replay niet bewaard', e); }
  return id;
}
export function dropReplay(id) {
  try { localStorage.setItem(KEY, JSON.stringify(listReplays().filter((r) => r.id !== id))); } catch (e) { /* ignore */ }
}
