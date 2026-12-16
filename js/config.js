// Game data: units, buildings, abilities. All names are original.
import { FACTIONS } from './factions/index.js';

export const MAP_SIZE = 96;
export const TICK = 0.05;          // 20 simulation ticks per second
export const SNAP_EVERY = 2;       // network snapshot every 2 ticks (10 Hz)
export const START_RES = { gold: 500, lumber: 150 };
export const MAX_FOOD = 100;
export const DAY_LENGTH = 240;     // seconds for a full day/night cycle

// players 0 and 1, then the neutral creeps (2), then players 3 and 4 on four-player maps
export const NEUTRAL = 2;
export const PLAYER_COLORS = [0x2f6bff, 0xe0352b, 0x8b7355, 0x2fb84a, 0x9a4ee0, 0x1fb0b8, 0xf08a1c]; // (5 and 6: the finale's allies, missie 9)
export const PLAYER_CSS = ['#3d7bff', '#ff4a3d', '#b39b7a', '#3fd25a', '#b06cf2', '#2fd0d6', '#ff9a2e'];

// Unit and building registries: every faction's types (see js/factions/) plus neutral creeps.
export const CREEPS = {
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
  // tame: a hero can tame it once it is weakened (below 30% health)
  wolf: {
    name: 'Woudwolf', desc: 'Jaagt in roedels. Te temmen.', creep: true, tame: true, food: 2,
    hp: 230, armor: 0, speed: 4.0, radius: 0.5, dmg: [8, 11], range: 0.4, cooldown: 1.0, windup: 0.3,
    sight: 8, acquire: 5, xp: 40, bounty: 10, height: 1.0,
  },
  giantfrog: {
    name: 'Reuzenkikker', desc: 'Woont aan het meer en slaat toe met zijn tong. Te temmen.', creep: true, tame: true, food: 2,
    hp: 320, armor: 1, speed: 3.2, radius: 0.55, dmg: [10, 14], range: 1.6, cooldown: 1.3, windup: 0.3,
    sight: 8, acquire: 5, xp: 50, bounty: 12, height: 1.0,
  },
  // a wolf of a camp under the full moon (it turns back at dawn); its howl spurs on the pack
  werewolf: {
    name: 'Weerwolf', desc: 'Een woudwolf onder de volle maan: groter en sterker, en zijn gehuil zweept de roedel op. Bij zonsopgang is het weer een wolf.', creep: true, food: 2,
    hp: 520, armor: 2, speed: 4.3, radius: 0.6, dmg: [18, 24], range: 0.45, cooldown: 1.0, windup: 0.3,
    sight: 9, acquire: 6, xp: 90, bounty: 24, height: 1.6, howl: { radius: 9, dur: 8, dmg: 0.3, speed: 0.25, cooldown: 22 },
  },
  // the shades (campaign, missie 5): shadows without a body, out of the dark where the moonlight is drained to
  shade: {
    name: 'Schim', desc: 'Een schaduw zonder lijf, uit het donker waar het maanlicht heen stroomt. Snel en hongerig, maar er blijft weinig van over als je hem raakt.', creep: true, food: 1,
    hp: 240, armor: 0, speed: 3.5, radius: 0.45, dmg: [14, 18], range: 0.5, cooldown: 1.2, windup: 0.3,
    sight: 9, acquire: 7, xp: 30, bounty: 5, height: 1.6,
  },
  shadelord: {
    name: 'De Vale Schim', desc: 'De grootste van de schimmen, met een bleke kroon. Waar hij komt, wordt het donker nog donkerder.', creep: true, food: 4,
    hp: 2200, armor: 3, speed: 3.0, radius: 0.8, dmg: [40, 52], range: 0.8, cooldown: 1.5, windup: 0.45,
    sight: 10, acquire: 8, xp: 220, bounty: 60, height: 2.6, regen: 2,
  },
  // Bubbel (campaign, missie 6): the kraken of Getijdenvorst Marijn, raging with a splinter of the Ember in a tentacle.
  // He swims through deep water and fights there too, and crawls up the quays
  bubbel: {
    name: 'Bubbel', desc: 'De kraken van Getijdenvorst Marijn. In een van zijn tentakels gloeit iets, en hij is razend. Hij zwemt door diep water en kruipt zo de kade op.', creep: true, food: 0,
    hp: 3200, armor: 4, speed: 2.8, radius: 1.0, dmg: [36, 44], range: 1.4, cooldown: 2.0, windup: 0.6, vsBuildings: 2,
    sight: 11, acquire: 8, xp: 300, bounty: 0, height: 3.4, regen: 2,
    amph: { wade: 0.3, swim: 1.0 }, seaFighter: true, cleave: { n: 2, r: 1.6, mul: 0.5 },
  },
  // De vuurgeest (campaign, missie 7): the fire spirit of the Askam, which Sibrand locked in a lantern. Without it no
  // forge of het Smidsvolk burns. It floats; in the mission it only talks
  firespirit: {
    name: 'De vuurgeest', desc: 'De geest van het vuur van de Askam. Zonder hem brandt er geen smidse. Hij was opgesloten in een lantaarn, en dat vond hij niet leuk.', creep: true, food: 0,
    hp: 2000, armor: 5, speed: 4.6, radius: 0.5, dmg: [20, 26], range: 4, cooldown: 1.6, windup: 0.3,
    sight: 10, acquire: 0, xp: 0, bounty: 0, height: 1.7,
  },
  // Asvleugel (campaign, missie 8): the old dragon of the Drakenkam, on her nest with her egg. She fights for you but
  // does not take orders (guard), and goes back to her nest after a fight (home, leash)
  ashwing: {
    name: 'Asvleugel', desc: 'De oude draak van de Drakenkam. Ze bewaakt haar nest en haar ei, en ze luistert naar niemand. Wel spuwt ze vuur over iedereen die eraan komt.', creep: true, guard: true, food: 0,
    hp: 4500, armor: 6, speed: 2.6, radius: 1.25, dmg: [60, 74], range: 1.1, cooldown: 2.0, windup: 0.6,
    sight: 11, acquire: 7, xp: 0, bounty: 0, height: 3.2, breath: { range: 6.5, angle: 0.7, dmg: 110, cooldown: 7 }, leash: 9, leashHeal: 0.03, antiAir: true,
  },
  // Meester Sibrand with the Vale Kroon (campaign, missie 9). The crown turns aside every blow but a hero's (`crown`:
  // the share of the damage that still gets through); his spells are the mission's (js/missions/m9.js)
  sibrand: {
    name: 'Meester Sibrand', desc: 'De hofsterrenkundige, met de Vale Kroon op zijn hoofd. De kroon buigt elke klap af, behalve die van een held.', creep: true, food: 0, crown: 0.12,
    hp: 3000, armor: 4, speed: 3.0, radius: 0.6, dmg: [42, 54], range: 6.5, cooldown: 1.7, windup: 0.5, projectile: 'spark',
    sight: 13, acquire: 9, xp: 0, bounty: 0, height: 2.9, leashHeal: 0.004,
  },
  // Sibrand's ash vultures (campaign, missie 8): they fly, so only bows, towers and flyers reach them; they are after the egg
  asgier: {
    name: 'Asgier', desc: 'Een gier van as en vale veren, door Sibrand gestuurd. Vliegt over alles heen en grijpt wat glimt. Alleen bogen, torens en vliegers raken hem.', creep: true, air: true, fly: 2.6, food: 0,
    hp: 240, armor: 1, speed: 5.2, radius: 0.55, dmg: [9, 12], range: 0.6, cooldown: 1.3, windup: 0.3,
    sight: 10, acquire: 7, xp: 30, bounty: 8, height: 1.4,
  },
  // Grommel de Brugtrol: lives at a bridge and asks a toll from everyone who crosses (see Sim.tolls)
  troll: {
    name: 'Grommel de Brugtrol', desc: 'Woont bij de brug en vraagt tol: 5 goud per eenheid die oversteekt. Wie niet betaalt, krijgt met hem te maken. Verslagen laat hij een tolkist achter; na drie minuten is hij terug.', creep: true,
    hp: 2400, armor: 5, speed: 2.7, radius: 0.75, dmg: [46, 58], range: 0.6, cooldown: 1.8, windup: 0.55,
    sight: 9, acquire: 6, xp: 260, bounty: 0, height: 2.6, regen: 4,
  },
  // the dragon of the nest: one per map. Breathes fire in a cone; badly hurt, it takes to the air (see Sim.dragons)
  dragon: {
    name: 'Oude Draak', desc: 'Slaapt op zijn schat in het nest. Spuwt vuur over alles voor hem, en zwaar gewond vliegt hij op: dan raken alleen boogschutters, magiërs en vliegers hem nog. Verslagen laat hij een drakenei achter.', creep: true,
    hp: 4000, armor: 6, speed: 2.6, radius: 1.25, dmg: [60, 74], range: 1.1, cooldown: 2.0, windup: 0.6,
    sight: 10, acquire: 0, xp: 450, bounty: 120, height: 3.2, breath: { range: 6.5, angle: 0.7, dmg: 120, cooldown: 8 }, takeoff: 0.3, leash: 14, leashHeal: 0.02,
  },
  dragonsky: {
    name: 'Oude Draak', desc: 'De draak vliegt: alleen eenheden die op afstand schieten en vliegers raken hem nog.', creep: true, air: true, fly: 3.2,
    hp: 4000, armor: 6, speed: 3.4, radius: 1.25, dmg: [60, 74], range: 1.4, cooldown: 2.0, windup: 0.6,
    sight: 10, acquire: 6, xp: 450, bounty: 120, height: 3.2, breath: { range: 7, angle: 0.75, dmg: 120, cooldown: 7 }, leash: 14, leashHeal: 0.02,
  },
  // hatched from the dragon egg in your main building: a young flying dragon that spits fire
  youngdragon: {
    name: 'Jonge Draak', desc: 'Uit het drakenei gekropen. Vliegt, spuwt vuurballen en wordt nooit meer getraind: zuinig op zijn!', air: true, fly: 2.4,
    hp: 900, armor: 3, speed: 4.2, radius: 0.7, dmg: [30, 38], range: 4.5, cooldown: 1.6, windup: 0.35, projectile: 'fire',
    sight: 10, acquire: 7, xp: 120, height: 2.0, food: 0,
  },
  boar: {
    name: 'Everzwijn', desc: 'Taai, koppig en snel boos. Te temmen.', creep: true, tame: true, food: 2,
    hp: 380, armor: 2, speed: 3.6, radius: 0.55, dmg: [12, 16], range: 0.45, cooldown: 1.3, windup: 0.35,
    sight: 8, acquire: 5, xp: 55, bounty: 14, height: 1.1,
  },
};
// stardust: a finished ley tower draws one every `every` seconds; the strongest units and every ultimate need it
export const STARDUST = { every: 2.5 };
// the dragon's egg: carried by a hero to the main building, it hatches after this many seconds
export const DRAGON_EGG = { hatch: 120, range: 5 };
// the bridge troll's toll, the chest he drops and when he comes back
export const TOLL = { gold: 5, angry: 45, chest: 150, chestMax: 450, back: 180 };
// every hero can tame a weakened beast; at most this many tamed beasts at a time
export const TAME = { name: 'Temmen', desc: 'Tem een verzwakt beest (wolf, reuzenkikker of everzwijn onder 30% levenspunten): het vecht voortaan voor jou. Hoogstens 3 tegelijk; een beest kost 2 voedsel.', effect: 'tame', target: 'unit', targets: 'tame', range: 5, cooldown: 20, max: 3, below: 0.3 };

export const UNITS = {};
export const BUILDINGS = {};
export const ABILITIES = {};
export const UPGRADES = {};
for (const F of Object.values(FACTIONS)) addFactionTypes(F);
Object.assign(UNITS, CREEPS);
ABILITIES.tame = TAME;

function addFactionTypes(F) {
  // amph: the faction walks through water (De Getijdenkust, #56); its knobs come along on every unit
  for (const [k, d] of Object.entries(F.units)) UNITS[k] = Object.assign(d, { faction: F.id }, F.water ? { amph: F.water } : null);
  // grow: the faction plants its buildings, which then grow by themselves; burn: they take more damage from fire;
  // heal: they heal near trees (all three De Woudclans)
  for (const [k, d] of Object.entries(F.buildings)) {
    BUILDINGS[k] = Object.assign(d, { faction: F.id }, F.grow ? { grow: F.grow } : null, F.burn ? { burn: F.burn } : null, F.forestHeal ? { forestHeal: F.forestHeal } : null);
  }
  Object.assign(ABILITIES, F.abilities || {});
  for (const [k, u] of Object.entries(F.upgrades || {})) UPGRADES[k] = Object.assign(u, { faction: F.id });
  // main buildings: the hall plus what it can be upgraded to (Burcht -> Kasteel)
  // (a faction still being built may not have its buildings yet)
  F.halls = [F.hall];
  for (let t = F.buildings[F.hall]?.upgradeTo; t && !F.halls.includes(t); t = F.buildings[t].upgradeTo) F.halls.push(t);
}

export const MINE = { name: 'Goudmijn', desc: 'Bron van goud.', gold: 12500, size: 3, height: 2.6 };

// Items for heroes (6 inventory slots). Some work on their own, others are used (and used up).
export const ITEMS = {
  dragonegg: { name: 'Drakenei', desc: 'Een warm, schubbig ei. Breng het naar je hoofdgebouw: na twee minuten komt er een jonge draak uit.', cost: 0, egg: true, noShop: true },
  // not for the backpack: whoever picks it up gets the gold
  tollchest: { name: 'Tolkist', desc: 'De tolkist van Grommel de Brugtrol, vol goud.', cost: 0, gold: true, noShop: true },
  potion: { name: 'Levensdrankje', desc: 'Geneest de held meteen met 250 levenspunten.', cost: 75, use: { heal: 250 } },
  healscroll: { name: 'Genezingsrol', desc: 'Geneest de held en alle eigen eenheden in de buurt met 150 levenspunten.', cost: 125, use: { healNova: 150, radius: 6 } },
  scroll: { name: 'Rol van Terugkeer', desc: 'De held en eenheden om hem heen keren terug naar je hoofdgebouw.', cost: 150, use: { recall: 4 } },
  ring: { name: 'Ring van Kracht', desc: 'Werkt vanzelf: +4 schade.', cost: 200, dmg: 4 },
  boots: { name: 'Vlugge Laarzen', desc: 'Werkt vanzelf: 15% sneller.', cost: 175, speed: 0.15 },
  amulet: { name: 'Beschermamulet', desc: 'Werkt vanzelf: +2 pantser.', cost: 175, armor: 2 },
  heartstone: { name: 'Hartsteen', desc: 'Werkt vanzelf: +150 levenspunten.', cost: 225, hp: 150 },
};
export const ITEM_LIST = Object.keys(ITEMS);
export const ITEM_INDEX = Object.fromEntries(ITEM_LIST.map((k, i) => [k, i]));
export const INV_SIZE = 6;
// what a cleared camp leaves behind
export const CAMP_LOOT = { bandit: ['ring', 'amulet', 'boots', 'heartstone', 'potion'], wolf: ['potion', 'potion', 'healscroll', 'boots'],
  frog: ['potion', 'healscroll', 'scroll'], boar: ['heartstone', 'potion', 'amulet'] };

// De Marskramer: a neutral shop on the map. Heroes nearby buy with gold; the stock slowly refills.
// Kreupelhout: a bramble bush planted by a druid (Sim.plantBrambles). No obstacle and not a tree: it only slows enemies
// walking through it; its numbers (health, lifetime, slow) come with the spell
export const BRAMBLE = { name: 'Braamstruik', desc: 'Doornige struiken: vijanden lopen er trager doorheen. Ze verdorren na een minuut.', size: 1, height: 0.9, sight: 0 };
export const MERCHANT = {
  name: 'De Marskramer', desc: 'Een vrolijke koopman met een kar vol spullen. Breng een held in de buurt om te kopen.',
  size: 3, height: 3.2, hp: 1, armor: 0, sight: 6, shop: { potion: 3, healscroll: 2, scroll: 1, boots: 1, amulet: 1, ring: 1, heartstone: 1 }, restock: 45,
};

// De Wensput: a hero next to it throws in gold for a random outcome; each hero has to wait a while between wishes
export const WELL = {
  name: 'De Wensput', desc: 'Een oude put vol muntjes. Breng een held in de buurt en gooi er 50 goud in: wie weet wat er gebeurt!',
  size: 2, height: 2.4, hp: 1, armor: 0, sight: 5, cost: 50, cooldown: 120, range: 6,
  // weight: how often; the rest is what the outcome does (see Sim.wish)
  wishes: {
    treasure: { weight: 22, gold: 150 },
    heal: { weight: 16 },
    frogs: { weight: 14, n: 3, unit: 'giantfrog', dur: 60 },
    wisdom: { weight: 14, xp: 150 },
    rainbow: { weight: 12, dur: 20 },
    frog: { weight: 12, dur: 10, speed: 0.75 },
    nothing: { weight: 10 },
  },
};

export const HERO_XP = [0, 200, 500, 900, 1400, 2000];
export const HERO_MAX_LEVEL = 6;
export const REVIVE = { gold: (lv) => 100 + 40 * lv, time: 20 };
export const WORKER = { carry: 10, chop: 3.0, mine: 1.0 };

// Index tables for compact network packing
export const TYPE_LIST = [...Object.keys(UNITS), ...Object.keys(BUILDINGS), 'mine', 'merchant', 'wishingwell', 'bramble'];
export const TYPE_INDEX = Object.fromEntries(TYPE_LIST.map((t, i) => [t, i]));
export const UP_LIST = Object.keys(UPGRADES);
export const UP_INDEX = Object.fromEntries(UP_LIST.map((k, i) => [k, i]));

// Register an extra faction at runtime (used by tests; normal factions are listed in js/factions/index.js).
export function registerFaction(F) {
  FACTIONS[F.id] = F;
  addFactionTypes(F);
  for (const t of [...Object.keys(F.units), ...Object.keys(F.buildings)]) {
    if (TYPE_INDEX[t] === undefined) { TYPE_INDEX[t] = TYPE_LIST.length; TYPE_LIST.push(t); }
  }
  for (const k of Object.keys(F.upgrades || {})) {
    if (UP_INDEX[k] === undefined) { UP_INDEX[k] = UP_LIST.length; UP_LIST.push(k); }
  }
}
export const ANIM_LIST = ['idle', 'walk', 'work', 'dead', 'inside'];
export const CARRY_LIST = [null, 'gold', 'wood'];
export const PROJ_LIST = ['arrow', 'bolt', 'spark', 'fire', 'spear', 'seed', 'nut', 'harpoon', 'bubble', 'bomb', 'cannonball', 'ember'];  // projectile models

export function defOf(type) {
  return UNITS[type] || BUILDINGS[type] || (type === 'mine' ? MINE : type === 'merchant' ? MERCHANT : type === 'wishingwell' ? WELL : type === 'bramble' ? BRAMBLE : null);
}
export function kindOf(type) {
  if (UNITS[type]) return 'unit';
  if (BUILDINGS[type] || type === 'merchant' || type === 'wishingwell') return 'building';
  if (type === 'bramble') return 'bramble';
  return 'mine';
}
