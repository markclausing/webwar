// Het Koninkrijk: knights, stone keeps and a hero who grows with every battle.
// A faction is plain data; the sim, AI and HUD read it per player (see js/factions/index.js).
export const KONINKRIJK = {
  id: 'koninkrijk',
  name: 'Het Koninkrijk',
  desc: 'Ridders, stenen burchten en een Kampioen die met elk gevecht sterker wordt.',
  hall: 'keep',          // main building: start building, trains workers, drop-off
  worker: 'peasant',
  hero: 'champion',
  startWorkers: 5,
  buildMenu: ['farm', 'barracks', 'tower', 'keep', 'swanpond', 'blacksmith', 'magetower'],
  units: {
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
    priest: {
      name: 'Priester', desc: 'Geneest gewonde eigen eenheden in de buurt, vanzelf (autocast).',
      hp: 260, armor: 0, speed: 3.0, radius: 0.4, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'spark', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.45,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['heal'],
    },
    apprentice: {
      name: 'Tovenaarsleerling', desc: 'Vertraagt vijanden met een spreuk, vanzelf (autocast).',
      hp: 240, armor: 0, speed: 3.0, radius: 0.4, dmg: [10, 12], range: 6.0, cooldown: 1.7, windup: 0.45,
      projectile: 'spark', sight: 10, acquire: 8, cost: { gold: 140, lumber: 40 }, food: 2, time: 22, xp: 45, height: 1.5,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['slow'],
    },
    swanknight: {
      name: 'Zwanenridder', desc: 'Vliegende ridder op een reuzenzwaan: duikt op zijn doel en vliegt over bossen en kliffen. Alleen afstandseenheden en torens kunnen hem raken.',
      hp: 400, armor: 2, speed: 5.0, radius: 0.6, dmg: [17, 21], range: 0.6, cooldown: 1.5, windup: 0.35,
      sight: 12, acquire: 9, cost: { gold: 195, lumber: 80 }, food: 3, time: 26, xp: 90, height: 1.9, air: true, fly: 2.4,
    },
  },
  buildings: {
    keep: {
      name: 'Burcht', desc: 'Hoofdgebouw. Traint boeren en ontvangt grondstoffen.',
      hp: 1800, armor: 5, size: 4, food: 12, cost: { gold: 385, lumber: 205 }, time: 60,
      trains: ['peasant'], dropoff: true, sight: 12, height: 5.6, upgradeTo: 'castle',
    },
    castle: {
      name: 'Kasteel', desc: 'Een uitgebreide burcht: sterker, en nodig voor de zwaarste smeedkunst.', upgradeOf: 'keep',
      hp: 2400, armor: 6, size: 4, food: 12, cost: { gold: 300, lumber: 200 }, time: 60,
      trains: ['peasant'], dropoff: true, sight: 13, height: 7.2,
    },
    magetower: {
      name: 'Magiërstoren', desc: 'Een toren vol boeken en kristallen. Traint priesters en tovenaarsleerlingen.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 120 }, time: 34, sight: 9, height: 5.0,
      trains: ['priest', 'apprentice'],
    },
    blacksmith: {
      name: 'Smidse', desc: 'Smeedt betere wapens en pantsers voor je soldaten.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 30, sight: 8, height: 3.0,
      researches: ['forgeWeapons', 'forgeArmor'],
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
    swanpond: {
      name: 'Zwanenvijver', desc: 'Een vijver met een zwanenhuis. Traint zwanenridders.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 160, lumber: 140 }, time: 34,
      trains: ['swanknight'], sight: 9, height: 2.6,
    },
  },
  // researched at the Smidse; levels 2 and 3 need a Kasteel
  upgrades: {
    forgeWeapons: {
      name: 'Wapens smeden', short: 'Wapens', desc: 'Scherpere zwaarden, pijlen en lansen: +10% schade per niveau voor al je soldaten (niet voor de held en de boeren).',
      dmg: 0.1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'castle' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'castle' },
      ],
    },
    forgeArmor: {
      name: 'Pantser smeden', short: 'Pantser', desc: 'Dikkere harnassen en schilden: +1 pantser per niveau voor al je soldaten (niet voor de held en de boeren).',
      armor: 1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'castle' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'castle' },
      ],
    },
  },
  abilities: {
    slam: {
      name: 'Hamerslag', desc: 'Slaat op de grond: schade en verdoving rondom de held.',
      effect: 'stunNova', cooldown: 10, radius: 3.6, dmg: (lv) => 45 + 25 * lv, stun: (lv) => 1 + 0.2 * lv,
    },
    heal: {
      name: 'Genezen', desc: 'Geneest een gewonde eigen eenheid met 45 levenspunten.',
      effect: 'heal', target: 'unit', targets: 'ally', mana: 20, cooldown: 1.2, range: 6, heal: 45, autocast: true,
    },
    slow: {
      name: 'Vertragen', desc: 'Een vijand loopt 12 s lang 40% langzamer en valt 25% trager aan.',
      effect: 'slow', target: 'unit', targets: 'enemy', mana: 40, cooldown: 2, range: 7, duration: 12, speed: 0.4, attack: 0.25, autocast: true,
    },
    bless: {
      name: 'Zegening', desc: 'Geneest alle eigen eenheden in de buurt.',
      effect: 'healNova', cooldown: 15, radius: 6, heal: (lv) => 90 + 30 * lv,
    },
  },
  // roles for the computer opponent (js/ai.js)
  ai: {
    farm: 'farm', barracks: 'barracks', tower: 'tower',
    melee: 'swordsman', ranged: 'bowman', heavy: 'knight',
    air: 'swanknight', airBuilding: 'swanpond',
    aoeSpell: 'slam', healSpell: 'bless',
    smith: 'blacksmith', casterBuilding: 'magetower', healer: 'priest', slower: 'apprentice',
  },
};
