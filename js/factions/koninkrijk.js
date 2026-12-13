// Het Koninkrijk: knights, stone keeps and a hero who grows with every battle.
// A faction is plain data; the sim, AI and HUD read it per player (see js/factions/index.js).
import { wonder } from './wonder.js';

export const KONINKRIJK = {
  id: 'koninkrijk',
  name: 'Het Koninkrijk',
  desc: 'Ridders, stenen burchten en een Kampioen die met elk gevecht sterker wordt.',
  hall: 'keep',          // main building: start building, trains workers, drop-off
  worker: 'peasant',
  hero: 'champion',      // the hero you start with
  heroes: ['champion', 'archmage', 'stargazer'],  // the Altaar der Helden calls up the others
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'castle' }],  // 2nd and 3rd hero
  startWorkers: 5,
  buildMenu: ['farm', 'barracks', 'tower', 'keep', 'swanpond', 'blacksmith', 'magetower', 'altar', 'belltower', 'leytower', 'cathedral'],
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
      name: 'Kampioen', desc: 'Held. Een taaie strijder met een hamer die de grond laat beven.', hero: true,
      hp: 700, armor: 4, speed: 3.4, radius: 0.55, dmg: [24, 30], range: 0.5, cooldown: 1.5, windup: 0.45,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.1,
      abilities: ['slam', 'bless', 'skyhammer'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
      aiLearn: ['slam', 'bless', 'slam', 'bless', 'slam', 'skyhammer'],
    },
    archmage: {
      name: 'Hofmagiër', desc: 'Held. Werpt vuurballen en brengt het leger met een teleport naar huis.', hero: true,
      hp: 560, armor: 1, speed: 3.2, radius: 0.5, dmg: [18, 24], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'fire', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.1,
      abilities: ['fireball', 'recall', 'firerain'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['fireball', 'recall', 'fireball', 'recall', 'fireball', 'firerain'],
    },
    stargazer: {
      name: 'Sterrenzieneres', desc: 'Held. Laat sterren vallen en maakt van de nacht even dag.', hero: true,
      hp: 540, armor: 1, speed: 3.2, radius: 0.5, dmg: [18, 23], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'spark', sight: 13, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.1,
      abilities: ['fallingstar', 'dawn', 'meteor'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['fallingstar', 'dawn', 'fallingstar', 'fallingstar', 'dawn', 'meteor'],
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
    // a farm's scarecrow comes alive at night and guards the yard (it cannot be ordered around)
    scarecrow: {
      name: 'Levende vogelverschrikker', desc: 'Komt \'s nachts tot leven en verdedigt het erf van zijn boerderij. Bij zonsopgang wordt hij weer stro.', guard: true,
      hp: 260, armor: 1, speed: 2.8, radius: 0.42, dmg: [9, 12], range: 0.5, cooldown: 1.4, windup: 0.4,
      sight: 8, acquire: 6, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 25, height: 1.7,
    },
    runeguardian: {
      name: 'Runenwachter', desc: 'Een trage stenen golem met gloeiende runen. Doet dubbele schade aan gebouwen.', requires: 'castle',
      hp: 950, armor: 5, speed: 2.3, radius: 0.72, dmg: [30, 38], range: 0.6, cooldown: 2.0, windup: 0.55, vsBuildings: 2,
      sight: 9, acquire: 8, cost: { gold: 230, lumber: 100, stardust: 30 }, food: 4, time: 32, xp: 100, height: 2.4,
    },
    swanknight: {
      name: 'Zwanenridder', desc: 'Vliegende ridder op een reuzenzwaan: duikt op zijn doel en vliegt over bossen en kliffen. Alleen afstandseenheden en torens kunnen hem raken.',
      hp: 400, armor: 2, speed: 5.0, radius: 0.6, dmg: [17, 21], range: 0.6, cooldown: 1.5, windup: 0.35,
      sight: 12, acquire: 9, cost: { gold: 195, lumber: 80, stardust: 20 }, food: 3, time: 26, xp: 90, height: 1.9, air: true, fly: 2.4,
    },
  },
  buildings: {
    // the wonder (#59): equally strong for every faction, see js/factions/wonder.js
    cathedral: wonder('Kathedraal van het Ochtendlicht', 'Witte steen met gouden spitsen en een roosvenster dat in de ochtendzon gloeit.', 'castle', 11),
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
      trains: ['priest', 'apprentice', 'runeguardian'],
    },
    belltower: {
      name: 'Klokkentoren', desc: 'Luid de klok: eigen eenheden in de buurt vechten en lopen een tijdje sneller.', requires: 'castle',
      hp: 750, armor: 3, size: 2, food: 0, cost: { gold: 150, lumber: 100 }, time: 30, sight: 10, height: 6.2,
      abilities: ['ringbell'],
    },
    altar: {
      name: 'Altaar der Helden', desc: 'Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 50 }, time: 40, sight: 9, height: 3.4,
      trains: ['champion', 'archmage', 'stargazer'], altar: true,
    },
    blacksmith: {
      name: 'Smidse', desc: 'Smeedt betere wapens en pantsers voor je soldaten.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 30, sight: 8, height: 3.0,
      researches: ['forgeWeapons', 'forgeArmor'],
    },
    farm: {
      name: 'Boerderij', desc: 'Levert 6 voedsel.',
      hp: 450, armor: 1, size: 2, food: 6, cost: { gold: 60, lumber: 45 }, time: 18, sight: 7, height: 2.6, guardian: 'scarecrow',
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
    // stands on a ley node (see map.ley) and draws stardust from the ley line
    leytower: {
      name: 'Leytoren', desc: 'Staat op een knooppunt van een leylijn en tapt er sterrenstof uit. Alleen te bouwen op een vrij knooppunt.', ley: true,
      hp: 650, armor: 3, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 28, sight: 8, height: 4.2,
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
    // hero spells have three levels (learned with skill points); ultimates one, from hero level 6
    slam: {
      name: 'Hamerslag', desc: 'Slaat op de grond: schade en verdoving rondom de held.', levels: 3,
      effect: 'stunNova', cooldown: 10, radius: 3.6, dmg: [60, 100, 140], stun: [1.2, 1.6, 2.0], // (was 70/120/170: #42, the balance of all three factions)
    },
    ringbell: {
      name: 'Klok luiden', desc: 'Eigen eenheden binnen 10 vakken krijgen 15 s lang +25% aanval en lopen 20% sneller.',
      effect: 'rallyNova', cooldown: 60, radius: 10, duration: 15, dmg: 0.25, speed: 0.2,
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
      name: 'Zegening', desc: 'Geneest alle eigen eenheden in de buurt.', levels: 3,
      effect: 'healNova', cooldown: 15, radius: 6, heal: [120, 180, 240],
    },
    skyhammer: {
      name: 'Hemelhamer', desc: 'Eindspreuk. Een reusachtige hamer valt uit de lucht: zware schade en 3 s verdoving.', ult: true, stardust: 40,
      effect: 'meteor', target: 'point', range: 10, cooldown: 180, radius: 4, delay: 1.0, dmg: 320, stun: 3, buildings: 0.5,
    },
    fireball: {
      name: 'Vuurbal', desc: 'Een vuurbal op een vijand: schade, een korte verdoving en spatschade eromheen.', levels: 3,
      effect: 'bolt', target: 'unit', targets: 'enemy', range: 8, cooldown: 8, dmg: [90, 140, 190], stun: 0.6, splash: 1.6,
    },
    recall: {
      name: 'Teleport', desc: 'De held en eigen eenheden om hem heen springen naar een eigen gebouw, waar ook op de kaart.', levels: 3,
      effect: 'recall', target: 'building', radius: 4, cooldown: [90, 75, 60],
    },
    firerain: {
      name: 'Vuurregen', desc: 'Eindspreuk. Zes seconden lang regent het vuur op een plek.', ult: true, stardust: 40,
      effect: 'rain', target: 'point', range: 10, cooldown: 180, radius: 4, waves: 6, dmg: 42, buildings: 0.5, fire: true,
    },
    fallingstar: {
      name: 'Vallende ster', desc: 'Een ster valt op een plek: schade aan alle vijanden daar.', levels: 3,
      effect: 'meteor', target: 'point', range: 9, cooldown: 10, radius: 2.5, delay: 0.8, dmg: [80, 130, 180],
    },
    dawn: {
      name: 'Dageraad', desc: 'Maakt van de nacht even dag: geen nachtkracht voor de vijand, en jouw eenheden kijken verder.', levels: 3,
      effect: 'sky', sky: 'day', cooldown: 90, duration: [15, 20, 25], sight: 3,
    },
    meteor: {
      name: 'Meteoor', desc: 'Eindspreuk. Een brandende meteoor slaat in: enorme schade, verdoving, ook aan gebouwen.', ult: true, stardust: 40,
      effect: 'meteor', target: 'point', range: 10, cooldown: 200, radius: 3.5, delay: 1.5, dmg: 380, stun: 2, buildings: 1, fire: true,
    },
  },
  // roles for the computer opponent (js/ai.js)
  ai: {
    farm: 'farm', barracks: 'barracks', tower: 'tower',
    melee: 'swordsman', ranged: 'bowman', heavy: 'knight',
    air: 'swanknight', airBuilding: 'swanpond',
    aoeSpell: 'slam', healSpell: 'bless',
    smith: 'blacksmith', casterBuilding: 'magetower', healer: 'priest', slower: 'apprentice',
    heroOrder: ['champion', 'stargazer', 'archmage'],  // which heroes the computer calls up first
    siege: 'runeguardian', warBuilding: 'belltower',
  },
};
