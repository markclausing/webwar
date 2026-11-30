// Weather: a fixed schedule per match, worked out from the map's seed, so every player (and the guest)
// sees the same rain at the same moment. Winter brings snow instead of rain; on summer and swamp nights
// a heavy shower can turn into a thunderstorm.
import { hash32, smoothstep, lerp } from './util.js';
import { nightAt } from './daynight.js';

export const WEATHER_SLOT = 70;    // seconds per weather spell
export const SIGHT_LOSS = 0.15;    // in the heaviest rain or snow your units see 15% less far
const DRY = { zomer: 0.6, moeras: 0.45, winter: 0.5 }; // share of dry spells per landscape

// how heavy the rain (or snow) is in one weather spell: 0 = dry
function spell(seed, landscape, slot) {
  if (slot < 2) return 0; // the first two minutes and a bit are always dry
  const h = hash32((seed | 0) * 9176 + slot * 7919 + 13) / 4294967295;
  const dry = DRY[landscape] ?? 0.6;
  return h < dry ? 0 : 0.35 + ((h - dry) / (1 - dry)) * 0.65;
}
// map: needs .seed and .landscape; t: game time in seconds
export function weatherAt(map, t) {
  const slot = Math.floor(t / WEATHER_SLOT), f = (t - slot * WEATHER_SLOT) / WEATHER_SLOT;
  const a0 = spell(map.seed, map.landscape, slot), a1 = spell(map.seed, map.landscape, slot + 1);
  // the weather turns gradually in the last quarter of a spell
  const amount = lerp(a0, a1, smoothstep(0.75, 1, f));
  const snow = map.landscape === 'winter';
  const storm = !snow && amount > 0.55 && nightAt(t) > 0.5 && (hash32((map.seed | 0) * 31 + slot) & 3) !== 0;
  return { amount, kind: amount < 0.02 ? 'clear' : snow ? 'snow' : 'rain', storm };
}
export const sightMul = (w) => 1 - SIGHT_LOSS * w.amount;
