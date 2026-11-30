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

export class Net {
  constructor() {
    this.peer = null; this.conn = null; this.handlers = {}; this.code = null; this.closed = false;
  }
  on(ev, fn) { this.handlers[ev] = fn; }
  emit(ev, a) { const h = this.handlers[ev]; if (h) h(a); }

  openPeer(id) {
    return new Promise((res, rej) => {
      const p = id ? new window.Peer(id, { debug: 1 }) : new window.Peer({ debug: 1 });
      const onErr = (e) => { try { p.destroy(); } catch (x) { /* */ } rej(e); };
      p.once('error', onErr);
      p.once('open', () => {
        p.off('error', onErr);
        this.peer = p;
        p.on('error', (e) => this.emit('error', e));
        p.on('disconnected', () => { if (!this.closed && !this.conn) { try { p.reconnect(); } catch (x) { /* */ } } });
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
      if (this.conn) {
        conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 400); });
        return;
      }
      this.setupConn(conn);
    });
    return this.code;
  }
  async join(code) {
    await loadPeer();
    await this.openPeer(null);
    return new Promise((res, rej) => {
      const conn = this.peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true, serialization: 'json' });
      const timer = setTimeout(() => rej(new Error('Geen antwoord van de host (time-out).')), 15000);
      const onErr = (e) => { clearTimeout(timer); rej(e); };
      this.peer.once('error', onErr);
      conn.on('open', () => {
        clearTimeout(timer);
        this.peer.off('error', onErr);
        this.setupConn(conn);
        res();
      });
    });
  }
  setupConn(conn) {
    this.conn = conn;
    conn.on('data', (d) => this.emit('data', d));
    conn.on('close', () => { if (!this.closed) this.emit('close'); });
    conn.on('error', (e) => this.emit('error', e));
    if (conn.open) this.emit('connected'); else conn.on('open', () => this.emit('connected'));
  }
  send(msg) { if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch (e) { /* */ } } }
  close() {
    this.closed = true;
    try { if (this.conn) this.conn.close(); } catch (e) { /* */ }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* */ }
  }
}

export function errorText(e) {
  if (!e) return 'Onbekende fout';
  switch (e.type) {
    case 'peer-unavailable': return 'Spel niet gevonden. Controleer de code.';
    case 'network': case 'server-error': case 'socket-error': return 'Kan de matchmaking-server niet bereiken.';
    case 'browser-incompatible': return 'Deze browser ondersteunt geen WebRTC.';
    case 'unavailable-id': return 'Code al in gebruik, probeer opnieuw.';
    default: return e.message || String(e);
  }
}

// ---------- snapshot packing (host -> guest) ----------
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
  for (const x of sim.list) {
    if (x.removed) continue;
    const a = [x.id, TYPE_INDEX[x.type], x.owner, Math.round(x.x * 100), Math.round(x.z * 100), Math.round(x.rot * 100),
      Math.ceil(x.hp), Math.round(x.maxHp), ANIM_IDX[x.inside ? 'inside' : x.anim] || 0, x.animSeq || 0,
      CARRY_IDX[x.carry] || 0, Math.round((x.progress ?? 1) * 1000)];
    if (x.kind === 'unit' && (x.abil || x.illusion || x.summon || x.invisT > sim.time || x.slowT > 0 || x.rallyT > sim.time)) {
      const ex = {};
      if (x.d.hero) {
        ex.lv = x.level; ex.xp = Math.round(x.xp);
        const R = sim.players[x.owner].heroes[x.type];
        ex.sk = (x.d.abilities || []).map((k) => (x.skill && x.skill[k]) || 0);
        if (R && R.pts) ex.pt = R.pts;
        if (x.inv && x.inv.some(Boolean)) ex.inv = x.inv.map((it) => (it ? ITEM_INDEX[it.type] + 1 : 0));
      }
      if (x.abil) ex.cd = (x.d.abilities || []).map((k) => r1(x.abil[k] || 0));
      if (x.abil && x.d.hero) ex.tm = r1(x.abil.tame || 0);
      if (x.maxMana) ex.mp = Math.round(x.mana);
      if (x.auto) ex.ac = autoSpells(x.d).reduce((m, k, i) => (x.auto[k] ? m | (1 << i) : m), 0);
      if (x.slowT > 0) ex.sl = 1;
      if (x.rallyT > sim.time) ex.rl = 1;
      if (x.illusion) ex.il = 1;
      if (x.frogT > sim.time) ex.fg = 1;
      if (x.summon) ex.sm = 1;
      if (x.invisT > sim.time) { ex.iv = 1; if (x.hidden) ex.hd = 1; }
      a.push(ex);
    } else if (x.kind === 'building' && x.owner === forPid) {
      a.push({
        q: x.queue.map((q) => [queueCode(q), Math.round((q.t / q.total) * 1000)]),
        r: x.rally ? [Math.round(x.rally.x * 10), Math.round(x.rally.z * 10)] : 0,
        eg: x.egg ? r1(x.egg - sim.time) : undefined,
        cd: x.abil ? (x.d.abilities || []).map((k) => r1(x.abil[k] || 0)) : undefined,
        ac: x.auto ? autoSpells(x.d).reduce((m, k, i) => (x.auto[k] ? m | (1 << i) : m), 0) : undefined,
      });
    } else if (x.kind === 'mine') a.push({ g: x.gold });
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
  const pl = sim.players.map((P) => [Math.floor(P.gold), Math.floor(P.lumber), P.food, P.foodCap,
    Object.entries(P.heroes || {}).map(([t, h]) => [TYPE_INDEX[t], h.level, h.dead ? 1 : 0, Math.round(h.xp), h.pts || 0, h.wishT > sim.time ? r1(h.wishT) : 0]), 0, P.alive ? 1 : 0, P.stats || 0, P.up || 0, P.toll === 'fight' ? 1 : 0, P.revealT > sim.time ? r1(P.revealT) : 0, Math.floor(P.stardust || 0)]);
  const ev = events.filter((x) => x.p === undefined || x.p === forPid);
  const sky = sim.sky ? [sim.sky.mode === 'day' ? 0 : 1, sim.sky.by, r1(sim.sky.until), r1(sim.sky.from), sim.sky.sight] : 0;
  const it = sim.items.map((q) => [q.id, ITEM_INDEX[q.type], Math.round(q.x * 10), Math.round(q.z * 10)]);
  return { t: 's', time: r1(sim.time * 10) / 10, e, p, pl, ev, tr: treeEvents, w: sim.winner, nt: Math.round(sim.night * 100) / 100, sky, it };
}
