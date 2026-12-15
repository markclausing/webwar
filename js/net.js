// Peer-to-peer multiplayer over WebRTC (PeerJS public signalling server).
// Host runs the authoritative simulation and streams snapshots; the guest sends commands.
import { TYPE_INDEX, UP_INDEX, ANIM_LIST, CARRY_LIST, PROJ_LIST, ITEM_INDEX, ITEM_LIST } from './config.js';
import { randomCode } from './util.js';
import { autoSpells } from './rules.js';

const PREFIX = 'webwar-rijk-';
const ANIM_IDX = Object.fromEntries(ANIM_LIST.map((a, i) => [a, i]));
const PROJ_INDEX = Object.fromEntries(PROJ_LIST.map((k, i) => [k, i]));
const CARRY_IDX = { gold: 1, wood: 2 };

let peerLoad = null;
export function loadPeer() {
  if (window.Peer) return Promise.resolve();
  if (peerLoad) return peerLoad;
  peerLoad = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = () => res();
    s.onerror = () => { peerLoad = null; rej(new Error('Kon PeerJS niet laden')); };
    document.head.appendChild(s);
  });
  return peerLoad;
}

export const MAX_GUESTS = 3; // a star: the host and up to three guests, each with their own connection to the host
// Host and guests must speak the same language: snapshots are binary deltas since protocol 2;
// protocol 3 knows the Woudclans' units, protocol 4 their buildings too, protocol 5 their brambles, protocol 6 their
// magic, protocol 7 the Getijdenkust, protocol 8 their water and the Getijdenvorst's spells, protocol 9 the Stormheks'
// and the Zeemeerminkoningin's, protocol 10 the Smidsvolk, protocol 11 their tunnels, ovens and spells, protocol 12 the
// Ketelmeester's and the Mijngravin's (every unit, building and bramble is packed as its number in TYPE_LIST, every
// projectile as its number in PROJ_LIST).
export const PROTOCOL = 16;

// On the wire (PeerJS 'raw'): snapshots as bytes (netcodec.js), everything else as a JSON string.
// A guest from before protocol 2 connects with 'json': its messages arrive as objects and it can only read objects.
function wire(c, msg) {
  if (msg instanceof Uint8Array) return msg;
  return c.serialization === 'json' ? msg : JSON.stringify(msg);
}

export class Net {
  constructor() {
    this.peer = null; this.handlers = {}; this.code = null; this.closed = false;
    this.conn = null;   // guest: the connection to the host
    this.conns = [];    // host: one connection per guest
    this.locked = false; // host: the match has started, nobody else gets in
    this.bytesIn = 0; this.bytesOut = 0; // for the bandwidth shown next to the fps
  }
  on(ev, fn) { this.handlers[ev] = fn; }
  emit(ev, a, b) { const h = this.handlers[ev]; if (h) h(a, b); }

  openPeer(id) {
    return new Promise((res, rej) => {
      const p = id ? new window.Peer(id, { debug: 1 }) : new window.Peer({ debug: 1 });
      const onErr = (e) => { try { p.destroy(); } catch (x) { /* */ } rej(e); };
      p.once('error', onErr);
      p.once('open', () => {
        p.off('error', onErr);
        this.peer = p;
        p.on('error', (e) => this.emit('error', e));
        // a host stays reachable for new guests (and for guests coming back): after losing the signalling
        // server it tries again every two seconds. A connected guest no longer needs the server.
        p.on('disconnected', () => {
          if (this.closed || this.conn) return;
          clearTimeout(this.retryT);
          this.retryT = setTimeout(() => { if (!this.closed && p.disconnected && !p.destroyed) { try { p.reconnect(); } catch (x) { /* */ } } }, 2000);
        });
        res();
      });
    });
  }
  async host() {
    await loadPeer();
    let lastErr = null;
    for (let i = 0; i < 4; i++) {
      const code = randomCode(5);
      try { await this.openPeer(PREFIX + code); this.code = code; lastErr = null; break; }
      catch (e) { lastErr = e; if (e.type !== 'unavailable-id') break; }
    }
    if (lastErr) throw lastErr;
    this.peer.on('connection', (conn) => {
      // (a guest with an old page cannot read our snapshots; 'full' is the only refusal it understands)
      // Once the match runs, only a guest coming back gets in: the game reads their hello and decides.
      const room = this.locked ? MAX_GUESTS * 2 : MAX_GUESTS;
      if (this.conns.length >= room || conn.serialization === 'json') { this.refuse(conn, 'full'); return; }
      this.conns.push(conn);
      this.setupConn(conn);
    });
    return this.code;
  }
  refuse(conn, why) {
    const go = () => { try { conn.send(wire(conn, { t: why })); } catch (e) { /* */ } setTimeout(() => { try { conn.close(); } catch (e) { /* */ } }, 400); };
    if (conn.open) go(); else conn.on('open', go);
  }
  // host: send a guest away (the lobby is full, or the host removed them)
  kick(conn, why = 'full') {
    this.conns = this.conns.filter((c) => c !== conn);
    conn.kicked = true;
    this.refuse(conn, why);
  }
  // host: let go of a connection that went quiet, without another 'close' for it
  drop(conn) {
    this.conns = this.conns.filter((c) => c !== conn);
    conn.kicked = true;
    try { conn.close(); } catch (e) { /* */ }
  }
  async join(code) {
    this.code = code.toUpperCase().trim();
    await loadPeer();
    await this.openPeer(null);
    return new Promise((res, rej) => {
      const conn = this.peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true, serialization: 'raw' });
      const timer = setTimeout(() => rej(new Error('Geen antwoord van de host (time-out).')), 15000);
      const onErr = (e) => { clearTimeout(timer); rej(e); };
      this.peer.once('error', onErr);
      conn.on('open', () => {
        clearTimeout(timer);
        this.peer.off('error', onErr);
        this.conn = conn;
        this.setupConn(conn);
        res();
      });
    });
  }
  // events: connected(conn), data(msg, conn), close(conn): on the host for each guest, on a guest for the host
  setupConn(conn) {
    conn.on('data', (d) => {
      let m = d;
      if (typeof d === 'string') {
        this.bytesIn += d.length;
        try { m = JSON.parse(d); } catch (e) { return; }
      } else if (d instanceof ArrayBuffer || ArrayBuffer.isView(d)) {
        m = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
        this.bytesIn += m.length;
      }
      this.emit('data', m, conn);
    });
    conn.on('close', () => {
      this.conns = this.conns.filter((c) => c !== conn);
      if (!this.closed && !conn.kicked) this.emit('close', conn);
    });
    conn.on('error', (e) => this.emit('error', e));
    if (conn.open) this.emit('connected', conn); else conn.on('open', () => this.emit('connected', conn));
  }
  // to one connection, or (without `to`) to the host or to every guest
  send(msg, to) {
    for (const c of to ? [to] : this.conn ? [this.conn] : this.conns) {
      if (!c.open) continue;
      const data = wire(c, msg);
      this.bytesOut += data.length || 0;
      try { c.send(data); } catch (e) { /* */ }
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.retryT);
    for (const c of this.conn ? [this.conn] : this.conns) { try { c.close(); } catch (e) { /* */ } }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* */ }
  }
}

export function errorText(e) {
  if (!e) return 'Onbekende fout';
  switch (e.type) {
    case 'peer-unavailable': return 'Spel niet gevonden. Klopt de code? Anders is het spel gesloten: vraag de host om een nieuwe link.';
    case 'network': case 'server-error': case 'socket-error': return 'Kan de matchmaking-server niet bereiken.';
    case 'browser-incompatible': return 'Deze browser ondersteunt geen WebRTC.';
    case 'unavailable-id': return 'Code al in gebruik, probeer opnieuw.';
    default: return e.message || String(e);
  }
}

// ---------- snapshot packing (host -> guest) ----------
// every tree that is no longer what the map started with: a keyframe carries them all,
// for a guest who missed some while their connection was gone (or who loaded the page again)
export function changedTrees(sim) {
  const T0 = sim.map.trees, out = [];
  for (const t of sim.trees) if (t.wood !== T0[t.i].wood) out.push([t.i, t.wood]);
  return out;
}
// production queue entries: unit type index, -1 revive, -(100 + upgrade) research, -(10000 + type) building upgrade
function queueCode(q) {
  if (q.type === 'revive') return -(20000 + TYPE_INDEX[q.hero]);
  if (q.type === 'research') return -(100 + UP_INDEX[q.key]);
  if (q.type === 'morph') return -(10000 + TYPE_INDEX[q.to]);
  return TYPE_INDEX[q.type];
}
const r1 = (v) => Math.round(v * 10) / 10;
export function packSnapshot(sim, forPid, events, treeEvents) {
  const e = [];
  // cooldowns travel as the moment they end (0: ready), so they do not change while they run down
  const until = (left) => (left > 0 ? r1(sim.time + left) : 0);
  for (const x of sim.list) {
    if (x.removed) continue;
    const a = [x.id, TYPE_INDEX[x.type], x.owner, Math.round(x.x * 100), Math.round(x.z * 100), Math.round(x.rot * 100),
      Math.ceil(x.hp), Math.round(x.maxHp), ANIM_IDX[x.inside ? 'inside' : x.anim] || 0, x.animSeq || 0,
      CARRY_IDX[x.carry] || 0, Math.round((x.progress ?? 1) * 1000)];
    if (x.kind === 'unit' && (x.abil || x.illusion || x.summon || x.invisT > sim.time || x.slowT > 0 || x.rallyT > sim.time ||
        x.walkT > sim.time || x.netT > sim.time || x.growT > sim.time || x.beeT > sim.time || x.d.forest || (x.bubbleT > sim.time && x.bubble > 0) ||
        x.floodT > sim.time || x.forgeT > sim.time || x.hotT > sim.time)) {
      const ex = {};
      if (x.d.hero) {
        ex.lv = x.level; ex.xp = Math.round(x.xp);
        const R = sim.players[x.owner].heroes[x.type];
        ex.sk = (x.d.abilities || []).map((k) => (x.skill && x.skill[k]) || 0);
        if (R && R.pts) ex.pt = R.pts;
        if (x.inv && x.inv.some(Boolean)) ex.inv = x.inv.map((it) => (it ? ITEM_INDEX[it.type] + 1 : 0));
      }
      if (x.abil) ex.cd = (x.d.abilities || []).map((k) => until(x.abil[k]));
      if (x.abil && x.d.hero) ex.tm = until(x.abil.tame);
      if (x.maxMana) ex.mp = Math.round(x.mana);
      if (x.auto) ex.ac = autoSpells(x.d).reduce((m, k, i) => (x.auto[k] ? m | (1 << i) : m), 0);
      if (x.slowT > 0 || x.beeT > sim.time || (x.floodT > sim.time && x.floodS < 0)) ex.sl = 1;
      if (x.walkT > sim.time) { if (x.lure) ex.lu = 1; else ex.sw = 1; } // Lokroep, Sporenwolk
      if (x.netT > sim.time) ex.nt = 1;  // Vangnet
      if (x.growT > sim.time) ex.gr = x.growW ? 2 : 1; // Groeikracht, Getijdenbron
      if (x.bubbleT > sim.time && x.bubble > 0) ex.bb = 1; // Bubbelschild
      if (x.d.forest) ex.ms = x.moss || 0; // the Mosreus: trees around it
      if (x.rallyT > sim.time) ex.rl = 1;
      if (x.forgeT > sim.time || x.hotT > sim.time || x.smokeT > sim.time) ex.fo = (x.forgeT > sim.time ? 1 : 0) + (x.hotT > sim.time ? 2 : 0) + (x.smokeT > sim.time ? 4 : 0); // Smeedvuur, Heet ijzer, in a Rookwolk
      if (x.illusion) ex.il = 1;
      if (x.frogT > sim.time) ex.fg = 1;
      if (x.summon) ex.sm = 1;
      if (x.invisT > sim.time) { ex.iv = 1; if (x.hidden) ex.hd = 1; }
      a.push(ex);
    } else if (x.kind === 'building' && x.owner === forPid) {
      a.push({
        q: x.queue.map((q) => [queueCode(q), Math.round((q.t / q.total) * 1000)]),
        r: x.rally ? [Math.round(x.rally.x * 10), Math.round(x.rally.z * 10)] : 0,
        eg: x.egg ? r1(x.egg) : undefined,
        wa: x.wonderAt ? r1(x.wonderAt) : undefined, // a wonder's clock (#59)
        cd: x.abil ? (x.d.abilities || []).map((k) => until(x.abil[k])) : undefined,
        ac: x.auto ? autoSpells(x.d).reduce((m, k, i) => (x.auto[k] ? m | (1 << i) : m), 0) : undefined,
      });
    } else if (x.kind === 'building' && x.wonderAt) a.push({ wa: r1(x.wonderAt) }); // everyone sees a wonder's clock (#59)
    else if (x.kind === 'mine') a.push({ g: x.gold });
    else if (x.stock) a.push({ st: ITEM_LIST.map((k) => x.stock[k] ?? -1) });
    else a.push(0);
    if (x.kind === 'unit' && x.owner === forPid) {
      a.push(x.order && x.order.type === 'idle' ? 1 : 0);
      if (x.queued.length || x.order.type === 'patrol' || (x.order.then && x.order.then.type === 'patrol')) {
        a.push(sim.waypoints(x).slice(0, 12).map((w) => [Math.round(w.x * 10), Math.round(w.z * 10), w.k]));
      }
    }
    e.push(a);
  }
  const p = sim.projectiles.map((q) => [q.id, Math.round(q.x * 100), Math.round(q.y * 100), Math.round(q.z * 100), PROJ_INDEX[q.kind] || 0]);
  // heroes per player: [type, level, dead, xp, skill points]
  // (copies, never the sim's own objects: the codec keeps this snapshot to compare the next one with)
  const pl = sim.players.map((P) => [Math.floor(P.gold), Math.floor(P.lumber), P.food, P.foodCap,
    Object.entries(P.heroes || {}).map(([t, h]) => [TYPE_INDEX[t], h.level, h.dead ? 1 : 0, Math.round(h.xp), h.pts || 0, h.wishT > sim.time ? r1(h.wishT) : 0]), 0, P.alive ? 1 : 0, P.stats ? { ...P.stats } : 0, P.up ? { ...P.up } : 0, P.toll === 'fight' ? 1 : 0, P.revealT > sim.time ? r1(P.revealT) : 0, Math.floor(P.stardust || 0), P.oven || 0]);
  const ev = events.filter((x) => x.p === undefined || x.p === forPid);
  const sky = sim.sky ? [sim.sky.mode === 'day' ? 0 : 1, sim.sky.by, r1(sim.sky.until), r1(sim.sky.from), sim.sky.sight] : 0;
  const it = sim.items.map((q) => [q.id, ITEM_INDEX[q.type], Math.round(q.x * 10), Math.round(q.z * 10)]);
  return { t: 's', time: r1(sim.time * 10) / 10, e, p, pl, ev, tr: treeEvents, w: sim.winner, nt: Math.round(sim.night * 100) / 100, sky, it };
}
