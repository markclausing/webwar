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
