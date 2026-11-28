// All playable factions. Adding a faction = a data file here plus its models (js/gfx/models.js).
import { KONINKRIJK } from './koninkrijk.js';
import { MAANHOF } from './maanhof.js';

export const FACTIONS = { koninkrijk: KONINKRIJK, maanhof: MAANHOF };
export const FACTION_IDS = Object.keys(FACTIONS);
export const DEFAULT_FACTION = 'koninkrijk';
export const factionOf = (id) => FACTIONS[id] || FACTIONS[DEFAULT_FACTION];
