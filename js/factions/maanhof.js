// Het Maanhof: a fairy court of moonlight and illusions. Fragile, fast and dangerous at night.
// Design: docs/factions/maanhof.md
export const MAANHOF = {
  id: 'maanhof',
  name: 'Het Maanhof',
  desc: 'Een feeënhof van maanlicht en illusies: snel, sluw en gevaarlijk bij nacht.',
  hall: 'mushroomring',
  worker: 'wisp',
  hero: 'twilightqueen',
  startWorkers: 5,
  buildMenu: ['lanternhouse', 'thorncourt', 'moontower', 'mushroomring', 'cocoonnursery', 'fairyring', 'silverweave', 'dreamgarden'],
  // stronger and faster at night, a little weaker by day (docs/factions/maanhof.md)
  nightPower: { speed: 0.2, dmg: 0.15, dayDmg: -0.1, sight: 2 },
  // buildings only near a mushroom ring or fairy ring; those two may stand anywhere
  ringBuild: { radius: 9, anchors: ['mushroomring', 'mushroompalace', 'fairyring'], free: ['mushroomring', 'fairyring'] },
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
      hp: 420, armor: 2, speed: 3.4, radius: 0.46, dmg: [12, 15], range: 0.45, cooldown: 1.25, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 110, lumber: 15 }, food: 2, time: 16, xp: 40, height: 1.6, thorns: 0.15,
    },
    mirrordancer: {
      name: 'Spiegeldanseres', desc: 'Werpt maanlicht vanaf afstand met haar spiegel.',
      hp: 255, armor: 0, speed: 3.2, radius: 0.42, dmg: [15, 18], range: 6.0, cooldown: 1.5, windup: 0.45,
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
      sight: 12, acquire: 9, cost: { gold: 185, lumber: 75 }, food: 3, time: 24, xp: 80, height: 1.6, air: true, fly: 2.2,
    },
    twilightqueen: {
      name: 'Schemerkoningin', desc: 'Held. Heerseres van het Maanhof; wordt sterker met elk niveau.', hero: true,
      hp: 650, armor: 3, speed: 3.4, radius: 0.5, dmg: [20, 26], range: 5, cooldown: 1.5, windup: 0.45,
      projectile: 'bolt', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 200, height: 2.2,
      abilities: ['starfall', 'moonwell', 'veil', 'moongate'], perLevel: { hp: 60, dmg: 4, armor: 0.4 }, regen: 1.0,
    },
  },
  buildings: {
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
    silverweave: {
      name: 'Zilverweverij', desc: 'Maanspinnen weven hier zilverdraad tot klingen en pantser.',
      hp: 880, armor: 2, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 30, sight: 8, height: 3.0,
      researches: ['moonBlades', 'silkArmor'],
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
      name: 'Sterrenval', desc: 'Sterrenlicht valt op vijanden rond de koningin: schade en 3 s verblinding (de helft van hun aanvallen mist).',
      effect: 'blindNova', cooldown: 12, radius: 4, dmg: (lv) => 40 + 22 * lv, blind: 3,
    },
    moonwell: {
      name: 'Maanbron', desc: 'Maanlicht geneest alle eigen eenheden in de buurt.',
      effect: 'healNova', cooldown: 15, radius: 6, heal: (lv) => 90 + 30 * lv,
    },
    veil: {
      name: 'Sluier', desc: 'De koningin en eigen eenheden in de buurt worden 6 s onzichtbaar. Aanvallen verbreekt de sluier; torens en helden zien door de sluier heen.',
      effect: 'veil', cooldown: 40, radius: 5, duration: 6,
    },
    moongate: {
      name: 'Maanpoort', desc: 'Teleporteert de koningin en eigen eenheden in de buurt naar een plek in de omgeving.',
      effect: 'teleport', target: 'point', cooldown: 45, radius: 4, range: 14,
    },
  },
  ai: {
    farm: 'lanternhouse', barracks: 'thorncourt', tower: 'moontower',
    melee: 'thornknight', ranged: 'mirrordancer', heavy: null,
    air: 'mothrider', airBuilding: 'cocoonnursery',
    aoeSpell: 'starfall', healSpell: 'moonwell', illusionSpell: 'mirror', escapeSpell: 'veil',
    smith: 'silverweave', casterBuilding: 'dreamgarden', healer: 'dewfairy', slower: 'dreamweaver',
  },
};
