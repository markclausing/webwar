// Shared rules used by the authoritative sim and by clients (placement preview etc.)
import { BUILDINGS, UPGRADES, UNITS, ABILITIES, HERO_MAX_LEVEL, NEUTRAL } from './config.js';
import { FACTIONS } from './factions/index.js';
import { hypot, powLn } from './dmath.js';

// Ring rule (Het Maanhof): most buildings must stand near one of the owner's finished ring anchors.
export function ringRule(type) {
  const d = BUILDINGS[type], F = d && FACTIONS[d.faction];
  const R = F && F.ringBuild;
  return R && !R.free.includes(type) ? R : null;
}
export function inRing(R, cx, cz, entities, pid) {
  for (const e of entities) {
    if (e.kind === 'building' && e.owner === pid && !e.removed && e.progress >= 1 && R.anchors.includes(e.type) &&
        hypot(e.x - cx, e.z - cz) <= R.radius) return true;
  }
  return false;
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

// Returns {ok, cells:[bool]} for a building footprint on a grid.
export function placementCheck(grid, type, cx, cz, entities = null, pid = -1, map = null) {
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
  if (ok && R && entities && pid >= 0 && !inRing(R, fp.cx, fp.cz, entities, pid)) { ok = false; reason = 'ring'; }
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
};
// starts switched off: Teleport takes the army along, so the player turns it on deliberately
const AUTO_OFF = new Set(['recall']);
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
