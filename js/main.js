// App bootstrap: renderer, menus, lobby, main loop.
import * as THREE from '../vendor/three.module.min.js';
import { Game } from './game.js';
import { Sound } from './audio.js';
import { Net, errorText } from './net.js';
import { makeIcons } from './gfx/icons.js';
import { FACTIONS, FACTION_IDS, factionOf } from './factions/index.js';
import { haptic } from './haptics.js';
import { mapPicker } from './mappick.js';
import { parseMapCode, MAP_IDS } from './map.js';
import { Editor } from './editor.js';
import { decodeDoc } from './custommap.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (touch) document.body.classList.add('touch');

function pickQuality() {
  const q = localStorage.getItem('ww_quality') || 'auto';
  if (q !== 'auto') return q;
  return touch ? 'medium' : 'high';
}
const Q = pickQuality();
const AUTO_Q = (localStorage.getItem('ww_quality') || 'auto') === 'auto';
// on 'auto', a device that could not keep up before starts without shadows
const shadowsOn = () => !(AUTO_Q && localStorage.getItem('ww_autoshadow') === 'off');
// rain and snow are drawn unless switched off; on low quality they start switched off
const weatherOn = () => (localStorage.getItem('ww_weather') ?? (Q === 'low' ? '0' : '1')) === '1';
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: Q !== 'low', powerPreference: 'high-performance' });
let pr = Math.min(devicePixelRatio || 1, Q === 'high' ? 2 : Q === 'medium' ? 1.5 : 1);
const prMin = Math.min(pr, 0.8);
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = Q !== 'low';
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(innerWidth, innerHeight);

const app = {
  renderer, touch, audio: new Sound(), game: null, iconCache: {}, net: null,
  getIcons(pid) { if (!this.iconCache[pid]) this.iconCache[pid] = makeIcons(renderer, pid); return this.iconCache[pid]; },
  setGame(g) { if (this.game) this.game.dispose(); this.game = g; },
  restartAttract() { this.setGame(new Game(this, { mode: 'spectate', map: MAP_IDS[(Math.random() * MAP_IDS.length) | 0], seed: (Math.random() * 1e4) | 0, quality: Q, shadows: shadowsOn(), weather: weatherOn(), factions: [resolveFac('random'), resolveFac('random')] })); },
  toMenu() {
    $('pause').classList.add('hidden'); $('endScreen').classList.add('hidden');
    if (this.net) { this.net.close(); this.net = null; }
    this.restartAttract();
    $('menu').classList.remove('hidden');
    showPanel('mainMenu');
  },
  showPause(on) { $('pause').classList.toggle('hidden', !on); syncAudioUI(); },
  showEnd(info) {
    $('endTitle').textContent = info.title;
    $('endTitle').classList.toggle('lose', !info.win);
    $('endSub').textContent = info.sub || '';
    const s = info.stats, e = info.enemy;
    $('endStats').innerHTML = s ? `<span class="h"></span><span class="h">Jij</span><span class="h">Vijand</span>` +
      [['Eenheden getraind', 'trained'], ['Vijanden verslagen', 'kills'], ['Gebouwen gebouwd', 'built'], ['Goud verzameld', 'gold'], ['Hout verzameld', 'lumber']]
        .map(([l, k]) => `<span>${l}</span><span>${s[k] ?? 0}</span><span>${e ? e[k] ?? 0 : '-'}</span>`).join('') : '';
    $('endScreen').classList.remove('hidden');
  },
  showBench(text) {
    $('benchOut').textContent = text;
    $('benchScreen').classList.remove('hidden');
  },
};

// ---------- menu ----------
function showPanel(id) {
  for (const el of document.querySelectorAll('.mm')) el.classList.toggle('hidden', el.id !== id);
}
document.querySelectorAll('.mm .back').forEach((b) => b.addEventListener('click', () => {
  if (app.net) { app.net.close(); app.net = null; }
  showPanel('mainMenu');
}));
const nameIn = $('nameInput');
nameIn.value = localStorage.getItem('ww_name') || '';
nameIn.addEventListener('change', () => localStorage.setItem('ww_name', nameIn.value.trim()));
const myName = () => nameIn.value.trim() || 'Speler';
// ---- faction pickers: every .facseg remembers its choice under its data-key ----
const facChoice = (key) => localStorage.getItem(key) || (key === 'ww_fac_ai' ? 'random' : 'koninkrijk');
const resolveFac = (f) => (f === 'random' ? FACTION_IDS[(Math.random() * FACTION_IDS.length) | 0] : factionOf(f).id);
function buildFactionPickers() {
  const icons = app.getIcons(0);
  for (const seg of document.querySelectorAll('.facseg')) {
    const key = seg.dataset.key;
    const opts = [...FACTION_IDS.map((id) => ({ id, name: FACTIONS[id].name.replace(/^(Het|De) /, ''), icon: icons[FACTIONS[id].hero], title: FACTIONS[id].desc })),
      { id: 'random', name: 'Willekeurig', icon: null, title: 'Een willekeurig volk.' }];
    seg.innerHTML = opts.map((o) => `<button data-v="${o.id}" title="${o.title}">${o.icon ? `<img src="${o.icon}" alt="">` : '🎲'}<span>${o.name}</span></button>`).join('');
    const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === facChoice(key)));
    seg.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      localStorage.setItem(key, b.dataset.v);
      document.querySelectorAll(`.facseg[data-key="${key}"]`).forEach((x) => x.querySelectorAll('button').forEach((y) => y.classList.toggle('on', y.dataset.v === b.dataset.v)));
    };
    sync();
  }
}
setTimeout(buildFactionPickers, 0);

let difficulty = localStorage.getItem('ww_diff') || 'normal';
const DIFF_HINT = {
  easy: 'Rustig: valt pas na een minuut of zeven aan, met een kleine groep. Goed om te leren.',
  normal: 'Een eerlijke tegenstander die zijn leger slim inzet.',
  hard: 'Slim, snel en met 20% meer grondstoffen dan jij.',
};
const diffHint = () => { const h = document.getElementById('diffHint'); if (h) h.textContent = DIFF_HINT[difficulty] || ''; };
document.querySelectorAll('#diffSeg button').forEach((b) => {
  b.classList.toggle('on', b.dataset.v === difficulty);
  b.onclick = () => { difficulty = b.dataset.v; localStorage.setItem('ww_diff', difficulty); document.querySelectorAll('#diffSeg button').forEach((x) => x.classList.toggle('on', x === b)); diffHint(); };
});
diffHint();
document.addEventListener('pointerdown', () => app.audio.unlock(), { capture: true });

function startGame(opts) {
  $('menu').classList.add('hidden');
  $('loading').classList.remove('hidden');
  setTimeout(() => {
    try {
      app.setGame(new Game(app, { quality: Q, shadows: shadowsOn(), weather: weatherOn(), ...opts }));
      if (touch && innerHeight > innerWidth) $('rotate').classList.remove('hidden');
    } catch (e) {
      console.error(e);
      alert('Fout bij het starten: ' + e.message);
      app.toMenu();
    }
    $('loading').classList.add('hidden');
  }, 30);
}

// ---- map choice: on a four-player map you choose how many computers you play against ----
let opponents = +(localStorage.getItem('ww_opp') || 3);
const syncOpp = (pick) => {
  const max = pick.players() - 1;
  $('oppRow').classList.toggle('hidden', max < 2);
  document.querySelectorAll('#oppSeg button').forEach((b) => { b.classList.toggle('on', +b.dataset.v === Math.min(opponents, max)); b.disabled = +b.dataset.v > max; });
  pick.setSeats(1 + Math.min(opponents, max));
};
const skMap = mapPicker($('skMap'), 'ww_map', { onChange: (p) => syncOpp(p) });
const hostMap = mapPicker($('hostMap'), 'ww_map_host');
document.querySelectorAll('#oppSeg button').forEach((b) => { b.onclick = () => { opponents = +b.dataset.v; localStorage.setItem('ww_opp', opponents); syncOpp(skMap); }; });
syncOpp(skMap);

$('btnSkirmish').onclick = () => { skMap.reroll(); showPanel('skirmishMenu'); };
$('btnStartSkirmish').onclick = () => {
  const { map, seed, landscape } = skMap.get();
  const n = Math.max(1, Math.min(opponents, skMap.players() - 1));
  const names = n === 1 ? [myName(), 'Computer'] : [myName(), 'Rood', 'Groen', 'Paars'];
  startGame({ mode: 'single', map, seed, landscape, seats: 1 + n, difficulty, names,
    factions: [resolveFac(facChoice('ww_fac_me')), ...Array.from({ length: n }, () => resolveFac(facChoice('ww_fac_ai')))] });
};
$('btnTutorial').onclick = () => startGame({ mode: 'tutorial', seed: 11, names: [myName(), 'Rood'] });
app.startSkirmishFromTutorial = () => startGame({ mode: 'single', seed: (Math.random() * 1e6) | 0, difficulty: 'easy', names: [myName(), 'Computer'] });
$('btnOptions').onclick = () => { showPanel('optionsMenu'); syncAudioUI(); };
const startBench = () => startGame({ mode: 'bench', seed: 7, names: ['Blauw', 'Rood'] });
$('btnBench').onclick = startBench;
$('btnBenchCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('benchOut').textContent); $('btnBenchCopy').textContent = 'Gekopieerd!'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('benchOut')); getSelection().removeAllRanges(); getSelection().addRange(r); }
};
$('btnBenchMenu').onclick = () => { $('benchScreen').classList.add('hidden'); $('btnBenchCopy').textContent = 'Kopieer resultaat'; app.toMenu(); };
if (new URLSearchParams(location.search).has('bench')) setTimeout(startBench, 300);
$('btnHelp').onclick = () => showPanel('helpMenu');

// ---- De Kaartenmaker: edit a map, then play it against the computer or host it online ----
let hostCustom = null; // a home-made map to host: { doc, code }
const editor = new Editor(app, {
  onPlay(doc, code) {
    editor.close();
    const n = doc.starts.length - 1;
    const names = n === 1 ? [myName(), 'Computer'] : [myName(), 'Rood', 'Groen', 'Paars'];
    startGame({ mode: 'single', custom: { doc, code }, seed: 1, seats: n + 1, difficulty, names,
      factions: [resolveFac(facChoice('ww_fac_me')), ...Array.from({ length: n }, () => resolveFac(facChoice('ww_fac_ai')))] });
  },
  onHost(doc, code) { editor.close(); hostCustom = { doc, code }; hostClick(); },
});
$('btnEditor').onclick = () => editor.open();

$('btnHost').onclick = async () => {
  showPanel('hostMenu');
  $('hostMap').classList.toggle('hidden', !!hostCustom);
  $('hostCustom').classList.toggle('hidden', !hostCustom);
  if (hostCustom) $('hostCustom').textContent = `Eigen kaart: ${hostCustom.doc.name} (online speel je met de eerste twee startplekken)`;
  const st = $('hostStatus');
  st.textContent = 'Verbinden met de matchmaking-server…'; st.classList.remove('err');
  $('hostCodeBox').classList.add('hidden');
  const net = new Net();
  app.net = net;
  try {
    hostMap.reroll();
    const code = await net.host();
    if (app.net !== net) return;
    $('hostCode').textContent = code;
    $('hostCodeBox').classList.remove('hidden');
    st.textContent = 'Wachten op een tegenstander…';
    const link = `${location.origin}${location.pathname}?join=${code}`;
    $('btnCopyLink').onclick = async () => { try { await navigator.clipboard.writeText(link); $('btnCopyLink').textContent = 'Gekopieerd!'; } catch (e) { prompt('Kopieer deze link:', link); } };
    $('btnShare').onclick = () => { if (navigator.share) navigator.share({ title: 'WebWar', text: `Speel WebWar tegen mij! Code: ${code}`, url: link }).catch(() => {}); else $('btnCopyLink').onclick(); };
    net.on('connected', () => {
      // wait briefly for the guest's name and faction, then start
      let started = false;
      const start = (guest = {}) => {
        if (started) return;
        started = true;
        const { map, seed, landscape } = hostMap.get();
        const names = [myName(), String(guest.name || 'Gast').slice(0, 16)];
        const factions = [resolveFac(facChoice('ww_fac_me')), factionOf(guest.faction).id];
        // a home-made map travels along as its code (online is one against one: the first two starts)
        const custom = hostCustom;
        net.send({ t: 'start', seed, map, landscape, names, factions, custom: custom ? custom.code : undefined });
        app.net = null;
        startGame({ mode: 'host', map, seed, landscape, custom, pid: 0, net, names, factions });
      };
      net.on('data', (m) => { if (m && m.t === 'hello') start(m); });
      setTimeout(() => start(), 3000); // an older guest never says hello
    });
    net.on('error', (e) => { st.textContent = errorText(e); st.classList.add('err'); });
  } catch (e) {
    st.textContent = errorText(e); st.classList.add('err');
  }
};

// hosting from the menu uses the map pool; hosting from the Kaartenmaker sets hostCustom first
const hostClick = $('btnHost').onclick;
$('btnHost').onclick = () => { hostCustom = null; hostClick(); };

$('btnJoin').onclick = () => { showPanel('joinMenu'); $('joinStatus').textContent = ''; setTimeout(() => $('joinCode').focus(), 50); };
$('joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoinGo').onclick(); });
$('btnJoinGo').onclick = async () => {
  const code = $('joinCode').value.trim();
  const st = $('joinStatus');
  st.classList.remove('err');
  if (code.length < 5) { st.textContent = 'Vul de 5-letterige code in.'; st.classList.add('err'); return; }
  st.textContent = 'Verbinden…';
  if (app.net) app.net.close();
  const net = new Net();
  app.net = net;
  net.on('data', (m) => {
    if (m && m.t === 'start') {
      app.net = null;
      const go = (custom) => startGame({ mode: 'guest', map: m.map, seed: m.seed, landscape: m.landscape, custom, pid: 1, net, names: m.names, factions: m.factions });
      if (m.custom) decodeDoc(m.custom).then((doc) => go({ doc, code: m.custom })).catch((e) => { st.textContent = e.message; st.classList.add('err'); });
      else go(null);
    }
    else if (m && m.t === 'full') { st.textContent = 'Dit spel is al vol.'; st.classList.add('err'); }
  });
  try {
    await net.join(code);
    net.send({ t: 'hello', name: myName(), faction: resolveFac(facChoice('ww_fac_me')) });
    if (app.net === net) st.textContent = 'Verbonden! Het spel start…';
  } catch (e) {
    st.textContent = errorText(e); st.classList.add('err');
  }
};

// options
$('optQuality').value = localStorage.getItem('ww_quality') || 'auto';
$('optQuality').onchange = (e) => { localStorage.setItem('ww_quality', e.target.value); localStorage.removeItem('ww_autoshadow'); if (confirm('Herladen om de nieuwe kwaliteit toe te passen?')) location.reload(); };
function syncAudioUI() {
  for (const id of ['optVol', 'optVol2']) $(id).value = app.audio.vol;
  for (const id of ['optMusic', 'optMusic2']) $(id).checked = app.audio.musicOn;
  $('optFps').checked = localStorage.getItem('ww_fps') === '1';
  $('optVoices').checked = app.audio.voicesOn;
}
$('optVoices').onchange = (e) => { app.audio.unlock(); app.audio.setVoices(e.target.checked); if (e.target.checked) app.audio.voice('peasant', 'select'); };
for (const id of ['optVol', 'optVol2']) $(id).oninput = (e) => app.audio.setVolume(parseFloat(e.target.value));
for (const id of ['optMusic', 'optMusic2']) $(id).onchange = (e) => { app.audio.unlock(); app.audio.setMusic(e.target.checked); };
$('optWeather').checked = weatherOn();
$('optWeather').onchange = (e) => localStorage.setItem('ww_weather', e.target.checked ? '1' : '0');
$('optFps').onchange = (e) => { localStorage.setItem('ww_fps', e.target.checked ? '1' : '0'); $('fps').classList.toggle('hidden', !e.target.checked); };
$('fps').classList.toggle('hidden', localStorage.getItem('ww_fps') !== '1');
// touch options (read by the game when it starts and while playing)
$('optVibrate').checked = localStorage.getItem('ww_vibrate') !== '0';
$('optVibrate').onchange = (e) => { localStorage.setItem('ww_vibrate', e.target.checked ? '1' : '0'); if (e.target.checked) haptic(15); };
$('optCmdFirst').checked = localStorage.getItem('ww_cmdfirst') === '1';
$('optCmdFirst').onchange = (e) => localStorage.setItem('ww_cmdfirst', e.target.checked ? '1' : '0');

// pause / end
$('btnResume').onclick = () => app.game && app.game.resume();
$('btnFullscreen').onclick = () => {
  const d = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => {});
};
$('btnSurrender').onclick = () => { if (app.game) { app.game.command({ c: 'surrender' }); app.game.resume(); } };
$('btnQuit').onclick = () => app.toMenu();
$('btnEndMenu').onclick = () => app.toMenu();
$('btnEndWatch').onclick = () => { $('endScreen').classList.add('hidden'); if (app.game) app.game.over = true; };
$('btnRotateOk').onclick = () => $('rotate').classList.add('hidden');
addEventListener('orientationchange', () => setTimeout(() => { if (innerWidth > innerHeight) $('rotate').classList.add('hidden'); }, 300));

// ---------- resize + loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  if (app.game) { app.game.camera.aspect = innerWidth / innerHeight; app.game.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

let last = performance.now(), acc = 0, frames = 0, slow = 0, verySlow = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = t - last;
  const dt = Math.min(0.1, raw / 1000);
  last = t;
  const g = app.game;
  if (g) {
    if (g.camera.aspect !== innerWidth / innerHeight) resize();
    const t0 = performance.now();
    g.frame(dt, t / 1000);
    const t1 = performance.now();
    renderer.render(g.scene, g.camera);
    if (g.bench) g.bench.frame(dt, raw, performance.now() - t1);
  }
  // fps + adaptive resolution
  acc += dt; frames++;
  if (acc >= 1) {
    const fps = frames / acc;
    $('fps').textContent = `${Math.round(fps)} fps · ${pr.toFixed(2)}x`;
    if (fps < 40 && pr > prMin) { slow++; if (slow >= 2) { pr = Math.max(prMin, pr - 0.2); renderer.setPixelRatio(pr); resize(); slow = 0; } }
    else slow = 0;
    // still too slow at the lowest resolution: drop the shadows (automatic quality only)
    if (fps < 28 && pr <= prMin + 0.01 && AUTO_Q && g && !g.bench) {
      if (++verySlow >= 3 && g.view.disableShadows()) {
        localStorage.setItem('ww_autoshadow', 'off');
        g.hud?.message('Schaduwen uitgezet voor een soepeler spel.');
        verySlow = 0;
      }
    } else verySlow = 0;
    acc = 0; frames = 0;
  }
}

// boot
window.__ww = app; // debug hook
app.restartAttract();
requestAnimationFrame(frame);
const join = new URLSearchParams(location.search).get('join');
if (join) { showPanel('joinMenu'); $('joinCode').value = join.toUpperCase().slice(0, 5); }
// a shared map: ?kaart=RIVIER-4821 opens the game against the computer on that map
const shared = parseMapCode(new URLSearchParams(location.search).get('kaart'));
if (shared && !join) { skMap.set(shared.map, shared.seed, shared.landscape); showPanel('skirmishMenu'); }
// a home-made map: ?eigen=WW1.… opens it in the Kaartenmaker
const own = new URLSearchParams(location.search).get('eigen');
if (own && !join) decodeDoc(own).then((doc) => editor.open(doc)).catch((e) => console.warn(e));
