// De Woudclans: a rough forest folk with boars, totems and druids. Tough in and around the forest.
// Design: docs/factions/woudclans.md
//
// Still being built (v0.7): `wip` keeps it out of the menus and the random pick (a link with ?proef shows it).
// Here so far: the five units and the starting hero (#9), the buildings that grow from the ground (#10), and their own
// rules (#11): woodcutters, woudherstel, kreupelhout, the bloeiseizoen and buildings that burn.
// The magic and the other heroes (#42) come later.
export const WOUDCLANS = {
  id: 'woudclans',
  name: 'De Woudclans',
  desc: 'Een ruig woudvolk met everzwijnen, totems en druïden: taai, en sterk in en rond het bos.',
  wip: true,
  hall: 'clanhall',
  worker: 'woodcutter',
  hero: 'boarmaster',
  heroes: ['boarmaster'],  // the Eikenoudste and the Valkenjager follow in #42
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'greathall' }],
  startWorkers: 5,
  buildMenu: ['roothut', 'warcamp', 'oaktotem', 'clanhall', 'boarpen', 'tannery', 'druidgrove', 'ancestortree', 'starroot'],
  // buildings are planted: a woodcutter digs in a seed for `plant` seconds and goes back to work;
  // the building then grows by itself (its time is a quarter longer than building it in the Koninkrijk)
  grow: { plant: 3 },
  // Woudherstel: a finished building heals per tree within `range` cells, once it has not been hit for `after` seconds
  forestHeal: { range: 3, perTree: 1, max: 6, after: 5 },
  // Bloeiseizoen: from every real dawn (from the second day on) for `dur` seconds: training and research `speed` faster,
  // and woodcutters carry `wood`
  bloom: { dur: 45, speed: 0.3, wood: 10 },
  burn: 1.25, // Brandbaar: the buildings take a quarter more damage from fire
  units: {
    woodcutter: {
      name: 'Houtsnijder', desc: 'Hakt hout, delft goud en plant de gebouwen van de clan. Hakt sneller dan een boer, maar draagt 8 hout in plaats van 10.',
      hp: 230, armor: 0, speed: 3.0, radius: 0.4, dmg: [5, 7], range: 0.4, cooldown: 1.5, windup: 0.35,
      sight: 9, acquire: 0, cost: { gold: 75, lumber: 0 }, food: 1, time: 12, worker: true, xp: 20, height: 1.4,
      chop: 2, carry: { wood: 8 },
    },
    berserker: {
      name: 'Berserker', desc: 'Een wilde strijder met een grote bijl: snel en hard, maar licht bepantserd. Razernij: onder de helft van zijn HP slaat hij 30% sneller.',
      hp: 380, armor: 1, speed: 3.3, radius: 0.46, dmg: [14, 17], range: 0.45, cooldown: 1.2, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 115, lumber: 10 }, food: 2, time: 16, xp: 40, height: 1.6,
      rage: { below: 0.5, speed: 0.3 },
    },
    spearthrower: {
      name: 'Speerwerper', desc: 'Werpt speren: een korter bereik dan een boog, maar een hardere klap. Doet 25% meer schade aan vliegers.',
      hp: 280, armor: 0, speed: 3.0, radius: 0.42, dmg: [18, 22], range: 5.5, cooldown: 1.7, windup: 0.5,
      projectile: 'spear', sight: 11, acquire: 9, cost: { gold: 105, lumber: 40 }, food: 2, time: 16, xp: 40, height: 1.55,
      vsAir: 1.25,
    },
    boarrider: {
      name: 'Zwijnruiter', desc: 'Stormt op een everzwijn het gevecht in. Doorstoot: de eerste klap na een sprint van 4 cellen doet dubbele schade en verdooft een halve seconde.',
      hp: 640, armor: 3, speed: 4.6, radius: 0.66, dmg: [22, 27], range: 0.5, cooldown: 1.35, windup: 0.35,
      sight: 10, acquire: 8, cost: { gold: 195, lumber: 75 }, food: 3, time: 24, xp: 80, height: 2.0,
      charge: { run: 4, mul: 2, stun: 0.5 },
    },
    druid: {
      name: 'Druïde', desc: 'Geneest gewonde eigen eenheden in de buurt, vanzelf (autocast), en laat kreupelhout opschieten waar vijanden trager doorheen lopen.',
      hp: 260, armor: 0, speed: 3.0, radius: 0.4, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'seed', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.6,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['sap', 'thicket'],
    },
    boarmaster: {
      name: 'Zwijnhoeder', desc: 'Held. Rijdt op een reuzenzwijn en stormt als eerste het gevecht in.', hero: true,
      hp: 720, armor: 4, speed: 3.6, radius: 0.66, dmg: [23, 29], range: 0.5, cooldown: 1.5, windup: 0.4,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.4,
      abilities: [], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0, aiLearn: [],  // Stormloop, Woudbalsem, Wilde Kudde: #42
    },
  },
  buildings: {
    clanhall: {
      name: 'Stamhuis', desc: 'Hoofdgebouw van de clan, om een oude eik heen gegroeid. Traint houtsnijders en ontvangt grondstoffen.',
      hp: 1800, armor: 5, size: 4, food: 12, cost: { gold: 370, lumber: 215 }, time: 75,
      trains: ['woodcutter'], dropoff: true, sight: 12, height: 5.4, upgradeTo: 'greathall',
    },
    greathall: {
      name: 'Woudhal', desc: 'Het Stamhuis, uitgegroeid tot een hal onder een reuzeneik: sterker, en nodig voor de beste verbeteringen.', upgradeOf: 'clanhall',
      hp: 2400, armor: 6, size: 4, food: 12, cost: { gold: 300, lumber: 200 }, time: 60,
      trains: ['woodcutter'], dropoff: true, sight: 13, height: 7.0,
    },
    roothut: {
      name: 'Wortelhut', desc: 'Een ronde hut tussen de wortels, met een voorraad bessen en gedroogd vlees. Levert 6 voedsel.',
      hp: 450, armor: 1, size: 2, food: 6, cost: { gold: 60, lumber: 40 }, time: 23, sight: 7, height: 2.6,
    },
    warcamp: {
      name: 'Krijgerskamp', desc: 'Een kamp achter puntige palen. Traint berserkers en speerwerpers.',
      hp: 1100, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 100 }, time: 40, sight: 9, height: 3.4,
      trains: ['berserker', 'spearthrower'],
    },
    boarpen: {
      name: 'Zwijnenkraal', desc: 'Hier worden de everzwijnen getemd. Traint zwijnruiters.',
      hp: 950, armor: 2, size: 3, food: 0, cost: { gold: 160, lumber: 120 }, time: 40, sight: 9, height: 3.0,
      trains: ['boarrider'],
    },
    druidgrove: {
      name: 'Druïdenbosje', desc: 'Een kring van mossige stenen rond een heilige boom. Traint druïden.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 120 }, time: 43, sight: 9, height: 4.4,
      trains: ['druid'],
    },
    ancestortree: {
      name: 'Voorouderboom', desc: 'Een eeuwenoude boom met een gezicht in de stam. Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 50 }, time: 50, sight: 9, height: 4.6,
      trains: ['boarmaster'], altar: true,
    },
    tannery: {
      name: 'Looierij', desc: 'Huiden op rekken en vuursteen op het hakblok: betere wapens en pantsers voor de clan.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 140, lumber: 60 }, time: 38, sight: 8, height: 3.0,
      researches: ['flintTips', 'barkArmor'],
    },
    oaktotem: {
      name: 'Eikentotem', desc: 'Een gesneden totempaal met een eikenkroon: werpt stekelnoten naar vijanden in de buurt.',
      hp: 600, armor: 3, size: 2, food: 0, cost: { gold: 90, lumber: 100 }, time: 30, sight: 11, height: 5.0,
      attack: { dmg: [15, 19], range: 7.5, cooldown: 1.2, projectile: 'nut' },
    },
    // the Woudclans' ley tower: a tree whose roots draw stardust from a ley line
    starroot: {
      name: 'Sterrenwortel', desc: 'Een boom die met zijn wortels sterrenstof uit een leylijn trekt. Alleen te planten op een vrij knooppunt.', ley: true,
      hp: 650, armor: 3, size: 2, food: 0, cost: { gold: 120, lumber: 60 }, time: 35, sight: 8, height: 4.0,
    },
  },
  // researched at the Looierij; levels 2 and 3 need a Woudhal
  upgrades: {
    flintTips: {
      name: 'Vuursteenpunten', short: 'Punten', desc: 'Scherpere bijlen en speren van vuursteen: +10% schade per niveau voor al je strijders (niet voor de held en de houtsnijders).',
      dmg: 0.1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'greathall' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'greathall' },
      ],
    },
    barkArmor: {
      name: 'Schorspantser', short: 'Pantser', desc: 'Pantsers van gelooide huid en eikenschors: +1 pantser per niveau voor al je strijders (niet voor de held en de houtsnijders).',
      armor: 1, levels: [
        { cost: { gold: 100, lumber: 50 }, time: 30 },
        { cost: { gold: 175, lumber: 125 }, time: 40, requires: 'greathall' },
        { cost: { gold: 250, lumber: 200 }, time: 50, requires: 'greathall' },
      ],
    },
  },
  abilities: {
    sap: {
      name: 'Levenssap', desc: 'Geneest een gewonde eigen eenheid met 45 levenspunten.',
      effect: 'heal', target: 'unit', targets: 'ally', mana: 20, cooldown: 1.2, range: 6, heal: 45, autocast: true,
    },
    // the numbers are the knobs of the abuse test (tools/abusetest.mjs, docs/factions/woudclans.md)
    thicket: {
      name: 'Kreupelhout', desc: 'Zes braamstruiken schieten op een plek op. Vijanden lopen er 35% trager doorheen (helden 20%); vliegers en je eigen eenheden merken er niets van. De struiken zijn aan te vallen (60 HP, vuur doet dubbel) en verdorren na een minuut.',
      effect: 'thicket', target: 'point', mana: 60, cooldown: 20, range: 7,
      count: 6, hp: 60, life: 60, max: 24, slow: 0.35, heroSlow: 0.2, mineGap: 0,
    },
  },
  // roles for the computer opponent (js/ai.js); the boar riders come from their own pen, not from the war camp
  ai: {
    farm: 'roothut', barracks: 'warcamp', tower: 'oaktotem',
    melee: 'berserker', ranged: 'spearthrower', heavy: 'boarrider', heavyBuilding: 'boarpen',
    air: null, airBuilding: null,
    smith: 'tannery', casterBuilding: 'druidgrove', healer: 'druid', slower: null,
    heroOrder: ['boarmaster'],
    groundSpell: 'thicket', // the druids put Kreupelhout under enemies on the move
    smithMargin: 20, // the clan has wood to spare but spends all its gold on fighters: research with less gold left over
  },
};
