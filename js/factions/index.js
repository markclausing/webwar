// All factions. Adding a faction = a data file here plus its models (js/gfx/models.js).
import { KONINKRIJK } from './koninkrijk.js';
import { MAANHOF } from './maanhof.js';
import { WOUDCLANS } from './woudclans.js';
import { GETIJDENKUST } from './getijdenkust.js';
import { SMIDSVOLK } from './smidsvolk.js';

export const FACTIONS = { koninkrijk: KONINKRIJK, maanhof: MAANHOF, woudclans: WOUDCLANS, getijdenkust: GETIJDENKUST, smidsvolk: SMIDSVOLK };
// A faction still being built (`wip`) is in the game data (its units, models and portraits), but nobody can
// choose it yet: it is not in the menus, a random pick skips it, and asking for it gives the default faction.
// a faction still being built (`wip`) can be played, but the menus and the random pick leave it out
// unless the page was opened with ?proef (a preview)
export const FACTION_IDS = Object.keys(FACTIONS).filter((id) => !FACTIONS[id].wip);
export const previewIds = () => Object.keys(FACTIONS);
export const DEFAULT_FACTION = 'koninkrijk';
export const factionOf = (id) => FACTIONS[id] || FACTIONS[DEFAULT_FACTION];
