// HUD: resources, command card, info panel, minimap, messages.
import { UNITS, BUILDINGS, MINE, ABILITIES, UPGRADES, HERO_XP, HERO_MAX_LEVEL, REVIVE, DAY_LENGTH, PLAYER_CSS, ITEMS, MERCHANT, TOLL, WELL, DRAGON_EGG } from './config.js';
import { nextFullMoon, dayIndex, bloomLeft, nextBloom } from './daynight.js';
import { landscapeOf } from './landscapes.js';
import { factionOf } from './factions/index.js';
import { researchBlock, morphBlock, upBonus, learnBlock, heroBlock, heroCost, learnLevelNeeded, rectDist, hasBuilding, AUTO_WHEN, treesNear, capBlock, wonderBlock } from './rules.js';
import { clamp, escapeHtml } from './util.js';
import { access, SHAPE, shapePath, neutralCss } from './access.js';

const $ = (id) => document.getElementById(id);
const HOTKEYS = 'QWERASDFZXCV';

const SVG = {
  move: '<svg viewBox="0 0 24 24"><path d="M12 2l4 5h-3v4h4V8l5 4-5 4v-3h-4v4h3l-4 5-4-5h3v-4H7v3l-5-4 5-4v3h4V7H8z" fill="#9ef08a" stroke="#1d4a12" stroke-width=".8"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" fill="#d8392b" stroke="#4a0d08"/><rect x="6" y="10.5" width="12" height="3" fill="#fff"/></svg>',
  patrol: '<svg viewBox="0 0 24 24"><path d="M4 9h13l-3-3M20 15H7l3 3" stroke="#ffd34d" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4" cy="9" r="2" fill="#9ef08a"/><circle cx="20" cy="15" r="2" fill="#9ef08a"/></svg>',
  hold: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#6aa0ff" stroke="#122b5a"/><path d="M12 6v12M8 10h8" stroke="#fff" stroke-width="2"/></svg>',
  attack: '<svg viewBox="0 0 24 24"><path d="M3 21l3-1 11-11 1-4-4 1L3 17z" fill="#e6edf5" stroke="#38404a"/><path d="M3 21l3-3M7 15l2 2" stroke="#c9952e" stroke-width="2"/><path d="M21 21l-3-1-6-6 2-2 6 6z" fill="#e6edf5" stroke="#38404a"/></svg>',
  gather: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9" stroke="#9a6a35" stroke-width="2.6" stroke-linecap="round"/><path d="M11 4c4 0 8 3 9 8-3-3-6-4-9-4z" fill="#b9c2cc" stroke="#4a525c"/><circle cx="18" cy="19" r="3" fill="#ffd03c" stroke="#8a5a0c"/></svg>',
  ret: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9H4z" fill="#c9b48a" stroke="#4a3a20"/><path d="M12 11v7M9 15l3 3 3-3" stroke="#2a6a1a" stroke-width="2" fill="none"/></svg>',
  build: '<svg viewBox="0 0 24 24"><path d="M14 3l7 7-3 3-7-7z" fill="#b9c2cc" stroke="#38404a"/><path d="M12 8L3 19l2 2 11-9" fill="#9a6a35" stroke="#4a2a10"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M10 5L3 12l7 7v-4h7a4 4 0 000-8h-7z" fill="#e8d9b4" stroke="#4a3a20"/></svg>',
  cancel: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="#ff5a46" stroke-width="3.4" stroke-linecap="round"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6" stroke="#6dff6d" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rally: '<svg viewBox="0 0 24 24"><path d="M6 22V3" stroke="#7a5230" stroke-width="2"/><path d="M6 4h12l-3 4 3 4H6z" fill="#3d7bff" stroke="#10285a"/></svg>',
  slam: '<svg viewBox="0 0 24 24"><circle cx="12" cy="17" r="6" fill="none" stroke="#ffd36a" stroke-width="1.6" stroke-dasharray="2 2"/><path d="M12 4v9" stroke="#7a5230" stroke-width="2.6"/><rect x="7" y="2" width="10" height="5" rx="1" fill="#9aa4b0" stroke="#38404a"/><path d="M4 20l3-2M20 20l-3-2M12 23v-2" stroke="#ffe7a0" stroke-width="1.6"/></svg>',
  mirror: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="11" rx="6" ry="8" fill="#cfe6ff" stroke="#9aa0b4" stroke-width="2"/><path d="M9 7l3 3M10 13l4-4" stroke="#fff" stroke-width="1.4"/><path d="M12 19v4M9 23h6" stroke="#9aa0b4" stroke-width="2"/><circle cx="4" cy="9" r="2" fill="#b99ae0" opacity=".7"/><circle cx="20" cy="9" r="2" fill="#b99ae0" opacity=".7"/></svg>',
  starfall: '<svg viewBox="0 0 24 24"><path d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6z" fill="#fff0a8" stroke="#c9952e" stroke-width=".8"/><path d="M5 14l-2 5M9 15l-1 6M16 15l1 6M20 14l2 5" stroke="#cfe6ff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  moonwell: '<svg viewBox="0 0 24 24"><path d="M5 15h14l-2 6H7z" fill="#9aa0b4" stroke="#4b2f73"/><ellipse cx="12" cy="15" rx="7" ry="2" fill="#cfe6ff"/><path d="M12 3v8M8 7l4 4 4-4" stroke="#fff0a8" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M10 12v-2M14 12v-2" stroke="#3aa83a" stroke-width="2"/></svg>',
  veil: '<svg viewBox="0 0 24 24"><path d="M3 18C6 8 9 4 12 4s6 4 9 14c-3-2-6-2-9 0-3-2-6-2-9 0z" fill="#7b4fb5" opacity=".75" stroke="#d8c8ff"/><circle cx="12" cy="11" r="2" fill="#fff0a8"/></svg>',
  moongate: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="8" ry="9" fill="none" stroke="#cfe6ff" stroke-width="2.4"/><ellipse cx="12" cy="13" rx="4.5" ry="6" fill="#4b2f73" stroke="#b99ae0"/><path d="M14 6a5 5 0 1 0 3 6 4 4 0 1 1-3-6z" fill="#fff0a8"/></svg>',
  moonpath: '<svg viewBox="0 0 24 24"><circle cx="5" cy="18" r="3.4" fill="none" stroke="#b99ae0" stroke-width="2"/><circle cx="19" cy="6" r="3.4" fill="none" stroke="#b99ae0" stroke-width="2"/><path d="M7.5 15.5Q12 6 16.5 8.5" fill="none" stroke="#cfe6ff" stroke-width="2" stroke-dasharray="2 2"/><path d="M15 6l2 2.5-3 .5" fill="#cfe6ff"/></svg>',
  bless: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#fff3a0" stroke="#c9952e"/><g stroke="#ffe37a" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></g><path d="M12 9v6M9 12h6" stroke="#3aa83a" stroke-width="2.2"/></svg>',
  upW: '<svg viewBox="0 0 24 24"><path d="M5 19L16 8l1-4-4 1L2 16z" fill="#e6edf5" stroke="#38404a"/><path d="M3 21l3-3M6 14l4 4" stroke="#c9952e" stroke-width="2.2"/><path d="M19 13l1 2.4 2.4 1-2.4 1L19 20l-1-2.6-2.4-1 2.4-1z" fill="#fff6a8"/></svg>',
  upA: '<svg viewBox="0 0 24 24"><path d="M11 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#c4ccd8" stroke="#38404a"/><path d="M11 5v14M6 9h10" stroke="#7d8796" stroke-width="1.6"/><circle cx="18.5" cy="18.5" r="4.2" fill="#3aa83a" stroke="#123a12"/><path d="M18.5 16v5M16 18.5h5" stroke="#fff" stroke-width="1.8"/></svg>',
  // De Woudclans: the druid's Levenssap (a drop of green sap on a leaf) and Kreupelhout (thorny canes with berries)
  sap: '<svg viewBox="0 0 24 24"><path d="M4 20c2-9 8-14 16-15-1 8-6 14-15 15z" fill="#7fae4a" stroke="#3f5a2a" stroke-width="1.2"/><path d="M5 19L15 9" stroke="#3f5a2a" stroke-width="1.2"/><path d="M15 3c2 3 3.5 5 3.5 6.5a3.5 3.5 0 01-7 0C11.5 8 13 6 15 3z" fill="#c8f08a" stroke="#4f7a2a" stroke-width="1.1"/></svg>',
  thicket: '<svg viewBox="0 0 24 24"><path d="M2 21h20" stroke="#5a4128" stroke-width="1.6"/><path d="M5 21C5 13 9 8 14 6M10 21c0-6 3-9 8-11M15 21c1-4 3-6 6-6" fill="none" stroke="#6b2f3a" stroke-width="2" stroke-linecap="round"/><g fill="#d8c8a0"><path d="M7.5 13.5l-2-.6 1.6-1.3zM12 8.5l-1.4-1.6 2-.4zM13.5 14.5l-1.8-1 1.9-.8zM18.5 15.8l-1-1.8 2-.1z"/></g><g fill="#2a1830" stroke="#7b2a4a" stroke-width=".6"><circle cx="14.5" cy="6" r="1.6"/><circle cx="18.6" cy="9.8" r="1.6"/><circle cx="21" cy="15" r="1.4"/></g><path d="M5 17c-2-1-3-3-2-5 2 0 3 2 2 5zM11 13c1-2 3-3 5-2-1 2-3 3-5 2z" fill="#5d7a3a"/></svg>',
  // De Woudclans' magic (#42)
  bearform: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5" fill="#6b4a30" stroke="#2a1c12" stroke-width="1.2"/><circle cx="6" cy="6.5" r="2.6" fill="#6b4a30" stroke="#2a1c12"/><circle cx="18" cy="6.5" r="2.6" fill="#6b4a30" stroke="#2a1c12"/><ellipse cx="12" cy="16" rx="3.6" ry="2.8" fill="#c4ab86"/><circle cx="12" cy="14.8" r="1.2" fill="#1c1410"/><circle cx="9" cy="11" r="1" fill="#1c1410"/><circle cx="15" cy="11" r="1" fill="#1c1410"/><path d="M7 4l-1-3M17 4l1-3" stroke="#eadfc4" stroke-width="1.4" stroke-linecap="round"/></svg>',
  owlform: '<svg viewBox="0 0 24 24"><path d="M4 9c0-4 3-6 8-6s8 2 8 6v6c0 4-3 7-8 7s-8-3-8-7z" fill="#f4f0e6" stroke="#8a7a62" stroke-width="1.2"/><path d="M5 4l2 3M19 4l-2 3" stroke="#8a7a62" stroke-width="1.6" stroke-linecap="round"/><circle cx="8.6" cy="10" r="2.6" fill="#e8a830" stroke="#6a5a44"/><circle cx="15.4" cy="10" r="2.6" fill="#e8a830" stroke="#6a5a44"/><circle cx="8.6" cy="10" r="1.1" fill="#111"/><circle cx="15.4" cy="10" r="1.1" fill="#111"/><path d="M12 12l-1.3 2.4h2.6z" fill="#5a4a34"/><path d="M8 17l1 .8M12 18l0 1M16 17l-1 .8" stroke="#6a5a44" stroke-width="1"/></svg>',
  humanform: '<svg viewBox="0 0 24 24"><path d="M6 22l2-10h8l2 10z" fill="#3f5a2a" stroke="#1d2a12"/><circle cx="12" cy="8" r="3.4" fill="#e6ad7c" stroke="#7a5030"/><path d="M10 10.5l2 6 2-6z" fill="#f2efe6"/><path d="M9 5l-2-3M15 5l2-3M8 3l-2 0M16 3l2 0" stroke="#eadfc4" stroke-width="1.3" stroke-linecap="round"/><path d="M19 22V6" stroke="#6b4a2e" stroke-width="1.6"/><circle cx="19" cy="5" r="1.6" fill="#c8f07a"/></svg>',
  spores: '<svg viewBox="0 0 24 24"><path d="M3 11c0-5 4-8 9-8s9 3 9 8z" fill="#b8343a" stroke="#5a1418" stroke-width="1.2"/><path d="M10 11h4v9h-4z" fill="#e8dcc0" stroke="#8a7a52"/><circle cx="8" cy="7.5" r="1.2" fill="#f4efe2"/><circle cx="13" cy="5.5" r="1.1" fill="#f4efe2"/><circle cx="17" cy="8" r="1.2" fill="#f4efe2"/><g fill="#d8f07a" opacity=".9"><circle cx="4" cy="15" r="1.4"/><circle cx="6.5" cy="18.5" r="1"/><circle cx="19" cy="15.5" r="1.4"/><circle cx="17.5" cy="19.5" r="1"/><circle cx="21" cy="19" r=".8"/><circle cx="3" cy="20" r=".8"/></g></svg>',
  rush: '<svg viewBox="0 0 24 24"><path d="M2 8h7M1 12h7M2 16h7" stroke="#e8d9b4" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><ellipse cx="15" cy="13" rx="6.5" ry="4.6" fill="#5a3d28" stroke="#2a1a10"/><circle cx="20" cy="12" r="3" fill="#5a3d28" stroke="#2a1a10"/><path d="M22 13.5c1 0 1.6-.6 1.6-1.6" stroke="#eadfc4" stroke-width="1.4" fill="none"/><circle cx="20.6" cy="10.8" r=".7" fill="#111"/><path d="M11 9l1-3 2 3M15 8.4l1-3 2 3" fill="#3a2618"/><path d="M12 17.5v3M18 17.5v3" stroke="#2a1a10" stroke-width="1.6"/></svg>',
  balm: '<svg viewBox="0 0 24 24"><path d="M12 22C6 18 4 13 6 7c3 2 5 2 6-4 1 6 3 6 6 4 2 6 0 11-6 15z" fill="#7fae4a" stroke="#3f5a2a" stroke-width="1.2"/><path d="M12 9v9M8 13.5h8" stroke="#fff6c8" stroke-width="2.4" stroke-linecap="round"/></svg>',
  herd: '<svg viewBox="0 0 24 24"><g fill="#9ae0a0" stroke="#3a7a48" stroke-width=".9"><ellipse cx="8" cy="7" rx="5" ry="3"/><ellipse cx="16" cy="12" rx="5" ry="3"/><ellipse cx="8" cy="17" rx="5" ry="3"/></g><g fill="#ffffff"><circle cx="12" cy="6.4" r=".8"/><circle cx="20" cy="11.4" r=".8"/><circle cx="12" cy="16.4" r=".8"/></g><path d="M1 4l3 2M1 10l3 1M9 13l3 1M1 15l2 1M1 20l3-1" stroke="#c8ffd0" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></svg>',
  swarm: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="5" ry="6.5" fill="#e8a830" stroke="#6a4a10" stroke-width="1.2"/><path d="M7.4 11h9.2M7 14h10M7.6 17h8.8" stroke="#6a4a10" stroke-width="1.2"/><ellipse cx="12" cy="13" rx="1.6" ry="1.2" fill="#2a1a0a"/><g><ellipse cx="4" cy="5" rx="1.6" ry="1" fill="#ffd23a" stroke="#2a1a0a" stroke-width=".7"/><ellipse cx="19" cy="4" rx="1.6" ry="1" fill="#ffd23a" stroke="#2a1a0a" stroke-width=".7"/><ellipse cx="21" cy="11" rx="1.4" ry=".9" fill="#ffd23a" stroke="#2a1a0a" stroke-width=".7"/><ellipse cx="3" cy="12" rx="1.4" ry=".9" fill="#ffd23a" stroke="#2a1a0a" stroke-width=".7"/></g><path d="M3.6 4l.6-1.2M18.6 3l.6-1.2" stroke="#cfe6ff" stroke-width=".8"/></svg>',
  growth: '<svg viewBox="0 0 24 24"><path d="M12 22v-9" stroke="#6b4a2e" stroke-width="2"/><path d="M12 14C7 14 4 10 4 5c5 0 8 3 8 9zM12 12c0-5 3-8 8-8 0 5-3 8-8 8z" fill="#7fae4a" stroke="#3f5a2a" stroke-width="1.1"/><path d="M5 20h14" stroke="#9fd86a" stroke-width="1.4" stroke-dasharray="2 2"/><path d="M18 16v4M16 18h4" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/></svg>',
  awaken: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="6" fill="#7fae4a" stroke="#3f5a2a" stroke-width="1.1"/><path d="M9 22l1-6h4l1 6" fill="#6b4a2e" stroke="#2a1a0e"/><rect x="9.5" y="10" width="5" height="7" fill="#6b4a2e" stroke="#2a1a0e"/><circle cx="10.8" cy="12.5" r=".9" fill="#ffc040"/><circle cx="13.2" cy="12.5" r=".9" fill="#ffc040"/><path d="M10.5 15h3" stroke="#2a1a0e" stroke-width=".9"/><path d="M9.5 12L5 9M14.5 12l4.5-3" stroke="#6b4a2e" stroke-width="1.4" stroke-linecap="round"/></svg>',
  hawkeye: '<svg viewBox="0 0 24 24"><path d="M2 12C5 7 8.5 5 12 5s7 2 10 7c-3 5-6.5 7-10 7S5 17 2 12z" fill="#fff6c8" stroke="#7a5a3a" stroke-width="1.2"/><circle cx="12" cy="12" r="4.2" fill="#e8a830" stroke="#6a4a10"/><circle cx="12" cy="12" r="2" fill="#111"/><path d="M14 4l4-3 1 3 3-1-2 4" fill="#7a5a3a"/></svg>',
  net: '<svg viewBox="0 0 24 24"><path d="M3 4c6 3 12 3 18 0M3 4l3 17M21 4l-3 17M6 21h12" fill="none" stroke="#c8b088" stroke-width="1.6"/><path d="M4.4 10h15.2M5.3 15.5h13.4M9 4.8l.8 16M15 4.8l-.8 16M12 5v16" stroke="#c8b088" stroke-width="1.1"/><circle cx="3" cy="4" r="1.3" fill="#8a6a48"/><circle cx="21" cy="4" r="1.3" fill="#8a6a48"/></svg>',
  hunt: '<svg viewBox="0 0 24 24"><path d="M3 18l3-8 4-2 2-5 2 4 5 1 2 4-4 1-2 5-4 1z" fill="#7ac8f0" stroke="#2a6898" stroke-width="1.1"/><circle cx="14.6" cy="8.4" r=".9" fill="#fff"/><path d="M1 21l3-2M20 20l3 1M22 16l1-2" stroke="#c8f0ff" stroke-width="1.2" stroke-linecap="round"/></svg>',
  heal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#fff6c8" stroke="#c9952e" stroke-width="1.4"/><path d="M12 6v12M6 12h12" stroke="#3aa83a" stroke-width="3.4" stroke-linecap="round"/></svg>',
  dew: '<svg viewBox="0 0 24 24"><path d="M12 2C9 8 5 11 5 15a7 7 0 0014 0c0-4-4-7-7-13z" fill="#bfe9ff" stroke="#3a7ab8" stroke-width="1.2"/><path d="M12 11v7M8.5 14.5h7" stroke="#3aa83a" stroke-width="2.4" stroke-linecap="round"/><circle cx="9" cy="12" r="1.3" fill="#fff"/></svg>',
  slow: '<svg viewBox="0 0 24 24"><path d="M3 17c3-1 4-6 9-6s6 4 9 3" fill="none" stroke="#b99ae0" stroke-width="2.2" stroke-linecap="round"/><circle cx="17" cy="9" r="5" fill="none" stroke="#7b4fb5" stroke-width="2"/><path d="M17 6.5v2.8l1.8 1.2" stroke="#7b4fb5" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M4 21h16" stroke="#9fe8ff" stroke-width="1.6" stroke-dasharray="2 2"/></svg>',
  sleepdust: '<svg viewBox="0 0 24 24"><path d="M14 3h6l-6 7h6" fill="none" stroke="#e6d2ff" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 9h4l-4 5h4" fill="none" stroke="#b99ae0" stroke-width="1.6" stroke-linejoin="round"/><g fill="#ffd6f5"><circle cx="8" cy="19" r="1.4"/><circle cx="12" cy="16" r="1.1"/><circle cx="15" cy="20" r="1.5"/><circle cx="18" cy="15" r="1"/><circle cx="5" cy="17" r="0.9"/></g></svg>',
  learn: '<svg viewBox="0 0 24 24"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z" fill="#f3e2b0" stroke="#6a4a20"/><path d="M12 6v13" stroke="#6a4a20"/><circle cx="18" cy="6" r="4.5" fill="#3aa83a" stroke="#123a12"/><path d="M18 3.6v4.8M15.6 6h4.8" stroke="#fff" stroke-width="1.8"/></svg>',
  skyhammer: '<svg viewBox="0 0 24 24"><path d="M3 4l3 2M21 4l-3 2M12 1v3" stroke="#ffe7a0" stroke-width="1.6"/><path d="M12 6v12" stroke="#7a5230" stroke-width="2.6"/><rect x="5" y="14" width="14" height="7" rx="1.5" fill="#ffd34d" stroke="#8a5a0c"/><path d="M5 17.5h14" stroke="#8a5a0c"/></svg>',
  fireball: '<svg viewBox="0 0 24 24"><path d="M3 21c2-5 5-8 9-10" stroke="#ff9a2a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="15" cy="9" r="6" fill="#ff7a1a" stroke="#a83a0a"/><circle cx="15" cy="9" r="3.2" fill="#fff0a0"/></svg>',
  recall: '<svg viewBox="0 0 24 24"><path d="M4 12l8-7 8 7v8H4z" fill="#c9b48a" stroke="#4a3a20"/><ellipse cx="12" cy="15" rx="4" ry="5" fill="#9fe8ff" stroke="#2a6ab8"/><path d="M12 11v8M9.5 14l2.5-3 2.5 3" stroke="#fff" stroke-width="1.6" fill="none"/></svg>',
  firerain: '<svg viewBox="0 0 24 24"><path d="M4 8c2-4 6-5 9-3 2-2 6-1 7 2-1 2-3 3-5 3H6C4 10 3 9 4 8z" fill="#5a4a5a"/><g stroke="#ff8a2a" stroke-width="2.2" stroke-linecap="round"><path d="M6 13l-1 4M11 13l-1 5M16 13l-1 4M19 13l-1 3"/></g><circle cx="9" cy="21" r="1.6" fill="#ffd34d"/><circle cx="15" cy="20" r="1.4" fill="#ffd34d"/></svg>',
  fallingstar: '<svg viewBox="0 0 24 24"><path d="M3 3l9 9" stroke="#cfe6ff" stroke-width="2" stroke-linecap="round" opacity=".7"/><path d="M15 9l1.6 4.4 4.4 1.6-4.4 1.6L15 21l-1.6-4.4L9 15l4.4-1.6z" fill="#fff0a8" stroke="#c9952e" stroke-width=".8"/></svg>',
  dawn: '<svg viewBox="0 0 24 24"><path d="M2 17h20" stroke="#ffd34d" stroke-width="2"/><path d="M6 17a6 6 0 0112 0z" fill="#ffd34d" stroke="#c9952e"/><g stroke="#ffe7a0" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v3M5 9l2 2M19 9l-2 2M3 14h2M19 14h2"/></g><path d="M8 21h8" stroke="#7fc0ff" stroke-width="1.6"/></svg>',
  meteor: '<svg viewBox="0 0 24 24"><path d="M2 2l10 10M6 2l7 8M2 6l8 7" stroke="#ffb14a" stroke-width="2" stroke-linecap="round"/><circle cx="15.5" cy="15.5" r="6" fill="#7a4a2a" stroke="#ff7a1a" stroke-width="1.6"/><circle cx="14" cy="14" r="1.5" fill="#4a2a1a"/><circle cx="17.5" cy="17" r="1.1" fill="#4a2a1a"/></svg>',
  eternalnight: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1a1440" stroke="#7b4fb5"/><path d="M15 5a7 7 0 1 0 4 11 6 6 0 1 1-4-11z" fill="#e6d2ff"/><g fill="#fff0a8"><circle cx="6" cy="7" r=".9"/><circle cx="8" cy="17" r=".8"/><circle cx="5" cy="13" r=".7"/></g></svg>',
  roots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3.5" fill="#d9c9a6" stroke="#6a4a20"/><g stroke="#3f6b3a" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M12 22c0-5-6-5-6-10"/><path d="M12 22c0-5 6-5 6-10"/><path d="M4 22c2-3 5-3 8-5M20 22c-2-3-5-3-8-5"/></g></svg>',
  thornshield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#3f6b3a" stroke="#1a3a18"/><g fill="#b99ae0"><path d="M12 6l1.2 3h-2.4zM8 10l2.4 1-2 1.6zM16 10l-2.4 1 2 1.6zM12 14l1.2 3h-2.4z"/></g></svg>',
  mirrorarmy: '<svg viewBox="0 0 24 24"><g fill="#b99ae0" stroke="#4b2f73"><circle cx="6" cy="9" r="2.4" opacity=".6"/><circle cx="12" cy="7" r="2.8"/><circle cx="18" cy="9" r="2.4" opacity=".6"/><path d="M3 21c0-5 6-5 6-9M21 21c0-5-6-5-6-9" opacity=".6"/><path d="M8 21c0-6 8-6 8 0z"/></g></svg>',
  sleepsand: '<svg viewBox="0 0 24 24"><path d="M14 3h6l-6 6h6" fill="none" stroke="#e6d2ff" stroke-width="1.8" stroke-linejoin="round"/><path d="M3 20c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="#e9c77a" stroke-width="2"/><g fill="#e9c77a"><circle cx="7" cy="14" r="1.2"/><circle cx="11" cy="12" r="1"/><circle cx="9" cy="16.5" r=".9"/></g></svg>',
  dreamworld: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="#b99ae0" stroke-width="2" stroke-dasharray="3 2"/><path d="M9 7h6l-6 6h6" fill="none" stroke="#e6d2ff" stroke-width="2" stroke-linejoin="round"/><path d="M14 15h4l-4 4h4" fill="none" stroke="#ffd6f5" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  i_potion: '<svg viewBox="0 0 24 24"><path d="M10 3h4v4l4 5c2 3 0 9-6 9s-8-6-6-9l4-5z" fill="#e8394a" stroke="#5a1018" stroke-width="1.2"/><rect x="9.5" y="2" width="5" height="2.4" rx="1" fill="#c9a06a"/><path d="M8 13c1 2 3 3 5 2" stroke="#ffb0b0" stroke-width="1.4" fill="none"/></svg>',
  i_healscroll: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2" fill="#f3e6c8" stroke="#8a6a3a"/><path d="M12 8v8M8 12h8" stroke="#3aa83a" stroke-width="2.6" stroke-linecap="round"/><path d="M4 4h16M4 20h16" stroke="#8a6a3a" stroke-width="2.4" stroke-linecap="round"/></svg>',
  i_scroll: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2" fill="#f3e6c8" stroke="#8a6a3a"/><path d="M8 13l4-4 4 4v4H8z" fill="#c9b48a" stroke="#4a3a20"/><path d="M4 4h16M4 20h16" stroke="#8a6a3a" stroke-width="2.4" stroke-linecap="round"/></svg>',
  i_ring: '<svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="6.5" fill="none" stroke="#ffd34d" stroke-width="3"/><path d="M9 6l3-3 3 3-3 3z" fill="#e8394a" stroke="#7a1018"/></svg>',
  i_boots: '<svg viewBox="0 0 24 24"><path d="M7 3h6v10l6 3c1 1 1 4-1 4H6c-1 0-2-1-2-2l3-5z" fill="#8a5a2e" stroke="#3e2a1a"/><path d="M2 9h4M1 12h4M3 15h3" stroke="#9fe8ff" stroke-width="1.6" stroke-linecap="round"/></svg>',
  i_amulet: '<svg viewBox="0 0 24 24"><path d="M6 3l6 8 6-8" fill="none" stroke="#ffd34d" stroke-width="1.6"/><path d="M12 10l5 4-5 8-5-8z" fill="#6aa0ff" stroke="#122b5a"/><path d="M12 12v7" stroke="#cfe6ff" stroke-width="1.2"/></svg>',
  i_dragonegg: '<svg viewBox="0 0 24 24"><path d="M12 2.5c4 0 7 6.2 7 11a7 7 0 01-14 0c0-4.8 3-11 7-11z" fill="#e8dcc0" stroke="#6a5a3a"/><path d="M8 9l2 1.5 2-1.5 2 1.5 2-1.5M6.5 14l2.2 1.6 2.3-1.6 2.3 1.6 2.2-1.6" fill="none" stroke="#b89a5a" stroke-width="1"/><path d="M12 17.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" fill="#ffb84a" opacity=".85"/></svg>',
  i_heartstone: '<svg viewBox="0 0 24 24"><path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z" fill="#c23b6b" stroke="#5a1030"/><path d="M8 8l3 3-2 3" stroke="#ff9ab8" stroke-width="1.4" fill="none"/></svg>',
  wish: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="8" ry="4" fill="#3a8fd0" stroke="#1c3c5a" stroke-width="1.2"/><circle cx="12" cy="8" r="3.2" fill="#ffd23a" stroke="#8a6a10" stroke-width="1"/><path d="M12 4V2M8 6L6.5 4.5M16 6l1.5-1.5" stroke="#fff3a0" stroke-width="1.4" stroke-linecap="round"/></svg>',
  tame: '<svg viewBox="0 0 24 24"><g fill="#c9a06a" stroke="#4a3a20" stroke-width=".8"><ellipse cx="12" cy="15.5" rx="4.5" ry="3.8"/><ellipse cx="6.5" cy="10" rx="1.9" ry="2.4"/><ellipse cx="10" cy="6.8" rx="1.9" ry="2.4"/><ellipse cx="14" cy="6.8" rx="1.9" ry="2.4"/><ellipse cx="17.5" cy="10" rx="1.9" ry="2.4"/></g><path d="M3 21c4-2 14-2 18 0" stroke="#e8394a" stroke-width="1.8" fill="none"/></svg>',
  ringbell: '<svg viewBox="0 0 24 24"><path d="M12 3c-4 0-6 3-6 7v5l-2 3h16l-2-3v-5c0-4-2-7-6-7z" fill="#ffd34d" stroke="#8a5a0c"/><circle cx="12" cy="20" r="2" fill="#c9952e"/><path d="M2 8c1-2 2-3 3-3M22 8c-1-2-2-3-3-3M1 13h2M21 13h2" stroke="#fff3a0" stroke-width="1.6" stroke-linecap="round"/></svg>',
  // De Getijdenkust's spells (#56, #117), which had no icons yet, and Het Smidsvolk's tunnel and spells (#58)
  tidesong: '<svg viewBox="0 0 24 24"><path d="M2 18c3-2 5-2 8 0s5 2 8 0 3-1 4-1v5H2z" fill="#3a8fd0" stroke="#1c3c5a"/><path d="M10 13V4l8-2v9" stroke="#bff2ff" stroke-width="1.8" fill="none"/><ellipse cx="8.5" cy="13" rx="2.2" ry="1.6" fill="#bff2ff"/><ellipse cx="16.5" cy="11" rx="2.2" ry="1.6" fill="#bff2ff"/></svg>',
  tidalwave: '<svg viewBox="0 0 24 24"><path d="M2 20c0-8 5-14 12-14 4 0 7 3 7 6-2-2-5-2-6 0 3 0 5 3 5 6v2z" fill="#3a8fd0" stroke="#1c3c5a"/><path d="M7 15c1-4 4-6 7-6" stroke="#dff6ff" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M2 21h20" stroke="#dff6ff" stroke-width="1.4"/></svg>',
  bubbleshield: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#9fe0ff" fill-opacity=".35" stroke="#7fd0f0" stroke-width="1.6"/><path d="M12 6l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V8z" fill="#3a8fd0" stroke="#1c3c5a"/><circle cx="8" cy="7" r="1.6" fill="#fff" opacity=".8"/></svg>',
  maelstrom: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1c4a7a"/><path d="M12 12c1 0 2 1 1.5 2s-3 1.5-4-.5 0-5 3-5.5 6 1.5 6 5-3 7-7 7-8-3-8-8" fill="none" stroke="#bff2ff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  lightning: '<svg viewBox="0 0 24 24"><path d="M5 9c0-3 3-5 6-4 1-2 6-2 7 1 3 0 4 3 2 5H6C5 11 5 10 5 9z" fill="#5a6070"/><path d="M13 10l-4 6h3l-2 6 6-8h-3l2-4z" fill="#ffe680" stroke="#b08a10" stroke-width=".8"/></svg>',
  springtide: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="17" rx="10" ry="4" fill="#3a8fd0" stroke="#1c3c5a"/><path d="M6 15c2-1 4-1 6 0s4 1 6 0" stroke="#dff6ff" stroke-width="1.4" fill="none"/><path d="M12 11V3M8.5 6.5L12 3l3.5 3.5" stroke="#9fe0ff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  stormsurge: '<svg viewBox="0 0 24 24"><path d="M3 8c0-3 3-5 6-4 1-2 7-2 8 1 3 0 5 2 4 5H4C3 10 3 9 3 8z" fill="#4a5060"/><g fill="#ffe680" stroke="#b08a10" stroke-width=".6"><path d="M6 11l-2 5h2l-1 5 4-6H7l1-4z"/><path d="M13 11l-2 5h2l-1 5 4-6h-2l1-4z"/><path d="M19 11l-1.5 4h1.5l-1 4 3-5h-1.5l.8-3z"/></g></svg>',
  tidespring: '<svg viewBox="0 0 24 24"><path d="M12 2C9 7 6 10 6 14a6 6 0 0012 0c0-4-3-7-6-12z" fill="#7fd0f0" stroke="#2a6a98"/><path d="M12 10v7M8.5 13.5h7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M2 21c3-1.5 5-1.5 7 0s5 1.5 7 0 4-1.5 6 0" stroke="#3a8fd0" stroke-width="1.6" fill="none"/></svg>',
  lure: '<svg viewBox="0 0 24 24"><path d="M3 16c0-6 5-11 11-11 4 0 7 3 7 7-3 0-5 2-5 5H3z" fill="#f0c8d8" stroke="#8a4a6a"/><path d="M6 15c1-4 4-7 8-7M9 15c1-2 3-4 5-4" stroke="#8a4a6a" fill="none"/><path d="M17 20v-4l4-1v4" stroke="#bff2ff" stroke-width="1.4" fill="none"/><circle cx="16" cy="20" r="1.3" fill="#bff2ff"/><circle cx="20" cy="19" r="1.3" fill="#bff2ff"/></svg>',
  deepcall: '<svg viewBox="0 0 24 24"><path d="M2 19c3-2 5-2 8 0s5 2 8 0 3-1 4-1v5H2z" fill="#1c4a7a"/><path d="M8 19c-1-5 1-9 5-11 3-1.5 5 0 4 2-1 1.5-3 .5-3-1" fill="none" stroke="#9a5ab0" stroke-width="3" stroke-linecap="round"/><g fill="#e0b8f0"><circle cx="9.5" cy="15" r=".8"/><circle cx="10.5" cy="11.5" r=".8"/><circle cx="13" cy="9" r=".8"/></g></svg>',
  tunnel: '<svg viewBox="0 0 24 24"><path d="M2 21c1-8 5-13 10-13s9 5 10 13z" fill="#5a524a" stroke="#2a2420"/><path d="M8 21v-6a4 4 0 018 0v6z" fill="#1a1614" stroke="#7a5230" stroke-width="1.6"/><path d="M14 2h7v7M21 2l-7 7" stroke="#ffd34d" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  patchup: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="12" height="9" rx="1.5" fill="#c8743a" stroke="#5a2a10"/><g fill="#ffd34d"><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="6" cy="15" r="1"/><circle cx="12" cy="15" r="1"/></g><path d="M14 4l7 7-2 2-7-7z" fill="#6a6e76" stroke="#2a2c30"/><circle cx="18" cy="19" r="4" fill="#3aa83a" stroke="#1a4a1a"/><path d="M18 16.5v5M15.5 19h5" stroke="#fff" stroke-width="1.6"/></svg>',
  hotiron: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9" stroke="#45484f" stroke-width="3" stroke-linecap="round"/><path d="M13 4l7 7-3 3-7-7z" fill="#ff7a1a" stroke="#a83a0a"/><path d="M14.5 6.5l3 3" stroke="#ffe08a" stroke-width="1.4"/><g fill="#ffd34d"><circle cx="20" cy="4" r="1.2"/><circle cx="22" cy="8" r=".9"/><circle cx="17" cy="2" r=".9"/></g></svg>',
  lavafissure: '<svg viewBox="0 0 24 24"><rect x="2" y="13" width="20" height="9" rx="2" fill="#4d4843" stroke="#2a2420"/><path d="M3 18l4-2 3 3 4-4 3 2 4-3" fill="none" stroke="#ff7a1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M3 18l4-2 3 3 4-4 3 2 4-3" fill="none" stroke="#ffe08a" stroke-width="1"/><path d="M8 12c0-3 2-4 1-7M14 11c1-2 3-3 2-6" stroke="#ff9a3a" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".8"/></svg>',
  forgefire: '<svg viewBox="0 0 24 24"><path d="M12 2c3 4 5 6 3 10 2-1 3-3 3-5 2 4 1 8-3 9H9c-4-1-5-5-3-9 0 2 1 4 3 5-2-4 0-6 3-10z" fill="#ff7a1a" stroke="#a83a0a" stroke-width=".8"/><path d="M12 8c1 2 2 3 1 5h-2c-1-2 0-3 1-5z" fill="#ffe08a"/><path d="M4 17h16l-3 3h-3v2h-4v-2H7z" fill="#45484f" stroke="#1a1c20"/></svg>',
  eruption: '<svg viewBox="0 0 24 24"><path d="M2 22l7-11h6l7 11z" fill="#4d4843" stroke="#2a2420"/><path d="M9 11l1.5 3 1.5-2 1.5 2 1.5-3z" fill="#ff7a1a"/><g fill="#ff7a1a" stroke="#a83a0a" stroke-width=".7"><circle cx="6" cy="5" r="2"/><circle cx="18" cy="4" r="2.2"/><circle cx="12" cy="3" r="1.6"/></g><path d="M7 7l3 4M17 6l-3 5M12 5v5" stroke="#ff9a3a" stroke-width="1.2" opacity=".7"/></svg>',
  // the Ketelmeester's and the Mijngravin's spells (#121)
  deploycannon: '<svg viewBox="0 0 24 24"><rect x="3" y="14" width="14" height="3" rx="1" fill="#7a5230" stroke="#3a2410"/><circle cx="6" cy="18" r="3" fill="#7a5230" stroke="#3a2410"/><circle cx="14" cy="18" r="3" fill="#7a5230" stroke="#3a2410"/><path d="M8 13l11-6 2 3-11 6z" fill="#45484f" stroke="#1c1e22"/><circle cx="20" cy="8.5" r="1.6" fill="#d9aa48"/><path d="M4 11c0-2 1-3 2-3s1 2 0 3" fill="none" stroke="#e8e4dc" stroke-width="1.4" stroke-linecap="round"/></svg>',
  smokecloud: '<svg viewBox="0 0 24 24"><circle cx="8" cy="14" r="5" fill="#8a8680"/><circle cx="15" cy="12" r="6" fill="#a8a49e"/><circle cx="12" cy="17" r="5" fill="#6f6b66"/><path d="M4 7l3 2M20 5l-3 3" stroke="#3a3630" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="14" cy="12" rx="2.4" ry="1.2" fill="#2a2622"/></svg>',
  giant: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="11" rx="2" fill="#6a6e76" stroke="#2a2c30"/><rect x="9" y="3" width="6" height="5" rx="2" fill="#45484f" stroke="#2a2c30"/><rect x="9.5" y="5" width="5" height="1.4" fill="#ffc44a"/><rect x="3" y="8" width="4" height="8" rx="1.5" fill="#45484f" stroke="#2a2c30"/><rect x="17" y="8" width="4" height="8" rx="1.5" fill="#45484f" stroke="#2a2c30"/><rect x="8" y="18" width="3" height="4" fill="#45484f"/><rect x="13" y="18" width="3" height="4" fill="#45484f"/><g fill="#c8743a"><circle cx="9.5" cy="10" r=".8"/><circle cx="14.5" cy="10" r=".8"/></g></svg>',
  cavein: '<svg viewBox="0 0 24 24"><path d="M2 22h20v-3H2z" fill="#4d4843"/><path d="M5 9l4-3 3 2-1 4-4 1z" fill="#8a7a66" stroke="#37332f"/><path d="M13 5l4-1 2 3-2 3-4-1z" fill="#6a5e50" stroke="#37332f"/><path d="M9 14l4-1 2 3-3 3-3-2z" fill="#8a7a66" stroke="#37332f"/><path d="M7 3v2M16 1v2M11 10v2" stroke="#c8b8a0" stroke-width="1.2" stroke-linecap="round"/></svg>',
  burrow: '<svg viewBox="0 0 24 24"><path d="M2 14h20v8H2z" fill="#6a5a48" stroke="#37332f"/><ellipse cx="12" cy="14" rx="5" ry="2" fill="#1a1614"/><path d="M12 3v8M9 8l3 3 3-3" stroke="#ffd34d" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 19l2-2 2 2M19 17v4" stroke="#ffd34d" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  quake: '<svg viewBox="0 0 24 24"><path d="M2 15h20v7H2z" fill="#4d4843"/><path d="M4 15l3 3-2 3M12 15l-2 3 3 2-1 2M19 15l-2 3 3 3" fill="none" stroke="#1a1614" stroke-width="1.6"/><path d="M6 5h5v6H6zM13 7h5v4h-5z" fill="#9a4a32" stroke="#4a2014" transform="rotate(-8 12 9)"/><path d="M2 12c2-1 3 1 5 0M17 12c2-1 3 1 5 0" stroke="#c8b8a0" stroke-width="1.2" fill="none"/></svg>',
  revive: '<svg viewBox="0 0 24 24"><path d="M12 2l3 6 6 1-4.5 4 1 6.5L12 16l-5.5 3.5 1-6.5L3 9l6-1z" fill="#ffe27a" stroke="#8a5a0c"/></svg>',
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
// an icon as an image URL (a standalone SVG needs its namespace, unlike inline SVG)
export const svgUrl = (k) => 'data:image/svg+xml,' + encodeURIComponent((SVG[k] || '<svg></svg>').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
const upSvg = (key) => (UPGRADES[key] && UPGRADES[key].armor ? 'upA' : 'upW');

function costHtml(c) {
  const parts = [];
  if (c.gold) parts.push(`<span style="color:#ffd84a">${c.gold} goud</span>`);
  if (c.lumber) parts.push(`<span style="color:#e9b77a">${c.lumber} hout</span>`);
  if (c.stardust) parts.push(`<span style="color:#c9b6ff">${c.stardust} sterrenstof</span>`);
  if (c.food) parts.push(`<span style="color:#d8e88a">${c.food} voedsel</span>`);
  return parts.join(' &middot; ');
}

export class HUD {
  constructor(game) {
    this.g = game;
    this.el = $('hud');
    this.card = $('card');
    this.info = $('info');
    this.tip = $('tooltip');
    this.msgs = $('msgs');
    this.mini = $('minimap');
    this.mctx = this.mini.getContext('2d');
    this.capBox = $('captions'); this.caps = []; this.capBox.textContent = '';
    this.cardSig = ''; this.infoSig = '';
    this.btns = [];
    this.t = 0; this.mt = 0; this.it = 0;
    this.pings = [];
    this.buildMiniBase();
    this.bind();
    this.el.classList.remove('hidden');
    this.setFaction();
  }
  // the hero and worker buttons show your folk (a mission can change it, #61)
  setFaction() {
    const g = this.g, F = factionOf(g.world.players[Math.max(0, g.pid)]?.faction), img = $('heroBtn').querySelector('img');
    img.src = g.icons[F.hero];
    delete img.dataset.t; // (a hero button shows its own hero again on the next update)
    $('idleBtn').querySelector('img').src = g.icons[F.worker];
    this.cardSig = '';
  }

  bind() {
    const g = this.g;
    // autocast: right-click (mouse) or a long press (touch) on a spell button switches it on or off
    let held = null;
    this.card.onpointerdown = (ev) => {
      const b = ev.target.closest('.cb');
      if (!b || b.classList.contains('blank')) return;
      ev.preventDefault();
      const slot = +b.dataset.slot, def = this.btns.find((x) => x.slot === slot);
      if (def && def.toggleAuto) {
        if (ev.button === 2) { this.toggleAuto(def); return; }
        if (ev.pointerType !== 'mouse') {
          held = { slot, el: b, t: setTimeout(() => { held = null; this.toggleAuto(def); this.g.buzz(15); }, 450) };
          return;
        }
      }
      this.press(slot);
    };
    this.card.onpointerup = (ev) => {
      if (!held) return;
      clearTimeout(held.t);
      const h = held; held = null;
      if (ev.target.closest('.cb') === h.el) this.press(h.slot);
    };
    this.card.onpointercancel = () => { if (held) { clearTimeout(held.t); held = null; } };
    this.card.onpointermove = (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const b = ev.target.closest('.cb');
      this.showTip(b && !b.classList.contains('blank') ? this.btns.find((x) => x.slot === +b.dataset.slot) : null, ev);
    };
    this.card.onpointerleave = () => this.showTip(null);
    this.card.oncontextmenu = (e) => e.preventDefault();
    let invHold = null;
    const invAct = (el, drop) => {
      const id = +el.dataset.h, s = +el.dataset.s;
      if (!id) return;
      g.command({ c: drop ? 'dropItem' : 'useItem', id, slot: s });
      g.audio.play('click');
      this.infoSig = '';
    };
    this.info.oncontextmenu = (e) => e.preventDefault();
    this.info.onpointerup = (ev) => {
      if (!invHold) return;
      clearTimeout(invHold.t);
      const h = invHold; invHold = null;
      if (ev.target.closest('.it') === h.el) invAct(h.el, false);
    };
    this.info.onpointerdown = (ev) => {
      const itEl = ev.target.closest('.it');
      if (itEl && !itEl.classList.contains('empty')) {
        ev.preventDefault();
        if (ev.button === 2) { invAct(itEl, true); return; }
        if (ev.pointerType === 'mouse') { invAct(itEl, false); return; }
        invHold = { el: itEl, t: setTimeout(() => { invHold = null; invAct(itEl, true); g.buzz(15); }, 450) };
        return;
      }
      const q = ev.target.closest('.qi');
      if (q && q.dataset.i !== undefined) { g.command({ c: 'cancel', id: +q.dataset.b, index: +q.dataset.i }); g.audio.play('click'); return; }
      const m = ev.target.closest('.mu');
      if (m) { g.select([+m.dataset.id]); g.selectFx(); }
    };
    // up to three hero buttons (the altar calls up more heroes); a badge shows unspent skill points
    this.heroBtns = [$('heroBtn')];
    document.querySelectorAll('.sidebtn.xhero').forEach((b) => b.remove());
    for (let i = 1; i < 3; i++) {
      const b = $('heroBtn').cloneNode(true);
      b.removeAttribute('id'); b.classList.add('xhero', 'hidden'); b.title = `Selecteer held ${i + 1} (F${i + 1})`;
      this.heroBtns[i - 1].after(b);
      this.heroBtns.push(b);
    }
    for (const b of this.heroBtns) if (!b.querySelector('.pts')) { const s = document.createElement('span'); s.className = 'pts'; s.textContent = '+'; b.appendChild(s); }
    let heroTap = 0;
    this.heroBtns.forEach((btn, i) => {
      btn.onpointerdown = (ev) => {
        ev.preventDefault();
        const h = g.myHeroOf(g.myHeroTypes()[i]);
        if (!h) return;
        const now = performance.now();
        g.select([h.id]);
        if (now - heroTap < 350) g.rig.jump(h.x, h.z + 2);
        heroTap = now;
        g.selectFx();
      };
    });
    $('idleBtn').onpointerdown = (ev) => {
      ev.preventDefault();
      const idle = g.idleWorkers();
      if (!idle.length) return;
      this.idleIdx = ((this.idleIdx || 0) + 1) % idle.length;
      const u = idle[this.idleIdx];
      g.select([u.id]);
      g.rig.jump(u.x, u.z + 2);
      g.selectFx();
    };
    $('armyBtn').onpointerdown = (ev) => {
      ev.preventDefault();
      const army = g.world.list.filter((e) => e.kind === 'unit' && e.owner === g.pid && !e.dead && !e.d.worker);
      if (army.length) { g.select(army.map((e) => e.id)); g.selectFx(); }
    };
    // control groups for touch screens: tap = select (twice = jump there), hold = save the selection
    const gb = $('groupBtns');
    gb.innerHTML = [1, 2, 3, 4].map((k) => `<button class="gbtn empty" data-k="${k}"><img alt="" hidden><b>${k}</b><span class="n"></span></button>`).join('');
    let hold = null;
    const endHold = () => { if (hold) { clearTimeout(hold.t); hold.el.classList.remove('hold'); } hold = null; };
    gb.onpointerdown = (ev) => {
      const b = ev.target.closest('.gbtn');
      if (!b) return;
      ev.preventDefault();
      endHold();
      const k = b.dataset.k;
      b.classList.add('hold');
      hold = { el: b, k, done: false, t: setTimeout(() => { if (hold) { hold.done = true; b.classList.remove('hold'); if (g.assignGroup(k)) g.audio.play('click'); this.groupSig = ''; } }, 450) };
    };
    gb.onpointerup = (ev) => {
      if (!hold) return;
      const h = hold;
      endHold();
      if (!h.done && ev.target.closest('.gbtn') === h.el) {
        if (g.groupIds(h.k).length) { g.recallGroup(h.k); g.selectFx(); g.buzz(8); }
        else this.message('Houd een groepknop vast om je selectie op te slaan.');
      }
    };
    gb.onpointercancel = gb.onpointerleave = () => endHold();
    gb.oncontextmenu = (e) => e.preventDefault();
    $('queueBtn').onpointerdown = (ev) => {
      ev.preventDefault();
      g.queueMode = !g.queueMode;
      $('queueBtn').classList.toggle('on', g.queueMode);
      this.message(g.queueMode ? 'Wachtrij aan: bevelen worden achter elkaar uitgevoerd.' : 'Wachtrij uit.');
      g.audio.play('click');
    };
    $('queueBtn').classList.toggle('on', g.queueMode);
    $('menuBtn').onclick = () => g.openPause();
    // minimap
    let dragging = false;
    const mm = (ev) => {
      const r = this.mini.getBoundingClientRect();
      const N = g.world.map.size;
      return { x: clamp((ev.clientX - r.left) / r.width, 0, 1) * N, z: clamp((ev.clientY - r.top) / r.height, 0, 1) * N };
    };
    this.mini.oncontextmenu = (e) => e.preventDefault();
    this.mini.onpointerdown = (ev) => {
      ev.preventDefault();
      const p = mm(ev);
      if (ev.altKey && g.chat) { g.chat.ping(0, p.x, p.z); return; } // Alt+click: 'Kijk hier!'
      if (ev.button === 2) { g.minimapCommand(p.x, p.z); return; }
      if (g.mode && g.mode.type !== 'build') { g.minimapCommand(p.x, p.z); return; }
      dragging = true;
      this.mini.setPointerCapture(ev.pointerId);
      g.rig.jump(p.x, p.z + g.rig.dist * 0.35);
    };
    this.mini.onpointermove = (ev) => { if (dragging) { const p = mm(ev); g.rig.jump(p.x, p.z + g.rig.dist * 0.35); } };
    this.mini.onpointerup = () => { dragging = false; };
  }

  toggleAuto(b) {
    b.toggleAuto();
    this.g.audio.play('click');
    this.message(`${b.name}: automatisch ${b.autoOn ? 'uit' : 'aan'}.`);
    this.cardSig = '';
  }
  press(slot) {
    const b = this.btns.find((x) => x.slot === slot);
    if (!b) return;
    if (b.off && !b.always) { this.g.audio.play('error'); this.message(b.offMsg || 'Niet beschikbaar.', 'err'); return; }
    this.g.audio.play('click');
    b.action();
    this.cardSig = '';
  }
  pressHotkey(ch) {
    const i = HOTKEYS.indexOf(ch.toUpperCase());
    if (i < 0) return false;
    this.btns = this.buttons(); // the card may have changed since the last redraw (e.g. Z then Q)
    if (!this.btns.find((x) => x.slot === i)) return false;
    this.press(i);
    return true;
  }

  showTip(b, ev) {
    if (!b) { this.tip.classList.add('hidden'); return; }
    this.tip.innerHTML = `<div class="tt">${b.name}${b.hk ? ` <span style="color:#fff3c4">[${b.hk}]</span>` : ''}</div>` +
      (b.cost ? `<div class="tc">${costHtml(b.cost)}</div>` : '') + (b.mana ? `<div class="tc"><span style="color:#7fc0ff">${b.mana} mana</span></div>` : '') +
      (b.desc ? `<div class="td">${b.desc}</div>` : '') +
      (b.toggleAuto ? `<div class="td" style="color:#ffd34d">Automatisch: ${b.autoOn ? 'aan' : 'uit'}${b.autoWhen ? `, ${b.autoWhen}` : ''} (rechtsklik of lang drukken)</div>` : '');
    this.tip.classList.remove('hidden');
    const r = this.card.getBoundingClientRect(), Z = access.ui; // (the HUD may be zoomed, #35: its own pixels are Z times larger)
    this.tip.style.left = Math.max(4, Math.min(window.innerWidth / Z - 290, r.left / Z - 10)) + 'px';
    this.tip.style.top = 'auto';
    this.tip.style.bottom = ((window.innerHeight - r.top) / Z + 6) + 'px';
  }

  message(text, cls = '') {
    const d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text;
    this.msgs.appendChild(d);
    while (this.msgs.children.length > 4) this.msgs.firstChild.remove();
    setTimeout(() => { d.style.opacity = '0'; }, 2800);
    setTimeout(() => d.remove(), 3500);
  }
  ping(x, z, rgb = '255,70,50', t = 3) { this.pings.push({ x, z, t, t0: t, rgb }); }
  // Captions (#35): what a sound tells you, a few lines at most; the same sound again counts up instead of stacking.
  // Out of view, an arrow points to where it came from.
  caption(text, x, z) {
    const now = performance.now(), dir = x === undefined ? '' : this.capDir(x, z);
    let c = this.caps.find((q) => q.text === text);
    if (c) { c.n++; c.until = now + 3200; c.dir = dir; } else {
      c = { text, n: 1, until: now + 3200, dir, el: document.createElement('div') };
      c.el.className = 'cap';
      this.capBox.appendChild(c.el); this.caps.push(c);
      if (this.caps.length > 3) this.caps.shift().el.remove();
    }
    c.el.textContent = `${c.text}${c.n > 1 ? ` (${c.n}×)` : ''}${c.dir ? ` ${c.dir}` : ''}`;
  }
  capDir(x, z) {
    const v = this.g.view, p = v.toScreen(x, Math.max(0, v.map.heightAt(x, z)), z), w = innerWidth, h = innerHeight;
    if (p.z < 1 && p.x > 40 && p.x < w - 40 && p.y > 40 && p.y < h - 40) return ''; // in view
    const a = Math.atan2(p.z < 1 ? p.y - h / 2 : h / 2 - p.y, p.z < 1 ? p.x - w / 2 : w / 2 - p.x);
    return ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }
  updateCaptions() {
    if (!this.caps.length) return;
    const now = performance.now();
    if (!this.caps.some((c) => c.until < now)) return;
    for (const c of this.caps) if (c.until < now) c.el.remove();
    this.caps = this.caps.filter((c) => c.until >= now); // (not just the oldest: a repeated sound keeps its own place)
  }

  // ---------- command card ----------
  buttons() {
    const g = this.g, W = g.world, P = W.players[g.pid];
    const own = g.selectedEntities().filter((e) => e.owner === g.pid);
    const B = [];
    // a spell that can go by itself gets a golden rim while that is on; right-click or a long press switches it
    const autoToggle = (btn, units, k) => {
      if (!units[0].auto || !(k in units[0].auto)) return;
      const on = units.some((e) => e.auto && e.auto[k]);
      btn.autoOn = on;
      btn.autoWhen = AUTO_WHEN[ABILITIES[k].effect];
      btn.toggleAuto = () => g.command({ c: 'autocast', ids: units.map((e) => e.id), key: k, on: !on });
    };
    const sel1 = g.selectedEntities();
    if (!g.mode && sel1.length === 1 && sel1[0].type === 'merchant') return this.shopButtons(sel1[0], P);
    if (!g.mode && sel1.length === 1 && sel1[0].type === 'troll' && P) return this.tollButtons(P);
    if (!g.mode && sel1.length === 1 && sel1[0].type === 'wishingwell' && P) return this.wellButtons(sel1[0], P);
    const afford = (c, food = 0) => P.gold >= (c.gold || 0) && P.lumber >= (c.lumber || 0) && (P.stardust || 0) >= (c.stardust || 0) && (!food || P.food + food <= P.foodCap);
    const offMsg = (c, food = 0) => P.gold < (c.gold || 0) ? 'Niet genoeg goud.' : P.lumber < (c.lumber || 0) ? 'Niet genoeg hout.' : (P.stardust || 0) < (c.stardust || 0) ? 'Niet genoeg sterrenstof: bouw een leytoren op een knooppunt van een leylijn.' : (food && P.food + food > P.foodCap) ? 'Niet genoeg voedsel — bouw boerderijen.' : '';
    if (g.mode) {
      if (g.mode.type === 'build' && g.touch) {
        B.push({ slot: 10, svg: 'ok', name: factionOf(P.faction).grow ? 'Hier planten' : 'Hier bouwen', action: () => g.confirmBuild(), off: !g.mode.valid, offMsg: 'Kies eerst een geldige plek.' });
      }
      B.push({ slot: 11, svg: 'cancel', name: 'Annuleren', hk: 'V', action: () => g.cancelMode() });
      if (g.mode.type !== 'build') return B;
      return B;
    }
    if (!own.length || own.every((e) => e.d.guard)) return B; // scarecrows guard on their own
    const first = own[0];
    if (first.kind === 'unit') {
      const ids = own.filter((e) => e.kind === 'unit').map((e) => e.id);
      const workers = own.filter((e) => e.kind === 'unit' && e.d.worker);
      if (g.cardMenu === 'build' && workers.length) {
        factionOf(P.faction).buildMenu.forEach((t, i) => {
          const d = BUILDINGS[t];
          if (d.wonder && !W.wonders) return; // (#59: switched off in the lobby)
          const need = d.requires && !hasBuilding(W.list, g.pid, d.requires) ? `Vereist een ${BUILDINGS[d.requires].name}.` : d.wonder ? wonderBlock(W, g.pid) : '';
          B.push({ slot: i, icon: g.icons[t], name: d.name, desc: d.desc + (d.requires ? ` Vereist een ${BUILDINGS[d.requires].name}.` : ''), cost: d.cost, hk: HOTKEYS[i],
            off: !!need || !afford(d.cost), offMsg: need || offMsg(d.cost), action: () => g.startBuild(t) });
        });
        B.push({ slot: 11, svg: 'back', name: 'Terug', hk: 'V', action: () => { g.cardMenu = 'main'; } });
        return B;
      }
      // spells: the hero's, or those of the first selected unit that has spells (e.g. Spiegeldanseres)
      const hero = own.find((e) => e.kind === 'unit' && e.d.hero);
      const caster = hero && (first.d.hero || !workers.length) ? hero : own.find((e) => e.kind === 'unit' && e.abil && !e.illusion && !e.d.hero);
      // hero skill points: a learn button, and a menu with every spell and its next level
      const HR = caster && caster.d.hero ? P.heroes && P.heroes[caster.type] : null;
      if (caster && caster.d.hero && g.cardMenu === 'learn') {
        (caster.d.abilities || []).forEach((k, i) => {
          const A = ABILITIES[k], cur = (caster.skill && caster.skill[k]) || 0, max = A.ult ? 1 : A.levels || 1;
          const why = learnBlock(W, caster, k);
          B.push({ slot: 8 + i, svg: k, name: cur >= max ? `${A.name} (hoogste niveau)` : `${A.name} leren (niveau ${cur + 1})`, hk: HOTKEYS[8 + i],
            desc: A.desc + (cur < max ? ` Vereist heldniveau ${learnLevelNeeded(A, cur + 1)}.` : ''), pips: [cur, max], learn: !why,
            off: !!why, offMsg: why, action: () => { g.command({ c: 'learn', id: caster.id, key: k }); if (HR && HR.pts <= 1) g.cardMenu = 'main'; } });
        });
        B.push({ slot: 7, svg: 'back', name: 'Terug', hk: 'F', action: () => { g.cardMenu = 'main'; } });
        return B;
      }
      B.push({ slot: 0, svg: 'move', name: 'Bewegen', hk: 'Q', desc: 'Verplaats naar een doel.', action: () => g.setMode({ type: 'move' }) });
      B.push({ slot: 1, svg: 'stop', name: 'Stoppen', hk: 'W', desc: 'Stop met de huidige opdracht.', action: () => g.command({ c: 'stop', ids }) });
      B.push({ slot: 2, svg: 'hold', name: 'Positie houden', hk: 'E', desc: 'Blijf staan en verdedig.', action: () => g.command({ c: 'hold', ids }) });
      B.push({ slot: 3, svg: 'attack', name: 'Aanvallen', hk: 'R', desc: 'Val een doel aan, of beweeg en val alles onderweg aan.', action: () => g.setMode({ type: 'amove' }) });
      if (own.some((e) => e.kind === 'unit' && !e.d.worker)) {
        B.push({ slot: 6, svg: 'patrol', name: 'Patrouilleren', hk: 'D', desc: 'Loop heen en weer naar een punt en val vijanden onderweg aan.', action: () => g.setMode({ type: 'patrol' }) });
      }
      if (workers.length) {
        B.push({ slot: 4, svg: 'gather', name: 'Verzamelen', hk: 'A', desc: 'Verzamel goud uit een mijn of hout van een boom.', action: () => g.setMode({ type: 'gather' }) });
        if (workers.some((w) => w.carry)) B.push({ slot: 5, svg: 'ret', name: 'Grondstoffen terugbrengen', hk: 'S', action: () => g.command({ c: 'return', ids: workers.map((w) => w.id) }) });
      }
      // moon path for factions that have it (units next to a ring step to another ring)
      const F = factionOf(P.faction);
      if (F.moonPath && own.some((e) => e.kind === 'unit')) {
        B.push({ slot: 7, svg: 'moonpath', name: 'Maanpad', hk: 'F', desc: `Eenheden bij een eigen ring stappen naar een andere ring (laadtijd ${F.moonPath.cooldown}s per ring).`,
          action: () => g.setMode({ type: 'moonpath' }) });
      }
      // Tunnels (Het Smidsvolk, #58): to the nearest own entrance and underground to the one you pick
      if (F.tunnels && own.some((e) => e.kind === 'unit' && !e.d.air)) {
        const T = F.tunnels, n = W.list.filter((e) => e.kind === 'building' && e.owner === g.pid && !e.removed && e.progress >= 1 && e.d.tunnel).length;
        B.push({ slot: 7, svg: 'tunnel', name: 'Door de tunnel', hk: 'F', desc: `Naar de dichtstbijzijnde eigen ingang en onder de grond naar de ingang die je kiest: ${T.base} s plus ${T.per10} s per 10 cellen. Hoogstens ${T.food} voedsel tegelijk per ingang; wie de laatste ${T.hurt} s geraakt is, kan de schacht niet in. (Rechtsklikken op een verre ingang kan ook.)`,
          off: n < 2, offMsg: 'Je hebt twee ingangen nodig: bouw een tunnelingang bij een goudmijn (de Grote Smidse telt mee).', action: () => g.setMode({ type: 'tunnel' }) });
      }
      // every hero can tame a weakened beast
      if (caster && caster.d.hero && caster === first && caster.abil && 'tame' in caster.abil) {
        const A = ABILITIES.tame, cd = caster.abil.tame || 0;
        const btn = { slot: 4, svg: 'tame', name: A.name, hk: 'A', desc: A.desc + ` (herlaadtijd ${A.cooldown}s)`, off: cd > 0, offMsg: 'Nog niet klaar.',
          cd: cd > 0 ? cd / A.cooldown : 0, cdText: cd > 0 ? Math.ceil(cd) : '', action: () => g.setMode({ type: 'cast', key: 'tame', id: caster.id, unit: true }) };
        autoToggle(btn, [caster], 'tame');
        B.push(btn);
      }
      if (HR && HR.pts > 0 && caster === first) {
        B.push({ slot: 5, svg: 'learn', name: `Spreuken leren (${HR.pts} ${HR.pts === 1 ? 'punt' : 'punten'})`, hk: 'S',
          desc: 'Je held krijgt een spreukpunt per niveau. Leer een nieuwe spreuk of maak er een sterker.', badge: HR.pts, action: () => { g.cardMenu = 'learn'; } });
      }
      if (caster) {
        const same = own.filter((e) => e.type === caster.type && e.abil && !e.illusion);
        (caster.d.abilities || []).forEach((k, i) => {
          const A = ABILITIES[k];
          const lvl = caster.d.hero ? (caster.skill && caster.skill[k]) || 0 : 1, max = A.ult ? 1 : A.levels || 1;
          if (lvl < 1) {
            B.push({ slot: 8 + i, svg: k, name: A.name, hk: HOTKEYS[8 + i], desc: A.desc + (A.ult ? ' Te leren op heldniveau 6.' : ''), off: true,
              offMsg: 'Nog niet geleerd: kies eerst Spreuken leren.', pips: [0, max], action: () => {} });
            return;
          }
          // with several casters selected, the first one that is ready (and has the mana) casts
          const can = (e) => !(e.abil[k] > 0) && (!A.mana || (e.mana || 0) >= A.mana);
          const ready = same.find(can) || caster;
          const cd = ready.abil ? ready.abil[k] : 0;
          const noMana = A.mana && (ready.mana || 0) < A.mana;
          const noStar = A.stardust && (P.stardust || 0) < A.stardust;
          const cast = A.target ? () => g.setMode({ type: 'cast', key: k, id: ready.id, unit: A.target === 'unit', building: A.target === 'building', bld: !!A.buildings, shaft: A.effect === 'burrow' })
            : () => g.command({ c: 'ability', id: ready.id, key: k });
          const cdMax = Array.isArray(A.cooldown) ? A.cooldown[lvl - 1] : A.cooldown;
          const btn = { slot: 8 + i, svg: k, name: A.name + (caster.d.hero && max > 1 ? ` (niveau ${lvl})` : ''), hk: HOTKEYS[8 + i], desc: A.desc + ` (herlaadtijd ${cdMax}s)`, off: cd > 0 || noMana || noStar,
            pips: caster.d.hero ? [lvl, max] : null, cost: A.stardust ? { stardust: A.stardust } : undefined,
            offMsg: noMana ? 'Niet genoeg mana.' : noStar ? `Niet genoeg sterrenstof (${A.stardust} nodig): bouw een leytoren op een knooppunt.` : 'Nog niet klaar.', mana: A.mana || 0,
            cd: cd > 0 ? Math.min(1, cd / cdMax) : 0, cdText: cd > 0 ? Math.ceil(cd) : '', action: cast };
          autoToggle(btn, same, k);
          B.push(btn);
        });
      } else if (workers.length) {
        // the Woudclans plant their buildings: the worker digs in a seed and goes back to work
        const B8 = factionOf(P.faction).grow ? { name: 'Planten', desc: 'Open het plantmenu. Een houtsnijder plant het gebouw en gaat daarna weer aan het werk; het gebouw groeit vanzelf.' }
          : { name: 'Bouwen', desc: 'Open het bouwmenu.' };
        B.push({ slot: 8, svg: 'build', hk: 'Z', ...B8, action: () => { g.cardMenu = 'build'; } });
      }
      return B;
    }
    if (first.kind === 'building') {
      if (first.progress < 1) {
        B.push({ slot: 11, svg: 'cancel', name: first.d.grow ? 'Groei stoppen' : 'Bouw annuleren', hk: 'V', desc: 'Je krijgt 75% terug.', action: () => g.command({ c: 'cancelBuild', id: first.id }) });
        return B;
      }
      const trains = first.d.trains || [];
      trains.forEach((t, i) => {
        const d = UNITS[t];
        if (d.hero) {
          // the altar: call up a second or third hero
          const why = heroBlock(W, g.pid, t), c = heroCost(W, g.pid);
          B.push({ slot: i, icon: g.icons[t], name: `${d.name} oproepen`, hk: HOTKEYS[i], cost: c ? { gold: c.gold, lumber: c.lumber || 0 } : null,
            desc: `${d.desc} Een held leert spreuken met punten per niveau; op niveau 6 krijgt hij een eindspreuk.`, off: !!why, offMsg: why,
            action: () => g.command({ c: 'train', id: first.id, type: t }) });
          return;
        }
        const need = (d.requires && !hasBuilding(W.list, g.pid, d.requires) ? `Vereist een ${BUILDINGS[d.requires].name}.` : '') || capBlock(W, g.pid, t) || '';
        B.push({ slot: i, icon: g.icons[t], name: d.name, desc: d.desc + (d.food ? ` Kost ${d.food} voedsel.` : '') + (d.requires ? ` Vereist een ${BUILDINGS[d.requires].name}.` : '') + (d.max === 1 ? ' Hoogstens één tegelijk.' : ''), cost: { ...d.cost, food: d.food }, hk: HOTKEYS[i],
          off: !!need || !afford(d.cost, d.food), offMsg: need || offMsg(d.cost, d.food), action: () => g.command({ c: 'train', id: first.id, type: t }) });
      });
      // revive fallen heroes at the main building or an altar
      if (first.d.dropoff || first.d.altar) {
        let slot = 4;
        for (const t of Object.keys(P.heroes || {})) {
          const R = P.heroes[t];
          if (!R.dead || slot > 6) continue;
          const already = W.list.some((e) => e.kind === 'building' && e.owner === g.pid && e.queue && e.queue.some((q) => q.type === 'revive' && q.hero === t));
          if (already) continue;
          const c = { gold: REVIVE.gold(R.level) };
          B.push({ slot, icon: g.icons[t], dead: true, name: `${UNITS[t].name} doen herrijzen`, hk: HOTKEYS[slot], cost: c, desc: `Brengt je ${UNITS[t].name} terug (niveau ${R.level}).`,
            off: !afford(c), offMsg: offMsg(c), action: () => g.command({ c: 'revive', id: first.id, hero: t }) });
          slot++;
        }
      }
      // research at a smithy (Smidse / Zilverweverij)
      (first.d.researches || []).forEach((k, i) => {
        const U = UPGRADES[k], lv = (P.up && P.up[k]) || 0, L = U.levels[lv];
        if (!L) { B.push({ slot: i, svg: upSvg(k), name: `${U.name} ${ROMAN[lv]} (voltooid)`, desc: U.desc, off: true, offMsg: 'Al volledig onderzocht.', action: () => {} }); return; }
        const why = researchBlock(W, g.pid, first, k);
        B.push({ slot: i, svg: upSvg(k), name: `${U.name} ${ROMAN[lv + 1]}`, hk: HOTKEYS[i], cost: L.cost,
          desc: U.desc + (L.requires ? ` Vereist een ${BUILDINGS[L.requires].name}.` : '') + ` Duurt ${L.time}s.`,
          off: !!why, offMsg: why, action: () => g.command({ c: 'research', id: first.id, key: k }) });
      });
      // upgrade the building itself (Burcht -> Kasteel)
      if (first.d.upgradeTo) {
        const to = BUILDINGS[first.d.upgradeTo], why = morphBlock(W, g.pid, first);
        B.push({ slot: 3, icon: g.icons[first.d.upgradeTo], name: `Uitbreiden tot ${to.name}`, hk: 'R', cost: to.cost,
          desc: `${to.desc} Duurt ${to.time}s; tijdens het uitbreiden traint dit gebouw niets anders.`,
          off: !!why, offMsg: why, action: () => g.command({ c: 'morph', id: first.id }) });
      }
      // buildings with a spell (the bell tower)
      (first.d.abilities || []).forEach((k, i) => {
        const A = ABILITIES[k], cd = (first.abil && first.abil[k]) || 0;
        const btn = { slot: 8 + i, svg: k, name: A.name, hk: HOTKEYS[8 + i], desc: A.desc + ` (herlaadtijd ${A.cooldown}s)`, off: cd > 0, offMsg: 'Nog niet klaar.',
          cd: cd > 0 ? cd / A.cooldown : 0, cdText: cd > 0 ? Math.ceil(cd) : '', action: () => g.command({ c: 'ability', id: first.id, key: k }) };
        autoToggle(btn, own.filter((e) => e.type === first.type), k);
        B.push(btn);
      });
      if (trains.length) B.push({ slot: 11, svg: 'rally', name: 'Verzamelpunt', hk: 'V', desc: 'Nieuwe eenheden lopen hierheen. Op een mijn of boom gaan boeren direct aan het werk.', action: () => g.setMode({ type: 'rally' }) });
    }
    return B;
  }
  // De Marskramer: buy items for the nearest own hero with room in his pack
  // De Wensput: throw in gold with a hero nearby (each hero waits a while between wishes)
  wellButtons(well, P) {
    const g = this.g, W = g.world;
    let ready = false, wait = 0;
    for (const e of W.list) {
      if (e.kind !== 'unit' || e.owner !== g.pid || !e.d.hero || e.dead || e.removed || e.illusion || rectDist(e.x, e.z, well.fp) >= WELL.range) continue;
      const R = P.heroes && P.heroes[e.type], left = R && R.wishT > W.time ? R.wishT - W.time : 0;
      if (left <= 0) ready = true; else wait = wait ? Math.min(wait, left) : left;
    }
    const why = ready ? (P.gold < WELL.cost ? 'Niet genoeg goud.' : '') : wait ? `De put moet nog ${Math.ceil(wait)} s rusten voor je held weer een wens mag doen.` : 'Breng een held naar de wensput.';
    return [{ slot: 0, svg: 'wish', name: 'Doe een wens', hk: 'Q', cost: { gold: WELL.cost }, off: !!why, offMsg: why,
      desc: `Je held gooit ${WELL.cost} goud in de put. Misschien een schatkist, genezing, drie kikkers die voor je vechten, wijsheid of een regenboog die de kaart laat zien... of een vloek waardoor je held even een kikker is. Daarna moet de put ${WELL.cooldown / 60} minuten rusten voor die held.`,
      action: () => g.command({ c: 'wish', id: well.id }) }];
  }
  // Grommel de Brugtrol: pay his toll (the default) or refuse it and fight; the choice has a golden rim
  tollButtons(P) {
    const g = this.g, pay = P.toll !== 'fight';
    return [
      { slot: 0, svg: 'ok', name: `Tol betalen${pay ? ' (gekozen)' : ''}`, hk: 'Q', autoOn: pay, cost: { gold: TOLL.gold },
        desc: `Je eenheden betalen ${TOLL.gold} goud per stuk als ze de brug oversteken, en Grommel laat ze met rust. Zonder goud valt hij toch aan.`,
        action: () => g.command({ c: 'toll', pay: true }) },
      { slot: 1, svg: 'attack', name: `Tol weigeren${pay ? '' : ' (gekozen)'}`, hk: 'W', autoOn: !pay,
        desc: 'Je eenheden betalen niet: op de brug valt Grommel ze aan en ze vechten terug. Verslagen laat hij een tolkist met goud achter.',
        action: () => g.command({ c: 'toll', pay: false }) },
    ];
  }
  shopButtons(shop, P) {
    const g = this.g, W = g.world, B = [];
    const hero = W.list.find((e) => e.kind === 'unit' && e.owner === g.pid && e.d.hero && !e.dead && !e.removed && !e.illusion &&
      rectDist(e.x, e.z, shop.fp) < 7 && e.inv && e.inv.includes(null));
    Object.keys(MERCHANT.shop).forEach((k, i) => {
      const I = ITEMS[k], n = (shop.stock || {})[k] ?? 0;
      const why = n <= 0 ? 'Uitverkocht: de voorraad vult zich langzaam aan.' : !hero ? 'Breng een held (met plek in zijn rugzak) naar de marskramer.' : P.gold < I.cost ? 'Niet genoeg goud.' : '';
      B.push({ slot: i, svg: 'i_' + k, name: `${I.name} (${n} op voorraad)`, hk: HOTKEYS[i], cost: { gold: I.cost }, desc: I.desc, badge: n || '',
        off: !!why, offMsg: why, action: () => g.command({ c: 'buy', id: shop.id, item: k }) });
    });
    return B;
  }
  renderGroups() {
    const g = this.g, sel = g.selection.join(',');
    const parts = [1, 2, 3, 4].map((k) => {
      const ids = g.groupIds(String(k));
      const types = {};
      for (const id of ids) { const e = g.world.entities.get(id); types[e.type] = (types[e.type] || 0) + 1; }
      const top = Object.entries(types).sort((a, b) => b[1] - a[1])[0];
      return { k, n: ids.length, icon: top ? top[0] : '', active: ids.length > 0 && ids.join(',') === sel };
    });
    const sig = JSON.stringify(parts);
    if (sig === this.groupSig) return;
    this.groupSig = sig;
    for (const p of parts) {
      const b = document.querySelector(`#groupBtns .gbtn[data-k="${p.k}"]`);
      if (!b) continue;
      b.classList.toggle('empty', !p.n);
      b.classList.toggle('active', p.active);
      b.querySelector('.n').textContent = p.n || '';
      const img = b.querySelector('img');
      img.hidden = !p.icon || !g.icons[p.icon];
      if (!img.hidden && img.dataset.t !== p.icon) { img.src = g.icons[p.icon]; img.dataset.t = p.icon; }
    }
  }
  renderCard() {
    const B = this.buttons();
    const P = this.g.world.players[this.g.pid];
    // which resources each button is short of (shown in red)
    const short = (c) => (c ? `${P.gold < (c.gold || 0) ? 'g' : ''}${P.lumber < (c.lumber || 0) ? 'w' : ''}${(P.stardust || 0) < (c.stardust || 0) ? 's' : ''}` : '');
    const sig = B.map((b) => `${b.slot}:${b.name}:${b.off ? 1 : 0}:${short(b.cost)}:${b.cdText || ''}:${b.cd ? Math.round(b.cd * 40) : 0}:${b.autoOn ? 1 : 0}:${b.pips || ''}:${b.badge || ''}`).join('|') + (this.g.mode ? this.g.mode.type : '');
    this.btns = B;
    if (sig === this.cardSig) return;
    this.cardSig = sig;
    let html = '';
    for (let i = 0; i < 12; i++) {
      const b = B.find((x) => x.slot === i);
      if (!b) { html += `<div class="cb blank" data-slot="${i}"></div>`; continue; }
      const inner = b.icon ? `<img src="${b.icon}" alt="">` : SVG[b.svg] || '';
      // gold and wood on the button itself, so a missing resource is visible without a tooltip
      let cost = '';
      if (b.cost && (b.cost.gold || b.cost.lumber || b.cost.stardust)) {
        const sh = short(b.cost);
        cost = '<span class="cost">' +
          (b.cost.gold ? `<i class="cg${sh.includes('g') ? ' short' : ''}">${b.cost.gold}</i>` : '') +
          (b.cost.lumber ? `<i class="cw${sh.includes('w') ? ' short' : ''}">${b.cost.lumber}</i>` : '') +
          (b.cost.stardust ? `<i class="cs${sh.includes('s') ? ' short' : ''}">${b.cost.stardust}</i>` : '') + '</span>';
      }
      if (b.mana) cost = `<span class="cost"><i class="cm">${b.mana}</i>${b.cost && b.cost.stardust ? `<i class="cs${(P.stardust || 0) < b.cost.stardust ? ' short' : ''}">${b.cost.stardust}</i>` : ''}</span>`;
      if (b.pips && b.pips[1] > 1) cost += `<span class="pips">${'<i class="on"></i>'.repeat(b.pips[0])}${'<i></i>'.repeat(b.pips[1] - b.pips[0])}</span>`;
      if (b.badge) cost += `<span class="badge">${b.badge}</span>`;
      html += `<button class="cb${b.off ? ' off' : ''}${b.autoOn ? ' auto' : ''}${b.learn ? ' learn' : ''}${b.dead ? ' deadhero' : ''}" data-slot="${i}">${inner}` +
        (b.cd ? `<div class="cdw" style="--p:${Math.round(b.cd * 100)}%"></div><div class="cdt">${b.cdText}</div>` : '') +
        `<span class="hk">${b.hk || ''}</span>${cost}</button>`;
    }
    this.card.innerHTML = html;
  }

  // ---------- info panel ----------
  renderInfo() {
    const g = this.g;
    const sel = g.selectedEntities();
    if (!sel.length) {
      if (this.infoSig !== 'none') { this.info.innerHTML = ''; this.info.classList.add('empty'); this.infoSig = 'none'; }
      return;
    }
    this.info.classList.remove('empty');
    if (sel.length > 1) {
      const sig = 'm' + sel.map((e) => e.id + ':' + Math.round((e.hp / e.maxHp) * 20)).join(',');
      if (sig === this.infoSig) return;
      this.infoSig = sig;
      this.info.innerHTML = '<div class="multi">' + sel.slice(0, 24).map((e) =>
        `<div class="mu" data-id="${e.id}"><img src="${g.icons[e.type]}"><i><b style="width:${Math.round((e.hp / e.maxHp) * 100)}%;background:${e.hp / e.maxHp > 0.6 ? '#3fd84a' : e.hp / e.maxHp > 0.3 ? '#f2d23a' : '#e8392a'}"></b></i></div>`).join('') + '</div>';
      return;
    }
    const e = sel[0];
    const d = e.d;
    const owner = e.owner;
    let sub = owner === g.pid ? '' : e.type === 'troll' ? 'Vraagt tol bij de brug' : owner === 2 ? 'Neutraal vijandig' : owner < 0 ? '' : g.world.allied(owner, g.pid) ? (g.world.players[owner].name ? `Bondgenoot: ${escapeHtml(g.world.players[owner].name)}` : 'Bondgenoot') : 'Vijand';
    let rows = '';
    if (e.kind === 'unit') {
      const lv = d.hero ? e.level || 1 : 0;
      const L = lv - 1;
      const ub = upBonus(g.world.players[owner], d);
      // heroes: level plus items; soldiers: smithing upgrades
      const ib = { dmg: 0, armor: 0 };
      for (const it of (d.hero && e.inv) || []) if (it) { ib.dmg += ITEMS[it.type].dmg || 0; ib.armor += ITEMS[it.type].armor || 0; }
      const dmg = d.hero ? [d.dmg[0] + L * d.perLevel.dmg + ib.dmg, d.dmg[1] + L * d.perLevel.dmg + ib.dmg] : [d.dmg[0] * (1 + ub.dmg), d.dmg[1] * (1 + ub.dmg)];
      const arm = d.hero ? d.armor + L * d.perLevel.armor + ib.armor : d.armor + ub.armor;
      const plus = (v) => (v ? ` <i class="up">+${v}</i>` : '');
      const HR = d.hero && owner === g.pid ? (g.world.players[owner].heroes || {})[e.type] : null;
      if (d.hero) sub = `Niveau ${lv}` + (HR && HR.pts ? ` · ${HR.pts} spreukpunt${HR.pts > 1 ? 'en' : ''}` : '') + (sub ? ' · ' + sub : '');
      rows += `<div class="ibar"><i style="width:${(e.hp / e.maxHp) * 100}%"></i><span>${Math.ceil(e.hp)} / ${Math.round(e.maxHp)}</span></div>`;
      if (d.hero && e.inv && owner === g.pid) {
        rows += '<div class="inv">' + e.inv.map((it, i) => (it ? `<div class="it" data-s="${i}" data-h="${e.id}" title="${ITEMS[it.type].name}: ${ITEMS[it.type].desc}"><img src="${svgUrl('i_' + it.type)}"></div>`
          : `<div class="it empty" data-s="${i}"></div>`)).join('') + '</div>';
      }
      if (e.maxMana) rows += `<div class="ibar mana"><i style="width:${(e.mana / e.maxMana) * 100}%"></i><span>${Math.floor(e.mana)} / ${e.maxMana} mana</span></div>`;
      if (d.hero) {
        const lo = HERO_XP[lv - 1] || 0, hi = HERO_XP[lv] || lo + 1;
        const f = lv >= HERO_MAX_LEVEL ? 1 : clamp(((e.xp || 0) - lo) / (hi - lo), 0, 1);
        rows += `<div class="ibar xp"><i style="width:${f * 100}%"></i><span>${lv >= HERO_MAX_LEVEL ? 'Maximaal niveau' : `Ervaring ${Math.floor(e.xp || 0)} / ${hi}`}</span></div>`;
      }
      const F = d.forest, fm = F ? (e.moss ? 1 + F.per * e.moss : 1 + F.bare) : 1; // the Mosreus: stronger among trees
      const moss = F ? `<span class="leaf" title="Mosreus: ${e.moss || 0} ${e.moss === 1 ? 'boom' : 'bomen'} binnen ${F.range} cellen. Per boom +${Math.round(F.per * 100)}% HP en schade (hoogstens ${F.max} bomen); zonder bomen ${Math.round(F.bare * 100)}% schade.">&#127807; <b>${e.moss || 0}</b></span>` : '';
      rows += `<div class="istats">${d.noAttack ? '<span>Valt niet aan</span>' : `<span>Schade <b>${Math.round(dmg[0] * fm)}-${Math.round(dmg[1] * fm)}</b>${plus(ub.dmg ? Math.round(ub.dmg * 100) + '%' : 0)}</span>`}<span>Pantser <b>${Math.round(arm * 10) / 10}</b>${plus(ub.armor)}</span>` +
        (d.range > 2 ? `<span>Bereik <b>${d.range}</b></span>` : '') + moss + (e.carry ? `<span>Draagt <b>${e.carry === 'gold' ? 'goud' : 'hout'}</b></span>` : '') + '</div>';
      // what is happening to it right now (De Woudclans' magic)
      const T = g.world.time, st = [];
      const lured = (e.walkT > T && e.lure) || e.lured, spring = (e.growT > T && e.growW) || e.growing === 2;
      if (lured) st.push(d.air ? 'Gelokt, op de grond' : 'Gelokt');
      else if (e.walkT > T || e.sleepwalk) st.push('Slaapwandelt');
      if (e.netT > T || e.netted) st.push('Zit in een net');
      if (e.growT > T || e.growing) st.push(spring ? 'Getijdenbron' : 'Groeikracht');
      if (e.summon && e.expire > T) st.push(`Nog ${Math.ceil(e.expire - T)} s`);
      else if (e.summon) st.push('Opgeroepen');
      if (st.length) sub = (sub ? sub + ' · ' : '') + st.join(' · ');
    } else if (e.type === 'wishingwell') {
      sub = 'Neutraal';
      rows += `<div class="hint" style="text-align:left">${d.desc}</div>`;
    } else if (e.landmark) { // a landmark of the campaign (the felled Moederboom): only what it is
      sub = 'Neutraal';
      rows += `<div class="hint" style="text-align:left">${d.desc}</div>`;
    } else if (e.type === 'merchant') {
      sub = 'Neutraal';
      rows += `<div class="hint" style="text-align:left">${d.desc}</div><div class="istats">` +
        Object.keys(MERCHANT.shop).map((k) => `<span><img class="mini" src="${svgUrl('i_' + k)}"> <b>${(e.stock || {})[k] ?? 0}</b></span>`).join('') + '</div>';
    } else if (e.kind === 'bramble') {
      rows += `<div class="ibar"><i style="width:${(e.hp / e.maxHp) * 100}%"></i><span>${Math.ceil(e.hp)} / ${Math.round(e.maxHp)}</span></div>` +
        `<div class="hint" style="text-align:left">${d.desc}</div>`;
    } else if (e.kind === 'building') {
      rows += `<div class="ibar"><i style="width:${(e.hp / e.maxHp) * 100}%"></i><span>${Math.ceil(e.hp)} / ${Math.round(e.maxHp)}</span></div>`;
      const doing = !d.grow ? 'In aanbouw' : e.progress > 0 ? 'Groeit' : 'Wordt geplant';
      if (e.progress < 1) rows += `<div class="ibar prog"><i style="width:${e.progress * 100}%"></i><span>${doing} ${Math.floor(e.progress * 100)}%</span></div>`;
      const T = g.world.time;
      if (e.egg > T) rows += `<div class="ibar prog"><i style="width:${(1 - (e.egg - T) / DRAGON_EGG.hatch) * 100}%"></i><span>Drakenei: nog ${Math.ceil(e.egg - T)} s</span></div>`;
      else if (owner === g.pid && e.queue && (d.trains || d.researches || d.upgradeTo || d.dropoff)) {
        let q = '<div class="queue">';
        for (let i = 0; i < 5; i++) {
          const it = e.queue[i];
          if (!it) { q += '<div class="qi empty"></div>'; continue; }
          const icon = it.type === 'revive' ? g.icons[it.hero || factionOf(g.world.players[g.pid].faction).hero]
            : it.type === 'research' ? svgUrl(upSvg(it.key)) : it.type === 'morph' ? g.icons[it.to] : g.icons[it.type];
          q += `<div class="qi" data-b="${e.id}" data-i="${i}" title="Klik om te annuleren"><img src="${icon}">${i === 0 ? `<div class="qp" style="width:${Math.round((it.t / it.total) * 100)}%"></div>` : ''}</div>`;
        }
        rows += q + '</div>';
      }
      // Woudherstel: a leaf with the number of trees around the building
      const H = d.forestHeal && e.progress >= 1 ? d.forestHeal : null, nt = H ? treesNear(g.world.grid, e.fp, H.range) : 0;
      const leaf = H ? `<span class="leaf" title="Woudherstel: ${nt} ${nt === 1 ? 'boom' : 'bomen'} binnen ${H.range} cellen. Geneest ${Math.min(H.max, nt * H.perTree)} HP per seconde als het gebouw ${H.after} s geen schade kreeg (hoogstens ${H.max}).">&#127811; <b>${nt}</b></span>` : '';
      rows += `<div class="istats"><span>Pantser <b>${d.armor}</b></span>${leaf}${d.food ? `<span>Voedsel <b>+${d.food}</b></span>` : ''}${d.attack ? `<span>Schade <b>${d.attack.dmg[0]}-${d.attack.dmg[1]}</b></span>` : ''}` +
        (d.researches ? d.researches.map((k) => `<span>${UPGRADES[k].short} <b>${ROMAN[(g.world.players[owner].up || {})[k] || 0] || '—'}</b></span>`).join('') : '') + '</div>';
    } else {
      rows += `<div class="istats"><span>Goud over: <b style="color:#ffd84a">${e.gold ?? '?'}</b></span></div><div class="hint" style="text-align:left">Stuur boeren hierheen om goud te delven.</div>`;
    }
    const sig = 's' + e.id + rows;
    if (sig === this.infoSig) return;
    this.infoSig = sig;
    const col = (owner >= 0 && PLAYER_CSS[owner]) || '#888';
    this.info.innerHTML = `<div class="portrait" style="box-shadow: inset 0 0 0 2px ${col}"><img src="${g.icons[e.type]}"></div>` +
      `<div class="idet${rows.includes('class="inv"') ? ' hasinv' : ''}"><div class="iname">${e.title || d.name}${sub ? `<small>${sub}</small>` : ''}</div>${rows}</div>`;
  }

  // ---------- minimap ----------
  buildMiniBase() {
    const map = this.g.world.map, N = map.size, MC = landscapeOf(map.landscape).mini;
    this.miniTree = `rgb(${MC.tree.join(',')})`;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const c = cv.getContext('2d');
    const img = c.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i + 0.5, z = j + 0.5;
      const h = map.heightAt(x, z);
      let [r, gg, b] = MC.grass;
      const dirt = map.dirtAt(x, z);
      r += (MC.dirt[0] - r) * dirt; gg += (MC.dirt[1] - gg) * dirt; b += (MC.dirt[2] - b) * dirt;
      const sh = clamp(0.85 + h * 0.08, 0.7, 1.25);
      r *= sh; gg *= sh; b *= sh;
      if (map.water[k]) [r, gg, b] = MC.water;
      else if (map.terrain[k]) [r, gg, b] = MC.rock;
      img.data[k * 4] = r; img.data[k * 4 + 1] = gg; img.data[k * 4 + 2] = b; img.data[k * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // ley nodes: where a ley tower can stand
    c.fillStyle = '#b49cff';
    for (const n of (map.ley && map.ley.nodes) || []) c.fillRect(n.x - 1, n.z - 1, 2, 2);
    this.miniBase = cv;
    // terrain + trees, redrawn only when a tree falls (drawing ~2500 trees every update was costly on phones)
    this.miniStatic = document.createElement('canvas');
    this.treesDirty = true;
    this.miniFog = document.createElement('canvas');
    this.miniFog.width = this.miniFog.height = N;
    this.fogCtx = this.miniFog.getContext('2d');
    this.fogImg = this.fogCtx.createImageData(N, N);
  }
  renderMini(dt) {
    const g = this.g, W = g.world, map = W.map, N = map.size;
    const c = this.mctx, S = this.mini.width, k = S / N;
    c.imageSmoothingEnabled = true;
    const st = this.miniStatic;
    if (this.treesDirty || st.width !== S) {
      this.treesDirty = false;
      st.width = st.height = S;
      const sc = st.getContext('2d');
      sc.imageSmoothingEnabled = true;
      sc.drawImage(this.miniBase, 0, 0, S, S);
      sc.fillStyle = this.miniTree;
      for (const t of W.trees) if (t.wood > 0) sc.fillRect(t.cx * k, t.cz * k, k + 0.4, k + 0.4);
    }
    c.drawImage(st, 0, 0);
    const fog = g.fog;
    // entities
    for (const e of W.list) {
      if (e.removed || e.dead || e.inside || e.kind === 'bramble') continue;
      const own = e.owner === g.pid;
      const shape = access.cb && SHAPE[e.owner]; // (colour-blind colours, #35: a shape per player as well)
      if (e.kind === 'unit') {
        if (!own && !fog.sees(e)) continue;
        c.fillStyle = e.owner === 2 ? neutralCss() : PLAYER_CSS[e.owner];
        if (shape) {
          shapePath(c, shape, e.x * k, e.z * k, (e.d.hero ? 3.4 : 2.4) * Math.max(1, k / 2));
          c.fill(); c.lineWidth = 0.9; c.strokeStyle = 'rgba(0,0,0,0.8)'; c.stroke();
          continue;
        }
        const s = e.d.hero ? 5 : 3.2;
        c.fillRect(e.x * k - s / 2, e.z * k - s / 2, s, s);
      } else {
        if (!own && !e.seen && fog.enabled) continue;
        c.fillStyle = e.kind === 'mine' ? '#ffd23a' : e.owner < 0 ? '#ff9a3a' : PLAYER_CSS[e.owner];
        const s = e.d.size * k;
        c.fillRect(e.fp.ox * k, e.fp.oz * k, s, s);
        c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1;
        c.strokeRect(e.fp.ox * k, e.fp.oz * k, s, s);
        if (shape) { shapePath(c, shape, e.x * k, e.z * k, Math.min(s * 0.3, 4.5)); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fill(); }
      }
    }
    if (fog.enabled) {
      const d = this.fogImg.data;
      for (let i = 0; i < N * N; i++) {
        d[i * 4 + 3] = fog.vis[i] ? 0 : fog.explored[i] ? 110 : 235;
      }
      this.fogCtx.putImageData(this.fogImg, 0, 0);
      c.drawImage(this.miniFog, 0, 0, S, S);
    }
    // Tunnels (Het Smidsvolk, #58): a dotted line between your own entrances, the shortest net that joins them all
    const ent = W.list.filter((e) => e.kind === 'building' && e.owner === g.pid && !e.removed && e.progress >= 1 && e.d.tunnel);
    if (ent.length > 1) {
      c.save();
      c.setLineDash([3, 3]); c.strokeStyle = 'rgba(255,170,80,0.9)'; c.lineWidth = 1.5;
      const net = [ent[0]], rest = ent.slice(1);
      while (rest.length) {
        let bi = 0, bj = 0, bd = Infinity;
        rest.forEach((o, i) => net.forEach((q, j) => { const d = (o.x - q.x) ** 2 + (o.z - q.z) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }));
        const o = rest.splice(bi, 1)[0], q = net[bj];
        c.beginPath(); c.moveTo(o.x * k, o.z * k); c.lineTo(q.x * k, q.z * k); c.stroke();
        net.push(o);
      }
      c.restore();
    }
    // Wonders (#59): a star in the builder's colour, for everyone (a finished one has a golden rim)
    for (const e of W.list) {
      if (e.kind !== 'building' || e.removed || !e.d.wonder) continue;
      const x = e.x * k, z = e.z * k, R = Math.max(5, 3 * k);
      c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * 0.45 : R; c.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r); }
      c.closePath();
      c.fillStyle = PLAYER_CSS[e.owner] || '#fff'; c.fill();
      c.strokeStyle = e.progress >= 1 ? '#ffe27a' : 'rgba(0,0,0,0.8)'; c.lineWidth = 1.5; c.stroke();
    }
    // pings
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.t -= dt;
      if (p.t <= 0) { this.pings.splice(i, 1); continue; }
      const r = 4 + ((p.t0 - p.t) % 1) * 14; // a ring that grows once a second
      c.strokeStyle = `rgba(${p.rgb},${Math.min(1, p.t)})`;
      c.lineWidth = 2;
      c.beginPath(); c.arc(p.x * k, p.z * k, r, 0, Math.PI * 2); c.stroke();
    }
    // camera frustum
    const v = g.view, el = g.renderer.domElement;
    const pts = [[0, 0], [el.clientWidth, 0], [el.clientWidth, el.clientHeight], [0, el.clientHeight]].map(([x, y]) => v.groundAt(x, y));
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 1.5;
    c.beginPath();
    pts.forEach((p, i) => { const X = clamp(p.x, -2, N + 2) * k, Z = clamp(p.z, -2, N + 2) * k; if (i) c.lineTo(X, Z); else c.moveTo(X, Z); });
    c.closePath(); c.stroke();
  }

  // ---------- per frame ----------
  update(dt) {
    const g = this.g, W = g.world, P = W.players[g.pid];
    this.t -= dt; this.mt -= dt; this.it -= dt;
    this.updateCaptions();
    if (this.t <= 0) {
      this.t = 0.1;
      $('rGold').textContent = Math.floor(P.gold);
      $('rWood').textContent = Math.floor(P.lumber);
      // Ovenvuur (Het Smidsvolk, #58): the lumber glows while an oven burns, and goes red when the ovens run out
      const OV = factionOf(P.faction).oven, ov = OV ? P.oven || 0 : 0, wr = $('rWood').parentElement;
      if (wr.dataset.ov !== String(ov)) {
        wr.dataset.ov = ov;
        wr.classList.toggle('oven', ov > 0); wr.classList.toggle('cold', ov === 2);
        wr.title = ov === 2 ? 'Hout: je ovens hebben geen hout meer, je werkplaatsen werken op halve snelheid.' : ov ? `Hout: je ovens branden, ${OV.perMin} hout per minuut per werkplaats die iets maakt.` : 'Hout';
      }
      $('rStar').textContent = Math.floor(P.stardust || 0);
      const rf = $('rFood');
      rf.textContent = `${P.food}/${P.foodCap}`;
      rf.classList.toggle('warn', P.food >= P.foodCap);
      // (a mission with an army and no village; `food` can also say when the village comes)
      const mf = g.mission?.def.food;
      rf.parentElement.classList.toggle('hidden', typeof mf === 'function' ? !mf(g.mission) : mf === false);
      // Wonders (#59): the finished wonder that wins first, counting down, for everyone
      let wb = null;
      for (const e of W.list) if (e.kind === 'building' && e.d.wonder && !e.removed && e.progress >= 1 && e.wonderAt > 0 && (!wb || e.wonderAt < wb.wonderAt)) wb = e;
      const wc = $('wonderClock');
      wc.classList.toggle('hidden', !wb);
      if (wb) {
        const left = Math.max(0, Math.ceil(wb.wonderAt - W.time)), who = W.players[wb.owner] ? W.players[wb.owner].name : '';
        wc.textContent = `\u2605 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        wc.style.color = PLAYER_CSS[wb.owner] || '#ffe27a';
        wc.classList.toggle('soon', left <= 60);
        wc.title = wb.owner === g.pid ? `${wb.d.name}: houd het overeind tot de klok op nul staat en je wint.` : `${wb.d.name} van ${who}: ${W.allied(wb.owner, g.pid) ? 'jullie winnen als de klok op nul staat' : 'verwoest het voordat de klok op nul staat'}.`;
      }
      const tm = Math.floor(W.time);
      $('clockTxt').textContent = `${Math.floor(tm / 60)}:${String(tm % 60).padStart(2, '0')}`;
      const full = g.view.moon > 0.5;
      $('dayIcon').innerHTML = full ? '&#9679;' : g.view.night > 0.5 ? '&#9790;' : '&#9728;';
      $('dayIcon').style.color = full ? '#eef2ff' : g.view.night > 0.5 ? '#b8c8ff' : '#ffd34d';
      $('dayIcon').classList.toggle('fullmoon', full);
      // the full moon is announced a minute ahead; the clock's tooltip counts down to it
      // (in a mission that holds the sky, the moon does not turn: no full moon to count down to)
      const nf = W.held ? Infinity : nextFullMoon(W.time);
      $('clock').title = W.held ? W.held.text || 'Hier is het altijd nacht.' : full ? 'Volle maan: de wolven zijn weerwolven.' : `Volle maan over ${Math.floor(nf / 60)}:${String(Math.floor(nf % 60)).padStart(2, '0')}`;
      const moonNo = W.held ? -1 : dayIndex(W.time + nf);
      if (nf > 0 && nf < 60 && this.moonWarned !== moonNo) {
        this.moonWarned = moonNo;
        this.message('Over een minuut is het volle maan: de wolven in de kampen worden dan weerwolven.');
      }
      // Bloeiseizoen (De Woudclans): a blossom next to sun and moon, with a countdown to the next bloom
      const BL = factionOf(W.players[Math.max(0, g.pid)]?.faction).bloom;
      $('bloomIcon').classList.toggle('hidden', !BL);
      if (BL) {
        const night = W.sky && W.sky.mode === 'night' && W.time < W.sky.until;
        const left = night ? 0 : bloomLeft(W.time, BL.dur), nb = left ? 0 : nextBloom(W.time, BL.dur);
        const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        $('bloomIcon').classList.toggle('on', left > 0);
        $('bloomIcon').title = left > 0 ? `Bloeiseizoen, nog ${Math.ceil(left)} s: je gebouwen trainen en verbeteren ${Math.round(BL.speed * 100)}% sneller, en houtsnijders dragen ${BL.wood} hout.`
          : night && bloomLeft(W.time, BL.dur) > 0 ? 'De Eeuwige Nacht houdt de bloei tegen.' : `Bloeiseizoen over ${mmss(nb)} (bij de dageraad).`;
        const bloomNo = dayIndex(W.time);
        if (left > 0 && this.bloomSaid !== bloomNo) { this.bloomSaid = bloomNo; this.message(`Het woud bloeit: ${BL.dur} s lang trainen en verbeteren je gebouwen sneller, en dragen je houtsnijders meer hout.`); }
      }
      // rain, snow or a thunderstorm: shown also with the weather drawing switched off, because it shortens sight
      const wx = g.view.wx, wxOn = wx.amount > 0.15, wk = !wxOn ? '' : wx.storm ? 'storm' : wx.kind;
      if (this.wxKind !== wk) {
        this.wxKind = wk;
        const el = $('wxIcon');
        el.classList.toggle('hidden', !wxOn);
        el.innerHTML = wk === 'storm' ? '&#9928;' : wk === 'snow' ? '&#10052;' : '&#9730;';
        el.title = (wk === 'storm' ? 'Onweer' : wk === 'snow' ? 'Sneeuw' : 'Regen') + ': je eenheden zien minder ver.';
      }
      const types = g.myHeroTypes();
      this.heroBtns.forEach((hb, i) => {
        const t = types[i];
        hb.classList.toggle('hidden', !t);
        if (!t) return;
        const img = hb.querySelector('img');
        if (img.dataset.t !== t) { img.src = g.icons[t]; img.dataset.t = t; }
        const hero = g.myHeroOf(t), R = (P.heroes || {})[t];
        hb.classList.toggle('isdead', !hero);
        hb.querySelector('.lvl').textContent = hero ? hero.level || 1 : R ? R.level : 1;
        if (hero) hb.querySelector('.hpb i').style.width = `${(hero.hp / hero.maxHp) * 100}%`;
        hb.classList.toggle('haspts', !!(R && R.pts > 0 && hero));
      });
      const idle = g.idleWorkers().length;
      const ib = $('idleBtn');
      ib.querySelector('.cnt').textContent = idle;
      ib.classList.toggle('none', idle === 0);
      if (g.touch) this.renderGroups();
      this.renderCard();
    }
    if (this.it <= 0) { this.it = 0.2; this.renderInfo(); }
    if (this.mt <= 0) { this.mt = 0.2; this.renderMini(0.2); }
  }
  destroy() {
    this.el.classList.add('hidden');
    this.card.innerHTML = ''; this.info.innerHTML = ''; this.msgs.innerHTML = '';
    this.tip.classList.add('hidden');
  }
}
