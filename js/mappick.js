// Map choice in the menus: a list of maps, a small preview and a shareable code (e.g. RIVIER-4821).
import { MAPS, MAP_IDS, DEFAULT_MAP, generateMap, mapCode, parseMapCode, landscapeFor } from './map.js';
import { LANDSCAPES, LANDSCAPE_IDS, landscapeOf } from './landscapes.js';
import { PLAYER_CSS } from './config.js';
import { seatPid } from './rules.js';

const newSeed = () => (Math.random() * 1e4) | 0;

// draws a map the way the minimap does, plus the start positions, gold mines and the merchant
export function drawMapPreview(map, cv, seats = map.players) {
  const N = map.size, MC = landscapeOf(map.landscape).mini;
  cv.width = cv.height = N * 2;
  const c = cv.getContext('2d');
  const img = c.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i + 0.5, z = j + 0.5;
    let [r, g, b] = MC.grass;
    const dirt = map.dirtAt(x, z);
    r += (MC.dirt[0] - r) * dirt; g += (MC.dirt[1] - g) * dirt; b += (MC.dirt[2] - b) * dirt;
    const sh = Math.min(1.25, Math.max(0.7, 0.85 + map.heightAt(x, z) * 0.08));
    r *= sh; g *= sh; b *= sh;
    if (map.water[k]) [r, g, b] = MC.water;
    else if (map.terrain[k]) [r, g, b] = MC.rock;
    else if (map.treeIndex[k] >= 0) [r, g, b] = MC.tree;
    img.data[k * 4] = r; img.data[k * 4 + 1] = g; img.data[k * 4 + 2] = b; img.data[k * 4 + 3] = 255;
  }
  const base = document.createElement('canvas');
  base.width = base.height = N;
  base.getContext('2d').putImageData(img, 0, 0);
  c.imageSmoothingEnabled = false;
  c.drawImage(base, 0, 0, N * 2, N * 2);
  const dot = (x, z, r, fill) => { c.beginPath(); c.arc(x * 2, z * 2, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.stroke(); };
  for (const m of map.mines) dot(m.x, m.z, 3.2, '#ffd23a');
  for (const m of map.merchants) dot(m.x, m.z, 3.6, '#ff9a3a');
  for (const n of (map.ley && map.ley.nodes) || []) dot(n.x, n.z, 2.8, '#b49cff');
  map.starts.forEach((s, seat) => { if (seat < seats) dot(s.x, s.z, 6, PLAYER_CSS[seatPid(seat)]); });
}

// el: an empty element to fill; key: where the choice is remembered; twoOnly: online games have two players
export function mapPicker(el, key, { onChange } = {}) {
  const st = { map: localStorage.getItem(key) || DEFAULT_MAP, seed: newSeed(), landscape: null };
  if (st.map !== 'random' && !MAPS[st.map]) st.map = DEFAULT_MAP;
  st.landscape = st.map === 'random' ? null : landscapeFor(st.map, null);
  el.innerHTML = `<canvas class="mprev" width="192" height="192"></canvas>
    <div class="mside">
      <select class="msel" aria-label="Kaart">${MAP_IDS.map((id) => `<option value="${id}">${MAPS[id].name}${MAPS[id].players > 2 ? ` (${MAPS[id].players} spelers)` : ''}</option>`).join('')}<option value="random">Willekeurige kaart</option></select>
      <div class="mdesc"></div>
      <div class="mland" role="group" aria-label="Landschap">${LANDSCAPE_IDS.map((l) => `<button data-v="${l}" title="${LANDSCAPES[l].name}">${LANDSCAPES[l].icon}<span>${LANDSCAPES[l].name}</span></button>`).join('')}</div>
      <div class="mcoderow"><input class="mcode" maxlength="24" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Kaartcode" title="Kaartcode: deel hem, of plak een code van een ander"><button class="mdice" title="Een andere variant van deze kaart">&#127922;</button></div>
    </div>`;
  const sel = el.querySelector('.msel'), cv = el.querySelector('.mprev'), desc = el.querySelector('.mdesc');
  const code = el.querySelector('.mcode'), dice = el.querySelector('.mdice'), land = el.querySelector('.mland');
  let seats = 2;
  const render = () => {
    sel.value = st.map;
    const random = st.map === 'random';
    el.classList.toggle('random', random);
    code.value = random ? '' : mapCode(st.map, st.seed, st.landscape);
    land.querySelectorAll('button').forEach((b) => b.classList.toggle('on', !random && b.dataset.v === st.landscape));
    code.placeholder = random ? 'Verrassing!' : '';
    code.disabled = random;
    code.classList.remove('bad');
    desc.textContent = random ? 'Elke keer een andere kaart.' : MAPS[st.map].desc;
    if (random) { const c = cv.getContext('2d'); c.fillStyle = '#1b120a'; c.fillRect(0, 0, cv.width, cv.height); c.font = '64px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🎲', cv.width / 2, cv.height / 2); }
    else drawMapPreview(st.gen = generateMap(st.seed, st.map, st.landscape), cv, Math.min(seats, MAPS[st.map].players));
    if (random) st.gen = null;
    onChange && onChange(api);
  };
  // a new map starts in its own landscape; the buttons choose another
  sel.onchange = () => { st.map = sel.value; st.landscape = st.map === 'random' ? null : landscapeFor(st.map, null); localStorage.setItem(key, st.map); render(); };
  land.onclick = (ev) => { const b = ev.target.closest('button'); if (!b || st.map === 'random') return; st.landscape = b.dataset.v; render(); };
  dice.onclick = () => { st.seed = newSeed(); render(); };
  const apply = () => {
    const p = parseMapCode(code.value);
    if (!p) { code.classList.add('bad'); return; }
    st.map = p.map; st.seed = p.seed; st.landscape = p.landscape; localStorage.setItem(key, st.map); render();
  };
  code.addEventListener('change', apply);
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
  const api = {
    // the map and seed to play (a random map is picked now)
    get() {
      if (st.map !== 'random') return { map: st.map, seed: st.seed, landscape: st.landscape };
      const map = MAP_IDS[(Math.random() * MAP_IDS.length) | 0];
      return { map, seed: newSeed(), landscape: landscapeFor(map, null) };
    },
    players() { return st.map === 'random' ? 2 : MAPS[st.map].players; },
    // the map as shown in the preview (null for a random map)
    current() { return st.gen; },
    name() { return st.map === 'random' ? 'Willekeurige kaart' : MAPS[st.map].name; },
    set(map, seed, landscape) { if (MAPS[map]) { st.map = map; st.seed = seed; st.landscape = landscapeFor(map, landscape); render(); } },
    setSeats(n) { if (n !== seats) { seats = n; render(); } },
    reroll() { st.seed = newSeed(); render(); },
    render,
  };
  render();
  return api;
}
