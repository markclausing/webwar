#!/usr/bin/env node
// Balans-toernooi: laat de computertegenstander headless tegen zichzelf spelen
// over meerdere kaarten en moeilijkheden, en maakt een rapport.
//
//   node tools/tournament.mjs                        # standaardtoernooi, rapport in de terminal
//   node tools/tournament.mjs --seeds 20 --md r.md   # meer kaarten, Markdown-rapport
//   node tools/tournament.mjs --json uit.json        # ruwe resultaten opslaan
//   node tools/tournament.mjs --baseline oud.json    # verschillen tonen t.o.v. een eerdere run
//   node tools/tournament.mjs --root ../andere-map   # het spel uit een andere map testen
//   node tools/tournament.mjs --map bergpas          # op een andere kaart (all = alle kaarten om de beurt)
//   node tools/tournament.mjs --proef                # ook de volkeren die nog gebouwd worden (zoals met ?proef)
//   node tools/tournament.mjs --volk woudclans       # alleen de partijen van dit volk tegen de anderen
//   node tools/tournament.mjs --abuse kreupelhout    # de misbruik-computer: één kunstje, zo vaak als het kan
//   node tools/tournament.mjs --zonder thicket       # de computer laat deze spreuk liggen
//   node tools/tournament.mjs --wonders uit          # zonder wonderen (#59; standaard staan ze aan, zoals in de lobby)
//
// Elke partij is deterministisch: Math.random wordt per partij geseed, dus dezelfde
// code geeft dezelfde uitslag. Zo laat een verschil tussen twee runs echt een
// verandering in de code zien en geen toeval.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const a = { seeds: 8, minutes: 25, root: path.resolve(here, '..'), json: null, md: null, baseline: null, quiet: false, strict: false, map: 'kroonvallei',
    proef: false, volk: null, ai: {}, wonders: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = argv[i + 1];
    if (k === '--seeds') { a.seeds = +v; i++; }
    else if (k === '--minutes') { a.minutes = +v; i++; }
    else if (k === '--root') { a.root = path.resolve(v); i++; }
    else if (k === '--map') { a.map = v; i++; }
    else if (k === '--json') { a.json = v; i++; }
    else if (k === '--md') { a.md = v; i++; }
    else if (k === '--baseline') { a.baseline = v; i++; }
    else if (k === '--quiet' || k === '-q') a.quiet = true;
    else if (k === '--strict') a.strict = true;
    else if (k === '--proef') a.proef = true;
    else if (k === '--volk') { a.volk = v; a.proef = true; i++; }
    else if (k === '--abuse') { a.ai.abuse = v; i++; }
    else if (k === '--zonder') { (a.ai.noSpell = a.ai.noSpell || []).push(v); i++; }
    else if (k === '--wonders') { a.wonders = v !== 'uit'; i++; }
    else if (k === '--help' || k === '-h') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
      process.exit(0);
    } else { console.error(`Onbekende optie: ${k}`); process.exit(2); }
  }
  return a;
}

const POSITION_LIMIT = 0.10;   // max afwijking van 50% voor speler 1 in spiegelpartijen
const SHIFT_LIMIT = 0.15;      // verschuiving in winstpercentage die als "flink" geldt

// Spiegelpartijen meten het positievoordeel; kruispartijen meten of de moeilijkheden oplopen.
const MIRRORS = ['easy', 'normal', 'hard'];
const CROSSES = [['hard', 'normal'], ['normal', 'easy']];
const RANK = { easy: 0, normal: 1, hard: 2 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function load(root, proef = false) {
  const imp = (f) => import(pathToFileURL(path.join(root, 'js', f)).href);
  const [{ generateMap, MAP_IDS }, { Sim }, { AI }, cfg] = await Promise.all([imp('map.js'), imp('sim.js'), imp('ai.js'), imp('config.js')]);
  let factions = [];
  try {
    const F = await imp('factions/index.js');
    factions = (proef && F.previewIds ? F.previewIds() : F.FACTION_IDS) || [];
  } catch (e) { /* older versions have one faction */ }
  return { generateMap, Sim, AI, TICK: cfg.TICK || 0.05, factions, maps: MAP_IDS || ['kroonvallei'] };
}

function playGame(G, seed, diffs, maxMinutes, facs = null, map = 'kroonvallei', aiOpts = {}, wonders = true) {
  const rnd = Math.random;
  let h = 2166136261;
  for (const ch of `${seed}:${diffs.join('-')}${facs ? ':' + facs.join('-') : ''}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  Math.random = mulberry32(h);
  try {
    const sim = new G.Sim(G.generateMap(seed, map), [{ name: 'A', ai: true, faction: facs ? facs[0] : undefined }, { name: 'B', ai: true, faction: facs ? facs[1] : undefined }], { wonders });
    const ais = diffs.map((d, p) => new G.AI(sim, p, d, aiOpts));
    let thicket = 0, thornMax = 0;
    const thornT = new Map(); // Kreupelhout: how long a unit on its way somewhere has been in enemy brambles without a break
    const trained = [{}, {}], built = [{}, {}];
    const maxTicks = Math.round((maxMinutes * 60) / G.TICK);
    let firstFight = -1, wonder = null;
    for (let i = 0; i < maxTicks && sim.winner < 0; i++) {
      sim.tick(G.TICK);
      ais[0].update(G.TICK);
      ais[1].update(G.TICK);
      for (const e of sim.drainEvents()) {
        if (e.type === 'ready' && (e.p === 0 || e.p === 1)) trained[e.p][e.unit] = (trained[e.p][e.unit] || 0) + 1;
        else if (e.type === 'thicket') thicket++;
        else if (e.type === 'wonder' && e.phase === 'won') wonder = e.btype; // won by a wonder (#59)
        else if (e.type === 'built' && (e.p === 0 || e.p === 1)) built[e.p][e.btype] = (built[e.p][e.btype] || 0) + 1;
        else if (e.type === 'death' && firstFight < 0) {
          const v = sim.entities.get(e.id);
          if (v && (v.owner === 0 || v.owner === 1)) firstFight = sim.time;
        }
      }
      sim.treeEvents.length = 0;
      if (sim.nBrambles && i % 20 === 0) {
        for (const u of sim.list) {
          if (u.kind !== 'unit' || u.dead || u.removed) continue;
          const ot = u.order.type, going = ot === 'move' || ot === 'amove' || (ot === 'attack' && sim.entities.get(u.order.target)?.kind === 'bramble');
          if (going && sim.thornSlow(u)) { const t = (thornT.get(u.id) || 0) + 20 * G.TICK; thornT.set(u.id, t); if (t > thornMax) thornMax = t; }
          else thornT.delete(u.id);
        }
      }
    }
    return {
      seed, diffs, facs, winner: sim.winner, minutes: +(sim.time / 60).toFixed(2), firstLoss: firstFight < 0 ? null : +(firstFight / 60).toFixed(2), ...(wonder ? { wonder } : {}), ...(thicket ? { thicket, thornMax: +thornMax.toFixed(1) } : {}),
      players: [0, 1].map((p) => ({ ...sim.players[p].stats, trainedBy: trained[p], builtBy: built[p] })),
    };
  } finally {
    Math.random = rnd;
  }
}

// ---------- analysis ----------
const pct = (x) => (x == null || Number.isNaN(x) ? '–' : `${Math.round(x * 100)}%`);
const fmt = (x, d = 1) => (x == null || Number.isNaN(x) ? '–' : x.toFixed(d));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

function analyse(all) {
  const games = all.filter((g) => !g.facs);
  const out = { pairings: {}, position: null, units: {}, games: all.length, factions: null };
  const fg = all.filter((g) => g.facs);
  if (fg.length) {
    // win rate per faction across mixed games, and per matchup
    const mix = fg.filter((g) => g.facs[0] !== g.facs[1] && (g.winner === 0 || g.winner === 1));
    const wins = {};
    for (const g of mix) { const w = g.facs[g.winner]; wins[w] = (wins[w] || 0) + 1; }
    const per = {};
    for (const g of fg) {
      const k = g.facs.join('-');
      const e = per[k] || (per[k] = { games: 0, p1: 0, draws: 0, minutes: [] });
      e.games++;
      if (g.winner === 0) e.p1++; else if (g.winner !== 1) e.draws++;
      if (g.winner === 0 || g.winner === 1) e.minutes.push(g.minutes);
    }
    out.factions = { mixed: mix.length, wins, per };
  }
  const key = (g) => `${g.diffs[0]}-${g.diffs[1]}`;
  // per pairing (orientation-free): winrate of the first named difficulty
  const groups = {};
  for (const g of games) {
    const mirror = g.diffs[0] === g.diffs[1];
    const k = mirror ? key(g) : [...g.diffs].sort((x, y) => RANK[y] - RANK[x]).join('-');
    (groups[k] ||= []).push(g);
  }
  for (const [k, gs] of Object.entries(groups)) {
    const [a] = k.split('-');
    const decided = gs.filter((g) => g.winner === 0 || g.winner === 1);
    const mirror = gs[0].diffs[0] === gs[0].diffs[1];
    // mirror: winrate of player 1; cross: winrate of the stronger (first named) difficulty
    const wins = decided.filter((g) => (mirror ? g.winner === 0 : g.diffs[g.winner] === a)).length;
    out.pairings[k] = {
      mirror, games: gs.length, draws: gs.length - decided.length, winrate: decided.length ? wins / decided.length : NaN,
      minutes: mean(decided.map((g) => g.minutes)), firstLoss: mean(gs.map((g) => g.firstLoss).filter((x) => x != null)),
    };
  }
  const mir = games.filter((g) => g.diffs[0] === g.diffs[1] && (g.winner === 0 || g.winner === 1));
  out.position = { games: mir.length, p1: mir.length ? mir.filter((g) => g.winner === 0).length / mir.length : NaN };
  // unit usage per game, both players together
  const tot = {};
  for (const g of all) for (const p of g.players) for (const [u, n] of Object.entries(p.trainedBy)) tot[u] = (tot[u] || 0) + n;
  const sum = Object.values(tot).reduce((s, x) => s + x, 0) || 1;
  for (const [u, n] of Object.entries(tot)) out.units[u] = { perGame: n / all.length, share: n / sum };
  return out;
}

const PAIR_NAME = {
  'easy-easy': 'Makkelijk tegen makkelijk', 'normal-normal': 'Normaal tegen normaal', 'hard-hard': 'Moeilijk tegen moeilijk',
  'hard-normal': 'Moeilijk tegen normaal', 'normal-easy': 'Normaal tegen makkelijk', 'hard-easy': 'Moeilijk tegen makkelijk',
};
// heroes count when they are called up at an altar (a revived hero does not count)
const UNIT_NAME = { peasant: 'Boer', swordsman: 'Zwaardvechter', bowman: 'Boogschutter', knight: 'Ridder', swanknight: 'Zwanenridder',
  priest: 'Priester', apprentice: 'Tovenaarsleerling', champion: 'Kampioen (held)', archmage: 'Hofmagiër (held)', stargazer: 'Sterrenzieneres (held)',
  wisp: 'Dwaallicht', thornknight: 'Doornenridder', mirrordancer: 'Spiegeldanseres', mothrider: 'Motruiter', dewfairy: 'Dauwfee', dreamweaver: 'Droomweefster',
  twilightqueen: 'Schemerkoningin (held)', thornprince: 'Doornenvorst (held)', owlseer: 'Uilenwichelaar (held)',
  woodcutter: 'Houtsnijder', berserker: 'Berserker', spearthrower: 'Speerwerper', boarrider: 'Zwijnruiter', druid: 'Druïde', boarmaster: 'Zwijnhoeder (held)',
  shaman: 'Paddenstoelensjamaan', mossgiant: 'Mosreus', elder: 'Eikenoudste (held)', falconer: 'Valkenjager (held)', runeguardian: 'Runenwachter',
  netfisher: 'Netvisser', shellguard: 'Schelpwacht', harpooner: 'Harpoenier', crabrider: 'Krabruiter', siren: 'Zeemeermin-zangeres', kraken: 'De Kraken',
  tidelord: 'Getijdenvorst (held)', stormwitch: 'Stormheks (held)', merqueen: 'Zeemeerminkoningin (held)',
  miner: 'Mijnwerker', hammerhand: 'Hamerknecht', fusethrower: 'Lontwerper', minecart: 'Mijnkar-bestormer', lavasmith: 'Lavasmid', steamgolem: 'Stoomgolem',
  firebeard: 'Vuurbaard (held)', kettlemaster: 'Ketelmeester (held)', minecountess: 'Mijngravin (held)' };
const FAC_NAME = { koninkrijk: 'Koninkrijk', maanhof: 'Maanhof', woudclans: 'Woudclans', getijdenkust: 'Getijdenkust', smidsvolk: 'Smidsvolk' };
const THORN_LIMIT = 20; // Kreupelhout: no army stuck in brambles longer than this (s)

function delta(now, was, isPct = true) {
  if (was == null || Number.isNaN(was) || Number.isNaN(now)) return '';
  const d = now - was;
  if (Math.abs(d) < (isPct ? 0.005 : 0.05)) return ' (=)';
  const s = d > 0 ? '+' : '−';
  return isPct ? ` (${s}${Math.round(Math.abs(d) * 100)})` : ` (${s}${Math.abs(d).toFixed(1)})`;
}

function report(res, base, opts) {
  const A = res.analysis, B = base ? base.analysis : null;
  const warn = [];
  const L = [];
  L.push('## ⚖️ Balans-toernooi', '');
  L.push(`${A.games} partijen over ${res.seeds} kaarten (max. ${res.minutes} spelminuten per partij), in ${fmt(res.seconds)} s.${B ? ' Tussen haakjes: het verschil met de basis (procentpunten).' : ''}`, '');
  L.push('| Partij | Winst | Remise | Duur (min) | Eerste verlies (min) |', '|---|---|---|---|---|');
  for (const k of Object.keys(A.pairings)) {
    const p = A.pairings[k], q = B && B.pairings[k];
    const who = p.mirror ? 'speler 1' : (PAIR_NAME[k] || k).split(/ tegen |-/)[0].toLowerCase();
    L.push(`| ${PAIR_NAME[k] || k} | ${pct(p.winrate)} ${who}${q ? delta(p.winrate, q.winrate) : ''} | ${p.draws}/${p.games} | ${fmt(p.minutes)}${q ? delta(p.minutes, q.minutes, false) : ''} | ${fmt(p.firstLoss)} |`);
    if (q && Math.abs(p.winrate - q.winrate) >= SHIFT_LIMIT) warn.push(`**${PAIR_NAME[k] || k}** verschuift ${Math.round((p.winrate - q.winrate) * 100)} procentpunten.`);
    if (!p.mirror && p.winrate < 0.5) warn.push(`**${PAIR_NAME[k] || k}**: de sterkere AI wint maar ${pct(p.winrate)}.`);
  }
  L.push('');
  const pos = A.position, off = Math.abs(pos.p1 - 0.5);
  const ok = !pos.games || off <= POSITION_LIMIT; // (with --volk there are no mirror games)
  if (pos.games) L.push(`**Positievoordeel:** speler 1 wint ${pct(pos.p1)} van ${pos.games} beslisde spiegelpartijen${B ? delta(pos.p1, B.position.p1) : ''}. ${ok ? '✅ binnen ±10%' : '⚠️ buiten ±10%'}`, '');
  if (!ok) warn.push(`Positievoordeel: speler 1 wint ${pct(pos.p1)} van de spiegelpartijen.`);
  if (A.factions) {
    const F = A.factions, BF = B && B.factions;
    L.push('**Volkeren** (normaal tegen normaal)', '', '| Partij | Winst speler 1 | Remise | Duur (min) |', '|---|---|---|---|');
    for (const [k, e] of Object.entries(F.per)) {
      const [a, b] = k.split('-');
      const q = BF && BF.per[k];
      const wr = e.games - e.draws ? e.p1 / (e.games - e.draws) : NaN;
      const qr = q && q.games - q.draws ? q.p1 / (q.games - q.draws) : undefined;
      L.push(`| ${FAC_NAME[a] || a} tegen ${FAC_NAME[b] || b} | ${pct(wr)}${q ? delta(wr, qr) : ''} | ${e.draws}/${e.games} | ${fmt(mean(e.minutes))} |`);
    }
    // the share of its own mixed games each faction wins (with two factions one line is enough: the other is the complement)
    const played = {};
    for (const g of res.games) if (g.facs && g.facs[0] !== g.facs[1] && (g.winner === 0 || g.winner === 1)) for (const f of g.facs) played[f] = (played[f] || 0) + 1;
    const bplayed = {};
    for (const g of (base && base.games) || []) if (g.facs && g.facs[0] !== g.facs[1] && (g.winner === 0 || g.winner === 1)) for (const f of g.facs) bplayed[f] = (bplayed[f] || 0) + 1;
    const ids = Object.keys(played);
    for (const id of ids) {
      const w = (F.wins[id] || 0) / Math.max(1, played[id]);
      const was = BF && bplayed[id] ? (BF.wins[id] || 0) / bplayed[id] : undefined;
      L.push('', `**${FAC_NAME[id] || id}** wint ${pct(w)} van zijn gemengde partijen${was !== undefined ? delta(w, was) : ''}.`);
      if (Math.abs(w - 0.5) > POSITION_LIMIT) warn.push(`Volkeren: ${FAC_NAME[id] || id} wint ${pct(w)} van zijn gemengde partijen (doel 40–60%).`);
      if (ids.length === 2) break;
    }
    // Kreupelhout: how often, and the longest a unit on its way stood in brambles
    const th = res.games.filter((g) => g.thicket);
    if (th.length) {
      const most = Math.max(...th.map((g) => g.thornMax || 0));
      L.push('', `**Kreupelhout** in ${th.length} partijen, gemiddeld ${fmt(mean(th.map((g) => g.thicket)))} keer; het langst stond een eenheid ${fmt(most)} s achter elkaar in struiken. ${most <= THORN_LIMIT ? `✅ hoogstens ${THORN_LIMIT} s` : `⚠️ meer dan ${THORN_LIMIT} s`}`);
      if (most > THORN_LIMIT) warn.push(`Kreupelhout: een eenheid stond ${fmt(most)} s in struiken (grens ${THORN_LIMIT} s).`);
    }
    L.push('');
  }
  L.push('| Eenheid | Getraind per partij | Aandeel |', '|---|---|---|');
  const units = Object.entries(A.units).sort((a, b) => b[1].perGame - a[1].perGame);
  for (const [u, v] of units) {
    const q = B && B.units[u];
    L.push(`| ${UNIT_NAME[u] || u} | ${fmt(v.perGame)}${q ? delta(v.perGame, q.perGame, false) : ''} | ${pct(v.share)}${q ? delta(v.share, q.share) : ''} |`);
  }
  L.push('');
  if (warn.length) L.splice(2, 0, '> [!WARNING]', ...warn.map((w) => `> - ${w}`), '');
  else if (B) L.splice(2, 0, '✅ Geen grote verschuivingen ten opzichte van de basis.', '');
  return { md: L.join('\n'), warn, positionOk: ok };
}

// ---------- main ----------
const opts = parseArgs(process.argv.slice(2));
const G = await load(opts.root, opts.proef);
const FACS = G.factions || [];
const seeds = Array.from({ length: opts.seeds }, (_, i) => 1 + i * 37);
const plan = [];
// the map per seed: one map, or with --map all every map in turn
const mapFor = (i) => (opts.map === 'all' ? G.maps[i % G.maps.length] : opts.map);
seeds.forEach((s, i) => {
  const m = mapFor(i);
  if (opts.volk) {
    // one faction against all others (both seats)
    for (const fb of FACS) if (fb !== opts.volk) { plan.push([s, ['normal', 'normal'], [opts.volk, fb], m]); plan.push([s, ['normal', 'normal'], [fb, opts.volk], m]); }
    return;
  }
  for (const d of MIRRORS) plan.push([s, [d, d], null, m]);
  for (const [a, b] of CROSSES) { plan.push([s, [a, b], null, m]); plan.push([s, [b, a], null, m]); }
  // faction matchups (normal vs normal), when the game has more than one faction
  if (FACS.length > 1) for (const fa of FACS) for (const fb of FACS) if (!(fa === FACS[0] && fb === FACS[0])) plan.push([s, ['normal', 'normal'], [fa, fb], m]);
});
const t0 = performance.now();
const games = [];
for (let i = 0; i < plan.length; i++) {
  const [s, d, f, m] = plan[i];
  const g = playGame(G, s, d, opts.minutes, f, m, opts.ai, opts.wonders);
  if (m !== 'kroonvallei') g.map = m;
  games.push(g);
  if (!opts.quiet && process.stderr.isTTY) process.stderr.write(`\r${i + 1}/${plan.length} partijen`);
}
if (!opts.quiet && process.stderr.isTTY) process.stderr.write('\n');
const res = { version: 1, seeds: opts.seeds, minutes: opts.minutes, seconds: (performance.now() - t0) / 1000, games };
res.analysis = analyse(games);
const base = opts.baseline && fs.existsSync(opts.baseline) ? JSON.parse(fs.readFileSync(opts.baseline, 'utf8')) : null;
const rep = report(res, base, opts);
if (opts.json) fs.writeFileSync(opts.json, JSON.stringify(res, null, 1));
if (opts.md) fs.writeFileSync(opts.md, rep.md + '\n');
if (!opts.quiet) console.log(rep.md);
if (opts.strict && (!rep.positionOk || rep.warn.length)) process.exit(1);
