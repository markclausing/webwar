// Het Smidsvolk van de Askam: smiths of copper, steam and lava who live in and under the volcano.
// Design: docs/factions/smidsvolk.md
//
// The units, heroes and buildings came with #57. All of them walk 10% slower on land than their Koninkrijk counterpart
// (2.7 instead of 3.0); only the mine cart rides as fast as a knight. The mechanics came with #58: tunnels between the
// own entrances, workshops that burn lumber while they work, the units' rules and the Vuurbaard's spells. The magic of the
// Ketelmeester and the Mijngravin and the balance against the other four came with #121, and with it the menus.
import { wonder } from './wonder.js';

export const SMIDSVOLK = {
  id: 'smidsvolk',
  name: 'Het Smidsvolk',
  desc: 'Smeden van de Askam, met stoom, koper en lava: traag boven de grond, maar ze geven nooit op.',
  hall: 'greatforge',
  worker: 'miner',
  hero: 'firebeard',
  heroes: ['firebeard', 'kettlemaster', 'minecountess'],
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'blastfurnace' }],
  startWorkers: 5,
  buildMenu: ['steambrewery', 'foundry', 'cannontower', 'greatforge', 'boilerhouse', 'grindery', 'ancestorhall', 'starforge', 'tunnel', 'askamheart'],
  // Tunnels (#58): every own entrance (and the Grote Smidse) is one network. A unit goes in at the nearest entrance and
  // comes up at the one it was sent to after `base` s plus `per10` s per 10 cells. At most `food` food per entrance on its
  // way up at a time; nobody goes in within `hurt` s of being hit. An entrance stands within `mine` cells of a gold mine
  // and never within `enemy` cells of an opponent's building. (The knobs of the abuse test: docs/factions/smidsvolk.md)
  tunnels: { mine: 8, enemy: 15, base: 3, per10: 1, food: 10, hurt: 3 },
  // Ovenvuur (#58): a workshop (oven: true) burns `perMin` lumber a minute while it trains or researches, and works at
  // `slow` of its speed without lumber
  oven: { perMin: 6, slow: 0.5 },
  units: {
    miner: {
      name: 'Mijnwerker', desc: 'Verzamelt goud en hout en bouwt de smidsen van de Askam. Klein, breed en iets taaier dan een boer.',
      hp: 240, armor: 0, speed: 2.7, radius: 0.42, dmg: [5, 7], range: 0.4, cooldown: 1.5, windup: 0.35,
      sight: 9, acquire: 0, cost: { gold: 75, lumber: 0 }, food: 1, time: 12, worker: true, xp: 20, height: 1.3,
    },
    hammerhand: {
      name: 'Hamerknecht', desc: 'Een smid met een zware hamer en een pantser van klinknagels. Taai en traag. Stevig: verdoofd, weggeduwd of vertraagd half zo lang.',
      hp: 450, armor: 3, speed: 2.7, radius: 0.5, dmg: [12, 15], range: 0.45, cooldown: 1.3, windup: 0.4,
      sight: 10, acquire: 8, cost: { gold: 125, lumber: 10 }, food: 2, time: 17, xp: 42, height: 1.45,
      sturdy: 0.5, // Stevig: stuns, shoves and slows last half as long
    },
    fusethrower: {
      name: 'Lontwerper', desc: 'Gooit bommen met een sissende lont: wie naast het doel staat, krijgt de helft. Raakt ook vliegers, maar schiet traag en niet ver.',
      hp: 290, armor: 1, speed: 2.7, radius: 0.42, dmg: [17, 21], range: 5.5, cooldown: 1.8, windup: 0.5,
      projectile: 'bomb', sight: 11, acquire: 9, cost: { gold: 120, lumber: 30 }, food: 2, time: 17, xp: 40, height: 1.35,
      splash: 1, // Lontbom: half the damage to every other enemy within 1 cell of the target
    },
    minecart: {
      name: 'Mijnkar-bestormer', desc: 'Een mijnkar met een stormram, voortgeduwd door een smid die nergens voor wijkt. Rijdt even hard als een ridder. Rammen: na 4 cellen rechtdoor dubbele schade en het doel 1 cel weg. Tegen gebouwen 50% extra.',
      hp: 680, armor: 4, speed: 4.4, radius: 0.7, dmg: [22, 27], range: 0.5, cooldown: 1.4, windup: 0.4, vsBuildings: 1.5,
      sight: 10, acquire: 8, cost: { gold: 190, lumber: 70 }, food: 3, time: 25, xp: 85, height: 1.9,
      // Rammen: the run-up counts while the cart rides straight on (a turn of more than `turn` radians starts it again)
      charge: { run: 4, mul: 2, push: 1, straight: true, turn: 0.6 },
    },
    lavasmith: {
      name: 'Lavasmid', desc: 'Een smid met een gloeiende tang: lapt gewonde eigen eenheden en gebouwen op en maakt wapens heet, vanzelf (autocast).',
      hp: 270, armor: 1, speed: 2.7, radius: 0.42, dmg: [9, 11], range: 5.0, cooldown: 1.7, windup: 0.45,
      projectile: 'ember', sight: 10, acquire: 8, cost: { gold: 135, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.4,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['patchup', 'hotiron'],
    },
    steamgolem: {
      name: 'Stoomgolem', desc: 'Een golem van koper en ijzer met een ketel in zijn buik: dubbele schade aan gebouwen. Hete stoom: wie hem van dichtbij slaat, krijgt 20% terug.', requires: 'blastfurnace',
      hp: 1400, armor: 6, speed: 2.1, radius: 0.85, dmg: [30, 36], range: 1.0, cooldown: 2.2, windup: 0.6, vsBuildings: 2, thorns: 0.2,
      sight: 9, acquire: 8, cost: { gold: 250, lumber: 100, stardust: 35 }, food: 5, time: 40, xp: 140, height: 2.6,
    },
    firebeard: {
      name: 'Vuurbaard', desc: 'Held. De meestersmid van de Askam, met een smidshamer en een baard waar vonken in hangen.', hero: true,
      hp: 740, armor: 4, speed: 3.1, radius: 0.55, dmg: [24, 30], range: 0.55, cooldown: 1.5, windup: 0.45,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 1.9,
      abilities: ['lavafissure', 'forgefire', 'eruption'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
      aiLearn: ['forgefire', 'lavafissure', 'forgefire', 'lavafissure', 'forgefire', 'eruption'],
    },
    kettlemaster: {
      name: 'Ketelmeester', desc: 'Held. Een uitvinder met een stoomketel op zijn rug en een koperen geweer dat gloeiende klinknagels schiet.', hero: true,
      hp: 560, armor: 1, speed: 2.9, radius: 0.5, dmg: [18, 23], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'ember', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 1.9,
      abilities: ['deploycannon', 'smokecloud', 'giant'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['deploycannon', 'smokecloud', 'deploycannon', 'smokecloud', 'deploycannon', 'giant'],
    },
    minecountess: {
      name: 'Mijngravin', desc: 'Held. De gravin van de diepste mijnen, met een houweel en een lamp: gooit gloeiende kolen.', hero: true,
      hp: 580, armor: 2, speed: 2.9, radius: 0.5, dmg: [18, 23], range: 5.5, cooldown: 1.6, windup: 0.45,
      projectile: 'ember', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 1.9,
      abilities: ['cavein', 'burrow', 'quake'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['cavein', 'burrow', 'cavein', 'burrow', 'cavein', 'quake'],
    },
    // summoned by the Ketelmeester (#121)
    steamcannon: {
      name: 'Stoomkanon', desc: 'Het kanon van de Ketelmeester: schiet kanonskogels, ook op vliegers, en blijft 15/20/25 s staan. Kan niet lopen.', summoned: true,
      hp: 300, armor: 3, speed: 0, radius: 0.55, dmg: [16, 20], range: 7, cooldown: 1.8, windup: 0.3,
      projectile: 'cannonball', sight: 9, acquire: 7.5, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 30, height: 1.3,
      rooted: true,
    },
    irongiant: {
      name: 'IJzeren Reus', desc: 'Een reuzengolem van ijzer en stoom: loopt 40 s met de Ketelmeester mee en doet dubbele schade aan gebouwen.', summoned: true,
      hp: 2000, armor: 6, speed: 2.4, radius: 1.0, dmg: [40, 50], range: 1.2, cooldown: 1.8, windup: 0.6, vsBuildings: 2,
      sight: 10, acquire: 8, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 100, height: 3.8,
    },
  },
  buildings: {
    // the wonder (#59): equally strong for every faction, see js/factions/wonder.js
    askamheart: wonder('Het Hart van de Askam', 'Een smidse in de vorm van een kleine vulkaan, met een gloeiend lavahart dat klopt.', 'blastfurnace', 10),
    greatforge: {
      name: 'Grote Smidse', desc: 'Hoofdgebouw: een smidse van basalt met een schoorsteen die altijd rookt. Traint mijnwerkers en ontvangt grondstoffen.',
      hp: 1800, armor: 5, size: 4, food: 12, cost: { gold: 400, lumber: 180 }, time: 60,
      trains: ['miner'], dropoff: true, sight: 12, height: 5.0, upgradeTo: 'blastfurnace', oven: true, tunnel: true,
    },
    blastfurnace: {
      name: 'Hoogoven', desc: 'De Grote Smidse met een hoogoven vol lava: sterker, en nodig voor de Stoomgolem, de derde held en de beste verbeteringen.', upgradeOf: 'greatforge',
      hp: 2400, armor: 6, size: 4, food: 12, cost: { gold: 300, lumber: 180 }, time: 60,
      trains: ['miner'], dropoff: true, sight: 13, height: 7.0, oven: true, tunnel: true,
    },
    steambrewery: {
      name: 'Stoombrouwerij', desc: 'Een koperen ketel die stoom en brood maakt. Levert 6 voedsel.',
      hp: 450, armor: 1, size: 2, food: 6, cost: { gold: 65, lumber: 35 }, time: 18, sight: 7, height: 2.8,
    },
    foundry: {
      name: 'Gieterij', desc: 'Hier gieten de smeden hamers, bommen en mijnkarren. Traint hamerknechten, lontwerpers en mijnkar-bestormers.',
      hp: 1100, armor: 3, size: 3, food: 0, cost: { gold: 150, lumber: 100 }, time: 32, sight: 9, height: 3.6,
      trains: ['hammerhand', 'fusethrower', 'minecart'], oven: true,
    },
    boilerhouse: {
      name: 'Ketelhuis', desc: 'Een huis vol sissende ketels. Traint lavasmeden en (met een Hoogoven) stoomgolems.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 110 }, time: 34, sight: 9, height: 4.2,
      trains: ['lavasmith', 'steamgolem'], oven: true,
    },
    ancestorhall: {
      name: 'Hal der Voorvaderen', desc: 'Een hal in de rots met de stenen gezichten van de oude smeden. Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 40 }, time: 40, sight: 9, height: 3.6,
      trains: ['firebeard', 'kettlemaster', 'minecountess'], altar: true,
    },
    grindery: {
      name: 'Slijperij', desc: 'Een slijpsteen die door een waterrad draait: hardere wapens en meer klinknagels.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 50 }, time: 30, sight: 8, height: 3.2,
      researches: ['hardenedSteel', 'rivets'], oven: true,
    },
    cannontower: {
      name: 'Kanontoren', desc: 'Een toren van basalt met een kanon: langzamer dan een wachttoren, maar wie naast het doel staat krijgt de helft, en hij raakt ook vliegers.',
      hp: 600, armor: 3, size: 2, food: 0, cost: { gold: 110, lumber: 90 }, time: 26, sight: 11, height: 4.6,
      attack: { dmg: [20, 25], range: 8, cooldown: 2.2, projectile: 'cannonball', splash: 1 },
    },
    // a shaft into the tunnel network (#58): only near a gold mine, never near an opponent
    tunnel: {
      name: 'Tunnelingang', desc: 'Een schacht naar het tunnelnet: stuur eenheden naar een andere ingang en ze komen daar onder de grond boven. Alleen binnen 8 cellen van een goudmijn, en niet binnen 15 cellen van een vijandelijk gebouw.',
      hp: 500, armor: 4, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 30, sight: 8, height: 3.4, tunnel: true, nearMine: true,
    },
    // the smiths' ley tower: a little furnace that melts stardust out of a ley line
    starforge: {
      name: 'Sterrenoven', desc: 'Een kleine oven die sterrenstof uit een leylijn smelt. Alleen te bouwen op een vrij knooppunt.', ley: true,
      hp: 650, armor: 3, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 28, sight: 8, height: 3.2,
    },
  },
  // researched at the Slijperij; levels 2 and 3 need a Hoogoven
  upgrades: {
    hardenedSteel: {
      name: 'Gehard staal', short: 'Staal', desc: 'Hamers, bommen en rammen van gehard staal: +10% schade per niveau voor al je strijders (niet voor de held en de mijnwerkers).',
      dmg: 0.1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'blastfurnace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'blastfurnace' },
      ],
    },
    rivets: {
      name: 'Klinknagels', short: 'Pantser', desc: 'Meer platen en klinknagels op elk pantser: +1 pantser per niveau voor al je strijders (niet voor de held en de mijnwerkers).',
      armor: 1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'blastfurnace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'blastfurnace' },
      ],
    },
  },
  abilities: {
    patchup: {
      name: 'Oplappen', desc: 'Lapt een gewonde eigen eenheid of een eigen gebouw op met 40 levenspunten (een gebouw als er niemand gewond is).',
      effect: 'heal', target: 'unit', targets: 'ally', mana: 15, cooldown: 2.5, range: 5, heal: 40, autocast: true, buildings: true,
    },
    hotiron: {
      name: 'Heet ijzer', desc: 'Tot vier eigen strijders binnen 4 cellen doen 10 s lang 15% meer schade.',
      effect: 'temper', mana: 30, cooldown: 12, radius: 4, max: 4, duration: 10, dmg: 0.15, autocast: true,
    },
    // the Vuurbaard (#58)
    lavafissure: {
      name: 'Lavaspleet', desc: 'Een scheur van 8 cellen, vanaf de held de kant op waar je klikt: vijanden erop krijgen 5 s lang 20/30/40 schade per seconde (één keer per seconde, ook op twee scheuren). Gebouwen niet.', levels: 3,
      effect: 'fissure', target: 'point', range: 8, cooldown: 12, length: 8, width: 1.6, duration: 5, dps: [20, 30, 40],
    },
    forgefire: {
      name: 'Smeedvuur', desc: 'De held en tot 12 eigen soldaten binnen 6 cellen worden opgelapt met 70/105/140 levenspunten, en doen 15 s lang 15/25/35% meer schade met 1/2/3 pantser meer. Een nieuw Smeedvuur vervangt het oude.', levels: 3,
      // (heal, #121: every other faction's first hero mends its army in a fight, and without it the Smidsvolk won 3-11%)
      effect: 'forge', cooldown: 15, radius: 6, max: 12, duration: 15, heal: [70, 105, 140], dmg: [0.15, 0.25, 0.35], armor: [1, 2, 3],
    },
    eruption: {
      name: 'Uitbarsting', desc: 'Eindspreuk. De Askam spuwt lava: acht lavabommen vallen in 4 s op een plek met een straal van 4, elk 60 schade. Gebouwen de helft.', ult: true, stardust: 40,
      effect: 'eruption', target: 'point', range: 9, cooldown: 180, radius: 4, count: 8, time: 4, dmg: 60, splash: 1.6, buildings: 0.5,
    },
    // De Ketelmeester (#121)
    deploycannon: {
      name: 'Stoomkanon', desc: 'Zet een klein kanon neer (300 HP, 3 pantser, 16–20 schade, bereik 7, raakt ook vliegers) dat 15/20/25 s blijft staan. Het kanon kan niet lopen.', levels: 3,
      effect: 'tentacles', target: 'point', range: 6, cooldown: 25, count: 1, spread: 0, duration: [15, 20, 25], unit: 'steamcannon',
    },
    smokecloud: {
      name: 'Rookwolk', desc: 'Een rookwolk van 8 s met een straal van 3. Vijanden erin zien niet verder dan 2 cellen, en de schoten van vijanden over de rand van de wolk (erin of eruit) missen 30/40/50%.', levels: 3,
      effect: 'smoke', target: 'point', range: 8, cooldown: 18, radius: 3, duration: 8, sight: 2, miss: [0.3, 0.4, 0.5],
    },
    giant: {
      name: 'De IJzeren Reus', desc: 'Eindspreuk. Een reuzengolem van ijzer en stoom loopt 40 s mee (2000 HP, 6 pantser, 40–50 schade, dubbele schade aan gebouwen).', ult: true, stardust: 40,
      effect: 'hunt', cooldown: 180, count: 1, duration: 40, unit: 'irongiant',
    },
    // De Mijngravin (#121)
    cavein: {
      name: 'Instorting', desc: 'Rotsen vallen op een plek met een straal van 2: 60/100/140 schade en 1/1,5/2 s verdoving.', levels: 3,
      effect: 'meteor', target: 'point', range: 8, cooldown: 14, radius: 2, delay: 0.8, dmg: [60, 100, 140], stun: [1, 1.5, 2],
    },
    burrow: {
      name: 'Graafgang', desc: 'De held en tot 4/6/8 eigen eenheden binnen 5 cellen gaan onder de grond en komen 4 s later boven bij een eigen tunnelingang naar keuze (of de Grote Smidse).', levels: 3,
      // (cooldown: as Teleport's, #121: per escape it saves as much, so it may not come more often; tools/abusetest.mjs)
      effect: 'burrow', target: 'building', cooldown: [90, 75, 60], radius: 5, max: [4, 6, 8], time: 4,
    },
    quake: {
      name: 'Aardbeving', desc: 'Eindspreuk. 10 s lang trilt de grond rond een plek met een straal van 6: gebouwen van de vijand krijgen 25 schade per seconde, vijanden lopen 50% trager.', ult: true, stardust: 40,
      // (bdps: 60 razed 6-8 buildings of a base at once; at 25 it takes as much as Meteoor, tools/abusetest.mjs)
      effect: 'quake', target: 'point', range: 9, cooldown: 180, radius: 6, duration: 10, bdps: 25, slow: 0.5,
    },
  },
  // roles for the computer opponent (js/ai.js); the mine carts come from the foundry, like the knights from the barracks
  ai: {
    farm: 'steambrewery', barracks: 'foundry', tower: 'cannontower',
    melee: 'hammerhand', ranged: 'fusethrower', heavy: 'minecart',
    air: null, airBuilding: null,
    smith: 'grindery', casterBuilding: 'boilerhouse', healer: 'lavasmith', slower: null,
    siege: 'steamgolem', tunnel: 'tunnel',
    heroOrder: ['firebeard', 'kettlemaster', 'minecountess'],
    altarMargin: 0,
  },
};
