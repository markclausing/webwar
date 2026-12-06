// De Kaartenmaker: a top-down map editor in the browser. Paint height, ground and forest, place starts,
// gold mines, camps, the merchant, wishing wells and ley nodes; check that the map is playable; save it,
// share it as a link or file, and play or host it straight away.
import { MAP_SIZE } from './config.js';
import { MAPS, MAP_IDS, generateMap } from './map.js';
import { LANDSCAPES, LANDSCAPE_IDS, landscapeOf } from './landscapes.js';
import { emptyDoc, docFromMap, encodeDoc, decodeDoc, buildCustomMap, checkDoc, CAMP_KINDS, PAINT, MAX_PLAYERS } from './custommap.js';
import { PLAYER_CSS } from './config.js';
import { seatPid } from './rules.js';

const N = MAP_SIZE, V = N + 1;
const $ = (id) => document.getElementById(id);
const TOOLS = [
  { id: 'raise', name: 'Ophogen', icon: '⬆️', tip: 'Maak de grond hoger. Een steile rand wordt een klif waar niemand over kan.' },
  { id: 'lower', name: 'Verlagen', icon: '⬇️', tip: 'Maak de grond lager; onder de waterlijn wordt het water.' },
  { id: 'flat', name: 'Egaliseren', icon: '〰️', tip: 'Maak de grond vlak, op normale hoogte.' },
  { id: 'grass', name: 'Gras', icon: '🌱', tip: 'Verf gras.' },
  { id: 'dirt', name: 'Aarde', icon: '🟫', tip: 'Verf aarde: paden en erven.' },
  { id: 'sand', name: 'Zand', icon: '🟨', tip: 'Verf zand.' },
  { id: 'trees', name: 'Bomen', icon: '🌲', tip: 'Plant bos (hout om te hakken).' },
  { id: 'clear', name: 'Kappen', icon: '🪓', tip: 'Haal bomen weg.' },
  { id: 'start', name: 'Start', icon: '🏰', tip: `Een startplek voor een speler (2 tot ${MAX_PLAYERS}). De grond wordt vlak gemaakt.` },
  { id: 'mine', name: 'Goudmijn', icon: '💰', tip: 'Een goudmijn. Elke start heeft er een binnen 20 vakjes nodig.' },
  { id: 'camp', name: 'Kamp', icon: '⚔️', tip: 'Een kamp met neutrale monsters (kies hieronder welke).' },
  { id: 'merchant', name: 'Marskramer', icon: '🛒', tip: 'De Marskramer: helden kopen hier spullen.' },
  { id: 'well', name: 'Wensput', icon: '🪙', tip: 'De Wensput.' },
  { id: 'ley', name: 'Leynode', icon: '✨', tip: 'Een knooppunt van een leylijn: hier kan een leytoren staan (sterrenstof).' },
  { id: 'erase', name: 'Gum', icon: '❌', tip: 'Haal een start, mijn, kamp of ander object weg.' },
];
const OBJ = { start: 'starts', mine: 'mines', camp: 'camps', merchant: 'merchants', well: 'wells', ley: 'ley' };
const SAVE_KEY = 'ww_maps';

export class Editor {
  constructor(app, { onPlay, onHost }) {
    this.app = app; this.onPlay = onPlay; this.onHost = onHost;
    this.doc = emptyDoc(); this.tool = 'raise'; this.brush = 3; this.campKind = 'bandit';
    this.cv = $('edCanvas'); this.ctx = this.cv.getContext('2d');
    this.cv.width = this.cv.height = N * 6;
    this.buildUI();
    this.bindPointer();
    this.dirty = true;
    this.render();
  }
  open(doc) {
    if (doc) this.doc = doc;
    $('editor').classList.remove('hidden');
    $('menu').classList.add('hidden');
    this.syncFields(); this.dirty = true; this.render(); this.validate();
  }
  close() { $('editor').classList.add('hidden'); $('menu').classList.remove('hidden'); }

  // ---------- UI ----------
  buildUI() {
    $('edTools').innerHTML = TOOLS.map((t) => `<button data-t="${t.id}" title="${t.tip}"><span>${t.icon}</span>${t.name}</button>`).join('');
    $('edTools').onclick = (e) => { const b = e.target.closest('button'); if (b) { this.tool = b.dataset.t; this.syncFields(); } };
    $('edCamp').innerHTML = Object.entries(CAMP_KINDS).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join('');
    $('edCamp').onchange = (e) => { this.campKind = e.target.value; };
    $('edBrush').oninput = (e) => { this.brush = +e.target.value; };
    $('edName').oninput = (e) => { this.doc.name = e.target.value.slice(0, 32); };
    $('edLand').innerHTML = LANDSCAPE_IDS.map((l) => `<option value="${l}">${LANDSCAPES[l].icon} ${LANDSCAPES[l].name}</option>`).join('');
    $('edLand').onchange = (e) => { this.doc.landscape = e.target.value; this.dirty = true; this.render(); };
    $('edNew').innerHTML = '<option value="">Nieuwe kaart…</option><option value="empty">Lege kaart</option>' + MAP_IDS.map((id) => `<option value="${id}">Begin met ${MAPS[id].name}</option>`).join('');
    $('edNew').onchange = (e) => {
      const v = e.target.value; e.target.value = '';
      if (!v || !confirmLose()) return;
      this.doc = v === 'empty' ? emptyDoc() : docFromMap(generateMap((Math.random() * 1e4) | 0, v));
      this.syncFields(); this.dirty = true; this.render(); this.validate();
    };
    const confirmLose = () => true; // (the map is also kept under its name with Opslaan)
    $('edSave').onclick = () => this.save();
    $('edLoad').onchange = (e) => { const n = e.target.value; e.target.value = ''; if (n) this.load(n); };
    $('edLink').onclick = () => this.share();
    $('edFile').onclick = () => this.download();
    $('edOpen').onclick = () => $('edFileIn').click();
    $('edFileIn').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try { this.doc = await decodeDoc(await f.text()); this.syncFields(); this.dirty = true; this.render(); this.validate(); this.status('Kaart geopend.'); } catch (err) { this.status(err.message, true); }
    };
    // the match is played on the map as its code has it (heights in tenths): the map a guest builds from the code,
    // and a replay, are then exactly the host's
    const asCoded = async () => { const code = await encodeDoc(this.doc); return [await decodeDoc(code), code]; };
    $('edPlay').onclick = async () => { if (this.validate()) this.onPlay(...(await asCoded())); };
    $('edHost').onclick = async () => { if (this.validate()) this.onHost(...(await asCoded())); };
    $('edClose').onclick = () => this.close();
    this.fillSaves();
  }
  syncFields() {
    $('edTools').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === this.tool));
    $('edCampRow').classList.toggle('hidden', this.tool !== 'camp');
    $('edName').value = this.doc.name;
    $('edLand').value = this.doc.landscape;
  }
  status(text, err = false) { const s = $('edStatus'); s.textContent = text; s.classList.toggle('err', err); }
  validate() {
    const probs = checkDoc(this.doc);
    $('edCheck').innerHTML = probs.length ? probs.map((p) => `<div>⚠️ ${p}</div>`).join('') : `<div class="ok">✅ Speelbaar voor ${this.doc.starts.length} spelers.</div>`;
    $('edPlay').disabled = $('edHost').disabled = !!probs.length;
    return !probs.length;
  }

  // ---------- saving and sharing ----------
  saves() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch (e) { return {}; } }
  fillSaves() {
    const S = this.saves();
    $('edLoad').innerHTML = '<option value="">Mijn kaarten…</option>' + Object.keys(S).sort().map((n) => `<option value="${n.replace(/"/g, '&quot;')}">${n}</option>`).join('');
  }
  async save() {
    const S = this.saves();
    S[this.doc.name || 'Mijn kaart'] = await encodeDoc(this.doc);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); this.status(`Opgeslagen als "${this.doc.name}".`); } catch (e) { this.status('Opslaan lukte niet (geen ruimte).', true); }
    this.fillSaves();
  }
  async load(name) {
    try { this.doc = await decodeDoc(this.saves()[name]); this.syncFields(); this.dirty = true; this.render(); this.validate(); this.status(`"${name}" geladen.`); } catch (e) { this.status(e.message, true); }
  }
  async share() {
    const link = `${location.origin}${location.pathname}?eigen=${await encodeDoc(this.doc)}`;
    try { await navigator.clipboard.writeText(link); this.status(`Link gekopieerd (${Math.round(link.length / 1024)} kB): stuur hem naar een vriend.`); }
    catch (e) { prompt('Kopieer deze link:', link); }
  }
  async download() {
    const blob = new Blob([await encodeDoc(this.doc)], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(this.doc.name || 'kaart').replace(/[^\w\- ]+/g, '').trim() || 'kaart'}.webwar`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.status('Bestand gedownload.');
  }

  // ---------- editing ----------
  bindPointer() {
    let down = false;
    const cell = (e) => { const r = this.cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * N, z: ((e.clientY - r.top) / r.height) * N }; };
    this.cv.addEventListener('pointerdown', (e) => { down = true; this.cv.setPointerCapture(e.pointerId); this.apply(cell(e), true); });
    this.cv.addEventListener('pointermove', (e) => { this.hover = cell(e); if (down) this.apply(this.hover, false); else this.render(); });
    const up = () => { if (down) { down = false; this.validate(); } };
    this.cv.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('pointerleave', () => { this.hover = null; this.render(); });
  }
  apply(p, first) {
    const D = this.doc, t = this.tool, r = this.brush;
    if (OBJ[t] || t === 'erase') { if (first) this.place(p); return; }
    const near = (cb) => {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dz);
        if (d <= r) cb(Math.floor(p.x) + dx, Math.floor(p.z) + dz, 1 - d / (r + 1));
      }
    };
    if (t === 'raise' || t === 'lower' || t === 'flat') {
      near((i, j, w) => {
        if (i < 0 || j < 0 || i > N || j > N) return;
        const k = j * V + i;
        if (t === 'flat') D.h[k] += (0.9 - D.h[k]) * Math.min(1, w * 0.6);
        else D.h[k] = Math.max(-2, Math.min(6, D.h[k] + (t === 'raise' ? 0.2 : -0.2) * w));
      });
    } else {
      near((i, j) => {
        if (i < 0 || j < 0 || i >= N || j >= N) return;
        const k = j * N + i;
        if (t === 'trees') D.trees[k] = 1; else if (t === 'clear') D.trees[k] = 0; else D.paint[k] = PAINT[t];
      });
    }
    this.dirty = true;
    this.render();
  }
  // objects snap to half cells; a start, mine or camp flattens and clears the ground under it
  place(p) {
    const D = this.doc, x = Math.round(p.x * 2) / 2, z = Math.round(p.z * 2) / 2;
    if (this.tool === 'erase') {
      let best = null, bd = 3;
      for (const key of Object.values(OBJ)) for (const o of D[key]) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = [key, o]; } }
      if (best) D[best[0]] = D[best[0]].filter((o) => o !== best[1]);
    } else {
      const key = OBJ[this.tool];
      if (key === 'starts' && D.starts.length >= MAX_PLAYERS) { this.status(`Hoogstens ${MAX_PLAYERS} startplekken.`, true); return; }
      const o = { x: Math.round(x), z: Math.round(z) };
      if (key === 'mines' || key === 'merchants') { o.x = Math.floor(x) + 0.5; o.z = Math.floor(z) + 0.5; }
      if (key === 'camps') o.kind = this.campKind;
      D[key].push(o);
      const R = { starts: 7, mines: 3, camps: 3, merchants: 3, wells: 2.5, ley: 2.5 }[key];
      for (let dz = -Math.ceil(R); dz <= R; dz++) for (let dx = -Math.ceil(R); dx <= R; dx++) {
        if (Math.hypot(dx, dz) > R) continue;
        const i = Math.floor(o.x) + dx, j = Math.floor(o.z) + dz;
        if (i >= 0 && j >= 0 && i <= N && j <= N) D.h[j * V + i] = 0.9;
        if (i >= 0 && j >= 0 && i < N && j < N) { D.trees[j * N + i] = 0; if (key === 'starts' && Math.hypot(dx, dz) < R - 1) D.paint[j * N + i] = PAINT.dirt; }
      }
    }
    this.dirty = true;
    this.render();
    this.validate();
  }

  // ---------- drawing ----------
  render() {
    const c = this.ctx, S = this.cv.width / N, D = this.doc;
    if (this.dirty) {
      this.dirty = false;
      const map = buildCustomMap(D), MC = landscapeOf(D.landscape).mini;
      const img = c.createImageData(N, N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, x = i + 0.5, z = j + 0.5, h = map.heightAt(x, z);
        let [r, g, b] = MC.grass;
        const dirt = map.dirtAt(x, z), sand = map.sandAt(x, z);
        r += (MC.dirt[0] - r) * dirt; g += (MC.dirt[1] - g) * dirt; b += (MC.dirt[2] - b) * dirt;
        r += (226 - r) * sand; g += (205 - g) * sand; b += (146 - b) * sand;
        // light from the north-west: slopes facing it are brighter
        const sl = (map.heightAt(x - 0.5, z - 0.5) - map.heightAt(x + 0.5, z + 0.5)) * 0.6;
        const sh = Math.min(1.35, Math.max(0.55, 0.8 + h * 0.12 + sl));
        r *= sh; g *= sh; b *= sh;
        if (map.water[k]) [r, g, b] = MC.water;
        else if (map.terrain[k]) [r, g, b] = MC.rock.map((v) => v * Math.min(1.3, 0.7 + h * 0.12));
        else if (D.trees[k]) [r, g, b] = MC.tree;
        img.data[k * 4] = r; img.data[k * 4 + 1] = g; img.data[k * 4 + 2] = b; img.data[k * 4 + 3] = 255;
      }
      const base = this.base || (this.base = document.createElement('canvas'));
      base.width = base.height = N;
      base.getContext('2d').putImageData(img, 0, 0);
    }
    c.imageSmoothingEnabled = false;
    c.drawImage(this.base, 0, 0, this.cv.width, this.cv.height);
    // objects
    const sym = (x, z, txt, size, bg) => {
      c.beginPath(); c.arc(x * S, z * S, size * 0.62, 0, Math.PI * 2); c.fillStyle = bg; c.fill();
      c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.stroke();
      c.font = `${size * 0.8}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x * S, z * S + 1);
    };
    D.ley.forEach((o) => sym(o.x, o.z, '✨', 18, 'rgba(120,90,220,0.85)'));
    D.mines.forEach((o) => sym(o.x, o.z, '💰', 20, 'rgba(255,210,58,0.9)'));
    D.camps.forEach((o) => sym(o.x, o.z, { bandit: '🗡️', wolf: '🐺', frog: '🐸', boar: '🐗' }[o.kind], 20, 'rgba(255,140,60,0.85)'));
    D.merchants.forEach((o) => sym(o.x, o.z, '🛒', 20, 'rgba(255,154,58,0.9)'));
    D.wells.forEach((o) => sym(o.x, o.z, '🪙', 18, 'rgba(120,200,255,0.9)'));
    D.starts.forEach((o, i) => { sym(o.x, o.z, String(i + 1), 30, PLAYER_CSS[seatPid(i)]); });
    // the brush
    if (this.hover) {
      c.beginPath();
      const rr = OBJ[this.tool] || this.tool === 'erase' ? 1.5 : this.brush + 0.5;
      c.arc(this.hover.x * S, this.hover.z * S, rr * S, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2; c.stroke();
    }
  }
}
