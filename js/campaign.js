// De Kronieken van Ember (#60, docs/campagne.md): which missions of the campaign you have won, and on which
// difficulty. Kept in localStorage under ww_campaign; a mission opens once the one before it is won.
import { CAMPAIGN, MISSIONS } from './missions/index.js';

const KEY = 'ww_campaign';
const RANK = { easy: 1, normal: 2, hard: 3 };

// the acts, with the missions still to come as names only
export const ACTS = [
  { n: 1, title: 'De Vonk', missions: ['m1', 'm2', 'm3'] },
  { n: 2, title: 'Het Pact van Vijf', missions: ['m4', 'm5', 'm6'], soon: ['Het Woudpact', 'Het Hof in de Schemer', 'Tij tegen Tij'] },
  { n: 3, title: 'De Vale Kroon', missions: ['m7', 'm8', 'm9'], soon: ['Onder de Askam', 'Asvleugels Nest', 'Kroning'] },
];

// store: anything with getItem/setItem (localStorage in the game, a Map-like stub in the tests)
export function loadProgress(store) {
  try {
    const p = JSON.parse(store.getItem(KEY) || 'null');
    if (p && p.v === 1 && p.done && typeof p.done === 'object') {
      const done = {};
      for (const [id, d] of Object.entries(p.done)) if (MISSIONS[id] && RANK[d]) done[id] = d; // (nothing unknown survives)
      return { v: 1, done };
    }
  } catch (e) { /* a broken save: start again */ }
  return { v: 1, done: {} };
}

// a mission won: remember it, on the best difficulty it was ever won on. Returns the new progress.
export function markWon(store, id, diff) {
  const p = loadProgress(store);
  if (!CAMPAIGN.includes(id) || !RANK[diff]) return p;
  if (!p.done[id] || RANK[diff] > RANK[p.done[id]]) p.done[id] = diff;
  try { store.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode: only for now */ }
  return p;
}

// open: the first mission, and every mission whose predecessor was won (all of them with ?proef)
export const isOpen = (p, id, all = false) => {
  const k = CAMPAIGN.indexOf(id);
  return k >= 0 && (all || k === 0 || !!p.done[CAMPAIGN[k - 1]]);
};
// the mission after this one, or null at the end of what is there so far
export const nextMission = (id) => { const k = CAMPAIGN.indexOf(id); return k >= 0 && k + 1 < CAMPAIGN.length ? CAMPAIGN[k + 1] : null; };
// where to go on: the first open mission not yet won (else the last one)
export const current = (p, all = false) => CAMPAIGN.find((id) => isOpen(p, id, all) && !p.done[id]) || CAMPAIGN[CAMPAIGN.length - 1];
