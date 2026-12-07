// De Woudclans: a rough forest folk with boars, totems and druids. Tough in and around the forest.
// Design: docs/factions/woudclans.md
//
// Still being built (v0.7): `wip` keeps it out of the menus until it has its buildings (#10).
// What is here so far (#9): the five units and the starting hero, with models, portraits and voices;
// their own rules (#11) and the magic and other heroes (#42) come later.
export const WOUDCLANS = {
  id: 'woudclans',
  name: 'De Woudclans',
  desc: 'Een ruig woudvolk met everzwijnen, totems en druïden: taai, en sterk in en rond het bos.',
  wip: true,
  hall: 'stamhuis',      // #10
  worker: 'woodcutter',
  hero: 'boarmaster',
  heroes: ['boarmaster'],  // the Eikenoudste and the Valkenjager follow in #42
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'woudhal' }],
  startWorkers: 5,
  buildMenu: [],
  units: {
    woodcutter: {
      name: 'Houtsnijder', desc: 'Hakt hout, delft goud en bouwt de hutten van de clan.',
      hp: 230, armor: 0, speed: 3.0, radius: 0.4, dmg: [5, 7], range: 0.4, cooldown: 1.5, windup: 0.35,
      sight: 9, acquire: 0, cost: { gold: 75, lumber: 0 }, food: 1, time: 12, worker: true, xp: 20, height: 1.4,
    },
    berserker: {
      name: 'Berserker', desc: 'Een wilde strijder met een grote bijl: snel en hard, maar licht bepantserd.',
      hp: 380, armor: 1, speed: 3.3, radius: 0.46, dmg: [14, 17], range: 0.45, cooldown: 1.2, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 115, lumber: 10 }, food: 2, time: 16, xp: 40, height: 1.6,
    },
    spearthrower: {
      name: 'Speerwerper', desc: 'Werpt speren: een korter bereik dan een boog, maar een hardere klap.',
      hp: 280, armor: 0, speed: 3.0, radius: 0.42, dmg: [18, 22], range: 5.5, cooldown: 1.7, windup: 0.5,
      projectile: 'spear', sight: 11, acquire: 9, cost: { gold: 105, lumber: 40 }, food: 2, time: 16, xp: 40, height: 1.55,
    },
    boarrider: {
      name: 'Zwijnruiter', desc: 'Stormt op een everzwijn het gevecht in.',
      hp: 640, armor: 3, speed: 4.6, radius: 0.66, dmg: [22, 27], range: 0.5, cooldown: 1.35, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 195, lumber: 75 }, food: 3, time: 24, xp: 80, height: 2.0,
    },
    druid: {
      name: 'Druïde', desc: 'Geneest gewonde eigen eenheden in de buurt, vanzelf (autocast).',
      hp: 260, armor: 0, speed: 3.0, radius: 0.4, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'seed', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.6,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['sap'],
    },
    boarmaster: {
      name: 'Zwijnhoeder', desc: 'Held. Rijdt op een reuzenzwijn en stormt als eerste het gevecht in.', hero: true,
      hp: 720, armor: 4, speed: 3.6, radius: 0.66, dmg: [23, 29], range: 0.5, cooldown: 1.5, windup: 0.4,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.4,
      abilities: [], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0, aiLearn: [],  // Stormloop, Woudbalsem, Wilde Kudde: #42
    },
  },
  buildings: {},
  abilities: {
    sap: {
      name: 'Levenssap', desc: 'Geneest een gewonde eigen eenheid met 45 levenspunten.',
      effect: 'heal', target: 'unit', targets: 'ally', mana: 20, cooldown: 1.2, range: 6, heal: 45, autocast: true,
    },
  },
};
