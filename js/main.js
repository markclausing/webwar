// App bootstrap: renderer, menus, lobby, main loop.
import * as THREE from '../vendor/three.module.min.js';
import { Game } from './game.js';
import { Sound } from './audio.js';
import { Net, errorText, PROTOCOL } from './net.js';
import { makeIcons } from './gfx/icons.js';
import { FACTIONS, FACTION_IDS, previewIds, factionOf } from './factions/index.js';
import { haptic } from './haptics.js';
import { mapPicker } from './mappick.js';
import { parseMapCode, MAP_IDS, MAPS } from './map.js';
import { Editor } from './editor.js';
import { decodeDoc } from './custommap.js';
import { PLAYER_CSS } from './config.js';
import { access, setAccess, onAccess } from './access.js';
import { seatPid, pidSeat } from './rules.js';
import { decodeReplay, replayMap, listReplays, dropReplay, keepReplay } from './replay.js';
import { clockOf, replayLink } from './replayview.js';
import { escapeHtml, randomCode } from './util.js';
import { MISSIONS } from './missions/index.js';
import { markWon, nextMission } from './campaign.js';
import { CampaignMenu } from './campaignui.js';
import { SCENES, SCENE_IDS, seedRandom, benchReport } from './bench.js';
import { setLook, useLookToneMapping, lookOff, shared as shaderShared } from './gfx/materials.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (touch) document.body.classList.add('touch');

// ?q=low|medium|high: another quality for this visit only (to measure it with the Prestatietest)
const QPARAM = ['low', 'medium', 'high'].find((q) => q === new URLSearchParams(location.search).get('q'));
function pickQuality() {
  const q = QPARAM || localStorage.getItem('ww_quality') || 'auto';
  if (q !== 'auto') return q;
  return touch ? 'medium' : 'high';
}
const Q = pickQuality();
const AUTO_Q = !QPARAM && (localStorage.getItem('ww_quality') || 'auto') === 'auto';
// on 'auto', a device that could not keep up before starts without shadows
const shadowsOn = () => !(AUTO_Q && localStorage.getItem('ww_autoshadow') === 'off');
// rain and snow are drawn unless switched off; on low quality they start switched off
const weatherOn = () => (localStorage.getItem('ww_weather') ?? (Q === 'low' ? '0' : '1')) === '1';
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: Q !== 'low', powerPreference: 'high-performance' });
const PR0 = Math.min(devicePixelRatio || 1, Q === 'high' ? 2 : Q === 'medium' ? 1.5 : 1);
let pr = PR0;
const prMin = Math.min(pr, 0.8);
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = Q !== 'low';
renderer.shadowMap.type = THREE.PCFShadowMap;
// the look (#137), on Middel and Hoog: a colour grade per landscape and a rim light (materials.js), and a tone
// mapping that keeps every colour below 0.8 as it was and only folds the brightest light in (no extra pass);
// the shadows of drifting clouds only on Hoog
setLook(Q !== 'low', Q === 'high');
if (Q !== 'low') { useLookToneMapping(); renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.0; }
renderer.setSize(innerWidth, innerHeight);

const app = {
  renderer, touch, audio: new Sound(), game: null, iconCache: {}, net: null,
  getIcons(pid) { if (!this.iconCache[pid]) this.iconCache[pid] = makeIcons(renderer, pid); return this.iconCache[pid]; },
  setGame(g) { if (this.game) this.game.dispose(); this.game = g; },
  restartAttract() { this.setGame(new Game(this, { mode: 'spectate', map: MAP_IDS[(Math.random() * MAP_IDS.length) | 0], seed: (Math.random() * 1e4) | 0, quality: Q, shadows: shadowsOn(), weather: weatherOn(), factions: [resolveFac('random'), resolveFac('random')] })); },
  // back to the menu; from a campaign mission back to the campaign's map
  toMenu() {
    const camp = this.lastStart && this.lastStart.mode === 'mission';
    $('pause').classList.add('hidden'); $('endScreen').classList.add('hidden');
    if (this.net) { this.net.close(); this.net = null; }
    this.restartAttract();
    $('menu').classList.remove('hidden');
    showPanel(camp ? 'campaignMenu' : 'mainMenu');
    if (camp) campMenu.open();
  },
  showPause(on) {
    $('pause').classList.toggle('hidden', !on);
    $('btnResume').textContent = this.game && this.game.replay ? 'Verder kijken' : 'Verder spelen';
    syncAudioUI();
  },
  showEnd(info) {
    $('endTitle').textContent = info.title;
    $('endTitle').classList.toggle('lose', !info.win);
    $('endSub').textContent = info.sub || '';
    const s = info.stats, e = info.enemy;
    $('endStats').innerHTML = s ? `<span class="h"></span><span class="h">Jij</span><span class="h">Vijand</span>` +
      [['Eenheden getraind', 'trained'], ['Vijanden verslagen', 'kills'], ['Gebouwen gebouwd', 'built'], ['Goud verzameld', 'gold'], ['Hout verzameld', 'lumber']]
        .map(([l, k]) => `<span>${l}</span><span>${s[k] ?? 0}</span><span>${e ? e[k] ?? 0 : '-'}</span>`).join('') : '';
    // online: say GG
    $('endChat').classList.toggle('hidden', !(this.game && this.game.chat));
    $('endReplay').classList.toggle('hidden', !(this.game && this.game.replayCode));
    // a mission: play it again (#32); a campaign mission won: saved, and on to the next one (#60)
    $('btnEndRetry').classList.toggle('hidden', !info.retry);
    $('btnEndRetry').textContent = info.win ? 'Nog een keer spelen' : 'Probeer opnieuw';
    const camp = info.mission && MISSIONS[info.mission] && MISSIONS[info.mission].act;
    if (camp && info.win) markWon(localStorage, info.mission, info.difficulty);
    const next = camp && info.win ? nextMission(info.mission) : null;
    $('btnEndNext').classList.toggle('hidden', !next);
    if (next) $('btnEndNext').textContent = `Volgende missie: ${MISSIONS[next].title}`;
    $('btnEndNext').onclick = () => { $('endScreen').classList.add('hidden'); startGame({ ...this.lastStart, mission: next }); };
    $('endNote').classList.toggle('hidden', !(camp && info.win));
    // (at the end of what is there so far: the next mission of this act, or the next act, is still to come)
    const n = camp ? MISSIONS[info.mission].n : 0;
    $('endNote').textContent = !camp || !info.win ? '' : next ? `Missie ${MISSIONS[next].n} is nu open op de kaart.`
      : n % 3 ? `Het verhaal gaat verder in missie ${n + 1}, die komt eraan.`
        : `Dat was Akte ${['', 'I', 'II', 'III'][MISSIONS[info.mission].act]}. Het verhaal gaat verder in de volgende akte, die komt eraan.`;
    $('btnEndMenu').textContent = camp ? 'Naar de kaart' : 'Terug naar menu';
    $('endScreen').classList.remove('hidden');
  },
  // the replay of the match is ready (online a guest gets it from the host a moment after the end)
  replayReady(game) { if (game === this.game) $('endReplay').classList.remove('hidden'); },
  // the Prestatietest (#137): a scene is done; on to the next one, or the report
  benchDone(res) {
    bench.results.push(res);
    if (++bench.i < bench.ids.length) { setTimeout(benchScene, 50); return; }
    bench.restore?.(); bench.restore = null;
    $('menu').classList.add('hidden');
    let gpu = '';
    try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); } catch (e) { /* hidden */ }
    const info = { quality: Q, shadows: shadowsOn() && Q !== 'low', pr, w: innerWidth, h: innerHeight, gpu };
    this.bench = { info, results: bench.results, text: benchReport(bench.results, info) };
    console.log('[bench]\n' + this.bench.text);
    $('benchOut').textContent = this.bench.text;
    $('benchScreen').classList.remove('hidden');
  },
};

// ---------- menu ----------
function showPanel(id) {
  for (const el of document.querySelectorAll('.mm')) el.classList.toggle('hidden', el.id !== id);
}
document.querySelectorAll('.mm .back').forEach((b) => b.addEventListener('click', () => {
  if (app.net) { app.net.close(); app.net = null; }
  forgetInvite();
  showPanel(b.dataset.to || 'mainMenu'); // from hosting or joining back to Online, from the rest to the main menu
}));
$('btnOnline').onclick = () => showPanel('onlineMenu');
const nameIn = $('nameInput');
nameIn.value = localStorage.getItem('ww_name') || '';
nameIn.addEventListener('change', () => localStorage.setItem('ww_name', nameIn.value.trim()));
const myName = () => nameIn.value.trim() || 'Speler';
// ---- faction pickers: every .facseg remembers its choice under its data-key ----
// a link with ?proef also offers the factions still being built (they never come up as a random pick)
const PROEF = new URLSearchParams(location.search).has('proef');
const PICK_IDS = PROEF ? previewIds() : FACTION_IDS;
const facChoice = (key) => {
  const f = localStorage.getItem(key);
  return f === 'random' || PICK_IDS.includes(f) ? f : key === 'ww_fac_ai' ? 'random' : 'koninkrijk';
};
const resolveFac = (f) => (f === 'random' ? FACTION_IDS[(Math.random() * FACTION_IDS.length) | 0] : factionOf(f).id);
function buildFactionPickers() {
  const icons = app.getIcons(0);
  for (const seg of document.querySelectorAll('.facseg')) {
    const key = seg.dataset.key;
    const opts = [...PICK_IDS.map((id) => ({ id, name: FACTIONS[id].name.replace(/^(Het|De) /, ''), icon: icons[FACTIONS[id].hero], title: FACTIONS[id].desc })),
      { id: 'random', name: 'Willekeurig', icon: null, title: 'Een willekeurig volk.' }];
    seg.classList.toggle('many', opts.length > 3);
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
// one difficulty for skirmish and campaign: both pickers show it
document.querySelectorAll('.diffseg button').forEach((b) => {
  b.classList.toggle('on', b.dataset.v === difficulty);
  b.onclick = () => { difficulty = b.dataset.v; localStorage.setItem('ww_diff', difficulty); document.querySelectorAll('.diffseg button').forEach((x) => x.classList.toggle('on', x.dataset.v === difficulty)); diffHint(); };
});
diffHint();
// wonders (#59): on unless switched off; one choice for both lobbies
let wonders = localStorage.getItem('ww_wonders') !== '0';
const syncWonders = () => document.querySelectorAll('.wonderSeg button').forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === wonders));
document.querySelectorAll('.wonderSeg button').forEach((b) => { b.onclick = () => { wonders = b.dataset.v === '1'; localStorage.setItem('ww_wonders', wonders ? '1' : '0'); syncWonders(); }; });
syncWonders();
document.addEventListener('pointerdown', () => app.audio.unlock(), { capture: true });

function startGame(opts) {
  app.lastStart = opts;
  $('menu').classList.add('hidden');
  $('loading').classList.remove('hidden');
  setTimeout(() => {
    try {
      // the old match goes first: its HUD and bars must not close over the new one's (a replay straight from the end screen)
      app.setGame(null);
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
let hostMap = null;
hostMap = mapPicker($('hostMap'), 'ww_map_host', { onChange: () => hostMap && syncLobbyRows() });
document.querySelectorAll('#oppSeg button').forEach((b) => { b.onclick = () => { opponents = +b.dataset.v; localStorage.setItem('ww_opp', opponents); syncOpp(skMap); }; });
syncOpp(skMap);

$('btnSkirmish').onclick = () => { skMap.reroll(); showPanel('skirmishMenu'); };
$('btnStartSkirmish').onclick = () => {
  const { map, seed, landscape } = skMap.get();
  const n = Math.max(1, Math.min(opponents, skMap.players() - 1));
  const names = n === 1 ? [myName(), 'Computer'] : [myName(), 'Rood', 'Groen', 'Paars'];
  startGame({ mode: 'single', map, seed, landscape, seats: 1 + n, difficulty, names, wonders,
    factions: [resolveFac(facChoice('ww_fac_me')), ...Array.from({ length: n }, () => resolveFac(facChoice('ww_fac_ai')))] });
};
$('btnTutorial').onclick = () => startGame({ mode: 'tutorial', mission: 'tutorial', names: [myName()] });
// the campaign (#32, #60, docs/campagne.md): the map of an act, and your progress on it (with ?proef every mission is open)
const campMenu = new CampaignMenu($('campaignMenu'), {
  start: (mission, diff) => startGame({ mode: 'mission', mission, names: [myName()], difficulty: diff }),
  getDiff: () => difficulty, all: PROEF,
});
$('btnCampaign').onclick = () => { showPanel('campaignMenu'); campMenu.open(); };
app.startSkirmishFromTutorial = () => startGame({ mode: 'single', seed: (Math.random() * 1e6) | 0, difficulty: 'easy', names: [myName(), 'Computer'] });
$('btnOptions').onclick = () => { showPanel('optionsMenu'); syncAudioUI(); };
// Instellingen: one page at a time
function optTab(tab) {
  for (const b of document.querySelectorAll('#optTabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  for (const p of document.querySelectorAll('#optionsMenu .optpage')) p.classList.toggle('hidden', p.dataset.tab !== tab);
}
for (const b of document.querySelectorAll('#optTabs button')) b.onclick = () => optTab(b.dataset.tab);
// Toegankelijkheid (#35): kept in localStorage by access.js, and applied at once
const applyUi = () => {
  document.documentElement.style.setProperty('--ui', access.ui);
  for (const b of document.querySelectorAll('#optUi button')) b.classList.toggle('on', +b.dataset.v === access.ui);
};
applyUi();
// (captions and calm also in the pause menu: who gets dizzy halfway through a match should not have to quit it)
const accBoxes = { cb: ['optCb'], subs: ['optSubs', 'optSubs2'], calm: ['optCalm', 'optCalm2'] };
for (const [k, ids] of Object.entries(accBoxes)) for (const id of ids) { $(id).checked = access[k]; $(id).onchange = (e) => setAccess(k, e.target.checked); }
for (const b of document.querySelectorAll('#optUi button')) b.onclick = () => setAccess('ui', +b.dataset.v);
onAccess((k, v) => {
  for (const id of accBoxes[k] || []) $(id).checked = v;
  if (k === 'ui') applyUi();
  if (k === 'cb') app.iconCache = {}; // (portraits carry the team colour)
});
// the Prestatietest (#137): its scenes one after the other, each with the same dice every time
const bench = { ids: [], i: 0, results: [], restore: null };
function startBench(ids = SCENE_IDS) {
  Object.assign(bench, { ids, i: 0, results: [] });
  // (the same resolution every time: the automatic one only comes down while a match plays)
  pr = PR0; renderer.setPixelRatio(pr); resize();
  benchScene();
}
function benchScene() {
  const id = bench.ids[bench.i], S = SCENES[id];
  bench.restore?.();
  bench.restore = seedRandom([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  startGame({ ...S.game, names: ['Blauw', 'Rood'], weather: false, bench: id });
  // the menu scene: with the menu over the match, as it is in the game
  if (S.menu) setTimeout(() => { $('menu').classList.remove('hidden'); showPanel('mainMenu'); }, 60);
}
$('btnBench').onclick = () => startBench();
$('btnBenchCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('benchOut').textContent); $('btnBenchCopy').textContent = 'Gekopieerd!'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('benchOut')); getSelection().removeAllRanges(); getSelection().addRange(r); }
};
$('btnBenchMenu').onclick = () => { $('benchScreen').classList.add('hidden'); $('btnBenchCopy').textContent = 'Kopieer resultaat'; app.toMenu(); };
// ?bench: every scene; ?bench=kust,menu: those
const benchParam = new URLSearchParams(location.search).get('bench');
if (benchParam !== null) setTimeout(() => startBench(benchParam ? benchParam.split(',').filter((s) => SCENES[s]) : SCENE_IDS), 300);
$('btnHelp').onclick = () => showPanel('helpMenu');

// ---- De Kaartenmaker: edit a map, then play it against the computer or host it online ----
let hostCustom = null; // a home-made map to host: { doc, code }
const editor = new Editor(app, {
  onPlay(doc, code) {
    editor.close();
    const n = doc.starts.length - 1;
    const names = n === 1 ? [myName(), 'Computer'] : [myName(), 'Rood', 'Groen', 'Paars'];
    startGame({ mode: 'single', custom: { doc, code }, seed: 1, seats: n + 1, difficulty, names, wonders,
      factions: [resolveFac(facChoice('ww_fac_me')), ...Array.from({ length: n }, () => resolveFac(facChoice('ww_fac_ai')))] });
  },
  onHost(doc, code) { editor.close(); hostCustom = { doc, code }; hostClick(); },
});
$('btnEditor').onclick = () => editor.open();

// ---- Replays: every match is recorded (replay.js); watch it again, share it, or open someone else's ----
async function watchReplay(code) {
  code = (/WWR1\.[A-Za-z0-9_-]+/.exec(code || '') || [code])[0]; // a whole link pasted: only the replay in it
  let rep, map;
  try { rep = await decodeReplay(code); map = await replayMap(rep); }
  catch (e) { $('replayStatus').textContent = e.message; $('replayStatus').classList.add('err'); showPanel('replayMenu'); $('menu').classList.remove('hidden'); return; }
  if (app.net) { app.net.close(); app.net = null; }
  $('endScreen').classList.add('hidden'); $('pause').classList.add('hidden');
  startGame({ mode: 'replay', replay: rep, replayMap: map, replayCode: code, pid: rep.me });
}
app.watchReplay = watchReplay;
// a link to the replay: shared from a phone, copied on a computer
async function shareReplay(code, btn) {
  const url = replayLink(code), say = (t) => { if (btn) { const o = btn.dataset.o || (btn.dataset.o = btn.textContent); btn.textContent = t; setTimeout(() => { btn.textContent = o; }, 1800); } };
  try {
    if (navigator.share && touch) { await navigator.share({ title: 'WebWar: replay', url }); return; }
    await navigator.clipboard.writeText(url);
    say('Link gekopieerd!');
  } catch (e) { if (!e || e.name !== 'AbortError') say('Kopiëren lukte niet'); }
}
const resultOf = (r) => {
  if (!(r.winner >= 0)) return ['niet uitgespeeld', ''];
  if (r.foreign) return [`${(r.names || [])[pidSeat(r.winner)] || 'iemand'} won`, ''];
  const team = (pid) => (r.teams || [])[pidSeat(pid)] ?? pid;
  return team(r.winner) === team(r.me) ? ['gewonnen', 'won'] : ['verloren', 'lost'];
};
const matchup = (r) => {
  const n = r.names || [], t = r.teams || [];
  if (n.length === 2) return `${n[0]} tegen ${n[1]}`;
  const sides = [...new Set(t)];
  if (sides.length === 2 && t.length === n.length) return sides.map((k) => n.filter((_, s) => t[s] === k).join(' & ')).join(' tegen ');
  return n.slice(0, -1).join(', ') + ' en ' + n[n.length - 1];
};
function renderReplays() {
  const box = $('replayList'), list = listReplays();
  box.innerHTML = list.length ? '' : '<div class="rpempty">Nog geen replays: speel een partij, dan staat hij hier.</div>';
  for (const r of list) {
    const row = document.createElement('div');
    row.className = 'rpitem';
    const [res, cls] = resultOf(r);
    const when = new Date(r.at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    row.innerHTML = `<div class="rpinfo"><b>${escapeHtml(MAPS[r.map] ? MAPS[r.map].name : 'Eigen kaart')} · ${clockOf(r.ticks)}</b>` +
      `<span>${escapeHtml(matchup(r))}</span><span>${escapeHtml(when)} · <span class="${cls}">${res}</span></span></div>` +
      `<div class="rpacts"><button class="mbtn small go" data-a="watch">Bekijk</button><button class="mbtn small" data-a="share">Delen</button>` +
      `<button class="mbtn small ghost" data-a="file" title="Bewaar als bestand">&#8681;</button><button class="mbtn small ghost" data-a="drop" title="Verwijderen">&times;</button></div>`;
    row.querySelector('[data-a=watch]').onclick = () => watchReplay(r.code);
    row.querySelector('[data-a=share]').onclick = (e) => shareReplay(r.code, e.currentTarget);
    row.querySelector('[data-a=file]').onclick = () => {
      const a = document.createElement('a'), d = new Date(r.at);
      a.href = URL.createObjectURL(new Blob([r.code + '\n'], { type: 'text/plain' }));
      a.download = `webwar-${r.map}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.wwreplay`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    row.querySelector('[data-a=drop]').onclick = () => { dropReplay(r.id); renderReplays(); };
    box.appendChild(row);
  }
}
$('btnReplays').onclick = () => { $('replayStatus').textContent = ''; $('replayStatus').classList.remove('err'); renderReplays(); showPanel('replayMenu'); };
// someone else's replay (a pasted link, a file): kept with yours, then played
async function openForeign(text) {
  try { const rep = await decodeReplay(text); keepReplay(rep, /WWR1\.[A-Za-z0-9_-]+/.exec(text)[0], true); }
  catch (e) { $('replayStatus').textContent = e.message; $('replayStatus').classList.add('err'); return; }
  watchReplay(text);
}
$('btnReplayCode').onclick = () => openForeign($('replayCode').value);
$('replayCode').onkeydown = (e) => { if (e.key === 'Enter') openForeign($('replayCode').value); };
$('replayFile').onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (f.size > 4e6) { $('replayStatus').textContent = 'Dit bestand is te groot voor een replay.'; $('replayStatus').classList.add('err'); return; }
  openForeign(await f.text());
};

// ---- online: a lobby with one row per start position of the map ----
// a row: { kind: 'host' | 'guest' | 'ai' | 'open' | 'closed', conn, name, faction, team, diff }
const lobby = { rows: [], n: 0, mode: 'ffa', net: null };
const COLOR_NAMES = ['Blauw', 'Rood', 'Groen', 'Paars'];
const DIFF_NAMES = { easy: 'makkelijk', normal: 'normaal', hard: 'moeilijk' };
const DIFF_NEXT = { easy: 'normal', normal: 'hard', hard: 'easy' };
const facName = (f) => (f === 'random' ? 'Willekeurig' : factionOf(f).name.replace(/^(Het|De) /, ''));
const plays = (r) => r.kind === 'host' || r.kind === 'guest' || r.kind === 'ai';
const lobbySize = () => (hostCustom ? hostCustom.doc.starts.length : hostMap.players());
const lobbyStarts = () => (hostCustom ? hostCustom.doc.starts : (hostMap.current() || { starts: [] }).starts);
// two against two: the neighbours who sit closest together form a team
function pairTeams(starts) {
  if (starts.length !== 4) return starts.map((_, i) => i + 1);
  const d = (a, b) => Math.hypot(starts[a].x - starts[b].x, starts[a].z - starts[b].z);
  let best = null, bd = Infinity;
  for (const o of [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]]) {
    const v = d(...o[0]) + d(...o[1]);
    if (v < bd - 1e-6) { bd = v; best = o; }
  }
  const t = [];
  best.forEach((pair, k) => pair.forEach((i) => { t[i] = k + 1; }));
  return t;
}
function setTeams(mode) {
  lobby.mode = mode;
  const t = mode === 'teams' ? pairTeams(lobbyStarts()) : [];
  lobby.rows.forEach((r, i) => { r.team = t[i] || i + 1; });
}
// the map decides how many rows there are; guests on a row that disappears are sent away
function syncLobbyRows() {
  const R = lobby.rows;
  if (!R.length) return;
  const n = Math.max(2, Math.min(4, lobbySize()));
  while (R.length < n) R.push({ kind: 'open' });
  while (R.length > n) { const r = R.pop(); if (r.kind === 'guest' && lobby.net) lobby.net.kick(r.conn, 'smaller'); }
  if (n !== lobby.n) { lobby.n = n; setTeams(n === 4 ? 'teams' : 'ffa'); }
  renderLobby();
}
// the players as they will sit: rows that play, in order (open and closed rows drop out)
function lobbyPlayers() { return lobby.rows.filter(plays); }
function lobbyReady() {
  const P = lobbyPlayers();
  return P.length >= 2 && new Set(P.map((r) => r.team)).size >= 2;
}
// what everyone sees of a row: also sent to the guests
function publicRows() {
  let k = 0;
  return lobby.rows.map((r) => ({
    kind: r.kind, team: r.team, diff: r.diff,
    name: r.kind === 'host' ? myName() : r.kind === 'guest' ? r.name || '' : '',
    faction: r.kind === 'host' ? facChoice('ww_fac_me') : r.kind === 'guest' ? r.faction : r.kind === 'ai' ? facChoice('ww_fac_ai') : null,
    color: plays(r) ? seatPid(k++) : -1,
  }));
}
function seatRowsHtml(rows, { you = -1, edit = false } = {}) {
  return rows.map((r, i) => {
    const label = r.kind === 'host' || r.kind === 'guest'
      ? `${escapeHtml(r.name || (r.kind === 'guest' ? 'Verbinden…' : 'Speler'))}${r.faction ? ` <small>${facName(r.faction)}</small>` : ''}`
      : r.kind === 'ai' ? `Computer <small>${facName(r.faction || 'random')}</small>`
      : r.kind === 'open' ? 'Open: wacht op een speler' : 'Dicht';
    const cycle = edit && (r.kind === 'open' || r.kind === 'ai' || r.kind === 'closed');
    const diff = r.kind === 'ai' ? `<button class="sdiff" data-i="${i}" ${edit ? '' : 'disabled'} title="Moeilijkheid">${DIFF_NAMES[r.diff] || DIFF_NAMES.normal}</button>` : '';
    const team = r.kind !== 'closed' ? `<button class="steam t${r.team}" data-i="${i}" ${edit ? '' : 'disabled'} title="Wie samen met wie">Team ${r.team}</button>` : '';
    const kick = edit && r.kind === 'guest' ? `<button class="skick" data-i="${i}" title="Haal deze speler uit het spel">&#10005;</button>` : '';
    return `<div class="seat ${r.kind}${i === you ? ' you' : ''}${cycle ? ' cycle' : ''}" data-i="${i}">` +
      `<span class="sdot"${r.color >= 0 ? ` style="background:${PLAYER_CSS[r.color]}"` : ''}></span>` +
      `<span class="sname">${label}${cycle ? ' <small>&#8644;</small>' : ''}</span>${diff}${team}${kick}</div>`;
  }).join('');
}
function renderLobby() {
  if (!lobby.rows.length) return;
  const rows = publicRows(), net = lobby.net, live = net && !net.closed && net.code;
  $('hostSeats').innerHTML = seatRowsHtml(rows, { you: 0, edit: true });
  $('teamSeg').classList.toggle('hidden', lobby.rows.length !== 4);
  $('teamSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === lobby.mode));
  const ready = lobbyReady();
  $('btnHostStart').disabled = !live || !ready;
  if (live) {
    const st = $('hostStatus'), P = lobbyPlayers();
    st.classList.remove('err');
    st.textContent = ready ? `Klaar: ${P.length} spelers. Start wanneer iedereen er is.`
      : P.length < 2 ? 'Wachten op een medespeler… (of zet een computer neer)' : 'Iedereen zit in hetzelfde team. Kies twee teams.';
  }
  hostMap.setSeats(Math.max(1, lobbyPlayers().length));
  // the guests see the same rows, with their own marked
  if (live) {
    const map = hostCustom ? hostCustom.doc.name : hostMap.name();
    lobby.rows.forEach((r, i) => { if (r.kind === 'guest') net.send({ t: 'lobby', rows, you: i, map }, r.conn); });
  }
}
$('hostSeats').onclick = (ev) => {
  const el = ev.target.closest('[data-i]');
  if (!el) return;
  const i = +el.dataset.i, r = lobby.rows[i];
  if (!r) return;
  if (el.classList.contains('steam')) { r.team = (r.team % lobby.rows.length) + 1; lobby.mode = 'custom'; }
  else if (el.classList.contains('sdiff')) r.diff = DIFF_NEXT[r.diff] || 'normal';
  else if (el.classList.contains('skick')) {
    if (lobby.net) lobby.net.kick(r.conn, 'kicked');
    Object.assign(r, { kind: 'open', conn: null, name: '', faction: null });
  } else if (el.classList.contains('cycle')) {
    // an empty row: open for a guest, the computer, or closed
    r.kind = r.kind === 'open' ? 'ai' : r.kind === 'ai' ? 'closed' : 'open';
    if (r.kind === 'ai' && !r.diff) r.diff = difficulty;
  } else return;
  renderLobby();
};
$('teamSeg').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { setTeams(b.dataset.v); renderLobby(); } };
// your own faction choice shows in the lobby too
document.querySelector('#hostMenu .facseg').addEventListener('click', () => setTimeout(renderLobby, 0));

$('btnHost').onclick = async () => {
  showPanel('hostMenu');
  $('hostMap').classList.toggle('hidden', !!hostCustom);
  $('hostCustom').classList.toggle('hidden', !hostCustom);
  if (hostCustom) $('hostCustom').textContent = `Eigen kaart: ${hostCustom.doc.name}`;
  const st = $('hostStatus');
  st.textContent = 'Verbinden met de matchmaking-server…'; st.classList.remove('err');
  $('hostCodeBox').classList.add('hidden');
  const net = new Net();
  app.net = net;
  lobby.net = net;
  lobby.rows = [{ kind: 'host' }]; lobby.n = 0;
  hostMap.reroll();
  syncLobbyRows();
  try {
    const code = await net.host();
    if (app.net !== net) return;
    $('hostCode').textContent = code;
    $('hostCodeBox').classList.remove('hidden');
    // the invitation: whoever opens the link lands straight in this lobby
    const link = inviteLink(code);
    const invite = () => `${myName()} nodigt je uit voor een potje WebWar op ${hostCustom ? hostCustom.doc.name : hostMap.name()}! Tik op de link om mee te doen (code ${code}).`;
    $('btnCopyLink').onclick = async () => {
      try { await navigator.clipboard.writeText(link); $('btnCopyLink').textContent = 'Gekopieerd!'; setTimeout(() => { $('btnCopyLink').textContent = 'Kopieer link'; }, 2000); }
      catch (e) { prompt('Kopieer deze link:', link); }
    };
    $('btnShare').onclick = () => { if (navigator.share) navigator.share({ title: 'WebWar', text: invite(), url: link }).catch(() => {}); else $('btnCopyLink').onclick(); };
    // a guest takes the first open row; when there is none the game is full
    net.on('connected', (conn) => {
      const r = lobby.rows.find((x) => x.kind === 'open');
      if (!r) { net.kick(conn, 'full'); return; }
      Object.assign(r, { kind: 'guest', conn, name: '', faction: 'koninkrijk' });
      renderLobby();
    });
    net.on('data', (m, conn) => {
      const r = lobby.rows.find((x) => x.conn === conn);
      if (!r || !m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        // a guest with another version of the game cannot follow our snapshots
        if (m.v !== PROTOCOL) { net.kick(conn, 'version'); Object.assign(r, { kind: 'open', conn: null, name: '', faction: null }); renderLobby(); return; }
        r.name = String(m.name || 'Gast').slice(0, 16); r.faction = factionOf(m.faction).id; renderLobby();
      }
    });
    net.on('close', (conn) => {
      const r = lobby.rows.find((x) => x.conn === conn);
      if (r) { Object.assign(r, { kind: 'open', conn: null, name: '', faction: null }); renderLobby(); }
    });
    net.on('error', (e) => { st.textContent = errorText(e); st.classList.add('err'); });
    renderLobby();
  } catch (e) {
    st.textContent = errorText(e); st.classList.add('err');
  }
};
$('btnHostStart').onclick = () => {
  const net = lobby.net;
  if (!net || net.closed || !lobbyReady()) return;
  const P = lobbyPlayers();
  const { map, seed, landscape } = hostMap.get();
  const names = P.map((r, s) => (r.kind === 'host' ? myName() : r.kind === 'guest' ? r.name || 'Gast' : COLOR_NAMES[s]));
  const factions = P.map((r) => (r.kind === 'host' ? resolveFac(facChoice('ww_fac_me')) : r.kind === 'guest' ? r.faction : resolveFac(facChoice('ww_fac_ai'))));
  // teams numbered 0, 1, … in the order they first appear
  const ids = [];
  const teams = P.map((r) => { if (!ids.includes(r.team)) ids.push(r.team); return ids.indexOf(r.team); });
  const ai = P.map((r) => (r.kind === 'ai' ? r.diff || difficulty : false));
  const guests = [];
  // each guest gets a token with their start: with it they can come back to their seat if their connection drops
  P.forEach((r, s) => { if (r.kind === 'guest') guests.push({ conn: r.conn, pid: seatPid(s), name: names[s], token: randomCode(12) }); });
  // nobody else gets in; a home-made map travels along as its code
  net.locked = true;
  const custom = hostCustom;
  const cpu = ai.map((x) => (x ? 1 : 0));
  for (const g of guests) net.send({ t: 'start', seed, map, landscape, names, factions, teams, cpu, pid: g.pid, custom: custom ? custom.code : undefined, token: g.token, wonders: wonders ? 1 : 0 }, g.conn);
  app.net = null; lobby.net = null;
  startGame({ mode: 'host', map, seed, landscape, custom, pid: 0, net, names, factions, teams, ai, guests, seats: P.length, difficulty, wonders });
};

// hosting from the menu uses the map pool; hosting from the Kaartenmaker sets hostCustom first
const hostClick = $('btnHost').onclick;
$('btnHost').onclick = () => { hostCustom = null; hostClick(); };

// ---- joining: with a code, or straight from an invitation link (?join=CODE) ----
const inviteLink = (code) => `${location.origin}${location.pathname}?join=${code}`;
function forgetInvite() {
  const u = new URL(location.href);
  if (!u.searchParams.has('join')) return;
  u.searchParams.delete('join');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
}
// the join panel: before connecting the code and the button; while waiting the lobby
function joinView(waiting) {
  $('joinCode').classList.toggle('hidden', waiting);
  $('btnJoinGo').classList.toggle('hidden', waiting);
  if (!waiting) $('joinSeats').classList.add('hidden');
}
function showJoin(invited = false) {
  showPanel('joinMenu');
  $('joinTitle').textContent = invited ? 'Je bent uitgenodigd!' : 'Online meedoen';
  $('joinName').value = nameIn.value;
  $('joinStatus').textContent = ''; $('joinStatus').classList.remove('err');
  joinView(false);
}
$('btnJoin').onclick = () => { showJoin(); setTimeout(() => $('joinCode').focus(), 50); };
// your name: the same as in the main menu; changed while you wait, the host sees it at once
let nameT = 0;
$('joinName').addEventListener('input', () => {
  nameIn.value = $('joinName').value;
  localStorage.setItem('ww_name', nameIn.value.trim());
  clearTimeout(nameT);
  nameT = setTimeout(() => { if (app.net && app.net.conn) app.net.send(hello(app.net.code)); }, 400);
});
$('joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoinGo').onclick(); });
// a game you were in a moment ago (the page reloaded, or the phone closed the tab): its code and your token
function lastGame() {
  try {
    const r = JSON.parse(localStorage.getItem('ww_rejoin') || 'null');
    return r && typeof r.code === 'string' && typeof r.token === 'string' && Date.now() - r.at < 60000 ? r : null;
  } catch (e) { return null; }
}
const hello = (code) => {
  const back = lastGame();
  return { t: 'hello', v: PROTOCOL, name: myName(), faction: resolveFac(facChoice('ww_fac_me')), rejoin: back && back.code === code ? back.token : undefined };
};
// changing your faction while you wait tells the host
document.querySelector('#joinMenu .facseg').addEventListener('click', () => setTimeout(() => { if (app.net && app.net.conn) app.net.send(hello(app.net.code)); }, 0));
const REFUSED = {
  full: 'Dit spel is al vol.', smaller: 'De host koos een kaart voor minder spelers.', kicked: 'De host heeft je uit het spel gehaald.',
  version: 'De host speelt een andere versie van WebWar. Ververs allebei de pagina.',
  started: 'Dit spel is al begonnen.', gone: 'Je was te lang weg: het spel ging zonder je verder.',
};
$('btnJoinGo').onclick = async () => {
  const code = $('joinCode').value.trim();
  const st = $('joinStatus'), seats = $('joinSeats');
  st.classList.remove('err');
  if (code.length < 5) { st.textContent = 'Vul de 5-letterige code in.'; st.classList.add('err'); return; }
  if (app.net && app.net.joining === code) return; // already on the way there
  st.textContent = `Verbinden met spel ${code}…`;
  joinView(true);
  if (app.net) app.net.close();
  const net = new Net();
  net.joining = code;
  app.net = net;
  let refused = false, quiet = 0;
  const failed = (text) => { st.textContent = text; st.classList.add('err'); net.joining = null; joinView(false); };
  net.on('data', (m) => {
    if (!m || typeof m !== 'object' || app.net !== net) return;
    if (m.t === 'start') {
      app.net = null;
      forgetInvite(); // a reload later should not try to join a game that is long over
      // (the code and token let the game connect again by itself when the connection drops)
      const go = (custom) => startGame({ mode: 'guest', map: m.map, seed: m.seed, landscape: m.landscape, custom, pid: m.pid ?? 1, net, names: m.names, factions: m.factions, teams: m.teams, cpu: Array.isArray(m.cpu) ? m.cpu : [], seats: m.names ? m.names.length : 2,
        wonders: m.wonders !== 0, code: net.code, token: typeof m.token === 'string' ? m.token : null, again: !!m.again });
      if (m.custom) decodeDoc(m.custom).then((doc) => go({ doc, code: m.custom })).catch((e) => { st.textContent = e.message; st.classList.add('err'); });
      else go(null);
    } else if (m.t === 'lobby' && Array.isArray(m.rows)) {
      clearTimeout(quiet);
      // the host's rows, checked: only known kinds, numbers and faction ids
      const KINDS = ['host', 'guest', 'ai', 'open', 'closed'];
      const rows = m.rows.slice(0, 4).map((r) => ({
        kind: KINDS.includes(r && r.kind) ? r.kind : 'closed', team: Math.max(1, Math.min(4, r.team | 0)), color: Number.isInteger(r.color) ? r.color : -1,
        name: String(r.name || '').slice(0, 16), faction: r.faction ? (r.faction === 'random' ? 'random' : factionOf(r.faction).id) : null, diff: DIFF_NAMES[r.diff] ? r.diff : 'normal',
      }));
      seats.innerHTML = seatRowsHtml(rows, { you: m.you });
      seats.classList.remove('hidden');
      st.textContent = `Verbonden! ${m.map ? `Kaart: ${String(m.map).slice(0, 30)}. ` : ''}Wachten tot de host start…${nameIn.value.trim() ? '' : ' Vul hierboven je naam in.'}`;
    } else if (REFUSED[m.t]) {
      refused = true;
      if (m.t === 'gone' || m.t === 'started') localStorage.removeItem('ww_rejoin');
      failed(REFUSED[m.t]);
    }
  });
  net.on('close', () => {
    if (app.net !== net || refused) return;
    failed('De host heeft het spel gesloten.');
  });
  try {
    await net.join(code);
    net.send(hello(code));
    if (app.net === net && !refused) st.textContent = 'Verbonden! Wachten tot de host start…';
    // a host with an older page never sends its lobby
    quiet = setTimeout(() => {
      if (app.net !== net || refused || !seats.classList.contains('hidden')) return;
      st.textContent = 'De host antwoordt niet. Speelt die een andere versie? Ververs allebei de pagina.'; st.classList.add('err');
    }, 8000);
  } catch (e) {
    if (app.net === net) failed(errorText(e));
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
$('btnEndRetry').onclick = () => { $('endScreen').classList.add('hidden'); if (app.lastStart) startGame(app.lastStart); };
$('btnEndWatch').onclick = () => { $('endScreen').classList.add('hidden'); if (app.game) app.game.over = true; };
$('btnEndReplay').onclick = () => { if (app.game && app.game.replayCode) watchReplay(app.game.replayCode); };
$('btnEndShare').onclick = () => { if (app.game && app.game.replayCode) shareReplay(app.game.replayCode, $('btnEndShare')); };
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
    g.bench?.gpuBegin();
    renderer.render(g.scene, g.camera);
    g.bench?.gpuEnd();
    if (g.bench) g.bench.frame(dt, raw, performance.now() - t1);
  }
  // fps + adaptive resolution
  acc += dt; frames++;
  if (acc >= 1) {
    const fps = frames / acc;
    // online: the data going out and coming in
    const n = g && g.net;
    let kb = '';
    if (n) {
      const o = (n.bytesOut - (n.fpsOut ?? n.bytesOut)) / acc / 1024, i = (n.bytesIn - (n.fpsIn ?? n.bytesIn)) / acc / 1024;
      n.fpsOut = n.bytesOut; n.fpsIn = n.bytesIn;
      kb = ` · ↑${o.toFixed(1)} ↓${i.toFixed(1)} KB/s`;
    }
    $('fps').textContent = `${Math.round(fps)} fps · ${pr.toFixed(2)}x${kb}`;
    // (not during the Prestatietest: it measures at one resolution)
    if (fps < 40 && pr > prMin && !(g && g.bench)) { slow++; if (slow >= 2) { pr = Math.max(prMin, pr - 0.2); renderer.setPixelRatio(pr); resize(); slow = 0; } }
    else slow = 0;
    // still too slow at the lowest resolution: first the look goes (#137), then the shadows (automatic quality only)
    if (fps < 28 && pr <= prMin + 0.01 && AUTO_Q && g && !g.bench) {
      if (++verySlow >= 3 && shaderShared.uLookOn.value) { lookOff(); verySlow = 0; }
      else if (verySlow >= 3 && g.view.disableShadows()) {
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
// an invitation link (?join=CODE): straight into that game's lobby
const join = (new URLSearchParams(location.search).get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
if (join) { showJoin(true); $('joinCode').value = join; if (join.length === 5) $('btnJoinGo').onclick(); }
// the page reloaded during an online game (or the phone closed the tab): straight back into it
else if (lastGame()) { showJoin(); $('joinTitle').textContent = 'Terug naar je spel'; $('joinCode').value = lastGame().code; $('btnJoinGo').onclick(); }
// a shared replay: #replay=WWR1.… plays it straight away (and keeps it with your own replays)
const sharedReplay = /^#replay=(WWR1\.[A-Za-z0-9_-]+)/.exec(location.hash);
if (sharedReplay && !join && !app.net) {
  history.replaceState(null, '', location.pathname + location.search);
  decodeReplay(sharedReplay[1]).then((rep) => { keepReplay(rep, sharedReplay[1], true); watchReplay(sharedReplay[1]); })
    .catch((e) => { $('replayStatus').textContent = e.message; $('replayStatus').classList.add('err'); renderReplays(); showPanel('replayMenu'); });
}
// a shared map: ?kaart=RIVIER-4821 opens the game against the computer on that map
const shared = parseMapCode(new URLSearchParams(location.search).get('kaart'));
if (shared && !join && !app.net) { skMap.set(shared.map, shared.seed, shared.landscape); showPanel('skirmishMenu'); }
// a home-made map: ?eigen=WW1.… opens it in the Kaartenmaker
const own = new URLSearchParams(location.search).get('eigen');
if (own && !join && !app.net) decodeDoc(own).then((doc) => editor.open(doc)).catch((e) => console.warn(e));
