// One match: world (sim or mirror) + view + HUD + input + networking glue.
import * as THREE from '../vendor/three.module.min.js';
import { generateMap } from './map.js';
import { buildCustomMap } from './custommap.js';
import { Sim } from './sim.js';
import { AI } from './ai.js';
import { Mirror } from './mirror.js';
import { WONDER } from './factions/wonder.js';
import { Bench } from './bench.js';
import { Mission } from './mission.js';
import { MissionUI } from './missionui.js';
import { MISSIONS } from './missions/index.js';
import { View, CameraRig, FLASH_COLORS } from './gfx/view.js';
import { Fog } from './gfx/fow.js';
import { HUD } from './ui.js';
import { Input } from './input.js';
import { haptic } from './haptics.js';
import { Net, packSnapshot, changedTrees, PROTOCOL } from './net.js';
import { encodeSnapshot, decodeSnapshot } from './netcodec.js';
import { Chat } from './chat.js';
import { Recorder, ReplayPlayer, encodeReplay, decodeReplay, keepReplay } from './replay.js';
import { ReplayView } from './replayview.js';
import { TICK, SNAP_EVERY, BUILDINGS, UNITS, UPGRADES, ABILITIES, ITEMS } from './config.js';
import { placementCheck, snapBuilding, hasBuilding, isPlayer, seatPid, pidSeat, placeMsg, wonderBlock } from './rules.js';
import { factionOf } from './factions/index.js';
import { Attract } from './attract.js';
import { access } from './access.js';

// Online, a connection may drop (a train tunnel, wifi off and on). The game waits for whoever is gone:
const COMEBACK_S = 60;    // this long to come back; then the computer plays on for them (or they give up)
const QUIET_HOST = 6000;  // host: a guest this long without a sound has lost the connection
const QUIET_GUEST = 5000; // guest: the host this long without a sound: connect again
const QUIET_START = 30000; // either side, before the first message: building the world can take a slow phone a while
const RP_CHUNK = 16000;    // the replay goes to the guests in pieces of this many characters

// selection order: heroes first, then soldiers by price, then workers
const prio = (e) => (e.kind !== 'unit' ? 1e6 : e.d.hero ? 0 : e.d.worker ? 1e5 : 1e4 - (e.d.cost ? e.d.cost.gold + e.d.cost.lumber : e.d.hp / 10));

export class Game {
  constructor(app, opts) {
    this.app = app;
    this.opts = opts;
    this.renderer = app.renderer;
    this.audio = app.audio;
    this.touch = app.touch;
    this.net = opts.net || null;
    this.spectate = opts.mode === 'spectate';
    // a replay: the match plays again from its commands (replay.js); you watch it from whoever's side you like
    const replay = opts.mode === 'replay';
    this.pid = this.spectate ? -1 : (opts.pid ?? 0);
    this.mode = null;
    this.cardMenu = 'main';
    this.selection = [];
    this.selSet = new Set();
    this.groups = {};
    this.queueMode = false; // touch: add orders to the queue instead of replacing them
    this.groupTap = { k: '', t: 0 };
    this.paused = false;
    this.over = false;
    this.acc = 0;
    this.snapN = 0;
    this.netEvents = [];

    // a mission (the tutorial, the campaign: #32) brings its own map and players
    const md = this.missionDef = opts.mission ? MISSIONS[opts.mission] : null;
    // a home-made map from the Kaartenmaker, or one from the pool
    this.map = opts.replayMap || (md ? md.map() : opts.custom ? buildCustomMap(opts.custom.doc, opts.custom.code) : generateMap(opts.seed, opts.map, opts.landscape));
    // one player per seat: you, then your opponent(s); a four-player map can also be played by two
    const seats = md ? md.players.length : Math.max(2, Math.min(this.map.players, opts.seats || 2));
    const factions = md ? md.players.map((p) => p.faction) : opts.factions || [];
    const names = md ? md.players.map((p, s) => (s === 0 ? (opts.names && opts.names[0]) || 'Speler' : p.name || `Computer ${s}`)) : opts.names || ['Speler', 'Computer'];
    // teams per seat (online): without them everyone plays for themselves
    const teams = opts.teams || [];
    // which seats the computer plays: against the computer all but yours; online the seats the host gave to the computer
    // (online each computer seat carries its own difficulty)
    const aiSeat = (s) => (this.spectate ? s < 2 : md ? !!(md.ai && md.ai[s]) : opts.ai ? !!opts.ai[s] : opts.mode === 'single' && s > 0);
    const aiDiff = (s) => (md && md.ai && typeof md.ai[s] === 'string' ? md.ai[s] : opts.ai && typeof opts.ai[s] === 'string' ? opts.ai[s] : opts.difficulty);
    if (replay) {
      this.player = new ReplayPlayer(opts.replay, this.map);
      this.world = this.player.sim;
      if (!this.world.pids.includes(this.pid)) this.pid = this.world.pids[0];
    } else if (opts.mode === 'guest') this.world = new Mirror(this.map, factions, { teams, names, cpu: opts.cpu || [], wonders: opts.wonders !== false });
    else {
      // wonders (#59): the lobby's choice; missions (the tutorial too) and the attract mode go without
      const wonders = md || this.spectate ? false : opts.wonders !== false;
      this.world = new Sim(this.map, Array.from({ length: seats }, (_, s) => ({
        name: names[s] || `Computer ${s}`, ai: aiSeat(s), faction: factions[s], team: md ? md.players[s].team : teams[s], empty: md ? md.players[s].empty : false,
      })), { wonders });
    }
    // every real match is recorded, from before the computer's first command (replay.js)
    if (opts.mode === 'single' || opts.mode === 'host') {
      this.rec = new Recorder(this.world, {
        map: this.map.id, seed: opts.seed ?? 1, landscape: opts.landscape || null, custom: opts.custom ? opts.custom.code : undefined,
        me: this.pid, online: opts.mode === 'host' ? 1 : 0,
      });
    }
    this.ais = [];
    if (this.spectate) this.ais.push(new AI(this.world, 0, 'hard'), new AI(this.world, 1, 'hard'));
    else if (opts.mode !== 'guest' && !replay) for (let s = 1; s < seats; s++) if (aiSeat(s)) this.ais.push(new AI(this.world, seatPid(s), aiDiff(s)));

    this.scene = new THREE.Scene();
    const el = this.renderer.domElement;
    this.camera = new THREE.PerspectiveCamera(this.touch ? 42 : 38, el.clientWidth / el.clientHeight, 0.5, 260);
    this.rig = new CameraRig(this.camera, this.map);
    this.view = new View(this.renderer, this.scene, this.camera, this.world, this.pid, { quality: opts.quality, shadows: opts.shadows, rig: this.rig, weather: opts.weather });
    // thunder follows the lightning, later the further away it struck
    this.view.onThunder = (x, z) => {
      if (this.spectate) return;
      const d = Math.hypot(x - this.rig.tx, z - this.rig.tz);
      setTimeout(() => { this.audio.play('thunder', Math.max(0.35, 1 - d / 40)); if (access.subs) this.hud?.caption('Donder', x, z); }, 300 + d * 40);
    };
    this.fog = new Fog(this.world, this.pid, !this.spectate && !replay);
    this.view.init(this.fog);
    this.view.warmup();
    this.icons = app.getIcons(Math.max(0, this.pid));

    if (this.spectate) {
      this.rig.dist = 27;
      this.rig.jump(this.map.size / 2, this.map.size / 2 + 6);
      this.attract = new Attract(this, typeof document !== 'undefined' ? document.getElementById('menuFade') : null);
    } else {
      const s = this.map.starts[pidSeat(this.pid)];
      this.rig.dist = innerHeight > innerWidth ? 30 : this.touch ? 20 : 23;
      this.rig.jump(s.x + (s.x < this.map.size / 2 ? 2 : -2), s.z + 1.5);
      this.hud = new HUD(this);
      this.view.onCaption = (text, x, z) => this.hud.caption(text, x, z); // (#35)
      this.input = new Input(this);
    }
    this.timing = { sim: 0, view: 0, hud: 0 };
    if (opts.bench) this.bench = new Bench(this, opts.bench); // the Prestatietest (#137): one of its scenes
    if (md) this.mission = new Mission(this.world, md, { ui: new MissionUI(this), game: this, difficulty: opts.difficulty });
    if (replay) this.replay = new ReplayView(this, this.player, opts.replayCode);
    this.setupNet();
    // online: chat, pings and emotes
    if (this.net && this.hud) this.chat = new Chat(this);
  }

  setupNet() {
    const net = this.net;
    if (!net) return;
    if (this.opts.mode === 'host') {
      // every guest plays their own seat: { conn, pid, name, token }; `away` since when their connection is gone
      const now = performance.now();
      this.guests = (this.opts.guests || []).map((g) => ({ ...g, seen: now, away: 0 }));
      this.gone = []; // guests who left: { pid, name, token, ai } (with ai, the computer keeps their seat for them)
      this.waiting = false;
      const guestOf = (conn) => this.guests.find((x) => x.conn === conn);
      // someone new while the match runs: only a guest coming back gets in (with the token from their start)
      net.on('connected', (conn) => setTimeout(() => { if (!guestOf(conn) && !conn.kicked && !net.closed) net.kick(conn, 'started'); }, 10000));
      net.on('data', (m, conn) => {
        if (!m || typeof m !== 'object') return;
        const g = guestOf(conn);
        if (!g) { if (m.t === 'hello') this.comeBack(conn, m); return; }
        g.seen = performance.now(); g.live = true;
        if (m.t === 'c') this.world.issue(g.pid, m.c);
        else if (m.t === 'ping') net.send({ t: 'pong', ts: m.ts }, conn);
        else if (m.t === 'key') g.snap = null; // start again with a keyframe
        else if (m.t === 'bye') this.guestLeft(g); // left on purpose: nothing to wait for
        else if (m.t === 'chat' || m.t === 'mark') this.chat?.fromGuest(g.pid, m);
      });
      net.on('close', (conn) => { const g = guestOf(conn); if (g) this.lost(g); });
      this.netTimer = setInterval(() => this.watchGuests(), 500);
    } else {
      this.snap = null; // the last snapshot, to read the next one (only its differences travel)
      this.listen(net);
      this.pingTimer = setInterval(() => this.net.send({ t: 'ping', ts: performance.now() }), 2000);
      this.netTimer = setInterval(() => this.watchHost(), 1000);
      // back from the background: give the connection a moment before calling it lost
      this.onVisible = () => { if (!document.hidden) this.heard = Math.max(this.heard, performance.now() - QUIET_GUEST + 2500); };
      document.addEventListener('visibilitychange', this.onVisible);
      this.remember();
      if (this.opts.again) setTimeout(() => this.hud?.message('Je bent terug in het spel.', 'good'), 800);
    }
  }

  // ---------- online: the host ----------
  // a guest's connection closed or went quiet: wait for them (the game pauses), at most COMEBACK_S
  lost(g) {
    if (g.away) return;
    const W = this.world, P = W.players[g.pid];
    if (this.over || W.winner >= 0 || !P || !P.alive) { this.guestLeft(g); return; }
    g.away = performance.now();
    this.net.drop(g.conn);
    this.note(`De verbinding met ${g.name} is weg. Het spel wacht even.`, 'err');
    this.syncWaiting();
  }
  // every half second: who went quiet, who stayed away too long; and a heartbeat for every guest
  watchGuests() {
    const now = performance.now();
    for (const g of [...this.guests]) {
      if (!g.away && now - g.seen > (g.live ? QUIET_HOST : QUIET_START)) this.lost(g);
      else if (g.away && now - g.away > COMEBACK_S * 1000) this.guestLeft(g);
    }
    if (now - (this.beatT || 0) < 950) return;
    this.syncWaiting();
    this.beat();
  }
  // the heartbeat: guests know the host is still there, also while the game stands still
  // (`w`: who we wait for, with the seconds they have left; `h`: the host's own screen is away)
  beat() {
    this.beatT = performance.now();
    const w = this.awayList();
    for (const g of this.guests) if (!g.away) this.net.send({ t: 'hb', w, h: document.hidden ? 1 : 0 }, g.conn);
  }
  awayList() {
    const now = performance.now();
    return this.guests.filter((g) => g.away).map((g) => [g.name, Math.max(0, Math.ceil(COMEBACK_S - (now - g.away) / 1000))]);
  }
  // the game stands still while someone is away; the host sees who and can stop waiting
  syncWaiting() {
    const w = this.awayList();
    const was = this.waiting, who = w.map((x) => x[0]).join();
    this.waiting = w.length > 0;
    if (was && !this.waiting) this.acc = 0; // no catching up on the time we stood still
    this.showWaiting(w, false);
    // someone left or came back: the guests hear it now, not at the next heartbeat
    if (who !== this.waitWho) { this.waitWho = who; this.beat(); }
  }
  // a guest who left for good. A team keeps its seat: the computer plays on for them; otherwise they give up.
  guestLeft(g) {
    if (!this.guests.includes(g)) return;
    this.guests = this.guests.filter((x) => x !== g);
    if (g.conn) this.net.drop(g.conn);
    const W = this.world, P = W.players[g.pid];
    const playing = !this.over && W.winner < 0 && P && P.alive;
    const team = playing && W.pids.some((p) => p !== g.pid && W.allied(p, g.pid) && W.players[p].alive);
    this.gone.push({ pid: g.pid, name: g.name, token: g.token, ai: team });
    if (playing && team) {
      P.ai = true;
      this.ais.push(new AI(W, g.pid, this.opts.difficulty));
      this.note(`${g.name} heeft het spel verlaten. De computer speelt verder voor ${g.name}.`, 'err');
    } else if (playing) {
      this.note(`${g.name} heeft het spel verlaten.`, 'err');
      W.issue(g.pid, { c: 'surrender' });
    }
    this.syncWaiting();
  }
  // someone connects during the match: a guest coming back, with the token their start gave them
  comeBack(conn, m) {
    const W = this.world, tok = typeof m.rejoin === 'string' ? m.rejoin : '';
    if (m.v !== PROTOCOL) { this.net.kick(conn, 'version'); return; }
    let g = tok && this.guests.find((x) => x.token === tok);
    const left = !g && tok && this.gone.find((x) => x.token === tok);
    if (left) {
      // their seat went to the computer meanwhile: it is theirs again
      if (!left.ai || this.over || W.winner >= 0 || !W.players[left.pid].alive) { this.net.kick(conn, 'gone'); return; }
      this.gone = this.gone.filter((x) => x !== left);
      this.ais = this.ais.filter((a) => a.pid !== left.pid);
      W.players[left.pid].ai = false;
      g = { pid: left.pid, name: left.name, token: left.token, away: 1 };
      this.guests.push(g);
    }
    if (!g || this.over) { this.net.kick(conn, 'started'); return; }
    if (g.conn && g.conn !== conn) {
      // the old connection stops: one we did not know was dead yet, or the same player in another window
      // (who would otherwise take the seat back, and so on)
      const old = g.conn;
      this.net.send({ t: 'replaced' }, old);
      setTimeout(() => this.net.drop(old), 300);
    }
    g.conn = conn; g.seen = performance.now(); g.snap = null; // they get everything again, from a keyframe
    g.live = false; // (a reloaded page first builds the game again)
    const back = !!g.away;
    g.away = 0;
    // the same start as before; a guest that reloaded the page builds the game again from it
    const o = this.opts;
    this.net.send({ t: 'start', seed: o.seed, map: o.map, landscape: o.landscape, names: o.names, factions: o.factions, teams: o.teams, cpu: (o.ai || []).map((x) => (x ? 1 : 0)), pid: g.pid, custom: o.custom ? o.custom.code : undefined, token: g.token, wonders: this.world.wonders ? 1 : 0, again: 1 }, conn);
    if (back) this.note(`${g.name} is terug.`, 'good');
    this.syncWaiting();
  }

  // ---------- online: a guest ----------
  listen(net) {
    this.net = net;
    this.heard = performance.now();
    net.on('data', (m) => {
      if (!m || typeof m !== 'object' || this.net !== net) return;
      const now = performance.now();
      this.heard = now; this.live = true;
      // the host hears from us whenever we hear from it (timers sleep in a background tab, messages do not)
      if (now - (this.pinged || 0) > 1000) { this.pinged = now; net.send({ t: 'ping', ts: now }); }
      if (m instanceof Uint8Array) this.onSnapshot(m);
      else if (m.t === 'pong') this.ping = now - m.ts;
      else if (m.t === 'note' && typeof m.text === 'string') this.hud?.message(m.text.slice(0, 120), m.cls === 'err' ? 'err' : m.cls === 'good' ? 'good' : '');
      else if (m.t === 'hb') {
        const w = Array.isArray(m.w) ? m.w.slice(0, 4).map((x) => [String(x[0]).slice(0, 16), Math.max(0, Math.min(COMEBACK_S, x[1] | 0))]) : [];
        this.showWaiting(w, !!m.h);
      } else if (m.t === 'bye') this.onDisconnect('De host heeft het spel verlaten.');
      else if (m.t === 'chat' || m.t === 'mark') this.chat?.receive(m);
      else if (m.t === 'replaced') { this.onDisconnect('Je speelt verder in een ander venster.'); this.net.close(); }
      else if (m.t === 'rp') this.replayPart(m);
    });
    net.on('close', () => { if (this.net === net) this.reconnect(); });
  }
  // the guest's watch: silence from the host means the connection is gone
  watchHost() {
    if (this.over) return;
    if (this.rejoin) { this.showWaiting(null); return; } // the countdown
    if (document.hidden) return;
    if (performance.now() - this.heard > (this.live ? QUIET_GUEST : QUIET_START)) this.reconnect();
    else this.remember();
  }
  // a guest who reloads the page (or whose phone closed the tab) can come back: the code and token stay a minute
  remember() {
    if (this.opts.code && this.opts.token) localStorage.setItem('ww_rejoin', JSON.stringify({ code: this.opts.code, token: this.opts.token, at: Date.now() }));
  }
  // the connection to the host is gone: connect again with the same code, for up to COMEBACK_S
  async reconnect() {
    if (this.over || this.rejoin) return;
    const old = this.net;
    old.on('data', null); old.on('close', null); old.close();
    const { code, token } = this.opts;
    if (!code || !token) { this.onDisconnect(); return; }
    const R = this.rejoin = { since: performance.now(), net: null };
    this.showWaiting(null);
    const REASON = { gone: 'Je was te lang weg: het spel ging zonder je verder.', started: 'De host kent je plek niet meer.', version: 'De host speelt nu een andere versie van WebWar.', full: 'De host laat niemand meer toe.', bye: 'De host heeft het spel verlaten.' };
    while (this.rejoin === R && performance.now() - R.since < COMEBACK_S * 1000) {
      const net = R.net = new Net();
      const answer = await this.tryRejoin(net, code, token);
      if (this.rejoin !== R) { net.close(); return; } // stopped meanwhile
      if (answer === 'start') {
        this.rejoin = null;
        this.snap = null; // the host starts again with a keyframe
        this.listen(net);
        this.showWaiting([]);
        this.hud?.message('Weer verbonden!', 'good');
        this.remember();
        return;
      }
      net.close();
      if (REASON[answer]) { this.rejoin = null; this.onDisconnect(REASON[answer]); return; }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (this.rejoin === R) { this.rejoin = null; this.onDisconnect('De verbinding met de host kwam niet terug.'); }
  }
  // one try: 'start' when the host takes us back, a refusal, or null (no answer: try again)
  tryRejoin(net, code, token) {
    return new Promise((res) => {
      let done = false;
      const end = (v) => { if (!done) { done = true; clearTimeout(timer); res(v); } };
      const timer = setTimeout(() => end(null), 10000);
      net.on('data', (m) => {
        if (!m || typeof m !== 'object' || m instanceof Uint8Array) return;
        if (m.t === 'start' || m.t === 'bye' || m.t === 'gone' || m.t === 'started' || m.t === 'version' || m.t === 'full') end(m.t);
      });
      net.on('close', () => end(null));
      const name = this.world.players[this.pid]?.name;
      net.join(code).then(() => net.send({ t: 'hello', v: PROTOCOL, rejoin: token, name, faction: this.world.players[this.pid]?.faction })).catch(() => end(null));
    });
  }
  // who the game waits for: [[name, seconds left]] (host and guests); null while we ourselves are reconnecting
  showWaiting(w, hostAway = false) {
    const box = document.getElementById('netWait');
    if (!box) return;
    const btn = document.getElementById('btnNetWait');
    let text = '';
    if (w === null || this.rejoin) {
      const left = this.rejoin ? Math.max(0, Math.ceil(COMEBACK_S - (performance.now() - this.rejoin.since) / 1000)) : COMEBACK_S;
      text = `Verbinding met de host kwijt. Opnieuw verbinden… ${left} s`;
      btn.textContent = 'Stoppen';
      btn.onclick = () => this.app.toMenu();
    } else if (w.length) {
      const names = w.map((x) => x[0]);
      const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}` : names[0];
      text = `Wachten op ${who}… ${Math.max(...w.map((x) => x[1]))} s`;
      btn.textContent = names.length > 1 ? 'Verder zonder hen' : `Verder zonder ${names[0]}`;
      btn.onclick = () => { for (const g of this.guests.filter((x) => x.away)) this.guestLeft(g); };
    } else if (hostAway) text = 'De host is even weg. Het spel gaat verder zodra die terug is.';
    box.querySelector('.nwt').textContent = text;
    // the host chooses to stop waiting; a guest only for themselves
    btn.classList.toggle('hidden', !(this.rejoin || w === null || (w.length && this.opts.mode === 'host')));
    box.classList.toggle('hidden', !text);
  }
  // guest: a snapshot from the host. If one cannot be read, ask for a keyframe (everything again) and wait for it.
  onSnapshot(bytes) {
    const now = performance.now() / 1000;
    try {
      const D = decodeSnapshot(bytes, this.snap);
      this.snap = D.state;
      this.world.apply(D.s, now);
    } catch (e) {
      this.snap = null;
      if (!(now - (this.keyAsked || -9) < 1)) { this.keyAsked = now; this.net.send({ t: 'key' }); console.warn('snapshot', e.message); }
    }
  }
  // a message on the host's screen and on every guest's
  note(text, cls = '') {
    this.hud?.message(text, cls);
    if (this.guests) for (const g of this.guests) if (!g.away) this.net.send({ t: 'note', text, cls }, g.conn);
  }
  onDisconnect(sub = 'De host heeft het spel verlaten.') {
    if (this.over) return;
    this.over = true;
    this.rejoin = null;
    this.showWaiting([]);
    this.chat?.destroy(); this.chat = null; // nobody left to talk to
    localStorage.removeItem('ww_rejoin');
    this.hud?.message('De verbinding met de host is verbroken.', 'err');
    setTimeout(() => this.app.showEnd({ win: false, title: 'Verbinding verbroken', sub, stats: null }), 1200);
  }
  sendSnapshot() {
    const W = this.world;
    // each guest gets their own: their buildings' queues and their units' orders, and the events meant for them;
    // only what changed since the last one they got travels (netcodec.js)
    // (a keyframe carries every tree that changed, for a guest who missed some or loaded the page again)
    for (const g of this.guests) {
      if (g.away) continue;
      const { bytes, state } = encodeSnapshot(packSnapshot(W, g.pid, this.netEvents, g.snap ? W.treeEvents : changedTrees(W)), g.snap || null);
      g.snap = state;
      this.net.send(bytes, g.conn);
    }
    this.netEvents = [];
    W.treeEvents = [];
  }

  // ---------- frame ----------
  frame(dt, now) {
    const W = this.world, T = this.timing, t0 = performance.now();
    let alpha = 1;
    if (this.replay) alpha = this.replay.frame(dt);
    else if (W instanceof Sim) {
      // (a mission's dialogue can stop the world while it is read)
      if (!this.paused && !this.waiting && !this.mission?.holding) {
        this.acc += dt;
        let n = 0;
        while (this.acc >= TICK && n < 6) {
          W.tick(TICK);
          this.rec?.tick();
          for (const ai of this.ais) ai.update(TICK);
          const evs = W.drainEvents();
          if (this.mission) {
            this.mission.tick(evs);
            if (W.events.length) evs.push(...W.drainEvents());
          }
          if (evs.length) this.handleEvents(evs);
          if (this.opts.mode === 'host') {
            if (evs.length) this.netEvents.push(...evs);
            if (++this.snapN % SNAP_EVERY === 0) this.sendSnapshot();
          } else W.treeEvents.length = 0;
          this.acc -= TICK;
          n++;
          if (this.mission?.holding) { this.acc = 0; break; }
        }
        if (n >= 6) this.acc = 0;
      }
      alpha = this.acc / TICK;
    } else {
      alpha = W.alpha(now);
      const evs = W.drainEvents();
      if (evs.length) this.handleEvents(evs);
    }
    const t1 = performance.now();
    if (this.spectate) this.spectateCam(dt);
    this.bench?.camera(dt);
    this.input?.update(dt);
    this.rig.update(dt);
    this.audio.listen(this.rig.tx, this.rig.tz, this.rig.dist);
    this.fog.update(dt);
    if (!this.spectate) this.audio.setRain(this.view.weather.max && this.view.wx.kind === 'rain' ? this.view.wx.amount : 0);
    this.pruneSelection();
    this.view.selection = this.selSet;
    this.view.update(dt, alpha, this.rig);
    if (this.mode && this.mode.type === 'build') this.updateGhost();
    const t2 = performance.now();
    this.hud?.update(dt);
    this.mission?.ui?.update(dt);
    T.sim = t1 - t0; T.view = t2 - t1; T.hud = performance.now() - t2;
  }

  spectateCam(dt) {
    this.attract.update(dt);
    if (this.world.winner >= 0 && !this.restartT) this.restartT = 6;
    if (this.restartT) { this.restartT -= dt; if (this.restartT <= 0) this.app.restartAttract(); }
  }

  handleEvents(evs) {
    for (const ev of evs) {
      const own = ev.p === this.pid;
      this.view.onEvent(ev, this.spectate || this.replay?.quiet ? null : this.audio, own);
      if ((ev.type === 'treeFall' || ev.type === 'treeGone') && this.hud) this.hud.treesDirty = true;
      if (this.replay) { this.replay.event(ev); continue; }
      if (this.spectate || !this.hud) continue;
      const H = this.hud;
      switch (ev.type) {
        case 'msg': if (own) { H.message(ev.text, ev.good ? 'good' : 'err'); if (!ev.good) this.audio.play('error'); } break;
        case 'alarm':
          if (own) {
            H.message(ev.type === 'alarm' ? 'Je wordt aangevallen!' : '', 'err'); this.audio.play('alarm'); H.ping(ev.x, ev.z);
            if (access.subs) H.caption('Alarmhoorn: je wordt aangevallen', ev.x, ev.z); // (#35: with the way to the fight)
          }
          break;
        case 'built': if (own) H.message(`${BUILDINGS[ev.btype].name} is ${ev.grow ? 'volgroeid' : 'voltooid'}.`, 'good'); break;
        case 'upgraded': if (own) H.message(`Uitgebreid: je hebt nu een ${BUILDINGS[ev.btype].name}!`, 'good'); break;
        case 'researched': if (own) H.message(`${UPGRADES[ev.key].name} ${['', 'I', 'II', 'III'][ev.level] || ev.level} is klaar.`, 'good'); break;
        case 'heroDied': {
          const name = UNITS[ev.unit] ? UNITS[ev.unit].name : 'held';
          if (own) H.message(`Je ${name} is gevallen! Laat de held herrijzen in je hoofdgebouw of bij het altaar.`, 'err');
          else if (isPlayer(ev.p) && this.world.isEnemy(this.pid, ev.p)) H.message(`De vijandelijke ${name} is verslagen!`, 'good');
          break;
        }
        case 'revived': if (own) H.message(`Je ${UNITS[ev.unit] ? UNITS[ev.unit].name : 'held'} is herrezen!`, 'good'); break;
        case 'ready': if (own && UNITS[ev.unit] && UNITS[ev.unit].hero) H.message(`${UNITS[ev.unit].name} heeft zich bij je aangesloten!`, 'good'); break;
        case 'levelup':
          if (own) H.message(`Je ${UNITS[ev.unit] ? UNITS[ev.unit].name : 'held'} bereikt niveau ${ev.level}! Je hebt een nieuw spreukpunt.`, 'good');
          break;
        case 'ultimate': {
          // announced to everyone: the high point of a match
          const name = UNITS[ev.unit] ? UNITS[ev.unit].name : 'Een held';
          const mine = this.world.allied(ev.by, this.pid); // yours or a teammate's
          H.message(`${ev.by === this.pid ? 'Jouw' : mine ? 'De bevriende' : 'De vijandelijke'} ${name} roept ${ABILITIES[ev.key].name} aan!`, mine ? 'good' : 'err');
          this.view.flash(FLASH_COLORS[mine ? 0 : 1]);
          this.rig.shake(0.5);
          break;
        }
        case 'learned': if (own) this.hud.cardSig = ''; break;
        case 'awaken': if (own && !this.scareMsg) { this.scareMsg = true; H.message('De vogelverschrikkers komen tot leven en bewaken je boerderijen!', 'good'); } break;
        case 'tamed': if (own) H.message(`Getemd: de ${UNITS[ev.unit].name} vecht nu voor jou!`, 'good'); break;
        case 'itemPick': if (own) H.message(ev.gold ? `Je ${UNITS[ev.unit].name} vond de ${ITEMS[ev.item].name}: ${ev.gold} goud!` : `Je ${UNITS[ev.unit].name} vond: ${ITEMS[ev.item].name}.`, 'good'); break;
        case 'itemBuy': if (own) H.message(`Gekocht: ${ITEMS[ev.item].name} voor je ${UNITS[ev.unit].name}.`, 'good'); break;
        case 'itemGive': if (own) H.message(`${UNITS[ev.from].name} gaf ${ITEMS[ev.item].name} aan ${UNITS[ev.unit].name}.`, 'good'); break;
        case 'mineGone': H.message('Een goudmijn is uitgeput.'); break;
        case 'fullMoon': {
          const mh = factionOf(this.world.players[this.pid].faction).nightPower;
          H.message(`De volle maan komt op! De wolven worden weerwolven${mh ? ' en jouw Maanhof is extra sterk' : ''}.`, 'good');
          this.audio.play('howl', 1);
          break;
        }
        // Het Drakennest
        case 'takeoff': if (this.fog.visibleAt(ev.x, ev.z)) H.message('De draak stijgt op! Alleen eenheden die op afstand schieten en vliegers raken hem nog.'); break;
        case 'dragonDown': H.message(ev.p === this.pid ? 'De draak is verslagen! Breng zijn ei met een held naar je hoofdgebouw.' : 'De oude draak is verslagen. Wie brengt zijn ei naar huis?', ev.p === this.pid ? 'good' : ''); break;
        case 'eggLaid':
          if (own) H.message('Het drakenei ligt in je hoofdgebouw. Over twee minuten komt er een jonge draak uit.', 'good');
          else if (this.world.allied(ev.p, this.pid)) H.message('Je bondgenoot broedt een drakenei uit!', 'good');
          else H.message('De vijand broedt een drakenei uit!', 'err');
          break;
        case 'hatched': if (own) H.message('Een jonge draak is uit het ei gekropen!', 'good'); break;
        // De Wensput
        case 'wish': if (own) {
          const hero = UNITS[ev.unit] ? UNITS[ev.unit].name : 'held';
          const T = {
            treasure: [`Een schatkist borrelt op uit de put: ${ev.amt} goud!`, 'good'],
            heal: [`Het water van de put geneest je ${hero} helemaal.`, 'good'],
            frogs: ['Drie reuzenkikkers springen uit de put en vechten een minuut voor je!', 'good'],
            wisdom: [`De put fluistert oude wijsheid: je ${hero} krijgt ervaring.`, 'good'],
            rainbow: ['Een regenboog boven de put: even zie je de hele kaart!', 'good'],
            frog: [`Kwaak! Je ${hero} is 10 seconden een kikker en kan niet vechten.`, 'err'],
            nothing: ['Plons. Er gebeurt niets.', ''],
          }[ev.wish];
          if (T) H.message(T[0], T[1]);
          if (ev.wish === 'frog') this.audio.voice('giantfrog', 'annoyed', 1);
        } break;
        // Grommel de Brugtrol
        case 'toll':
          if (own) {
            if (ev.first) H.message('Grommel de Brugtrol: "Tol! Vijf goud per kop!" Je betaalt vanzelf. Selecteer Grommel om te weigeren en te vechten.', 'good');
            this.audio.voice('troll', 'select', this.audio.near(ev.x, ev.z));
          }
          break;
        case 'tollRefused':
          if (own) {
            H.message(ev.broke ? 'Te weinig goud voor de tol: Grommel valt aan!' : 'Je weigert de tol: Grommel valt aan!', 'err');
            this.audio.voice('troll', 'annoyed', 1);
          }
          break;
        case 'trollDown': H.message(ev.p === this.pid ? 'Grommel is verslagen! Zijn tolkist ligt bij de brug: een held raapt hem op.' : 'Grommel de Brugtrol is verslagen.', ev.p === this.pid ? 'good' : ''); break;
        case 'trollBack': H.message('Grommel de Brugtrol is terug bij de brug.'); break;
        case 'moonSet': H.message('De volle maan gaat onder: de weerwolven zijn weer wolven.'); break;
        case 'eliminated': {
          const W = this.world, name = W.players[ev.p].name;
          // fallen while a teammate fights on: keep watching through their eyes until the match is decided
          const team = W.pids.some((p) => p !== this.pid && W.allied(p, this.pid) && W.players[p].alive);
          if (own && team) H.message('Je rijk is gevallen, maar je bondgenoot vecht door. Kijk mee tot het einde.', 'err');
          else if (own) this.onGameOver(-1);
          else if (W.allied(ev.p, this.pid)) H.message(`Je bondgenoot ${name || ''} is verslagen!`, 'err');
          else H.message(`${name || 'Een tegenstander'} is verslagen!`, 'good');
          break;
        }
        // Wonders (#59): everyone hears when one starts, stands, has a minute left and falls
        case 'wonder': {
          const W = this.world, wn = BUILDINGS[ev.btype] ? BUILDINGS[ev.btype].name : 'Een wonder', min = WONDER.hold / 60;
          const me = ev.who === this.pid, mine = W.allied(ev.who, this.pid), who = (W.players[ev.who] && W.players[ev.who].name) || 'De vijand';
          const T = {
            start: me ? [`Je bouwt een wonder: ${wn}. Iedereen weet het nu: verdedig het!`, 'good']
              : mine ? [`Je bondgenoot ${who} bouwt een wonder: ${wn}!`, 'good'] : [`${who} bouwt een wonder: ${wn}! Verwoest het voordat het af is.`, 'err'],
            done: me ? [`${wn} is af! Houd het ${min} minuten overeind en je wint.`, 'good']
              : mine ? [`${wn} van ${who} is af! Nog ${min} minuten.`, 'good'] : [`${wn} van ${who} is af! Verwoest het binnen ${min} minuten, of je verliest.`, 'err'],
            minute: mine ? [`Nog één minuut: ${wn} wint bijna!`, 'good'] : [`Nog één minuut! Verwoest ${wn} van ${who}, of je verliest.`, 'err'],
            lost: ev.cancel ? [`${wn} van ${who} wordt niet afgebouwd.`, ''] : mine ? [`${wn} is verwoest!`, 'err'] : [`${wn} van ${who} is verwoest!`, 'good'],
          }[ev.phase];
          if (T) H.message(T[0], T[1]);
          if (ev.phase !== 'won') H.ping(ev.x, ev.z, mine ? '120,220,255' : '255,200,60', 6);
          if (ev.phase === 'start' || ev.phase === 'done') { this.view.flash(FLASH_COLORS[mine ? 0 : 1]); this.audio.play('bell', 1); }
          break;
        }
        // the match is decided: its replay is complete (fallen earlier yourself, it was still recording)
        case 'gameover': this.saveReplay(true); this.onGameOver(ev.winner, ev.wonder, ev.mission); break;
      }
    }
  }
  // `wonder`: won by a wonder that stood its time (#59); `mission`: how a mission ended (#32)
  onGameOver(winner, wonder = null, mission = null) {
    if (this.over) return;
    this.over = true;
    if (this.opts.mode === 'guest') localStorage.removeItem('ww_rejoin');
    const W = this.world, P = W.players[this.pid];
    // with teams the whole winning team wins (the winner is one of them)
    const win = winner >= 0 && W.allied(winner, this.pid);
    this.audio.play(win ? 'victory' : 'defeat');
    const pids = W.pids || [0, 1];
    const team = pids.some((p) => p !== this.pid && W.allied(p, this.pid));
    // your opponent in the statistics: the other player, or with more players the winner or whoever fought best
    const others = pids.filter((p) => W.players[p] && W.isEnemy(this.pid, p));
    const foe = others.includes(winner) ? winner : others.sort((a, b) => (W.players[b].stats.kills || 0) - (W.players[a].stats.kills || 0))[0];
    if (mission) {
      setTimeout(() => this.app.showEnd({ win: mission.win, title: mission.title, sub: mission.sub, stats: P.stats, enemy: null, retry: true, mission: this.opts.mission, difficulty: this.opts.difficulty }), 1500);
      return;
    }
    setTimeout(() => this.app.showEnd({
      win, title: win ? 'Overwinning!' : 'Nederlaag',
      sub: wonder && BUILDINGS[wonder] ? (win ? `${BUILDINGS[wonder].name} heeft ${WONDER.hold / 60} minuten gestaan. De wereld spreekt over jullie rijk.` : `${BUILDINGS[wonder].name} van ${W.players[winner].name} heeft ${WONDER.hold / 60} minuten gestaan.`)
        : win ? (team ? 'Samen met je bondgenoot heb je gewonnen.' : 'Het rijk is van jou.') : team ? 'Jullie laatste gebouw is gevallen.' : 'Je laatste gebouw is gevallen.',
      stats: P.stats, enemy: foe !== undefined ? W.players[foe].stats : null,
    }), 1500);
  }

  // ---------- the replay of this match ----------
  // Kept in this browser (Replays in the main menu); online the host gives every guest a copy.
  async saveReplay(share) {
    if (!this.rec || this.rec.rep) return;
    const rep = this.rec.finish();
    try {
      const code = await encodeReplay(rep);
      this.replayCode = code;
      keepReplay(rep, code);
      if (share && this.guests && !this.net.closed) {
        const n = Math.ceil(code.length / RP_CHUNK);
        for (const g of this.guests) if (!g.away) for (let i = 0; i < n; i++) this.net.send({ t: 'rp', i, n, d: code.slice(i * RP_CHUNK, (i + 1) * RP_CHUNK) }, g.conn);
      }
      this.app.replayReady?.(this);
    } catch (e) { console.warn('replay', e); }
  }
  // guest: a piece of the replay the host sends at the end; whole, it is ours (seen from our side)
  replayPart(m) {
    if (this.replayCode || !Number.isInteger(m.n) || m.n < 1 || m.n > 64 || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n || typeof m.d !== 'string') return;
    if (!this.rpParts || this.rpParts.length !== m.n) this.rpParts = new Array(m.n).fill(null);
    this.rpParts[m.i] = m.d;
    if (this.rpParts.includes(null)) return;
    const text = this.rpParts.join('');
    this.rpParts = null;
    decodeReplay(text).then(async (rep) => {
      rep.me = this.pid;
      const code = await encodeReplay(rep);
      this.replayCode = code;
      keepReplay(rep, code);
      this.app.replayReady?.(this);
    }).catch((e) => console.warn('replay', e));
  }
  // watching a replay that jumped back: another copy of the match to show
  setWorld(W) {
    this.world = W;
    this.view.world = W;
    this.fog.world = W;
    this.view.syncTrees();
    if (this.hud) this.hud.treesDirty = true;
  }

  // ---------- commands ----------
  command(c) {
    if (this.spectate || this.over || this.replay) return;
    if (this.opts.mode === 'guest') this.net.send({ t: 'c', c });
    else this.world.issue(this.pid, c);
  }

  // ---------- selection ----------
  sortSel(ents) {
    return ents.sort((a, b) => {
      const ka = prio(a), kb = prio(b);
      return ka - kb;
    });
  }
  select(ids) {
    const ents = ids.map((id) => this.world.entities.get(id)).filter((e) => e && !e.removed && !e.dead);
    this.sortSel(ents);
    this.selection = ents.map((e) => e.id);
    this.selSet = new Set(this.selection);
    this.cardMenu = 'main';
    if (this.mode) this.cancelMode();
  }
  pruneSelection() {
    if (!this.selection.length) return;
    const keep = this.selection.filter((id) => {
      const e = this.world.entities.get(id);
      if (!e || e.removed || e.dead) return false;
      if (e.owner !== this.pid && e.kind === 'unit' && !this.fog.sees(e)) return false;
      return true;
    });
    if (keep.length !== this.selection.length) { this.selection = keep; this.selSet = new Set(keep); }
  }
  selectedEntities() {
    const out = [];
    for (const id of this.selection) { const e = this.world.entities.get(id); if (e && !e.removed && !e.dead && !e.inside) out.push(e); }
    return out;
  }
  ownUnits() { return this.selectedEntities().filter((e) => e.owner === this.pid && e.kind === 'unit'); }
  ownUnitIds() { return this.ownUnits().map((e) => e.id); }
  // the player's heroes in the order they joined (the starting hero first)
  myHeroTypes() {
    const P = this.world.players[this.pid];
    const types = Object.keys((P && P.heroes) || {});
    return types.length ? types : [factionOf(P && P.faction).hero];
  }
  myHeroOf(type) {
    for (const e of this.world.list) if (e.kind === 'unit' && e.owner === this.pid && e.type === type && !e.dead && !e.removed && !e.illusion) return e;
    return null;
  }
  myHero() {
    for (const t of this.myHeroTypes()) { const h = this.myHeroOf(t); if (h) return h; }
    return null;
  }
  idleWorkers() {
    return this.world.list.filter((e) => e.kind === 'unit' && e.owner === this.pid && e.d.worker && !e.dead && !e.removed && !e.inside &&
      (e.order ? e.order.type === 'idle' : e.idle));
  }
  selectHero(center, i = -1) {
    const h = i < 0 ? this.myHero() : this.myHeroOf(this.myHeroTypes()[i]);
    if (!h) return;
    const again = this.selection.length === 1 && this.selection[0] === h.id;
    this.select([h.id]);
    if (center || again) this.rig.jump(h.x, h.z + 2);
    this.selectFx();
  }
  centerSelection() {
    const s = this.selectedEntities();
    if (s.length) this.rig.jump(s[0].x, s[0].z + 2);
  }
  assignGroup(k) {
    const own = this.selectedEntities().filter((e) => e.owner === this.pid);
    if (!own.length) { this.hud?.message('Selecteer eerst eenheden om in de groep te zetten.', 'err'); return false; }
    this.groups[k] = own.map((e) => e.id);
    this.hud?.message(`Groep ${k} ingesteld.`);
    this.buzz([15, 40, 15]);
    return true;
  }
  groupIds(k) {
    return (this.groups[k] || []).filter((id) => { const e = this.world.entities.get(id); return e && !e.dead && !e.removed; });
  }
  recallGroup(k) {
    const ids = this.groupIds(k);
    if (!ids.length) return;
    const now = performance.now();
    if (this.groupTap.k === k && now - this.groupTap.t < 350) this.centerSelection();
    this.groupTap = { k, t: now };
    this.select(ids);
  }
  selectSameType(e) {
    const ids = this.view.visible.filter((v) => v.e.kind === 'unit' && v.e.type === e.type && v.e.owner === this.pid && this.view.onScreen(v.e)).map((v) => v.e.id);
    this.select(ids.length ? ids : [e.id]);
    this.selectFx();
  }
  boxSelect(x0, y0, x1, y1, add, touch = false) {
    let units = this.view.unitsInRect(x0, y0, x1, y1);
    if (touch && Math.hypot(x1 - x0, y1 - y0) < 24) {
      const g = this.view.groundAt(x0, y0);
      units = this.world.list.filter((e) => e.kind === 'unit' && e.owner === this.pid && !e.dead && !e.removed && !e.inside && Math.hypot(e.x - g.x, e.z - g.z) < 3.5);
    }
    if (!units.length) return;
    const ids = units.map((u) => u.id);
    this.select(add ? [...new Set([...this.selection.filter((id) => this.world.entities.get(id)?.owner === this.pid), ...ids])] : ids);
    this.selectFx();
  }

  // ---------- pointer actions ----------
  leftClick(x, y, shift, dbl) {
    if (this.mode) { this.targetAt(x, y, shift); return; }
    const e = this.view.pick(x, y, false);
    if (!e) { if (!shift) this.select([]); return; }
    if (dbl && e.owner === this.pid && e.kind === 'unit') { this.selectSameType(e); return; }
    if (shift && e.owner === this.pid && e.kind === 'unit' && this.ownUnits().length) {
      if (this.selSet.has(e.id)) this.select(this.selection.filter((id) => id !== e.id));
      else this.select([...this.selection, e.id]);
    } else this.select([e.id]);
    this.selectFx();
  }
  rightClick(x, y, shift) {
    if (this.mode) { this.cancelMode(); return; }
    this.smartAt(x, y, shift);
  }
  queued(shift) { return !!(shift || this.queueMode); }
  // selection feedback: a click, and the lead unit of the selection answers
  selectFx() {
    this.audio.play('select');
    const u = this.ownUnits()[0];
    if (!u) return;
    const now = performance.now();
    // poke the same unit too often and it gets annoyed
    if (this.selection.length === 1 && this.poke && this.poke.id === u.id && now - this.poke.t < 2500) this.poke.n++;
    else this.poke = { id: u.id, n: 1 };
    this.poke.t = now;
    if (this.poke.n >= 6) { this.poke.n = 0; this.audio.voice(u.type, 'annoyed'); return; }
    this.audio.voice(u.type, 'select');
  }
  // the lead unit acknowledges an order; rapid orders only get an answer now and then
  speak(kind) {
    const u = this.ownUnits()[0];
    if (!u) return;
    const now = performance.now();
    if (kind === 'order' && now - (this.lastSpeak || 0) < 2500 && Math.random() < 0.6) return;
    if (this.audio.voice(u.type, kind)) this.lastSpeak = now;
  }
  // short haptic tick on phones (Android: vibration; iPhone: the system tick, iOS 18+)
  buzz(pattern = 12) {
    if (!this.touch || localStorage.getItem('ww_vibrate') === '0') return;
    haptic(pattern);
  }
  get cmdFirst() { return this.touch && localStorage.getItem('ww_cmdfirst') === '1'; }
  tap(x, y, dbl) {
    if (this.mode) { this.targetAt(x, y, false); return; }
    const e = this.view.pick(x, y, true);
    if (e && e.owner === this.pid) {
      if (dbl && e.kind === 'unit') this.selectSameType(e);
      else { this.select([e.id]); this.selectFx(); }
      return;
    }
    if (this.ownUnits().length) {
      if (!this.cmdFirst) { this.smartAt(x, y, false); return; }
      // command-first: a tap on the ground never moves; pick a command on the card first
      if (e) { this.select([e.id]); this.selectFx(); return; }
      const now = performance.now();
      if (now - (this.cmdHintT || 0) > 4000) { this.cmdHintT = now; this.hud.message('Kies eerst een bevel op de kaart.'); }
      return;
    }
    if (e) { this.select([e.id]); this.selectFx(); return; }
    this.select([]);
  }
  pickTree(sx, sy, g) {
    let t = this.view.pickTree(g.x, g.z);
    if (t < 0) {
      // canopy click: look for a tree whose crown projects near the cursor
      let bd = this.touch ? 36 : 22;
      const N = this.map.size, cx = Math.floor(g.x), cz = Math.floor(g.z);
      for (let j = cz - 1; j <= cz + 4; j++) for (let i = cx - 3; i <= cx + 3; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const ti = this.map.treeIndex[j * N + i];
        if (ti < 0 || this.world.trees[ti].wood <= 0) continue;
        const tr = this.world.trees[ti];
        const p = this.view.toScreen(tr.x, this.map.heightAt(tr.x, tr.z) + 1.4, tr.z);
        const d = Math.hypot(p.x - sx, p.y - sy);
        if (d < bd) { bd = d; t = ti; }
      }
    }
    return t;
  }
  smartAt(sx, sy, shift = false) {
    if (this.replay) return; // watching: nobody to give orders to
    const q = this.queued(shift);
    const own = this.selectedEntities().filter((e) => e.owner === this.pid);
    if (!own.length) return;
    const g = this.view.groundAt(sx, sy);
    const e = this.view.pick(sx, sy, this.touch);
    const units = own.filter((u) => u.kind === 'unit');
    if (units.length) {
      const tree = !e && units.some((u) => u.d.worker) ? this.pickTree(sx, sy, g) : -1;
      this.command({ c: 'smart', ids: units.map((u) => u.id), x: g.x, z: g.z, target: e ? e.id : undefined, tree: tree >= 0 ? tree : undefined, q });
      const enemy = e && this.world.isEnemy(this.pid, e.owner) && e.kind !== 'mine';
      if (tree >= 0) { const tr = this.world.trees[tree]; this.view.moveMarker(tr.x, tr.z, false); }
      else this.view.moveMarker(e ? e.x : g.x, e ? e.z : g.z, enemy);
      this.audio.play('order');
      this.speak(enemy ? 'attack' : 'order');
      this.buzz(enemy ? [10, 30, 10] : 12);
      return;
    }
    const b = own.find((x) => x.kind === 'building' && x.d.trains && x.progress >= 1);
    if (b) this.setRally(b, sx, sy, g, e);
  }
  setRally(b, sx, sy, g, e) {
    const tree = !e ? this.pickTree(sx, sy, g) : -1;
    this.command({ c: 'rally', id: b.id, x: g.x, z: g.z, target: e && e.kind === 'mine' ? e.id : undefined, tree: tree >= 0 ? tree : undefined });
    this.view.moveMarker(g.x, g.z, false);
    this.audio.play('order');
  }
  minimapCommand(x, z) {
    if (this.replay) return;
    if (this.mode && this.mode.type === 'ping') { this.chat?.ping(this.mode.k, x, z); this.cancelMode(); return; }
    const ids = this.ownUnitIds();
    if (this.mode && this.mode.type === 'rally') {
      const b = this.selectedEntities().find((e) => e.owner === this.pid && e.kind === 'building');
      if (b) this.command({ c: 'rally', id: b.id, x, z });
      this.cancelMode();
      return;
    }
    if (!ids.length) return;
    const c = this.mode && this.mode.type === 'amove' ? 'amove' : this.mode && this.mode.type === 'patrol' ? 'patrol' : 'smart';
    this.command({ c, ids, x, z, q: this.queued(false) });
    this.view.moveMarker(x, z, c === 'amove');
    this.audio.play('order');
    this.speak(c === 'amove' ? 'attack' : 'order');
    if (this.mode) this.cancelMode();
  }

  // ---------- targeting modes ----------
  setMode(m) {
    if (m && this.replay) return;
    this.mode = m;
    this.view.setGhost(m && m.type === 'build' ? m.btype : null);
    if (this.hud) this.hud.cardSig = '';
    if (this.touch && m && m.type !== 'build') {
      const txt = { move: 'Tik op de bestemming.', amove: 'Tik op een doel of plek om aan te vallen.', gather: 'Tik op een goudmijn of boom.', rally: 'Tik op het verzamelpunt.', patrol: 'Tik op het eindpunt van de patrouille.',
        moonpath: 'Tik op de ring waar je heen wilt.', tunnel: 'Tik op de tunnelingang waar je heen wilt.', cast: m.shaft ? 'Tik op de tunnelingang waar je heen wilt.' : m.building ? 'Tik op een eigen gebouw.' : m.unit ? 'Tik op de eenheid voor de spreuk.' : 'Tik op de plek waar de spreuk heen moet.' }[m.type];
      if (txt) this.hud.message(txt);
    }
  }
  cancelMode() {
    this.mode = null;
    this.view.setGhost(null);
    if (this.hud) this.hud.cardSig = '';
  }
  startBuild(type) {
    const d = BUILDINGS[type], P = this.world.players[this.pid];
    if (d.requires && !hasBuilding(this.world.list, this.pid, d.requires)) { this.hud.message(`Vereist een ${BUILDINGS[d.requires].name}.`, 'err'); this.audio.play('error'); return; }
    // (a wonder, #59: also stardust, and at most one)
    const why = P.gold < d.cost.gold ? 'Niet genoeg goud.' : P.lumber < d.cost.lumber ? 'Niet genoeg hout.' : (P.stardust || 0) < (d.cost.stardust || 0) ? 'Niet genoeg sterrenstof.'
      : d.wonder ? wonderBlock(this.world, this.pid) : '';
    if (why) {
      this.hud.message(why, 'err');
      this.audio.play('error');
      return;
    }
    const m = { type: 'build', btype: type, x: null, z: null, valid: false };
    if (this.touch) {
      const el = this.renderer.domElement;
      const g = this.view.groundAt(el.clientWidth / 2, el.clientHeight * 0.45);
      m.x = g.x; m.z = g.z;
      this.hud.message('Tik om de plek te kiezen, dan op het vinkje.');
    }
    this.setMode(m);
  }
  updateGhost() {
    const m = this.mode;
    if (m.x === null) { this.view.ghost && (this.view.ghost.visible = false); return; }
    if (this.view.ghost) this.view.ghost.visible = true;
    const s = snapBuilding(m.btype, m.x, m.z, this.world.map);
    const chk = placementCheck(this.world.grid, m.btype, s.x, s.z, this.world.list, this.pid, this.world.map, (o) => this.world.isEnemy(this.pid, o));
    m.valid = chk.ok; m.reason = chk.reason; m.sx = s.x; m.sz = s.z;
    this.view.updateGhost(s.x, s.z, chk);
  }
  confirmBuild(keep = false) {
    const m = this.mode;
    if (!m || m.type !== 'build') return;
    this.updateGhost();
    if (!m.valid) { this.hud.message(placeMsg(m.btype, m.reason), 'err'); this.audio.play('error'); return; }
    const ids = this.ownUnits().filter((u) => u.d.worker).map((u) => u.id);
    if (!ids.length) { this.cancelMode(); return; }
    this.command({ c: 'build', ids, type: m.btype, x: m.sx, z: m.sz, q: this.queued(keep) });
    this.view.moveMarker(m.sx, m.sz, false);
    this.audio.play('order');
    this.speak('order');
    if (!keep) { this.cancelMode(); this.cardMenu = 'main'; }
  }
  targetAt(sx, sy, shift) {
    const m = this.mode;
    const g = this.view.groundAt(sx, sy);
    if (m.type === 'ping') { this.chat?.ping(m.k, g.x, g.z); this.cancelMode(); return; }
    if (m.type === 'build') {
      m.x = g.x; m.z = g.z;
      if (!this.touch) this.confirmBuild(shift);
      else { this.updateGhost(); if (this.hud) this.hud.cardSig = ''; }
      return;
    }
    const e = this.view.pick(sx, sy, this.touch);
    const ids = this.ownUnitIds();
    const q = this.queued(shift);
    switch (m.type) {
      case 'move':
        this.command({ c: 'move', ids, x: e ? e.x : g.x, z: e ? e.z : g.z, q });
        this.view.moveMarker(g.x, g.z, false);
        break;
      case 'amove':
        if (e && this.world.isEnemy(this.pid, e.owner) && e.kind !== 'mine') { this.command({ c: 'attack', ids, target: e.id, q }); this.view.moveMarker(e.x, e.z, true); }
        else { this.command({ c: 'amove', ids, x: g.x, z: g.z, q }); this.view.moveMarker(g.x, g.z, true); }
        break;
      case 'patrol':
        this.command({ c: 'patrol', ids, x: g.x, z: g.z, q });
        this.view.moveMarker(g.x, g.z, true);
        break;
      case 'moonpath':
        if (!e || e.owner !== this.pid || e.kind !== 'building') { this.hud.message('Kies een eigen paddenstoelenkring of feeënring.', 'err'); this.audio.play('error'); return; }
        this.command({ c: 'moonpath', ids, target: e.id });
        this.view.moveMarker(e.x, e.z, false);
        break;
      case 'tunnel': // (Het Smidsvolk, #58)
        if (!e || e.owner !== this.pid || e.kind !== 'building' || !e.d.tunnel) { this.hud.message('Kies een eigen tunnelingang of de Grote Smidse.', 'err'); this.audio.play('error'); return; }
        this.command({ c: 'tunnel', ids, target: e.id });
        this.view.moveMarker(e.x, e.z, false);
        break;
      case 'cast':
        if (m.unit && (!e || (e.kind !== 'unit' && !(m.bld && e.kind === 'building' && e.owner === this.pid)))) { this.hud.message(m.bld ? 'Kies een eenheid of een eigen gebouw.' : 'Kies een eenheid.', 'err'); this.audio.play('error'); return; }
        if (m.building && (!e || e.kind !== 'building' || e.owner !== this.pid)) { this.hud.message('Kies een eigen gebouw.', 'err'); this.audio.play('error'); return; }
        this.command({ c: 'ability', id: m.id, key: m.key, x: g.x, z: g.z, target: e ? e.id : 0 });
        this.view.moveMarker(e && (m.unit || m.building) ? e.x : g.x, e && (m.unit || m.building) ? e.z : g.z, false);
        break;
      case 'gather': {
        const tree = !e ? this.pickTree(sx, sy, g) : -1;
        if (e && e.kind === 'mine') this.command({ c: 'gather', ids, target: e.id, q });
        else if (tree >= 0) this.command({ c: 'gather', ids, tree, q });
        else { this.hud.message('Kies een goudmijn of een boom.', 'err'); this.audio.play('error'); return; }
        this.view.moveMarker(e ? e.x : g.x, e ? e.z : g.z, false);
        break;
      }
      case 'rally': {
        const b = this.selectedEntities().find((x) => x.owner === this.pid && x.kind === 'building');
        if (b) this.setRally(b, sx, sy, g, e);
        break;
      }
    }
    this.audio.play('order');
    if (m.type !== 'rally') this.speak(m.type === 'amove' ? 'attack' : 'order');
    this.buzz(12);
    if (!shift) this.cancelMode();
  }

  openPause() {
    if (this.spectate) return;
    this.replay?.hold(true);
    if (this.opts.mode === 'single' || this.opts.mode === 'tutorial' || this.opts.mode === 'mission') this.paused = true;
    this.app.showPause(true);
  }
  resume() { this.paused = false; this.replay?.hold(false); this.app.showPause(false); }

  dispose() {
    // leaving a match before its end: its replay is kept too, when there is something to see
    if (this.rec && !this.rec.rep && this.world.tickN > 1200) this.saveReplay(false);
    this.replay?.destroy();
    this.audio.setRain(0);
    this.mission?.ui?.dispose();
    this.attract?.dispose();
    this.chat?.destroy();
    this.input?.destroy();
    this.hud?.destroy();
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.netTimer) clearInterval(this.netTimer);
    if (this.onVisible) document.removeEventListener('visibilitychange', this.onVisible);
    document.getElementById('netWait')?.classList.add('hidden');
    if (this.rejoin) { this.rejoin.net?.close(); this.rejoin = null; }
    if (this.net) {
      // leaving on purpose: say goodbye, so nobody waits for us (or tries to come back to us)
      const net = this.net;
      net.on('data', null); net.on('close', null); net.on('connected', null);
      if (!net.closed) { net.send({ t: 'bye' }); setTimeout(() => net.close(), 300); }
      if (this.opts.mode === 'guest') localStorage.removeItem('ww_rejoin');
    }
    for (const t of this.view.texts) t.el.remove();
    const geos = new Set(), mats = new Set();
    this.scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
      if (o.isInstancedMesh) o.dispose();
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    this.renderer.renderLists.dispose();
  }
}
