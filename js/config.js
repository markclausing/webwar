// Game data: units, buildings, abilities. All names are original.

export const MAP_SIZE = 96;
export const TICK = 0.05;          // 20 simulation ticks per second
export const SNAP_EVERY = 2;       // network snapshot every 2 ticks (10 Hz)
export const START_RES = { gold: 500, lumber: 150 };
export const MAX_FOOD = 100;
export const DAY_LENGTH = 240;     // seconds for a full day/night cycle

export const PLAYER_COLORS = [0x2f6bff, 0xe0352b, 0x8b7355];
export const PLAYER_CSS = ['#3d7bff', '#ff4a3d', '#b39b7a'];

export const UNITS = {
  peasant: {
    name: 'Boer', desc: 'Verzamelt goud en hout en bouwt gebouwen.',
    hp: 220, armor: 0, speed: 3.0, radius: 0.4, dmg: [4, 6], range: 0.4, cooldown: 1.5, windup: 0.35,
    sight: 9, acquire: 0, cost: { gold: 75, lumber: 0 }, food: 1, time: 12, worker: true, xp: 20, height: 1.35,
  },
  swordsman: {
    name: 'Zwaardvechter', desc: 'Stevige infanterie voor de frontlinie.',
    hp: 420, armor: 2, speed: 3.0, radius: 0.48, dmg: [12, 14], range: 0.45, cooldown: 1.3, windup: 0.4,
    sight: 10, acquire: 8, cost: { gold: 120, lumber: 10 }, food: 2, time: 16, xp: 40, height: 1.5,
  },
  bowman: {
    name: 'Boogschutter', desc: 'Schiet pijlen vanaf afstand.',
    hp: 260, armor: 0, speed: 3.0, radius: 0.42, dmg: [15, 18], range: 6.5, cooldown: 1.6, windup: 0.5,
    projectile: 'arrow', sight: 11, acquire: 9, cost: { gold: 110, lumber: 40 }, food: 2, time: 16, xp: 40, height: 1.45,
  },
  knight: {
    name: 'Ridder', desc: 'Snelle, zware cavalerie.',
    hp: 780, armor: 4, speed: 4.4, radius: 0.7, dmg: [26, 32], range: 0.5, cooldown: 1.4, windup: 0.4,
    sight: 10, acquire: 8, cost: { gold: 210, lumber: 90 }, food: 4, time: 26, xp: 90, height: 2.2,
  },
  champion: {
    name: 'Kampioen', desc: 'Held. Wordt sterker met elk niveau.', hero: true,
    hp: 700, armor: 4, speed: 3.4, radius: 0.55, dmg: [24, 30], range: 0.5, cooldown: 1.5, windup: 0.45,
    sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 200, height: 2.1,
    abilities: ['slam', 'bless'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
  },
  bandit: {
    name: 'Bandiet', desc: 'Struikrover uit de bossen.', creep: true,
    hp: 280, armor: 1, speed: 3.0, radius: 0.45, dmg: [9, 12], range: 0.45, cooldown: 1.3, windup: 0.4,
    sight: 8, acquire: 5, xp: 55, bounty: 14, height: 1.45,
  },
  brute: {
    name: 'Bandietenhoofdman', desc: 'Leider van de bende.', creep: true,
    hp: 650, armor: 2, speed: 2.9, radius: 0.6, dmg: [20, 26], range: 0.5, cooldown: 1.6, windup: 0.5,
    sight: 8, acquire: 5, xp: 120, bounty: 32, height: 2.0,
  },
  wolf: {
    name: 'Woudwolf', desc: 'Jaagt in roedels.', creep: true,
    hp: 230, armor: 0, speed: 4.0, radius: 0.5, dmg: [8, 11], range: 0.4, cooldown: 1.0, windup: 0.3,
    sight: 8, acquire: 5, xp: 40, bounty: 10, height: 1.0,
  },
};

export const BUILDINGS = {
  keep: {
    name: 'Burcht', desc: 'Hoofdgebouw. Traint boeren en ontvangt grondstoffen.',
    hp: 1800, armor: 5, size: 4, food: 12, cost: { gold: 385, lumber: 205 }, time: 60,
    trains: ['peasant'], dropoff: true, sight: 12, height: 5.6,
  },
  farm: {
    name: 'Boerderij', desc: 'Levert 6 voedsel.',
    hp: 450, armor: 1, size: 2, food: 6, cost: { gold: 60, lumber: 45 }, time: 18, sight: 7, height: 2.6,
  },
  barracks: {
    name: 'Kazerne', desc: 'Traint soldaten.',
    hp: 1100, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 110 }, time: 32,
    trains: ['swordsman', 'bowman', 'knight'], sight: 9, height: 3.4,
  },
  tower: {
    name: 'Wachttoren', desc: 'Verdedigt de omgeving met pijlen.',
    hp: 600, armor: 3, size: 2, food: 0, cost: { gold: 90, lumber: 110 }, time: 24, sight: 11, height: 5.2,
    attack: { dmg: [16, 20], range: 8, cooldown: 1.2, projectile: 'arrow' },
  },
};

export const MINE = { name: 'Goudmijn', desc: 'Bron van goud.', gold: 12500, size: 3, height: 2.6 };

export const ABILITIES = {
  slam: {
    name: 'Hamerslag', desc: 'Slaat op de grond: schade en verdoving rondom de held.',
    cooldown: 10, radius: 3.6, dmg: (lv) => 45 + 25 * lv, stun: (lv) => 1 + 0.2 * lv,
  },
  bless: {
    name: 'Zegening', desc: 'Geneest alle eigen eenheden in de buurt.',
    cooldown: 15, radius: 6, heal: (lv) => 90 + 30 * lv,
  },
};

export const HERO_XP = [0, 200, 500, 900, 1400, 2000];
export const HERO_MAX_LEVEL = 6;
export const REVIVE = { gold: (lv) => 100 + 40 * lv, time: 20 };
export const WORKER = { carry: 10, chop: 3.0, mine: 1.0 };
export const BUILD_MENU = ['farm', 'barracks', 'tower', 'keep'];

// Index tables for compact network packing
export const TYPE_LIST = ['peasant', 'swordsman', 'bowman', 'knight', 'champion', 'bandit', 'brute', 'wolf',
  'keep', 'farm', 'barracks', 'tower', 'mine'];
export const TYPE_INDEX = Object.fromEntries(TYPE_LIST.map((t, i) => [t, i]));
export const ANIM_LIST = ['idle', 'walk', 'work', 'dead', 'inside'];
export const CARRY_LIST = [null, 'gold', 'wood'];

export function defOf(type) {
  return UNITS[type] || BUILDINGS[type] || (type === 'mine' ? MINE : null);
}
export function kindOf(type) {
  if (UNITS[type]) return 'unit';
  if (BUILDINGS[type]) return 'building';
  return 'mine';
}
