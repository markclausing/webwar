// De Getijdenkust: a cheerful sea folk of shells, coral and crabs, for whom water is a highway.
// Design: docs/factions/getijdenkust.md
//
// The units, heroes and buildings came with #55; walking through water, building at the coast, the units' own rules and
// the Getijdenvorst's spells with #56; the Stormheks' and the Zeemeerminkoningin's spells and the balance with #117.
import { wonder } from './wonder.js';

export const GETIJDENKUST = {
  id: 'getijdenkust',
  name: 'De Getijdenkust',
  desc: 'Een vrolijk zeevolk met schelpen, koraal en krabben: voor hen is het water een snelweg.',
  hall: 'shellhall',
  worker: 'netfisher',
  hero: 'tidelord',
  heroes: ['tidelord', 'stormwitch', 'merqueen'],
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'pearlpalace' }],
  startWorkers: 5,
  // all their units walk through water (#56): `wade` faster in shallow water, `swim` times their speed in deep water,
  // where they cannot fight or cast (except the Kraken)
  water: { wade: 0.3, swim: 1.0 },
  // at the coast (#56): buildings stand at most `water` cells from water, or `radius` cells from a finished net hut (its
  // fish pond); the hall, the net hut and the star shell may stand anywhere (the ring rule of the Maanhof, with water)
  ringBuild: { water: 4, radius: 4, gap: true, anchors: ['nethut'], free: ['nethut', 'shellhall', 'pearlpalace', 'starshell'],
    msg: 'Bouw aan het water: hoogstens 4 cellen van een meer, rivier of zee, of van een Netmakershut.' },
  buildMenu: ['nethut', 'tidepool', 'lighthouse', 'shellhall', 'coralcave', 'shipyard', 'seashrine', 'starshell', 'greatlighthouse'],
  units: {
    netfisher: {
      name: 'Netvisser', desc: 'Verzamelt goud en hout en bouwt de gebouwen van de kust. Draagt een net over de schouder.',
      hp: 220, armor: 0, speed: 3.0, radius: 0.4, dmg: [4, 6], range: 0.4, cooldown: 1.5, windup: 0.35,
      sight: 9, acquire: 0, cost: { gold: 75, lumber: 0 }, food: 1, time: 12, worker: true, xp: 20, height: 1.4,
    },
    shellguard: {
      name: 'Schelpwacht', desc: 'Een stevige wacht met een groot schelpschild en een kromzwaard. Pijlen en speren doen hem minder.',
      hp: 410, armor: 2, speed: 2.9, radius: 0.48, dmg: [12, 14], range: 0.45, cooldown: 1.3, windup: 0.4,
      sight: 10, acquire: 8, cost: { gold: 120, lumber: 10 }, food: 2, time: 16, xp: 40, height: 1.55,
      shell: 0.3, // Schelpschild: shots of units and towers do 30% less (spells do not; was 25% until #117)
    },
    harpooner: {
      name: 'Harpoenier', desc: 'Werpt harpoenen met een weerhaak: wie geraakt wordt, loopt even trager.',
      hp: 265, armor: 0, speed: 2.9, radius: 0.42, dmg: [16, 19], range: 6.0, cooldown: 1.6, windup: 0.5, // (dmg was 15–18 until #117)
      projectile: 'harpoon', sight: 11, acquire: 9, cost: { gold: 110, lumber: 40 }, food: 2, time: 16, xp: 40, height: 1.5,
      barb: { slow: 0.2, dur: 1.5 }, // Weerhaak: whoever is hit walks 20% slower for 1.5 s (does not stack)
    },
    crabrider: {
      name: 'Krabruiter', desc: 'Rijdt op een reuzenkrab met een dikke schaal. Zijn scharen knippen gaten in het pantser van de vijand.',
      hp: 700, armor: 5, speed: 3.9, radius: 0.7, dmg: [21, 26], range: 0.5, cooldown: 1.4, windup: 0.4,
      sight: 10, acquire: 8, cost: { gold: 200, lumber: 80 }, food: 3, time: 25, xp: 85, height: 1.9,
      pinch: { armor: 1, dur: 6, max: 3 }, // Krabbenschaar: every hit on a unit takes 1 armour away for 6 s, down to -3
    },
    siren: {
      name: 'Zeemeermin-zangeres', desc: 'Glijdt op een golfje over het land en zingt gewonde eigen eenheden beter, vanzelf (autocast).',
      hp: 250, armor: 0, speed: 3.0, radius: 0.4, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'bubble', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.5,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['tidesong'],
    },
    kraken: {
      name: 'De Kraken', desc: 'Een reuzeninktvis die op zijn tentakels over het land schuift: dubbele schade aan gebouwen.', requires: 'pearlpalace',
      hp: 1500, armor: 4, speed: 2.2, radius: 0.85, dmg: [34, 42], range: 1.2, cooldown: 2.2, windup: 0.6, vsBuildings: 2,
      sight: 9, acquire: 8, cost: { gold: 260, lumber: 120, stardust: 40 }, food: 5, time: 40, xp: 140, height: 2.6,
      max: 1, seaFighter: true, // at most one at a time; it also fights while swimming in deep water
      cleave: { n: 2, r: 1.5, mul: 0.5 }, // Tentakels: every hit also strikes two other enemies close by for half
    },
    tidelord: {
      name: 'Getijdenvorst', desc: 'Held. Heerser van de koraalbaai, met een drietand en een kroon van koraal: duwt vijanden weg met een vloedgolf.', hero: true,
      hp: 720, armor: 4, speed: 3.4, radius: 0.55, dmg: [23, 29], range: 0.55, cooldown: 1.5, windup: 0.45,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.3,
      abilities: ['tidalwave', 'bubbleshield', 'maelstrom'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
      aiLearn: ['tidalwave', 'bubbleshield', 'tidalwave', 'bubbleshield', 'tidalwave', 'maelstrom'],
    },
    stormwitch: {
      name: 'Stormheks', desc: 'Held. Een zeeheks met een schelphoorn: roept bliksem en springvloed op.', hero: true,
      hp: 560, armor: 1, speed: 3.2, radius: 0.5, dmg: [18, 23], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'bolt', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.2,
      abilities: ['lightning', 'springtide', 'stormsurge'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['lightning', 'springtide', 'lightning', 'springtide', 'lightning', 'stormsurge'],
    },
    merqueen: {
      name: 'Zeemeerminkoningin', desc: 'Held. Koningin van de zeemeerminnen: haar lied geneest en lokt vijanden naar zich toe.', hero: true,
      hp: 540, armor: 1, speed: 3.3, radius: 0.5, dmg: [17, 22], range: 5.5, cooldown: 1.6, windup: 0.45,
      projectile: 'bubble', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.2,
      abilities: ['tidespring', 'lure', 'deepcall'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['lure', 'tidespring', 'lure', 'tidespring', 'lure', 'deepcall'],
    },
    // called up by the Zeemeerminkoningin, for a while (no food, no cost): it cannot walk, and fights in deep water too
    tentacle: {
      name: 'Tentakel', desc: 'Een tentakel uit de diepte: rijst 20 s op uit de grond of het water en slaat naar wie in de buurt komt. Kan niet lopen.', summoned: true,
      hp: 500, armor: 4, speed: 0, radius: 0.5, dmg: [25, 31], range: 1.6, cooldown: 1.6, windup: 0.4,
      sight: 8, acquire: 3, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 30, height: 2.4,
      rooted: true, seaFighter: true,
    },
  },
  buildings: {
    // the wonder (#59): equally strong for every faction, see js/factions/wonder.js
    greatlighthouse: wonder('De Grote Vuurtoren', 'Een toren van schelpen en koraal met een licht dat over de hele kaart schijnt.', 'pearlpalace', 14),
    shellhall: {
      name: 'Schelpenhal', desc: 'Hoofdgebouw: een hal in een reuzenschelp. Traint netvissers en ontvangt grondstoffen.',
      hp: 1800, armor: 5, size: 4, food: 12, cost: { gold: 380, lumber: 205 }, time: 60,
      trains: ['netfisher'], dropoff: true, sight: 12, height: 5.2, upgradeTo: 'pearlpalace',
    },
    pearlpalace: {
      name: 'Parelpaleis', desc: 'De Schelpenhal met torens van koraal en een parel op de top: sterker, en nodig voor de Kraken en de beste verbeteringen.', upgradeOf: 'shellhall',
      hp: 2400, armor: 6, size: 4, food: 12, cost: { gold: 300, lumber: 200 }, time: 60,
      trains: ['netfisher'], dropoff: true, sight: 13, height: 7.0,
    },
    nethut: {
      name: 'Netmakershut', desc: 'Een hut van wrakhout aan een visvijver, met netten te drogen. Levert 6 voedsel.',
      hp: 450, armor: 1, size: 2, food: 6, cost: { gold: 60, lumber: 45 }, time: 18, sight: 7, height: 2.4,
    },
    tidepool: {
      name: 'Getijdenpoel', desc: 'Een poel tussen de rotsen, vol schelpen en krabben. Traint schelpwachten, harpoeniers en krabruiters.',
      hp: 1100, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 110 }, time: 32, sight: 9, height: 3.0,
      trains: ['shellguard', 'harpooner', 'crabrider'],
    },
    coralcave: {
      name: 'Koraalgrot', desc: 'Een grot van roze koraal waar de zeemeerminnen zingen. Traint zangeressen en (met een Parelpaleis) de Kraken.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 120 }, time: 34, sight: 9, height: 4.0,
      trains: ['siren', 'kraken'],
    },
    seashrine: {
      name: 'Zeeschrijn', desc: 'Een schrijn van schelpen en parels rond een bron van zeewater. Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 50 }, time: 40, sight: 9, height: 3.6,
      trains: ['tidelord', 'stormwitch', 'merqueen'], altar: true,
    },
    shipyard: {
      name: 'Scheepswerf', desc: 'Een helling met een half gebouwde boot: scherpere harpoenen en stevigere schilden.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 30, sight: 8, height: 3.2,
      researches: ['sharkTeeth', 'turtleShell'],
    },
    lighthouse: {
      name: 'Vuurtoren', desc: 'Werpt harpoenen naar vijanden in de buurt, en kijkt met zijn lamp ver over het land.',
      hp: 600, armor: 3, size: 2, food: 0, cost: { gold: 100, lumber: 100 }, time: 26, sight: 15, height: 6.4,
      attack: { dmg: [14, 18], range: 8, cooldown: 1.2, projectile: 'harpoon' },
    },
    // the coast's ley tower: a giant shell that filters stardust out of a ley line
    starshell: {
      name: 'Sterrenschelp', desc: 'Een reuzenschelp die sterrenstof uit een leylijn filtert. Alleen te bouwen op een vrij knooppunt.', ley: true,
      hp: 650, armor: 3, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 28, sight: 8, height: 3.0,
    },
  },
  // researched at the Scheepswerf; levels 2 and 3 need a Parelpaleis
  upgrades: {
    sharkTeeth: {
      name: 'Haaientanden', short: 'Tanden', desc: 'Harpoenen, zwaarden en scharen met punten van haaientand: +10% schade per niveau voor al je strijders (niet voor de held en de netvissers).',
      dmg: 0.1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'pearlpalace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'pearlpalace' },
      ],
    },
    turtleShell: {
      name: 'Schildpadschild', short: 'Pantser', desc: 'Schilden en pantsers van schildpadschaal: +1 pantser per niveau voor al je strijders (niet voor de held en de netvissers).',
      armor: 1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'pearlpalace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'pearlpalace' },
      ],
    },
  },
  abilities: {
    tidesong: {
      name: 'Getijdenlied', desc: 'Zingt tot vijf gewonde eigen eenheden in de buurt beter: elk 25 levenspunten.',
      effect: 'song', mana: 25, cooldown: 2.5, radius: 3.5, heal: 25, max: 5, autocast: true, // (was 20 until #117)
    },
    // (#117, the balance of four factions: 60/100/140 like the Kampioen's Hamerslag, was 50/85/120)
    tidalwave: {
      name: 'Vloedgolf', desc: 'Een golf rolt 7 cellen naar voren, 3 cellen breed: 60/100/140 schade, en vijanden worden 3 cellen weggeduwd (niet door muren of bomen, en niet het water in).', levels: 3,
      effect: 'wave', target: 'point', range: 7, cooldown: 12, length: 7, width: 3, dmg: [60, 100, 140], push: 3,
    },
    // (#117: round the hero, was one bubble on one unit: 100/170/240 for 15 s. The computer with one bubble won 8–13% of
    // its games against the Koninkrijk, whose Kampioen heals everyone round him with Zegen)
    bubbleshield: {
      name: 'Bubbelschild', desc: 'Bubbels om de held en tot 15 eigen soldaten binnen 6 cellen: elk vangt 20 s lang 150/220/300 schade op. Eén bubbel per eenheid.', levels: 3,
      effect: 'bubble', cooldown: 15, radius: 6, max: 15, absorb: [150, 220, 300], duration: 20,
    },
    maelstrom: {
      name: 'Draaikolk', desc: 'Eindspreuk. Een draaikolk trekt 6 s lang vijanden naar het midden (helden half zo hard) en doet ze pijn. Gebouwen merken er niets van.', ult: true, stardust: 40,
      effect: 'maelstrom', target: 'point', range: 9, cooldown: 180, radius: 4, duration: 6, pull: 2, dps: 40,
    },
    // the Stormheks (#117)
    lightning: {
      name: 'Bliksemschicht', desc: 'Een bliksemschicht op een vijand: 80/125/170 schade, de helft op wie ernaast staat, en 0,4 s verdoofd.', levels: 3,
      effect: 'bolt', target: 'unit', targets: 'enemy', range: 8, cooldown: 9, dmg: [80, 125, 170], stun: 0.4, splash: 1.6, proj: 'bolt',
    },
    springtide: {
      name: 'Springvloed', desc: 'Zeewater stroomt 8/10/12 s over een plek: vijanden lopen er 30% trager, eigen eenheden 30% sneller. Telt als water.', levels: 3,
      effect: 'flood', target: 'point', range: 8, cooldown: 18, radius: 3, duration: [8, 10, 12], slow: 0.3, haste: 0.3,
    },
    stormsurge: {
      name: 'Stormvloed', desc: 'Eindspreuk. Zes golven bliksem op een plek, elk 42 schade in een straal van 4. Gebouwen de helft.', ult: true, stardust: 40,
      effect: 'rain', target: 'point', range: 10, cooldown: 180, radius: 4, waves: 6, dmg: 42, buildings: 0.5,
    },
    // the Zeemeerminkoningin (#117)
    tidespring: {
      name: 'Getijdenbron', desc: 'Eigen eenheden in de buurt genezen 10 s lang 4/6/8 levenspunten per seconde, dubbel zo snel in het water (ook in een Springvloed).', levels: 3,
      effect: 'growth', cooldown: 20, radius: 6, duration: 10, hps: [4, 6, 8], water: true,
    },
    lure: {
      name: 'Lokroep', desc: 'Vijanden bij een plek lopen 1,5/2/2,5 s naar de koningin toe en vallen niet aan (een held half zo lang); daarna zijn ze 3 s klaarwakker. Een vlieger komt naar beneden en is voor iedereen te raken.', levels: 3,
      // (2/2.5/3 s every 16 s kept a group out of the fight for 53% of half a minute with the wave and the whirlpool: see the abuse test)
      effect: 'lure', target: 'point', range: 7, cooldown: 20, radius: 2.5, duration: [1.5, 2, 2.5], immune: 3,
    },
    deepcall: {
      name: 'Roep van de Diepte', desc: 'Eindspreuk. Vier tentakels rijzen 20 s op uit de grond of het water (500 HP, 4 pantser, 25–31 schade). Ze kunnen niet lopen.', ult: true, stardust: 40,
      effect: 'tentacles', target: 'point', range: 8, cooldown: 180, count: 4, spread: 1.4, duration: 20, unit: 'tentacle',
    },
  },
  // roles for the computer opponent (js/ai.js); the crab riders come from the tide pool, like the knights from the barracks
  ai: {
    farm: 'nethut', barracks: 'tidepool', tower: 'lighthouse',
    melee: 'shellguard', ranged: 'harpooner', heavy: 'crabrider',
    air: null, airBuilding: null,
    smith: 'shipyard', casterBuilding: 'coralcave', healer: 'siren', slower: null,
    siege: 'kraken',
    heroOrder: ['tidelord', 'stormwitch', 'merqueen'],
    altarMargin: 0,
  },
};
