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
  buildMenu: ['lanternhouse', 'thorncourt', 'moontower', 'mushroomring', 'cocoonnursery', 'fairyring'],
  units: {
    wisp: {
      name: 'Dwaallicht', desc: 'Een zwevend lichtje dat goud en hout verzamelt en bouwt. Snel, maar broos.',
      hp: 160, armor: 0, speed: 3.4, radius: 0.38, dmg: [3, 5], range: 0.4, cooldown: 1.4, windup: 0.3,
      sight: 9, acquire: 0, cost: { gold: 70, lumber: 0 }, food: 1, time: 11, worker: true, xp: 20, height: 1.2,
    },
    thornknight: {
      name: 'Doornenridder', desc: 'Lichtvoetige strijder in een harnas van doornen.',
      hp: 360, armor: 1, speed: 3.4, radius: 0.46, dmg: [12, 15], range: 0.45, cooldown: 1.25, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 115, lumber: 20 }, food: 2, time: 16, xp: 40, height: 1.6,
    },
    mirrordancer: {
      name: 'Spiegeldanseres', desc: 'Werpt maanlicht vanaf afstand met haar spiegel.',
      hp: 230, armor: 0, speed: 3.2, radius: 0.42, dmg: [11, 14], range: 5.5, cooldown: 1.5, windup: 0.45,
      projectile: 'bolt', sight: 11, acquire: 9, cost: { gold: 120, lumber: 40 }, food: 2, time: 18, xp: 40, height: 1.6,
    },
    mothrider: {
      name: 'Motruiter', desc: 'Een fee op een reuzenmot: vliegt over bossen en kliffen. Alleen afstandseenheden en torens kunnen haar raken.',
      hp: 320, armor: 1, speed: 4.6, radius: 0.6, dmg: [15, 19], range: 1.5, cooldown: 1.4, windup: 0.35,
      sight: 12, acquire: 9, cost: { gold: 185, lumber: 75 }, food: 3, time: 24, xp: 80, height: 1.6, air: true, fly: 2.2,
    },
    twilightqueen: {
      name: 'Schemerkoningin', desc: 'Held. Heerseres van het Maanhof; wordt sterker met elk niveau.', hero: true,
      hp: 600, armor: 2, speed: 3.4, radius: 0.5, dmg: [20, 26], range: 5, cooldown: 1.5, windup: 0.45,
      projectile: 'bolt', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 200, height: 2.2,
      abilities: [], perLevel: { hp: 60, dmg: 4, armor: 0.4 }, regen: 1.0,
    },
  },
  buildings: {
    mushroomring: {
      name: 'Paddenstoelenkring', desc: 'Hoofdgebouw van het Maanhof. Traint dwaallichten en ontvangt grondstoffen.',
      hp: 1700, armor: 4, size: 4, food: 12, cost: { gold: 360, lumber: 220 }, time: 60,
      trains: ['wisp'], dropoff: true, sight: 12, height: 4.8,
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
      attack: { dmg: [12, 16], range: 7.5, cooldown: 1.1, projectile: 'bolt' },
    },
  },
  abilities: {},
  ai: {
    farm: 'lanternhouse', barracks: 'thorncourt', tower: 'moontower',
    melee: 'thornknight', ranged: 'mirrordancer', heavy: null,
    air: 'mothrider', airBuilding: 'cocoonnursery',
    aoeSpell: null, healSpell: null,
  },
};
