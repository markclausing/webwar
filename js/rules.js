// Shared rules used by the authoritative sim and by clients (placement preview etc.)
import { BUILDINGS, UPGRADES, UNITS, ABILITIES, HERO_MAX_LEVEL, NEUTRAL } from './config.js';
import { FACTIONS } from './factions/index.js';
import { hypot, powLn } from './dmath.js';

// Ring rule (Het Maanhof): most buildings must stand near one of the owner's finished ring anchors.
// De Getijdenkust (#56): at the coast, i.e. near water or near one of their finished net huts (its fish pond); `gap`:
// measured from footprint to footprint, in cells, instead of from centre to centre.
export function ringRule(type) {
  const d = BUILDINGS[type], F = d && FACTIONS[d.faction];
  const R = F && F.ringBuild;
  return R && !R.free.includes(type) ? R : null;
}
export function inRing(R, cx, cz, entities, pid, map = null, size = 0) {
  if (R.water !== undefined && map && map.water && coastGap(map, cx, cz, size) <= R.water) return true;
  for (const e of entities) {
    if (e.kind === 'building' && e.owner === pid && !e.removed && e.progress >= 1 && R.anchors.includes(e.type) &&
        (R.gap ? fpGap(e.fp, footprint(size, cx, cz)) : hypot(e.x - cx, e.z - cz)) <= R.radius) return true;
  }
  return false;
}
// Tunnels (Het Smidsvolk, #58): an entrance only near a gold mine and never near an opponent's building
export function tunnelRule(type) {
  const d = BUILDINGS[type], F = d && d.nearMine && FACTIONS[d.faction];
  return (F && F.tunnels) || null;
}
// why a tunnel entrance cannot stand here ('' = it can); `foe(owner)`: is that owner an opponent
export function tunnelBlock(T, fp, entities, foe) {
  let mine = false;
  for (const e of entities) {
    if (e.removed) continue;
    if (e.kind === 'mine' && fpGap(e.fp, fp) <= T.mine) mine = true;
    else if (e.kind === 'building' && foe(e.owner) && fpGap(e.fp, fp) < T.enemy) return 'enemy';
  }
  return mine ? '' : 'mine';
}
// Wonders (#59): why this player cannot start one ('' = they can); `W`: the sim or a guest's mirror
export function wonderBlock(W, pid) {
  if (!W.wonders) return 'Wonderen staan uit in deze partij.';
  if (W.list.some((e) => e.kind === 'building' && e.owner === pid && e.d.wonder && !e.removed)) return 'Je hebt al een wonder: hoogstens één tegelijk.';
  return '';
}
// what to tell the player when a building cannot stand somewhere
export function placeMsg(type, reason) {
  if (reason === 'ring') return ringRule(type).msg;
  if (reason === 'ley') return 'Een leytoren kan alleen op een vrij knooppunt van een leylijn staan.';
  const T = tunnelRule(type);
  if (reason === 'mine') return `Een tunnelingang kan alleen binnen ${T.mine} cellen van een goudmijn staan.`;
  if (reason === 'enemy') return `Te dicht bij de vijand: een tunnelingang staat minstens ${T.enemy} cellen van een vijandelijk gebouw.`;
  return 'Kan hier niet bouwen.';
}
// the number of free cells between two footprints (0: they touch)
function fpGap(a, b) {
  const dx = Math.max(a.ox - (b.ox + b.w), b.ox - (a.ox + a.w), 0), dz = Math.max(a.oz - (b.oz + b.h), b.oz - (a.oz + a.h), 0);
  return Math.max(dx, dz);
}
// the number of dry cells between a footprint and the nearest water (0: it touches the water), from a distance field
// that is made once per map
const COAST = new WeakMap();
export function coastGap(map, cx, cz, size) {
  let D = COAST.get(map);
  if (!D) {
    const N = map.size, W = map.water;
    D = new Uint16Array(N * N).fill(65535);
    const q = [];
    for (let k = 0; k < N * N; k++) if (W[k]) { D[k] = 0; q.push(k); }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % N, j = (k / N) | 0, d = D[k] + 1;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const nk = nj * N + ni;
        if (D[nk] > d) { D[nk] = d; q.push(nk); }
      }
    }
    COAST.set(map, D);
  }
  const fp = footprint(size, cx, cz), N = map.size;
  let best = 65535;
  for (let j = fp.oz; j < fp.oz + fp.h; j++) for (let i = fp.ox; i < fp.ox + fp.w; i++) {
    if (i >= 0 && j >= 0 && i < N && j < N && D[j * N + i] < best) best = D[j * N + i];
  }
  return best - 1;
}

export function footprint(size, cx, cz) {
  const ox = Math.round(cx - size / 2), oz = Math.round(cz - size / 2);
  return { ox, oz, w: size, h: size, cx: ox + size / 2, cz: oz + size / 2 };
}

export function snapBuilding(type, x, z, map = null) {
  // a ley tower jumps onto the nearest ley node
  if (BUILDINGS[type].ley && map && map.ley) {
    const n = nearestNode(map, x, z, 4);
    if (n) return { x: n.x, z: n.z };
  }
  const fp = footprint(BUILDINGS[type].size, x, z);
  return { x: fp.cx, z: fp.cz };
}
export function nearestNode(map, x, z, maxD = Infinity) {
  let best = null, bd = maxD;
  for (const n of (map.ley && map.ley.nodes) || []) { const d = hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } }
  return best;
}

// Returns {ok, cells:[bool]} for a building footprint on a grid. `foe(owner)` (for a tunnel entrance): is that owner an
// opponent (teams: an ally is not)
export function placementCheck(grid, type, cx, cz, entities = null, pid = -1, map = null, foe = null) {
  const size = BUILDINGS[type].size;
  const fp = footprint(size, cx, cz);
  // a ley tower only on a ley node
  if (BUILDINGS[type].ley && map && !((map.ley && map.ley.nodes) || []).some((n) => n.x === fp.cx && n.z === fp.cz)) {
    return { ok: false, cells: new Array(size * size).fill(false), fp, reason: 'ley' };
  }
  const cells = [];
  let ok = true;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const free = !grid.blocked(fp.ox + i, fp.oz + j);
    cells.push(free);
    if (!free) ok = false;
  }
  // ring factions: only near one of your own rings
  let reason = ok ? '' : 'blocked';
  const R = ringRule(type);
  if (ok && R && entities && pid >= 0 && !inRing(R, fp.cx, fp.cz, entities, pid, map, size)) { ok = false; reason = 'ring'; }
  const T = tunnelRule(type);
  if (ok && T && entities && pid >= 0) {
    const why = tunnelBlock(T, fp, entities, foe || ((o) => o !== pid && isPlayer(o)));
    if (why) { ok = false; reason = why; }
  }
  // enemy units standing on the footprint block placement
  if (ok && entities) {
    for (const e of entities) {
      if (e.kind !== 'unit' || e.dead || e.inside || e.owner === pid) continue;
      if (e.x > fp.ox - 0.3 && e.x < fp.ox + size + 0.3 && e.z > fp.oz - 0.3 && e.z < fp.oz + size + 0.3) { ok = false; reason = 'units'; break; }
    }
  }
  return { ok, cells, fp, reason };
}

// Trees within r cells of a footprint, counted on the grid (2 = a tree): Woudherstel of De Woudclans.
// Works on the sim's grid and on a guest's (the info panel shows the count).
export function treesNear(grid, fp, r) {
  const N = grid.N;
  let n = 0;
  for (let j = Math.max(0, fp.oz - r); j < Math.min(N, fp.oz + fp.h + r); j++) {
    for (let i = Math.max(0, fp.ox - r); i < Math.min(N, fp.ox + fp.w + r); i++) if (grid.b[j * N + i] === 2) n++;
  }
  return n;
}
export function rectDist(x, z, fp) {
  const dx = Math.max(fp.ox - x, 0, x - (fp.ox + fp.w));
  const dz = Math.max(fp.oz - z, 0, z - (fp.oz + fp.h));
  return hypot(dx, dz);
}

// a real player (not the neutral creeps, not a mine or the merchant)
export const isPlayer = (o) => o >= 0 && o !== NEUTRAL;
// seats (0, 1, 2, 3: the start positions of a map) and player ids (0, 1, 3, 4: id 2 is neutral)
export const seatPid = (s) => (s < NEUTRAL ? s : s + 1);
export const pidSeat = (p) => (p < NEUTRAL ? p : p - 1);

export function isEnemy(a, b) {
  return a !== b && a >= 0 && b >= 0;
}
// Teams: players with the same team are allies. A player without a team (the neutral creeps) is only allied with itself.
// `players` is the world's player list (Sim or Mirror); worlds call these through their own isEnemy/allied methods.
export function allied(players, a, b) {
  if (a === b) return true;
  const A = players[a], B = players[b];
  return !!(A && B && A.team != null && A.team === B.team);
}
export const hostile = (players, a, b) => isEnemy(a, b) && !allied(players, a, b);

const LN_094 = -0.06187540371808753; // Math.log(0.94), written out: Math.log may differ in the last bit between browsers
export function armorReduction(a) {
  return a >= 0 ? (a * 0.06) / (1 + 0.06 * a) : -(1 - powLn(0.94, LN_094, -a));
}

// Why the player cannot train another one of this unit (null = they can): a unit with `max` (the Kraken) is there at
// most that many times, counting the ones in a queue. Works on a Sim and a Mirror.
export function capBlock(world, pid, type) {
  const d = UNITS[type];
  if (!d || !d.max) return null;
  let n = 0;
  for (const e of world.list) {
    if (e.removed || e.owner !== pid) continue;
    if (e.kind === 'unit' && e.type === type && !e.dead) n++;
    else if (e.kind === 'building' && e.queue) for (const q of e.queue) if (q.type === type) n++;
  }
  return n >= d.max ? (d.max === 1 ? `Je hebt al een ${d.name}: hoogstens één tegelijk.` : `Hoogstens ${d.max} tegelijk.`) : null;
}

// Does the player own a finished building of this type (or one it was upgraded into, e.g. a Kasteel counts as a Burcht)?
export function hasBuilding(list, pid, type) {
  for (const e of list) {
    if (e.kind !== 'building' || e.owner !== pid || e.removed || e.progress < 1) continue;
    for (let t = e.type; t; t = BUILDINGS[t] && BUILDINGS[t].upgradeOf) if (t === type) return true;
  }
  return false;
}
function queuedAnywhere(list, pid, fn) {
  for (const e of list) if (e.kind === 'building' && e.owner === pid && !e.removed && e.queue && e.queue.some(fn)) return true;
  return false;
}
// Why a research cannot start right now (null = it can). Used by the sim and the HUD; `world` is a Sim or a Mirror.
export function researchBlock(world, pid, b, key) {
  const U = UPGRADES[key], P = world.players[pid];
  if (!U || !b.d.researches || !b.d.researches.includes(key)) return 'Kan hier niet.';
  const L = U.levels[(P.up && P.up[key]) || 0];
  if (!L) return 'Al volledig onderzocht.';
  if (queuedAnywhere(world.list, pid, (q) => q.type === 'research' && q.key === key)) return 'Wordt al onderzocht.';
  if (L.requires && !hasBuilding(world.list, pid, L.requires)) return `Vereist een ${BUILDINGS[L.requires].name}.`;
  if (P.gold < L.cost.gold) return 'Niet genoeg goud.';
  if (P.lumber < L.cost.lumber) return 'Niet genoeg hout.';
  return null;
}
export function morphBlock(world, pid, b) {
  const to = b.d.upgradeTo, P = world.players[pid];
  if (!to) return 'Kan hier niet.';
  if (b.queue.some((q) => q.type === 'morph')) return 'Wordt al uitgebreid.';
  const d = BUILDINGS[to];
  if (P.gold < d.cost.gold) return 'Niet genoeg goud.';
  if (P.lumber < d.cost.lumber) return 'Niet genoeg hout.';
  return null;
}
// Extra damage (a fraction) and armor that a player's researched upgrades give a unit type.
// Only soldiers profit: heroes, workers and creeps do not.
export function upBonus(P, d) {
  const out = { dmg: 0, armor: 0 };
  if (!d || d.hero || d.worker || d.creep || !P || !P.up) return out;
  for (const k in P.up) {
    const U = UPGRADES[k];
    if (!U || U.faction !== d.faction) continue;
    out.dmg += (U.dmg || 0) * P.up[k];
    out.armor += (U.armor || 0) * P.up[k];
  }
  return out;
}

// A spell value for a spell level: a number, a list per level, or a function of the level.
export function spellVal(v, level) {
  if (typeof v === 'function') return v(level);
  if (Array.isArray(v)) return v[Math.max(0, Math.min(level, v.length) - 1)];
  return v;
}

// Spells a unit can cast by itself (World.spellPlan picks the moment and the target), with when they go.
// Maanpoort is never automatic: only the player knows where the army should go.
export const AUTO_WHEN = {
  heal: 'op de meest gewonde eigen eenheid in de buurt',
  slow: 'op de waardevolste vijand die nog niet vertraagd is',
  stunNova: 'zodra er vijanden vlak bij de held staan', blindNova: 'zodra er vijanden vlak bij de held staan',
  healNova: 'als eenheden om de held heen flink gewond zijn',
  buffNova: 'in een gevecht, met eigen eenheden om de held heen', massIllusion: 'in een groot gevecht, met eigen soldaten om de held heen',
  illusion: 'als er vijanden in de buurt zijn',
  bolt: 'op de waardevolste vijand binnen bereik', root: 'op de waardevolste vijand binnen bereik',
  meteor: 'op een groep vijanden', rain: 'op een groep vijanden', sleepNova: 'op een groep vijanden',
  sky: 'in een gevecht als het moment gunstig is',
  veil: 'als je de gewonde held terugtrekt',
  recall: 'als de held bijna dood is, ver van huis (neemt eenheden in de buurt mee)',
  tame: 'op een verzwakt beest binnen bereik',
  rallyNova: 'als er bij de toren gevochten wordt, met eigen eenheden in de buurt',
  thicket: 'onder een groep vijanden die eraan komt of wegloopt',
  sleepwalk: 'op een groep vijanden die nog niet slaapwandelt',
  rush: 'op de grootste groep vlak bij de held; verder weg alleen waar je eigen soldaten al vechten',
  herd: 'langs een groep vijanden',
  swarm: 'op een groep vijanden',
  growth: 'als eenheden om de held heen gewond zijn, in een gevecht',
  awaken: 'in een groot gevecht, met bomen om de held heen',
  net: 'op de waardevolste vijand binnen bereik (het liefst een vlieger)',
  hunt: 'in een gevecht, met vijanden om de held heen',
  song: 'als er twee of meer eigen eenheden in de buurt gewond zijn',
  wave: 'als er drie of meer vijanden voor de held staan',
  bubble: 'in een gevecht, als drie eigen soldaten om de held heen nog geen bubbel hebben',
  maelstrom: 'op een groep vijanden',
  flood: 'op een groep vijanden waar je eigen eenheden vechten',
  lure: 'op een groep vijanden die nog niet gelokt is, met eigen soldaten om de koningin heen',
  tentacles: 'op een groep vijanden',
  temper: 'in een gevecht, als twee of meer eigen strijders in de buurt nog koude wapens hebben',
  fissure: 'als er drie of meer vijanden op een rij voor de held staan',
  forge: 'in een gevecht, met drie of meer eigen soldaten om de held heen',
  eruption: 'op een groep van vijf of meer vijanden',
  smoke: 'op drie of meer vijanden die schieten',
  quake: 'op twee of meer vijandelijke gebouwen, of op een groep van zes vijanden',
  burrow: 'als de held het zwaar heeft: naar een ingang ver van de vijand',
};
// starts switched off: Teleport takes the army along, so the player turns it on deliberately
const AUTO_OFF = new Set(['recall', 'burrow']); // (moving the army away is the player's choice)
export function autoSpells(d) {
  const ks = (d.abilities || []).filter((k) => ABILITIES[k] && AUTO_WHEN[ABILITIES[k].effect]);
  if (d.hero) ks.push('tame');
  return ks;
}
export function autoDefault(key) { return !AUTO_OFF.has(ABILITIES[key].effect); }
// Hero spells: level 1 from hero level 1, level 2 from 3, level 3 from 5; an ultimate from level 6.
export function learnLevelNeeded(A, next) { return A.ult ? HERO_MAX_LEVEL : next * 2 - 1; }
// Why a hero cannot learn this spell now (null = it can). `u` is the hero unit; works on a Sim and a Mirror.
export function learnBlock(world, u, key) {
  const A = ABILITIES[key], R = world.players[u.owner].heroes[u.type];
  if (!A || !(u.d.abilities || []).includes(key) || !R) return 'Kan niet.';
  const cur = (u.skill && u.skill[key]) || 0, max = A.ult ? 1 : A.levels || 1;
  if (cur >= max) return 'Al op het hoogste niveau.';
  if (!(R.pts > 0)) return 'Geen spreukpunten over: je held krijgt er één per niveau.';
  const need = learnLevelNeeded(A, cur + 1);
  if (u.level < need) return `Vereist heldniveau ${need}.`;
  return null;
}
// heroes the player has (alive or fallen) plus heroes being called up at an altar
function heroCount(world, pid) {
  let n = Object.keys(world.players[pid].heroes || {}).length;
  for (const e of world.list) if (e.kind === 'building' && e.owner === pid && !e.removed && e.queue) n += e.queue.filter((q) => UNITS[q.type] && UNITS[q.type].hero).length;
  return n;
}
// what the next hero from the altar costs (the second and third differ)
export function heroCost(world, pid) {
  const F = FACTIONS[world.players[pid].faction];
  const n = heroCount(world, pid);
  return (F.heroCost || [])[Math.max(0, n - 1)] || null;
}
export function heroBlock(world, pid, type) {
  const P = world.players[pid];
  if (P.heroes && P.heroes[type]) return 'Deze held heb je al.';
  for (const e of world.list) if (e.kind === 'building' && e.owner === pid && !e.removed && e.queue && e.queue.some((q) => q.type === type)) return 'Deze held wordt al opgeroepen.';
  const c = heroCost(world, pid);
  if (!c) return 'Je hebt al drie helden.';
  if (c.requires && !hasBuilding(world.list, pid, c.requires)) return `Vereist een ${BUILDINGS[c.requires].name}.`;
  if (P.gold < c.gold) return 'Niet genoeg goud.';
  if (P.lumber < (c.lumber || 0)) return 'Niet genoeg hout.';
  return null;
}
