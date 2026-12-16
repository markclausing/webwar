// Toegankelijkheid (#35): team colours for colour blindness (with a shape per player on the minimap), the size of the
// HUD, captions for sounds, and less shaking and flashing. Every setting is kept in localStorage and takes effect at
// once where it can (the colours of units on the field: from the next match).
import { PLAYER_COLORS, PLAYER_CSS } from './config.js';

const STD = { hex: [...PLAYER_COLORS], css: [...PLAYER_CSS] };
// Blue, raspberry red, yellow and sky blue instead of blue, red, green and purple. People with red-green colour
// blindness (the common kinds) see only a blue-yellow axis and lightness; these four sit in its four corners (dark blue,
// dark warm, light warm, light cool), so the worst pair still differs by ΔE 46 (protanopia) and 53 (deuteranopia),
// against 4.5 (blue-purple) and 14 (red-green) for the standard colours. Your own blue stays blue. Seat 2 is the neutral
// camps (Hilde in the last mission); 5 is an ally there, white rather than a second light blue; 6 keeps its orange.
const CB = {
  hex: [0x2f6bff, 0xe0245a, 0x8b7355, 0xeed232, 0x6cc4f0, 0xe8e8e8, 0xf08a1c],
  css: ['#3d7bff', '#ff2d6a', '#b39b7a', '#f5df3a', '#7fd8ff', '#f2f2f2', '#ff9a2e'],
};
// on the minimap the neutral camps are a warm grey then: their usual yellow is the yellow kingdom's
export const neutralCss = () => (access.cb ? '#c8c0b0' : '#e8d36a');
export const SCALES = [0.85, 1, 1.15, 1.3];
const KEY = { cb: 'ww_cb', ui: 'ww_ui', subs: 'ww_subs', calm: 'ww_calm' };
const ls = typeof window !== 'undefined' ? window.localStorage : null; // (through window: Node warns at a bare localStorage)
const get = (k) => { try { return ls?.getItem(KEY[k]) ?? null; } catch { return null; } };
// less shaking and flashing: on by default when the system asks for less motion
const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const access = {
  cb: get('cb') === '1',
  ui: SCALES.includes(+get('ui')) ? +get('ui') : 1,
  subs: get('subs') === '1',
  calm: (get('calm') ?? (reduced ? '1' : '0')) === '1',
};

const listeners = [];
export function onAccess(fn) { listeners.push(fn); }
export function setAccess(k, v) {
  access[k] = v;
  try { ls?.setItem(KEY[k], typeof v === 'boolean' ? (v ? '1' : '0') : String(v)); } catch { /* private mode: for this visit only */ }
  if (k === 'cb') palette();
  for (const fn of listeners) fn(k, v);
}
// the shared colour lists are changed in place, so every part of the game that reads them sees the new ones
export function palette() {
  const P = access.cb ? CB : STD;
  P.hex.forEach((h, i) => { PLAYER_COLORS[i] = h; });
  P.css.forEach((c, i) => { PLAYER_CSS[i] = c; });
}
palette();

// a shape per player on the minimap, so nobody has to tell the colours apart
export const SHAPE = { 0: 'square', 1: 'triangle', 3: 'circle', 4: 'diamond', 5: 'plus', 6: 'cross' };
export function shapePath(c, shape, x, y, r) {
  c.beginPath();
  switch (shape) {
    case 'triangle': c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.1, y + r * 0.8); c.lineTo(x - r * 1.1, y + r * 0.8); break;
    case 'circle': c.arc(x, y, r, 0, Math.PI * 2); break;
    case 'diamond': c.moveTo(x, y - r * 1.25); c.lineTo(x + r * 1.1, y); c.lineTo(x, y + r * 1.25); c.lineTo(x - r * 1.1, y); break;
    case 'plus': { const w = r * 0.45; c.rect(x - w, y - r, 2 * w, 2 * r); c.rect(x - r, y - w, 2 * r, 2 * w); break; }
    case 'cross': { const w = r * 0.5; c.moveTo(x - r, y - r + w); c.lineTo(x - r + w, y - r); c.lineTo(x + r, y + r - w); c.lineTo(x + r - w, y + r); c.closePath();
      c.moveTo(x + r, y - r + w); c.lineTo(x + r - w, y - r); c.lineTo(x - r, y + r - w); c.lineTo(x - r + w, y + r); break; }
    default: c.rect(x - r, y - r, 2 * r, 2 * r);
  }
  c.closePath();
}

// Captions: what a sound tells you, for the events that have no words of their own (#35). By event, not by sound,
// because one sound serves several events (a howl is wolves, or a dragon taking off).
export const CAPTIONS = {
  breath: 'Drakenvuur', takeoff: 'Vleugelslagen van een draak', howl: 'Wolven huilen', hunt: 'Gehuil: de jacht begint',
  destroyed: 'Een gebouw stort in', quake: 'De grond beeft', eruption: 'Een uitbarsting', giant: 'Zware voetstappen',
  whistle: 'Een fluitsignaal', tidalwave: 'Een vloedgolf', springtide: 'Springtij', maelstrom: 'Een draaikolk',
  lavafissure: 'Lava borrelt op', deploycannon: 'Een kanon wordt opgesteld', smokecloud: 'Sissende rook',
  swarm: 'Gezoem van bijen', tidesong: 'Gezang uit zee', tidespring: 'Gezang uit zee', deepcall: 'Een roep uit de diepte',
  hawkeye: 'Een valk krijst', starfall: 'Vallende sterren', fireball: 'Een vuurbal', ringbell: 'Een klok luidt',
  incoming: 'Gesuis in de lucht', impact: 'Een inslag', lightning: 'Bliksem', thicket: 'Takken kraken', rush: 'Een stormloop',
};
