// Missions (#32): the tutorial and the campaign are scripts on top of an ordinary match.
//
// A mission is a plain object (js/missions/): its map, its players, a setup and a script. The script is a
// generator function: it does things (a line of dialogue, a new goal, a few bandits) and `yield`s what it waits
// for (a time, a place, a death, a building). The mission runs it once per tick of the simulation, after the
// tick, so a script sees the world exactly as the tick left it. Several scripts can run side by side (`thread`).
//
//   *script(m) {
//     yield m.say('joris', 'Daar is de mijn!');
//     m.goal('mine', 'Herover de goudmijn');
//     yield m.killed('guards');
//     m.done('mine');
//   }
//
// A mission can open with a cut-scene (`intro`, #33): black bars, the camera on a path, actors who walk and talk,
// lines as subtitles. Overslaan plays the rest of it at once.
//
// This file is only the logic: it never touches the page, so a mission also runs in Node (tools/simtest.mjs).
// What is shown (dialogue, goals, the arrow of the tutorial, the camera) goes through `ui` (js/missionui.js);
// without one, a line of dialogue is read at once.
import { BUILDINGS, NEUTRAL } from './config.js';
import { atan2, hypot } from './dmath.js';
import { footprint, placementCheck } from './rules.js';
import { factionOf } from './factions/index.js';

// a thing to wait for: test() is asked once per tick until it says yes
const wait = (test, extra) => Object.assign({ test }, extra);

export class Mission {
  // def: the mission (js/missions/), sim: the match, opts: { ui, game, difficulty }
  constructor(sim, def, opts = {}) {
    this.sim = sim;
    this.def = def;
    this.ui = opts.ui || null;
    this.game = opts.game || null;
    this.aiList = opts.ais || null; // (headless: the computer players; in the game they are the game's)
    this.diff = opts.difficulty || 'normal';
    this.me = def.me ?? 0;
    this.speakers = def.speakers || {};
    this.goals = [];         // { id, text, state: 'open' | 'done' | 'failed', optional }
    this.threads = [];
    this.tags = new Map();   // a name for a group of entities: tag -> Set of ids
    this.events = [];        // the events of the tick being run (for event waits)
    this.result = null;      // { win, title, sub } once the mission is decided
    this.lines = [];         // dialogue still to be read: { who, text, pause, done }
    this.guideStep = null;   // the tutorial's current instruction (see guide())
    this.vars = {};          // free room for a script's own state
    this.cine = null;        // the cut-scene being played: { skip, done, fog }
    this.actors = {};        // speaker -> the unit that is them in the world (it talks with its hands)
    this.walks = [];         // actors on their way: { u, x, z, home, scene, face, done }
    this.seq = 0;            // every event a mission has seen gets a number (for event waits)
    this.cursor = 0;         // a new event wait sees the events from this number on
    // the mission decides who wins; by default you lose with your last building, like in a match
    sim.checkWin = () => this.checkLose();
    this.ui?.start(this);
    def.setup?.(this);
    const main = def.script ? def.script(this) : null;
    if (def.intro || main) this.thread((function* (m) { if (def.intro) yield m.scene(def.intro); if (main) yield* main; })(this));
  }

  // ---------- running the scripts ----------
  // start a script next to the others; returns it (stop it with `stop(t)`)
  thread(gen, scene = null) {
    const t = { gen, wait: null, done: false, scene };
    this.threads.push(t);
    this.run(t);
    return t;
  }
  stop(t) { if (t) t.done = true; }
  run(t) {
    // a skipped scene waits for nothing: the rest of it happens at once
    const skip = () => t.scene && t.scene.skip;
    for (let guard = 0; guard < (skip() ? 20000 : 200) && !t.done && !this.result; guard++) {
      if (t.wait && !skip() && !t.wait.test(this)) return;
      const v = t.wait ? t.wait.value : undefined;
      // what happens from here on: after the event just waited for, else only what is still to come
      this.cursor = t.wait && t.wait.mseq !== undefined ? t.wait.mseq + 1 : this.seq;
      const r = t.gen.next(v);
      if (r.done) { t.done = true; return; }
      t.wait = r.value || wait(() => true); // a bare `yield`: on in the next tick
      if (!r.value) return;
    }
  }
  // one tick of the world has passed (evs: its events)
  tick(evs = []) {
    this.events = evs;
    for (const e of evs) e.mseq = this.seq++;
    // a line while the world goes on (a subtitle, a shout) goes by itself once it has been on screen long enough
    // to read: nothing waits on someone who is busy fighting
    const l = this.lines[0];
    if (l && !l.pause) { l.t0 ??= this.sim.time; if (this.sim.time - l.t0 >= l.read) this.read(); }
    for (const w of this.walks) {
      if (w.done) continue;
      if (this.sim.time > w.until) this.arrive(w, true); // stuck somewhere: there at once
      else if (w.u.dead || w.u.removed || w.u.order.type !== 'move' || hypot(w.u.x - w.x, w.u.z - w.z) < 1.2) this.arrive(w, false);
    }
    this.walks = this.walks.filter((w) => !w.done);
    for (const t of this.threads.slice()) this.run(t);
    this.threads = this.threads.filter((t) => !t.done);
    this.events = [];
  }
  // a line of dialogue that stops the world is on screen
  get holding() { return !!this.lines.length && this.lines[0].pause && !this.result; }

  // ---------- things to wait for (yield them) ----------
  wait(seconds) { const at = this.sim.time + seconds; return wait(() => this.sim.time >= at - 1e-9); }
  until(fn) { return wait(() => !!fn(this)); }
  any(...ws) { return wait(() => ws.some((w) => w.test(this))); }
  all(...ws) { return wait(() => ws.every((w) => w.test(this))); }
  // an event of this tick (sim.emit): `yield m.event('heroDied', (e) => e.p === 0)`; its value is the event
  event(type, fn = () => true) {
    // (it only sees what happens after it was made: a loop waiting for 'toll' counts each toll once)
    const from = this.cursor;
    const w = wait(() => {
      const e = this.events.find((ev) => ev.mseq >= from && ev.type === type && fn(ev));
      if (e) { w.value = e; w.mseq = e.mseq; }
      return !!e;
    });
    return w;
  }
  // every unit of a tag (or a list of entities or ids) is dead
  killed(who) { return wait(() => this.alive(who).length === 0); }
  // a unit of `owner` stands in the circle { x, z, r } (filter: which units count)
  entered(area, owner = this.me, filter = () => true) {
    return wait(() => { let hit = false; this.sim.queryUnits(area.x, area.z, area.r, (u) => { if (u.owner === owner && u.kind === 'unit' && !u.dead && filter(u)) hit = true; }); return hit; });
  }
  // `n` finished buildings of a type
  built(type, n = 1, owner = this.me) { return wait(() => this.count(type, owner, true) >= n); }
  // `n` living units of a type
  have(type, n = 1, owner = this.me) { return wait(() => this.count(type, owner) >= n); }

  // ---------- dialogue ----------
  // one line: who speaks (a key of `speakers`) and what. The script waits until it is read; with
  // `{ pause: false }` the world goes on meanwhile (a shout in the middle of a fight), and the line goes by itself.
  say(who, text, opts = {}) {
    const line = this.queue(who, text, opts);
    return wait(() => line.done);
  }
  // several lines in a row, skippable as one conversation: `yield m.talk([['joris', '…'], ['teun', '…']])`
  talk(lines, opts = {}) {
    const group = (this.talkN = (this.talkN || 0) + 1);
    const ls = lines.map(([who, text]) => this.queue(who, text, { ...opts, group }, false));
    if (ls.some((l) => !l.done)) this.ui.line(); // (all of it in the queue first: the screen knows more follows)
    return wait(() => ls.every((l) => l.done));
  }
  queue(who, text, opts, show = true) {
    // in a scene a line is a subtitle: the world goes on, and it goes by itself after a while
    const sc = this.cine;
    const line = { who, text, pause: opts.pause !== false && !sc, done: !this.ui || !!sc?.skip, group: opts.group || 0, ent: this.actor(who), scene: sc, read: Math.min(6, 1.2 + text.length * 0.042) };
    if (!line.done) { this.lines.push(line); if (show) this.ui.line(); }
    return line;
  }
  // the UI has read the first line, or skipped its whole conversation
  read(skip = false) {
    const first = this.lines[0];
    if (!first) return;
    const drop = skip && first.group ? this.lines.filter((l) => l.group === first.group) : [first];
    for (const l of drop) l.done = true;
    this.lines = this.lines.filter((l) => !l.done);
  }
  // who speaks; no one (null) is the narrator
  speaker(key) { return key ? this.speakers[key] || { name: key, unit: null, pid: this.me } : { name: '', unit: null, pid: null, narrator: true }; }
  // the unit that plays a speaker in the world: `m.cast('teun', peasant)`
  cast(key, ent) { this.actors[key] = ent; }
  actor(key) { const e = key && this.actors[key]; return e && !e.dead && !e.removed ? e : null; }

  // ---------- cut-scenes (#33) ----------
  // `yield m.scene(function* (m) { … })`: black bars, no orders, lines as subtitles, the fog lifted (unless
  // { fog: true }). Overslaan runs the rest at once: no more waiting, walkers arrive, the camera takes its last shot.
  scene(fn, opts = {}) {
    const sc = { skip: false, done: false, fog: opts.fog === true };
    this.cine = sc;
    this.ui?.cinema(sc);
    const m = this;
    this.thread((function* () { yield* fn(m); m.endScene(sc); })(), sc);
    return wait(() => sc.done);
  }
  endScene(sc) {
    if (sc.done) return;
    sc.done = true;
    if (this.cine === sc) this.cine = null;
    for (const l of this.lines) if (l.scene === sc) l.done = true;
    this.lines = this.lines.filter((l) => !l.done);
    this.ui?.cinema(null);
  }
  skipScene() {
    const sc = this.cine;
    if (!sc || sc.skip) return;
    sc.skip = true;
    this.ui?.cut(); // (a camera move under way: at its end at once)
    for (const l of this.lines) if (l.scene === sc) l.done = true;
    this.lines = this.lines.filter((l) => !l.done);
    for (const w of this.walks) if (w.scene === sc) this.arrive(w, true);
    const t = this.threads.find((x) => x.scene === sc);
    if (t) this.run(t);
  }
  // the credits (missie 9): they roll up the screen in `time` seconds, in a scene of their own (so skipping it skips
  // only them); waits as long. The lines: '# ' a title, '## ' a heading, 'wie | wat' a name and its part, '!' the end
  credits(roll, time = 30) {
    this.ui?.credits(roll, time);
    return this.wait(time);
  }
  // the camera to { x, z, dist, yaw, pitch } (or { follow: unit, dist, … }) in `time` seconds (0: a cut); waits as long
  shot(pose, time = 0) {
    this.ui?.shot(pose, this.cine?.skip ? 0 : time);
    return this.wait(time);
  }
  // actors walk somewhere (a group spreads out round x, z); { face: what to look at once there, max: seconds
  // before a stuck one is simply put there (25) }. Waits until all are there. A guard (home) guards the new spot.
  walk(who, x, z, opts = {}) {
    const us = this.alive(who).filter((u) => u.kind === 'unit');
    const ws = us.map((u, k) => {
      const a = (k / us.length) * Math.PI * 2, r = us.length > 1 ? 1.3 : 0;
      const w = { u, x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, home: !!u.home, scene: this.cine, face: opts.face || null, done: false, until: this.sim.time + (opts.max ?? 25) };
      u.home = null;
      u.order = { type: 'move', x: w.x, z: w.z };
      this.sim.resetNav(u);
      return w;
    });
    this.walks.push(...ws);
    if (this.cine?.skip) for (const w of ws) this.arrive(w, true);
    return wait(() => ws.every((w) => w.done));
  }
  arrive(w, jump) {
    if (w.done) return;
    w.done = true;
    const u = w.u;
    if (u.dead || u.removed) return;
    if (jump) this.place(u, w.x, w.z);
    else if (u.order.type === 'move') this.sim.setIdle(u); // (close enough: it stops, and keeps facing where it is told)
    if (w.home) u.home = { x: w.x, z: w.z };
    if (w.face) this.face(u, w.face);
  }
  // somewhere else at once (a guard guards there from now on)
  place(who, x, z) {
    for (const u of this.alive(who)) {
      if (u.kind !== 'unit') continue;
      const p = this.sim.freeSpot(x, z);
      u.x = u.px = p.x; u.z = u.pz = p.z;
      this.sim.setIdle(u);
      this.sim.resetNav(u);
      if (u.home) u.home = { x: u.x, z: u.z };
    }
  }
  // turn towards a unit or a spot
  face(who, at) {
    const t = this.ents(at)[0] || at;
    for (const u of this.alive(who)) if (u !== t) u.rot = u.prot = atan2(t.x - u.x, t.z - u.z);
  }

  // ---------- goals ----------
  goal(id, text, opts = {}) {
    const g = this.goals.find((x) => x.id === id);
    if (g) { g.text = text; g.state = 'open'; } else this.goals.push({ id, text, state: 'open', optional: !!opts.optional });
    this.ui?.goals(opts.quiet ? null : id); // (quiet: only the text changes, such as a count, without "Nieuw doel")
    return this.goals.find((x) => x.id === id);
  }
  done(id) { this.mark(id, 'done'); }
  fail(id) { this.mark(id, 'failed'); }
  mark(id, state) {
    const g = this.goals.find((x) => x.id === id);
    if (!g || g.state === state) return;
    g.state = state;
    this.ui?.goals(id);
  }
  isDone(id) { return this.goals.some((g) => g.id === id && g.state === 'done'); }

  // ---------- the tutorial's instructions ----------
  // A step: { title, text(), target(), done(), needsHero, start(), final }. The box at the top shows it, an arrow
  // points at what to use (target: { world }, { slot }, { dom }), and the script goes on once done() holds.
  guide(step, i, n) {
    const t0 = this.sim.time;
    this.guideStep = { ...step, i, n };
    step.start?.();
    this.ui?.guide(this.guideStep);
    return wait(() => !step.final && this.sim.time - t0 > 0.4 && !!step.done());
  }

  // ---------- doing things ----------
  // a unit; opts: { tag, title (its own name), hp (its health), home (it guards that spot, like a camp), rot,
  // big (drawn that much larger: a boss) }
  spawn(type, owner, x, z, opts = {}) {
    const u = this.sim.spawnUnit(type, owner, x, z);
    if (opts.title) u.title = opts.title;
    if (opts.big) u.big = opts.big;
    if (opts.hp) { u.maxHp = opts.hp; u.hp = opts.hp; }
    if (opts.home) u.home = { x: u.x, z: u.z };
    if (opts.rot !== undefined) u.rot = opts.rot;
    if (opts.tag) this.tag(opts.tag, u);
    return u;
  }
  // a finished building on the first free spot near x, z (null if there is none)
  build(type, owner, x, z, opts = {}) {
    const S = this.sim, size = BUILDINGS[type].size;
    for (let r = 0; r < 10; r++) for (let a = 0; a < Math.max(1, r * 6); a++) {
      const fp = footprint(size, x + Math.cos((a / Math.max(1, r * 6)) * Math.PI * 2) * r, z + Math.sin((a / Math.max(1, r * 6)) * Math.PI * 2) * r);
      if (!placementCheck(S.grid, type, fp.cx, fp.cz).ok) continue;
      const b = S.spawnBuilding(type, owner, fp.cx, fp.cz, opts.complete !== false);
      if (opts.tag) this.tag(opts.tag, b);
      S.updFood?.();
      return b;
    }
    return null;
  }
  // a few at once, in a small ring around x, z
  spawnGroup(types, owner, x, z, opts = {}) {
    return types.map((t, k) => {
      const a = (k / types.length) * Math.PI * 2, r = types.length > 1 ? 1.4 : 0;
      return this.spawn(t, owner, x + Math.cos(a) * r, z + Math.sin(a) * r, opts);
    });
  }
  tag(name, who) {
    const set = this.tags.get(name) || this.tags.set(name, new Set()).get(name);
    for (const e of this.ents(who)) set.add(e.id);
  }
  // the living entities of a tag, a list or one entity
  alive(who) { return this.ents(who).filter((e) => !e.dead && !e.removed); }
  ents(who) {
    if (typeof who === 'string') return [...(this.tags.get(who) || [])].map((id) => this.sim.entities.get(id)).filter(Boolean);
    const list = Array.isArray(who) ? who : [who];
    return list.map((e) => (typeof e === 'number' ? this.sim.entities.get(e) : e)).filter(Boolean);
  }
  count(type, owner = this.me, finished = false) {
    let n = 0;
    for (const e of this.sim.list) if (e.type === type && e.owner === owner && !e.dead && !e.removed && (!finished || e.kind !== 'building' || e.progress >= 1)) n++;
    return n;
  }
  // send units somewhere: 'amove' fights on the way, 'move' does not
  order(who, type, x, z) {
    for (const u of this.alive(who)) {
      if (u.kind !== 'unit') continue;
      u.home = null; // (a camp's creep would otherwise walk back)
      u.order = { type, x, z };
      this.sim.resetNav(u);
    }
  }
  // a landmark of the story: a neutral thing on the map that stands in the way and can be selected but not hurt
  // (the felled Moederboom). d: { name, desc, size, height }; the view draws the model with the same name as `type`.
  // opts: { tag, rot, walk: units walk over it (a ring of mushrooms) }
  landmark(type, x, z, d, opts = {}) {
    const S = this.sim, fp = footprint(d.size, x, z);
    const e = {
      id: S.nextId++, kind: 'building', type, owner: -1, d: { hp: 1, armor: 0, sight: 0, ...d }, x: fp.cx, z: fp.cz, px: fp.cx, pz: fp.cz,
      rot: opts.rot || 0, prot: opts.rot || 0, fp, hp: 1, maxHp: 1, armor: 0, progress: 1, queue: [], rally: null, cd: 0, acqT: 0, tgt: 0,
      r: d.size / 2, anim: 'idle', animSeq: 0, removed: false, invulnerable: true, landmark: true,
    };
    if (opts.walk) e.walk = true;
    else S.grid.setRect(fp.ox, fp.oz, fp.w, fp.h, 3);
    S.add(e);
    if (opts.tag) this.tag(opts.tag, e);
    return e;
  }
  // trees felled before the mission starts (a trail of stumps): gone from the world, a stump in the view
  fell(test) {
    const S = this.sim, out = [];
    for (const t of S.trees) if (t.wood > 0 && test(t)) { t.wood = 0; S.grid.b[t.cz * S.N + t.cx] = 0; out.push(t); }
    this.ui?.stumps(out);
    return out;
  }
  // gone from the map at once (walked off, ran away)
  remove(who) {
    for (const e of this.alive(who)) {
      if (e.kind === 'building' && !e.walk) this.sim.grid.setRect(e.fp.ox, e.fp.oz, e.fp.w, e.fp.h, 0);
      this.sim.remove(e);
    }
    this.sim.updFood?.();
  }
  // everything a player owns (a seat the mission does not use)
  clearPlayer(pid) { this.remove(this.sim.list.filter((e) => e.owner === pid && (e.kind === 'unit' || e.kind === 'building'))); }
  give(pid, res) {
    const P = this.sim.players[pid];
    for (const k of ['gold', 'lumber', 'stardust']) if (res[k]) P[k] = Math.max(0, P[k] + res[k]);
  }
  // a message in the world, as the game gives them
  msg(text, p = this.me) { this.sim.emit({ type: 'msg', p, text, good: true }); }
  camera(x, z, opts = {}) { this.ui?.shot({ x, z, dist: opts.dist }, opts.time ?? 1.2); }
  ping(x, z) { this.ui?.ping(x, z); }
  // the sky (only what is seen): { moon: 'red' } turns the full moon silver-red, { beam: { x, z } } lets a thin beam of
  // light come down there, { drain: { x, z, tx, tz } } lets stardust stream out of a ley line towards tx, tz (null: away)
  sky(opts) { this.ui?.sky(opts); }
  // hold the night (het Maanhof: it is always night there, so its folk has its full night power) or let go of it again.
  // { shine } is how silver the moonlight looks (0..1); the moon itself stays an ordinary moon, never a full one
  night(on, opts = {}) { this.sim.held = on ? { night: 1, moon: 0, shine: opts.shine ?? 0.4 } : null; }
  // hold the light where no sky is seen (deep in the Askam): it is neither day nor night there. `text`: what the clock
  // says; `night` (0..1): how dark it is
  hold(text, night = 0) { this.sim.held = { night, moon: 0, shine: 0, text }; }
  // an allied computer player, to steer (#62): ally(pid).guard = { x, z, r } (it defends that spot as its own base),
  // ally(pid).target = a building (it goes for that when it attacks). Null when the seat is not the computer's
  ally(pid) { return (this.aiList || this.game?.ais || []).find((a) => a.pid === pid) || null; }
  // a player goes on as another folk (missie 6: first the Kingdom, then de Getijdenkust): its build menu, its hero and
  // its workers' button follow; what it has (Kingdom buildings and troops included) stays its own and keeps working
  faction(pid, id) {
    this.sim.players[pid].faction = factionOf(id).id;
    if (pid === this.me) this.ui?.faction();
  }
  // the hero of a player (the living one of that type, or the first)
  hero(pid = this.me, type = null) { return this.sim.list.find((e) => e.owner === pid && e.kind === 'unit' && e.d.hero && !e.dead && !e.removed && (!type || e.type === type)) || null; }
  near(a, b, r) { return a && b && hypot(a.x - b.x, a.z - b.z) <= r; }

  // ---------- the end ----------
  win(sub = '') { this.end(true, sub); }
  lose(sub = '') { this.end(false, sub); }
  end(win, sub) {
    if (this.result) return;
    this.result = { win, title: win ? 'Missie voltooid!' : 'Missie mislukt', sub };
    const S = this.sim;
    S.winner = win ? this.me : (S.pids.find((p) => p !== this.me) ?? NEUTRAL);
    S.emit({ type: 'gameover', winner: S.winner, mission: this.result });
    this.lines = [];
  }
  checkLose() {
    if (this.def.lose === false || this.result) return;
    const S = this.sim;
    if (!S.players[this.me].alive) this.lose('Je hebt opgegeven.');
    else if (!S.list.some((e) => e.kind === 'building' && e.owner === this.me && !e.removed)) this.lose('Je laatste gebouw is gevallen.');
  }
}
