// Het Maanhof: a fairy court of moonlight and illusions. Fragile, fast and dangerous at night.
// Design: docs/factions/maanhof.md
import { wonder } from './wonder.js';

export const MAANHOF = {
  id: 'maanhof',
  name: 'Het Maanhof',
  desc: 'Een feeënhof van maanlicht en illusies: snel, sluw en gevaarlijk bij nacht.',
  hall: 'mushroomring',
  worker: 'wisp',
  hero: 'twilightqueen',
  heroes: ['twilightqueen', 'thornprince', 'owlseer'],
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'mushroompalace' }],
  startWorkers: 5,
  buildMenu: ['lanternhouse', 'thorncourt', 'moontower', 'mushroomring', 'cocoonnursery', 'fairyring', 'silverweave', 'dreamgarden', 'moonaltar', 'leychalice', 'moonmirror'],
  // stronger and faster at night, a little weaker by day (docs/factions/maanhof.md)
  nightPower: { speed: 0.2, dmg: 0.15, dayDmg: -0.1, sight: 2 },
  // buildings only near a mushroom ring or fairy ring; those two may stand anywhere
  ringBuild: { radius: 9, anchors: ['mushroomring', 'mushroompalace', 'fairyring'], free: ['mushroomring', 'fairyring', 'leychalice'],
    msg: 'Bouw binnen het gebied van een paddenstoelenkring of feeënring.' },
  // moon path: units near one ring step to another
  moonPath: { anchors: ['mushroomring', 'mushroompalace', 'fairyring'], range: 4, channel: 2, cooldown: 30 },
  units: {
    wisp: {
      name: 'Dwaallicht', desc: 'Een zwevend lichtje dat goud en hout verzamelt en bouwt. Snel, maar broos.',
      hp: 160, armor: 0, speed: 3.4, radius: 0.38, dmg: [3, 5], range: 0.4, cooldown: 1.4, windup: 0.3,
      sight: 9, acquire: 0, cost: { gold: 70, lumber: 0 }, food: 1, time: 11, worker: true, xp: 20, height: 1.2,
    },
    thornknight: {
      name: 'Doornenridder', desc: 'Lichtvoetige strijder in een harnas van doornen.',
      hp: 420, armor: 2, speed: 3.4, radius: 0.46, dmg: [13, 16], range: 0.45, cooldown: 1.25, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 110, lumber: 15 }, food: 2, time: 16, xp: 40, height: 1.6, thorns: 0.15,
    },
    mirrordancer: {
      name: 'Spiegeldanseres', desc: 'Werpt maanlicht vanaf afstand met haar spiegel.',
      hp: 255, armor: 0, speed: 3.2, radius: 0.42, dmg: [16, 19], range: 6.0, cooldown: 1.5, windup: 0.45,
      projectile: 'bolt', sight: 11, acquire: 9, cost: { gold: 110, lumber: 35 }, food: 2, time: 18, xp: 40, height: 1.6,
      abilities: ['mirror'],
    },
    dewfairy: {
      name: 'Dauwfee', desc: 'Een kleine fee met een dauwdruppel: geneest gewonde eigen eenheden in de buurt, vanzelf (autocast).',
      hp: 250, armor: 0, speed: 3.3, radius: 0.38, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'bolt', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.4,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['dew'],
    },
    dreamweaver: {
      name: 'Droomweefster', desc: 'Strooit slaapstof: vijanden worden traag en suf (autocast).',
      hp: 235, armor: 0, speed: 3.3, radius: 0.4, dmg: [10, 12], range: 6.0, cooldown: 1.7, windup: 0.45,
      projectile: 'bolt', sight: 10, acquire: 8, cost: { gold: 140, lumber: 40 }, food: 2, time: 22, xp: 45, height: 1.5,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['sleepdust'],
    },
    mothrider: {
      name: 'Motruiter', desc: 'Een fee op een reuzenmot: vliegt over bossen en kliffen. Alleen afstandseenheden en torens kunnen haar raken.',
      hp: 390, armor: 2, speed: 4.6, radius: 0.6, dmg: [17, 21], range: 1.5, cooldown: 1.4, windup: 0.35,
      sight: 12, acquire: 9, cost: { gold: 185, lumber: 75, stardust: 20 }, food: 3, time: 24, xp: 80, height: 1.6, air: true, fly: 2.2,
    },
    twilightqueen: {
      name: 'Schemerkoningin', desc: 'Held. Heerseres van het Maanhof: sterrenlicht, maanlicht en de sluier.', hero: true,
      hp: 650, armor: 3, speed: 3.4, radius: 0.5, dmg: [20, 26], range: 5, cooldown: 1.5, windup: 0.45,
      projectile: 'bolt', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.2,
      abilities: ['starfall', 'moonwell', 'veil', 'eternalnight'], perLevel: { hp: 60, dmg: 4, armor: 0.4 }, regen: 1.0,
      aiLearn: ['starfall', 'moonwell', 'starfall', 'moonwell', 'starfall', 'eternalnight'],
    },
    thornprince: {
      name: 'Doornenvorst', desc: 'Held. Een prins in een harnas van doornen: grijpt vijanden met wortels en beschermt zijn hof.', hero: true,
      hp: 720, armor: 4, speed: 3.4, radius: 0.55, dmg: [22, 28], range: 0.5, cooldown: 1.5, windup: 0.4,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.2, thorns: 0.15,
      abilities: ['roots', 'thornshield', 'mirrorarmy'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
      aiLearn: ['roots', 'thornshield', 'roots', 'thornshield', 'roots', 'mirrorarmy'],
    },
    owlseer: {
      name: 'Uilenwichelaar', desc: 'Held. Een wijze met een uil: opent maanpoorten en strooit slaapzand.', hero: true,
      hp: 540, armor: 1, speed: 3.3, radius: 0.5, dmg: [17, 22], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'bolt', sight: 13, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.1,
      abilities: ['moongate', 'sleepsand', 'dreamworld'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['sleepsand', 'moongate', 'sleepsand', 'moongate', 'sleepsand', 'dreamworld'],
    },
  },
  buildings: {
    // the wonder (#59): equally strong for every faction, see js/factions/wonder.js
    moonmirror: wonder('De Maanspiegel', 'Een zilveren spiegel zo groot als een huis, op een boog van doornen en paddenstoelen, die het maanlicht vangt.', 'mushroompalace', 10),
    mushroomring: {
      name: 'Paddenstoelenkring', desc: 'Hoofdgebouw van het Maanhof. Traint dwaallichten en ontvangt grondstoffen.',
      hp: 1700, armor: 4, size: 4, food: 12, cost: { gold: 360, lumber: 220 }, time: 60,
      trains: ['wisp'], dropoff: true, sight: 12, height: 4.8, upgradeTo: 'mushroompalace',
    },
    mushroompalace: {
      name: 'Paddenstoelenpaleis', desc: 'Een paleis van reuzenpaddenstoelen: sterker, en nodig voor het beste maanzilver.', upgradeOf: 'mushroomring',
      hp: 2300, armor: 5, size: 4, food: 12, cost: { gold: 290, lumber: 210 }, time: 60,
      trains: ['wisp'], dropoff: true, sight: 13, height: 6.4,
    },
    dreamgarden: {
      name: 'Droomtuin', desc: 'Een tuin vol maanbloemen. Traint dauwfeeën en droomweefsters.',
      hp: 880, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 120 }, time: 34, sight: 9, height: 3.2,
      trains: ['dewfairy', 'dreamweaver'],
    },
    moonaltar: {
      name: 'Maanaltaar', desc: 'Een stenen kring onder de maan. Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 880, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 50 }, time: 40, sight: 9, height: 3.2,
      trains: ['twilightqueen', 'thornprince', 'owlseer'], altar: true,
    },
    silverweave: {
      name: 'Zilverweverij', desc: 'Maanspinnen weven hier zilverdraad tot klingen en pantser.',
      hp: 880, armor: 2, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 30, sight: 8, height: 3.0,
      researches: ['moonBlades', 'silkArmor'],
    },
    // the Maanhof's ley tower: a crystal chalice on a ley node that fills with stardust
    leychalice: {
      name: 'Sterrenkelk', desc: 'Een kristallen kelk op een knooppunt van een leylijn: vangt sterrenstof op. Alleen te bouwen op een vrij knooppunt (geen ring nodig).', ley: true,
      hp: 620, armor: 3, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 28, sight: 8, height: 3.6,
    },
    lanternhouse: {
      name: 'Lantaarnhuis', desc: 'Levert 6 voedsel en licht op in het donker.',
      hp: 420, armor: 1, size: 2, food: 6, cost: { gold: 55, lumber: 50 }, time: 18, sight: 7, height: 2.6,
    },
    thorncourt: {
      name: 'Doornenhof', desc: 'Traint doornenridders en spiegeldanseressen.',
      hp: 1050, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 110 }, time: 32,
      trains: ['thornknight', 'mirrordancer'], sight: 9, height: 3.2,
    },
    cocoonnursery: {
      name: 'Coconkwekerij', desc: 'Hier komen de reuzenmotten uit hun cocon. Traint motruiters.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 160, lumber: 140 }, time: 34,
      trains: ['mothrider'], sight: 9, height: 3.4,
    },
    fairyring: {
      name: 'Feeënring', desc: 'Een kleine kring van paddenstoelen. Vergroot het bouwgebied en is een teleportpunt.',
      hp: 380, armor: 1, size: 2, food: 0, cost: { gold: 60, lumber: 30 }, time: 16, sight: 9, height: 1.2,
    },
    moontower: {
      name: 'Maanspiegeltoren', desc: 'Werpt maanstralen op vijanden in de buurt.',
      hp: 580, armor: 3, size: 2, food: 0, cost: { gold: 100, lumber: 90 }, time: 24, sight: 11, height: 5.0,
      attack: { dmg: [12, 16], range: 7.5, cooldown: 1.1, projectile: 'bolt', blind: 3 },
    },
  },
  // researched at the Zilverweverij; levels 2 and 3 need a Paddenstoelenpaleis
  upgrades: {
    moonBlades: {
      name: 'Maanzilveren klingen', short: 'Klingen', desc: 'Klingen en spiegels van maanzilver: +10% schade per niveau voor al je strijders (niet voor de held en de dwaallichten).',
      dmg: 0.1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'mushroompalace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'mushroompalace' },
      ],
    },
    silkArmor: {
      name: 'Spinzijden pantser', short: 'Pantser', desc: 'Harnassen van spinzijde en zilverdraad: +1 pantser per niveau voor al je strijders (niet voor de held en de dwaallichten).',
      armor: 1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'mushroompalace' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'mushroompalace' },
      ],
    },
  },
  abilities: {
    mirror: {
      name: 'Spiegelbeeld', desc: 'Maakt 2 illusies van de sterkste eigen eenheid in de buurt. Illusies doen geen schade en krijgen 3× zoveel schade, maar lijken echt.',
      effect: 'illusion', cooldown: 75, radius: 6, count: 2, duration: 25,
    },
    dew: {
      name: 'Dauwdruppels', desc: 'Geneest een gewonde eigen eenheid met 45 levenspunten.',
      effect: 'heal', target: 'unit', targets: 'ally', mana: 20, cooldown: 1.2, range: 6, heal: 45, autocast: true,
    },
    sleepdust: {
      name: 'Slaapstof', desc: 'Een vijand loopt 12 s lang 40% langzamer en valt 25% trager aan.',
      effect: 'slow', target: 'unit', targets: 'enemy', mana: 40, cooldown: 2, range: 7, duration: 12, speed: 0.4, attack: 0.25, autocast: true,
    },
    starfall: {
      name: 'Sterrenval', desc: 'Sterrenlicht valt op vijanden rond de koningin: schade en 3 s verblinding (de helft van hun aanvallen mist).', levels: 3,
      effect: 'blindNova', cooldown: 12, radius: 4, dmg: [62, 106, 150], blind: 3,
    },
    moonwell: {
      name: 'Maanbron', desc: 'Maanlicht geneest alle eigen eenheden in de buurt.', levels: 3,
      effect: 'healNova', cooldown: 15, radius: 6, heal: [120, 180, 240],
    },
    veil: {
      name: 'Sluier', desc: 'De koningin en eigen eenheden in de buurt worden onzichtbaar (4, 6 of 8 s). Aanvallen verbreekt de sluier; torens en helden zien door de sluier heen.', levels: 3,
      effect: 'veil', cooldown: 40, radius: 5, duration: [4, 6, 8],
    },
    eternalnight: {
      name: 'Eeuwige Nacht', desc: 'Eindspreuk. 40 s lang wordt het nacht: volle nachtkracht voor het Maanhof, en vijanden zien minder ver.', ult: true, stardust: 40,
      effect: 'sky', sky: 'night', cooldown: 180, duration: 40, sight: -3,
    },
    roots: {
      name: 'Wortelgreep', desc: 'Wortels grijpen een vijand: hij staat vast (2, 3 of 4 s) en krijgt 20 schade per seconde.', levels: 3,
      effect: 'root', target: 'unit', targets: 'enemy', range: 6, cooldown: 10, duration: [2, 3, 4], dps: 20,
    },
    thornshield: {
      name: 'Doornenschild', desc: 'De vorst en eigen eenheden in de buurt krijgen 12 s extra pantser (+2, +3 of +4) en doornen (30% schade terug).', levels: 3,
      effect: 'buffNova', cooldown: 25, radius: 5, duration: 12, armor: [2, 3, 4], thorns: 0.3,
    },
    mirrorarmy: {
      name: 'Spiegelleger', desc: 'Eindspreuk. Van elke eigen soldaat in de buurt verschijnt een spiegelbeeld (25 s).', ult: true, stardust: 40,
      effect: 'massIllusion', cooldown: 180, radius: 8, max: 12, duration: 25,
    },
    moongate: {
      name: 'Maanpoort', desc: 'Teleporteert de held en eigen eenheden in de buurt naar een plek in de omgeving (bereik 10, 14 of 18).', levels: 3,
      effect: 'teleport', target: 'point', cooldown: 45, radius: 4, range: [10, 14, 18],
    },
    sleepsand: {
      name: 'Slaapzand', desc: 'Vijanden op een plek vallen in slaap (3, 4 of 5 s). Wie schade krijgt, wordt wakker.', levels: 3,
      effect: 'sleepNova', target: 'point', range: 8, cooldown: 16, radius: 3, duration: [3, 4, 5],
    },
    dreamworld: {
      name: 'Droomwereld', desc: 'Eindspreuk. Alle vijanden rond de held vallen 7 s in slaap.', ult: true, stardust: 40,
      effect: 'sleepNova', cooldown: 180, radius: 8, duration: 7,
    },
  },
  ai: {
    farm: 'lanternhouse', barracks: 'thorncourt', tower: 'moontower',
    melee: 'thornknight', ranged: 'mirrordancer', heavy: null,
    air: 'mothrider', airBuilding: 'cocoonnursery',
    aoeSpell: 'starfall', healSpell: 'moonwell', illusionSpell: 'mirror', escapeSpell: 'veil',
    smith: 'silverweave', casterBuilding: 'dreamgarden', healer: 'dewfairy', slower: 'dreamweaver',
    altarMargin: 0, // the altar as soon as it can pay for it: a second hero is worth more than the gold it waits for (#42)
  },
};
