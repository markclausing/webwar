#!/usr/bin/env node
// Balansmatrix (#120): ieder volk tegen ieder volk, normaal tegen normaal, alle kaarten om de beurt,
// in parallelle processen. De tabel toont de winstkans van de rij tegen de kolom, met de onzekerheid erbij.
//
//   node tools/balans.mjs                        # de 5×5-tabel: 144 partijen per volgorde (3600 in totaal)
//   node tools/balans.mjs --volk smidsvolk       # alleen de rij van dit volk (9 volgordes)
//   node tools/balans.mjs --seeds 24             # minder partijen (een ruwe meting)
//   node tools/balans.mjs --json uit.json        # de uitslagen opslaan
//   node tools/balans.mjs --md uit.md            # de tabel ook als Markdown-bestand
//   node tools/balans.mjs --baseline oud.json    # de verschuiving tegenover een eerdere meting
//   node tools/balans.mjs --map bergpas          # alleen op deze kaart
//   node tools/balans.mjs --details              # wat elk volk traint, bouwt en spreekt, per partij
//   node tools/balans.mjs --root ../map          # het spel uit een andere map
//   node tools/balans.mjs --workers 4            # zoveel processen (standaard: het aantal kernen min één)
//   node tools/balans.mjs --strict               # eindigt met code 1 als een combinatie buiten ±10% valt
//   node tools/balans.mjs --wonders uit          # zonder wonderen (#59; standaard staan ze aan, zoals in de lobby)
//
// Elke partij is deterministisch (Math.random wordt per partij geseed): dezelfde code geeft dezelfde tabel.
// Een combinatie van twee volken telt beide volgordes (wie speler 1 is); op de diagonaal staat hoe vaak speler 1
// wint tegen zijn eigen volk.
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const opts = { root: path.resolve(here, '..'), seeds: 144, volk: null, json: null, md: null, baseline: null, map: null, details: false, strict: false, wonders: true, workers: Math.max(1, os.cpus().length - 1), minutes: 25 };
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i], v = process.argv[i + 1];
  if (k === '--root') { opts.root = path.resolve(v); i++; }
  else if (k === '--seeds') { opts.seeds = Math.max(1, +v); i++; }
  else if (k === '--volk') { opts.volk = v; i++; }
  else if (k === '--json') { opts.json = v; i++; }
  else if (k === '--md') { opts.md = v; i++; }
  else if (k === '--baseline') { opts.baseline = v; i++; }
  else if (k === '--map') { opts.map = v; i++; }
  else if (k === '--workers') { opts.workers = Math.max(1, +v); i++; }
  else if (k === '--minutes') { opts.minutes = +v; i++; }
  else if (k === '--details') opts.details = true;
  else if (k === '--wonders') { opts.wonders = v !== 'uit'; i++; }
  else if (k === '--strict') opts.strict = true;
  else { console.error(`Onbekende optie: ${k}`); process.exit(2); }
}
const imp = (f) => import(pathToFileURL(path.join(opts.root, 'js', f)).href);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- a worker process: plays the games it is sent ----------
if (process.env.BALANS_WORKER) {
  const [{ generateMap }, { Sim }, { AI }, cfg] = await Promise.all([imp('map.js'), imp('sim.js'), imp('ai.js'), imp('config.js')]);
  const TICK = cfg.TICK || 0.05;
  process.on('message', (tasks) => {
    const out = [];
    for (const [seed, facs, map] of tasks) {
      const rnd = Math.random;
      let h = 2166136261;
      for (const ch of `${seed}:normal-normal:${facs.join('-')}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
      Math.random = mulberry32(h); // (the AI draws from Math.random)
      try {
        const sim = new Sim(generateMap(seed, map), facs.map((f, i) => ({ name: 'P' + i, ai: true, faction: f })), { wonders: opts.wonders });
        const ais = [0, 1].map((p) => new AI(sim, p, 'normal'));
        const trained = [{}, {}], casts = [{}, {}], built = [{}, {}];
        if (opts.details) {
          const cast = sim.castAbility.bind(sim);
          sim.castAbility = (u, key, c) => { const ok = cast(u, key, c); if (ok && (u.owner === 0 || u.owner === 1)) casts[u.owner][key] = (casts[u.owner][key] || 0) + 1; return ok; };
        }
        const max = Math.round((opts.minutes * 60) / TICK);
        let wonder = null;
        for (let i = 0; i < max && sim.winner < 0; i++) {
          sim.tick(TICK); ais[0].update(TICK); ais[1].update(TICK);
          const evs = sim.drainEvents();
          sim.treeEvents.length = 0;
          for (const e of evs) if (e.type === 'wonder' && e.phase === 'won') wonder = e.btype; // won by a wonder (#59)
          if (!opts.details) continue;
          for (const e of evs) {
            if (e.type === 'ready' && (e.p === 0 || e.p === 1)) trained[e.p][e.unit] = (trained[e.p][e.unit] || 0) + 1;
            if (e.type === 'built' && (e.p === 0 || e.p === 1)) built[e.p][e.btype] = (built[e.p][e.btype] || 0) + 1;
          }
        }
        const g = { seed, facs, map, winner: sim.winner, minutes: +(sim.time / 60).toFixed(2), ...(wonder ? { wonder } : {}) };
        if (opts.details) Object.assign(g, { trained, casts, built, heroes: [0, 1].map((p) => Object.entries(sim.players[p].heroes).map(([t, hh]) => `${t}${hh.level}`)) });
        out.push(g);
      } catch (e) {
        out.push({ seed, facs, map, error: String(e.stack || e).slice(0, 600) });
      } finally { Math.random = rnd; }
    }
    process.send(out, () => process.exit(0));
  });
}

async function main() {
  const [{ MAP_IDS }, { FACTIONS, previewIds }] = await Promise.all([imp('map.js'), imp('factions/index.js')]);
  const F = previewIds();
  if (opts.volk && !F.includes(opts.volk)) { console.error(`Onbekend volk: ${opts.volk} (wel: ${F.join(', ')})`); process.exit(2); }
  if (opts.map && !MAP_IDS.includes(opts.map)) { console.error(`Onbekende kaart: ${opts.map} (wel: ${MAP_IDS.join(', ')})`); process.exit(2); }
  // every order of two factions (who is player 1 matters), the same seeds and maps for each
  const orders = [];
  for (const a of F) for (const b of F) if (!opts.volk || a === opts.volk || b === opts.volk) orders.push([a, b]);
  const tasks = [];
  for (const o of orders) for (let i = 0; i < opts.seeds; i++) tasks.push([1 + i * 37, o, opts.map || MAP_IDS[i % MAP_IDS.length]]);
  const W = Math.min(opts.workers, tasks.length), chunks = Array.from({ length: W }, () => []);
  tasks.forEach((t, i) => chunks[i % W].push(t));
  const t0 = Date.now();
  if (process.stderr.isTTY) process.stderr.write(`${tasks.length} partijen in ${W} processen…\n`);
  const res = (await Promise.all(chunks.map((c) => new Promise((ok, bad) => {
    const ch = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { env: { ...process.env, BALANS_WORKER: '1' } });
    ch.on('message', ok);
    ch.on('error', bad);
    ch.on('exit', (code) => { if (code) bad(new Error(`proces stopte met code ${code}`)); });
    ch.send(c);
  })))).flat();
  const secs = (Date.now() - t0) / 1000;
  const errs = res.filter((g) => g.error);
  const games = res.filter((g) => !g.error);

  const M = matrix(F, games);
  const base = opts.baseline ? JSON.parse(fs.readFileSync(opts.baseline, 'utf8')) : null;
  const B = base ? matrix(F, base.games || []) : null;
  const md = report(F, FACTIONS, M, B, base, games, secs);
  console.log(md);
  for (const e of errs.slice(0, 3)) console.log(`FOUT in partij ${e.seed} ${e.facs.join('-')} (${e.map}): ${e.error}`);
  if (errs.length) console.log(`\n⚠️ ${errs.length} partij(en) stopten met een fout.`);
  if (opts.details) console.log(details(F, FACTIONS, games));
  if (opts.md) fs.writeFileSync(opts.md, md + '\n');
  if (opts.json) {
    fs.writeFileSync(opts.json, JSON.stringify({
      version: 1, date: new Date().toISOString(), seeds: opts.seeds, map: opts.map || 'all', minutes: opts.minutes, factions: F,
      matrix: Object.fromEntries(F.map((a) => [a, Object.fromEntries(F.map((b) => [b, M[a][b]]))])),
      games: games.map(({ seed, facs, map, winner, minutes, wonder }) => ({ seed, facs, map, winner, minutes, ...(wonder ? { wonder } : {}) })), // (wonder: won by a wonder, #59)
    }));
  }
  const bad = cells(F).filter(([a, b]) => M[a][b].n && Math.abs(M[a][b].w / M[a][b].n - 0.5) > 0.1);
  if (opts.strict && (bad.length || errs.length)) process.exit(1);
}

// M[a][b] = { w, n, draws }: games of a against b that a won, decided games, draws (both orders; a === b: player 1's wins)
function matrix(F, games) {
  const M = Object.fromEntries(F.map((a) => [a, Object.fromEntries(F.map((b) => [b, { w: 0, n: 0, draws: 0 }]))]));
  for (const g of games) {
    const [a, b] = g.facs;
    if (!M[a] || !M[a][b]) continue;
    const decided = g.winner === 0 || g.winner === 1;
    if (a === b) { const c = M[a][a]; if (decided) { c.n++; if (g.winner === 0) c.w++; } else c.draws++; continue; }
    for (const [x, y, seat] of [[a, b, 0], [b, a, 1]]) {
      const c = M[x][y];
      if (decided) { c.n++; if (g.winner === seat) c.w++; } else c.draws++;
    }
  }
  return M;
}
// the cells worth judging: every pair of two factions once, and the mirrors (player 1 against player 2)
const cells = (F) => F.flatMap((a, i) => F.slice(i).map((b) => [a, b]));
const pct = (x) => `${Math.round(x * 100)}%`;
// half the width of a 95% interval, in percentage points (Agresti-Coull: two wins and two losses added, so that 0 of 2
// does not read as a certain 0%)
const ci = (p, n) => { const q = (p * n + 2) / (n + 4); return Math.round(196 * Math.sqrt((q * (1 - q)) / (n + 4))); };

function report(F, FACTIONS, M, B, base, games, secs) {
  const rows = opts.volk ? [opts.volk] : F;
  const name = (f) => `${FACTIONS[f].name || f}${FACTIONS[f].wip ? ' *' : ''}`;
  const L = [];
  L.push('## Balansmatrix\n');
  L.push(`Winstkans van de rij tegen de kolom: normaal tegen normaal, ${opts.map ? `op ${opts.map}` : 'alle kaarten om de beurt'}, ` +
    `${opts.seeds} partijen per volgorde (een combinatie van twee volken telt beide volgordes). Op de diagonaal: hoe vaak speler 1 wint. ` +
    `±: 95%-onzekerheid in procentpunten. ✅ binnen 40–60%, ⚠️ daarbuiten.${F.some((f) => FACTIONS[f].wip) ? ' * = nog in aanbouw (alleen met ?proef).' : ''}` +
    `${base ? ` Tussen haakjes: de verschuiving sinds de meting van ${(base.date || '?').slice(0, 10)}.` : ''}\n`);
  L.push(`| | ${F.map(name).join(' | ')} | tegen de rest |`);
  L.push(`|---|${F.map(() => '---').join('|')}|---|`);
  for (const a of rows) {
    const cellsTxt = F.map((b) => {
      const c = M[a][b];
      if (!c.n) return '–';
      const p = c.w / c.n, ok = Math.abs(p - 0.5) <= 0.1;
      let s = `${pct(p)} ±${ci(p, c.n)}`;
      if (B && B[a][b].n) { const d = Math.round((p - B[a][b].w / B[a][b].n) * 100); s += ` (${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)})`; }
      return `${s} ${ok ? '✅' : '⚠️'}`;
    });
    // against all the other factions together
    let w = 0, n = 0;
    for (const b of F) if (b !== a) { w += M[a][b].w; n += M[a][b].n; }
    const tot = n ? `${pct(w / n)} ±${ci(w / n, n)}` : '–';
    L.push(`| **${name(a)}** | ${cellsTxt.join(' | ')} | ${tot} |`);
  }
  const draws = games.filter((g) => g.winner !== 0 && g.winner !== 1).length;
  const mins = games.reduce((s, g) => s + g.minutes, 0) / Math.max(1, games.length);
  const off = cells(F).filter(([a, b]) => (!opts.volk || a === opts.volk || b === opts.volk) && M[a][b].n && Math.abs(M[a][b].w / M[a][b].n - 0.5) > 0.1);
  L.push('');
  const byWonder = games.filter((g) => g.wonder).length;
  L.push(`${games.length} partijen (${draws} onbeslist na ${opts.minutes} minuten${byWonder ? `, ${byWonder} beslist door een wonder` : ''}), gemiddeld ${mins.toFixed(1)} minuten per partij; ${(secs / 60).toFixed(1)} minuten gerekend.`);
  L.push(off.length ? `\n⚠️ ${off.length} combinatie(s) buiten 40–60%: ${off.map(([a, b]) => `${a}–${b} ${pct(M[a][b].w / M[a][b].n)}`).join(', ')}.` : '\n✅ Alle combinaties binnen 40–60%.');
  return L.join('\n');
}

// what each faction trains, builds and casts, per game (--details)
function details(F, FACTIONS, games) {
  const L = ['\n## Per volk, per partij\n'];
  for (const f of F) {
    const tr = {}, cs = {}, bt = {}, hs = {};
    let n = 0;
    for (const g of games) g.facs.forEach((x, p) => {
      if (x !== f) return;
      n++;
      for (const [k, v] of Object.entries(g.trained[p])) tr[k] = (tr[k] || 0) + v;
      for (const [k, v] of Object.entries(g.casts[p])) cs[k] = (cs[k] || 0) + v;
      for (const [k, v] of Object.entries(g.built[p])) bt[k] = (bt[k] || 0) + v;
      const nh = g.heroes[p].length; hs[nh] = (hs[nh] || 0) + 1;
    });
    if (!n) continue;
    const per = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${(v / n).toFixed(1)}`).join(', ') || '–';
    L.push(`**${FACTIONS[f].name || f}** (${n} partijen)`);
    L.push(`- getraind: ${per(tr)}`);
    L.push(`- gebouwd: ${per(bt)}`);
    L.push(`- spreuken: ${per(cs)}`);
    L.push(`- helden aan het eind: ${Object.entries(hs).map(([k, v]) => `${k}: ${pct(v / n)}`).join(', ')}\n`);
  }
  return L.join('\n');
}

if (!process.env.BALANS_WORKER) await main();
