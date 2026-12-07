// Snapshots on the wire: only what changed since the previous one, in a compact binary form.
//
// The host packs a snapshot per guest (packSnapshot in net.js) and encodes it against the last snapshot it sent that guest;
// the guest decodes it against the last one it received and gets exactly the same snapshot back (as if it had travelled as
// JSON). The data channel is reliable and ordered, so nothing is lost on the way and no acknowledgements are needed.
// A keyframe (no previous snapshot) carries everything: the first snapshot, or when a guest asks for one.
//
// Entities and projectiles are matched by position in an order both sides agree on: the previous order without the
// removed ones, followed by the new ones. Changed fields of an entity are marked in a bit mask; positions, rotation and
// the animation counter travel as small differences.

const MAGIC = 0x57; // 'W'
const KEY = 1, DELTA = 2;

// ---------- bytes ----------
class Writer {
  constructor() { this.b = new Uint8Array(4096); this.n = 0; }
  room(k) {
    if (this.n + k <= this.b.length) return;
    let m = this.b.length * 2;
    while (m < this.n + k) m *= 2;
    const nb = new Uint8Array(m); nb.set(this.b.subarray(0, this.n)); this.b = nb;
  }
  u8(v) { this.room(1); this.b[this.n++] = v; }
  // unsigned LEB128, exact up to 2^53
  uv(v) {
    this.room(8);
    while (v >= 128) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); }
    this.b[this.n++] = v;
  }
  sv(v) { this.uv(v >= 0 ? v * 2 : -v * 2 - 1); } // zigzag
  f64(v) { this.room(8); new DataView(this.b.buffer, this.b.byteOffset + this.n, 8).setFloat64(0, v, true); this.n += 8; }
  str(s) { const u = enc.encode(s); this.uv(u.length); this.room(u.length); this.b.set(u, this.n); this.n += u.length; }
  bytes() { return this.b.slice(0, this.n); }
}
class Reader {
  constructor(b) { this.b = b; this.i = 0; }
  u8() { if (this.i >= this.b.length) throw new Error('snapshot te kort'); return this.b[this.i++]; }
  uv() { let v = 0, m = 1, c; do { c = this.u8(); v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
  sv() { const z = this.uv(); return z % 2 ? -(z + 1) / 2 : z / 2; }
  // how many things follow: never more than there are bytes left (a broken message must not ask for a huge array)
  count() { const n = this.uv(); if (n > this.b.length - this.i) throw new Error('snapshot klopt niet'); return n; }
  f64() { if (this.i + 8 > this.b.length) throw new Error('snapshot te kort'); const v = new DataView(this.b.buffer, this.b.byteOffset + this.i, 8).getFloat64(0, true); this.i += 8; return v; }
  str() { const n = this.uv(); if (this.i + n > this.b.length) throw new Error('snapshot te kort'); const s = dec.decode(this.b.subarray(this.i, this.i + n)); this.i += n; return s; }
}
const enc = new TextEncoder(), dec = new TextDecoder();

// ---------- any value, with JSON's meaning (undefined in an object is left out, in an array it becomes null) ----------
const T_NULL = 0, T_INT = 1, T_D1 = 2, T_D2 = 3, T_F64 = 4, T_STR = 5, T_ARR = 6, T_OBJ = 7, T_TRUE = 8, T_FALSE = 9, T_DIFF = 10;
function writeVal(w, v) {
  if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return w.u8(T_NULL);
  if (typeof v === 'number') {
    let k;
    if (Number.isInteger(v)) { w.u8(T_INT); w.sv(v); }
    else if ((k = Math.round(v * 10)) / 10 === v) { w.u8(T_D1); w.sv(k); }
    else if ((k = Math.round(v * 100)) / 100 === v) { w.u8(T_D2); w.sv(k); }
    else { w.u8(T_F64); w.f64(v); }
    return;
  }
  if (typeof v === 'string') { w.u8(T_STR); w.str(v); return; }
  if (typeof v === 'boolean') { w.u8(v ? T_TRUE : T_FALSE); return; }
  if (Array.isArray(v)) { w.u8(T_ARR); w.uv(v.length); for (const x of v) writeVal(w, x); return; }
  const keys = Object.keys(v).filter((k) => v[k] !== undefined);
  w.u8(T_OBJ); w.uv(keys.length);
  for (const k of keys) { w.str(k); writeVal(w, v[k]); }
}
function readVal(r, prev) {
  const t = r.u8();
  switch (t) {
    case T_NULL: return null;
    case T_INT: return r.sv();
    case T_D1: return r.sv() / 10;
    case T_D2: return r.sv() / 100;
    case T_F64: return r.f64();
    case T_STR: return r.str();
    case T_TRUE: return true;
    case T_FALSE: return false;
    case T_ARR: { const n = r.count(), a = new Array(n); for (let i = 0; i < n; i++) a[i] = readVal(r); return a; }
    case T_OBJ: { const n = r.count(), o = {}; for (let i = 0; i < n; i++) { const k = r.str(); o[k] = readVal(r); } return o; }
    case T_DIFF: {
      // a changed object: its new and changed keys, then the keys that went away
      const o = { ...(isObj(prev) ? prev : {}) };
      for (let n = r.count(); n > 0; n--) { const k = r.str(); o[k] = readVal(r, o[k]); }
      for (let n = r.count(); n > 0; n--) delete o[r.str()];
      return o;
    }
    default: throw new Error('onbekend type in snapshot: ' + t);
  }
}
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// do two values mean the same as JSON?
function same(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true; // (in an array both become null)
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
// a changed value: an object that was an object before travels as its differences
function writeChange(w, prev, cur) {
  if (!isObj(prev) || !isObj(cur)) return writeVal(w, cur);
  const set = [], del = [];
  for (const k of Object.keys(cur)) if (cur[k] !== undefined && (prev[k] === undefined || !same(prev[k], cur[k]))) set.push(k);
  for (const k of Object.keys(prev)) if (prev[k] !== undefined && cur[k] === undefined) del.push(k);
  w.u8(T_DIFF);
  w.uv(set.length); for (const k of set) { w.str(k); writeChange(w, prev[k], cur[k]); }
  w.uv(del.length); for (const k of del) w.str(k);
}

// ---------- entities: [id, type, owner, x, z, rot, hp, maxHp, anim, animSeq, carry, progress, extra, idle?, waypoints?] ----------
// bit order: the fields that change all the time first, so a walking unit needs a single byte of flags
const FIELD_BITS = [3, 4, 5, 8, 9, 6, 11, 12, 10, 13, 14, 1, 2, 7];
const DELTA_FIELDS = new Set([3, 4, 5, 9]); // x, z, rot and the animation counter: sent as a difference
const LEN_BIT = 1 << FIELD_BITS.length;
const intOr0 = (v) => (Number.isInteger(v) ? v : 0);

function encodeEntity(w, p, c) {
  let flags = 0;
  for (let b = 0; b < FIELD_BITS.length; b++) {
    const i = FIELD_BITS[b];
    if (i < c.length && !(i < p.length && same(p[i], c[i]))) flags |= 1 << b;
  }
  if (c.length !== p.length) flags |= LEN_BIT;
  if (!flags) return false;
  return () => {
    w.uv(flags);
    if (flags & LEN_BIT) w.uv(c.length);
    for (let b = 0; b < FIELD_BITS.length; b++) {
      if (!(flags & (1 << b))) continue;
      const i = FIELD_BITS[b];
      if (DELTA_FIELDS.has(i) && Number.isInteger(c[i]) && i < p.length) { w.u8(1); w.sv(c[i] - intOr0(p[i])); }
      else if (DELTA_FIELDS.has(i)) { w.u8(0); writeVal(w, c[i]); }
      else writeChange(w, i < p.length ? p[i] : undefined, c[i]);
    }
  };
}
function decodeEntity(r, p) {
  const flags = r.uv();
  const c = p.slice();
  if (flags & LEN_BIT) c.length = Math.min(r.uv(), 64);
  for (let b = 0; b < FIELD_BITS.length; b++) {
    if (!(flags & (1 << b))) continue;
    const i = FIELD_BITS[b];
    if (DELTA_FIELDS.has(i)) c[i] = r.u8() ? intOr0(p[i]) + r.sv() : readVal(r);
    else c[i] = readVal(r, p[i]);
  }
  return c;
}

// a list matched by position: which ones are gone, the changes of the others, then the new ones
// (returns the list in the order both sides keep: survivors first, new ones after)
function encodeList(w, prev, cur, encodeOne, writeNew) {
  const ids = new Map();
  for (const a of cur) ids.set(a[0], a);
  const survivors = [], gone = [];
  prev.forEach((a, i) => { if (ids.has(a[0])) survivors.push(a); else gone.push(i); });
  w.uv(gone.length);
  let last = 0;
  for (const i of gone) { w.uv(i - last); last = i; }
  // changed survivors: the gap since the previous changed one, then the change
  const out = [], changes = [];
  survivors.forEach((p, i) => {
    const c = ids.get(p[0]);
    out.push(c);
    const write = encodeOne(p, c);
    if (write) changes.push([i, write]);
  });
  w.uv(changes.length);
  last = 0;
  for (const [i, write] of changes) { w.uv(i - last); last = i; write(); }
  const known = new Set(prev.map((a) => a[0]));
  const fresh = cur.filter((a) => !known.has(a[0]));
  w.uv(fresh.length);
  for (const a of fresh) { writeNew(a); out.push(a); }
  return out;
}
function decodeList(r, prev, decodeOne, readNew) {
  const gone = new Set();
  let i = 0;
  for (let n = r.count(); n > 0; n--) { i += r.uv(); gone.add(i); }
  const out = prev.filter((_, k) => !gone.has(k));
  i = 0;
  for (let n = r.count(); n > 0; n--) {
    i += r.uv();
    if (i >= out.length) throw new Error('snapshot past niet bij de vorige');
    out[i] = decodeOne(r, out[i]);
  }
  for (let n = r.count(); n > 0; n--) out.push(readNew(r));
  return out;
}

// projectiles [id, x, y, z, kind]: they move every time, so the three differences always travel
function encodeProj(w) {
  return (p, c) => {
    if (c[4] !== p[4]) return () => { w.u8(0); writeVal(w, c); };
    if (c[1] === p[1] && c[2] === p[2] && c[3] === p[3]) return false;
    return () => { w.u8(1); w.sv(c[1] - p[1]); w.sv(c[2] - p[2]); w.sv(c[3] - p[3]); };
  };
}
function decodeProj(r, p) {
  if (!r.u8()) return readVal(r);
  return [p[0], p[1] + r.sv(), p[2] + r.sv(), p[3] + r.sv(), p[4]];
}

// players: one array each, its changed fields marked in a bit mask
function encodePlayers(w, prev, cur) {
  w.uv(cur.length);
  cur.forEach((c, k) => {
    const p = prev[k] || [];
    let flags = 0;
    for (let i = 0; i < c.length; i++) if (!(i < p.length && same(p[i], c[i]))) flags += 2 ** i;
    w.uv(c.length); w.uv(flags);
    for (let i = 0; i < c.length; i++) if (Math.floor(flags / 2 ** i) % 2) writeChange(w, p[i], c[i]);
  });
}
function decodePlayers(r, prev) {
  const out = [];
  for (let n = r.count(), k = 0; k < n; k++) {
    const p = prev[k] || [];
    const len = Math.min(r.uv(), 64), flags = r.uv(); // (unchanged fields take no bytes)
    const c = p.slice(0, len);
    c.length = len;
    for (let i = 0; i < len; i++) if (Math.floor(flags / 2 ** i) % 2) c[i] = readVal(r, p[i]);
    out.push(c);
  }
  return out;
}

const EMPTY = { time: 0, e: [], p: [], pl: [], w: undefined, nt: undefined, sky: undefined, it: undefined };
const STATE = ['w', 'nt', 'sky', 'it']; // fields that only travel when they change

// s: a snapshot from packSnapshot; prev: what this guest got last time (null: a keyframe).
// Returns the bytes and the state to pass as prev next time.
export function encodeSnapshot(s, prev = null) {
  const w = new Writer(), P = prev || EMPTY;
  w.u8(MAGIC); w.u8(prev ? DELTA : KEY);
  writeVal(w, s.time);
  let flags = 0;
  STATE.forEach((k, i) => { if (!prev || !same(P[k], s[k])) flags |= 1 << i; });
  w.u8(flags);
  STATE.forEach((k, i) => { if (flags & (1 << i)) writeChange(w, P[k], s[k]); });
  encodePlayers(w, P.pl, s.pl);
  const e = encodeList(w, P.e, s.e, (p, c) => encodeEntity(w, p, c), (a) => writeVal(w, a));
  const p = encodeList(w, P.p, s.p, encodeProj(w), (a) => writeVal(w, a));
  writeVal(w, s.tr && s.tr.length ? s.tr : []);
  writeVal(w, s.ev && s.ev.length ? s.ev : []);
  return { bytes: w.bytes(), state: { ...s, e, p, ev: [], tr: [] } };
}

// bytes: what came in; prev: the state of the previous snapshot (null before the first keyframe).
// Returns the snapshot (as packSnapshot made it, after a trip through JSON) and the state for next time.
export function decodeSnapshot(bytes, prev = null) {
  const r = new Reader(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  if (r.u8() !== MAGIC) throw new Error('geen snapshot');
  const kind = r.u8();
  if (kind === DELTA && !prev) throw new Error('delta zonder vorige snapshot');
  if (kind !== DELTA && kind !== KEY) throw new Error('onbekende snapshot');
  const P = kind === KEY ? EMPTY : prev;
  const s = { t: 's', time: readVal(r) };
  const flags = r.u8();
  STATE.forEach((k, i) => { s[k] = flags & (1 << i) ? readVal(r, P[k]) : P[k]; });
  s.pl = decodePlayers(r, P.pl);
  s.e = decodeList(r, P.e, decodeEntity, readVal);
  s.p = decodeList(r, P.p, decodeProj, readVal);
  s.tr = readVal(r);
  s.ev = readVal(r);
  if (r.i !== r.b.length) throw new Error('snapshot te lang');
  return { s, state: { ...s, ev: [], tr: [] } };
}
export const isKeyframe = (bytes) => (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))[1] === KEY;
