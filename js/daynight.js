// Day/night cycle shared by the simulation (night power) and the view (lighting).
import { DAY_LENGTH } from './config.js';
import { smoothstep } from './util.js';

// position in the day, 0..1 (the game starts in the morning)
export function dayPhase(t) {
  return ((t + DAY_LENGTH * 0.05) % DAY_LENGTH) / DAY_LENGTH;
}
// 0 = full day, 1 = full night, with soft dusk and dawn
export function nightAt(t) {
  const ph = dayPhase(t);
  if (ph > 0.6 && ph < 0.7) return smoothstep(0.6, 0.7, ph);
  if (ph >= 0.7 && ph < 0.92) return 1;
  if (ph >= 0.92) return 1 - smoothstep(0.92, 1.0, ph);
  return 0;
}

// Moon phases: every third night is a full moon (the first one is the third night of the match).
export const MOON_EVERY = 3;
export const dayIndex = (t) => Math.floor((t + DAY_LENGTH * 0.05) / DAY_LENGTH);
export const fullMoonDay = (t) => dayIndex(t) % MOON_EVERY === MOON_EVERY - 1;
// how full-moonlit it is: the night's darkness on a full-moon night, else 0
export const fullMoonAt = (t, night = nightAt(t)) => (fullMoonDay(t) ? night : 0);
// seconds until the next full moon rises (0 while it is up)
export function nextFullMoon(t) {
  if (fullMoonAt(t) > 0.5) return 0;
  let d = dayIndex(t);
  if (!fullMoonDay(t) || dayPhase(t) > 0.7) d = d + 1;
  while (d % MOON_EVERY !== MOON_EVERY - 1) d++;
  return d * DAY_LENGTH - DAY_LENGTH * 0.05 + DAY_LENGTH * 0.65 - t;
}

// Bloeiseizoen (De Woudclans): the forest blooms for `dur` seconds from each real dawn, from the second day on.
// Seconds of bloom left now (0 when it is not blooming).
export function bloomLeft(t, dur) {
  const into = dayPhase(t) * DAY_LENGTH;
  return dayIndex(t) >= 1 && into < dur ? dur - into : 0;
}
// seconds until the next bloom starts (0 while it blooms)
export function nextBloom(t, dur) {
  if (bloomLeft(t, dur) > 0) return 0;
  return (Math.max(1, dayIndex(t) + 1)) * DAY_LENGTH - DAY_LENGTH * 0.05 - t;
}
