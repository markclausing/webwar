// De Woudclans: a rough forest folk with boars, totems and druids. Tough in and around the forest.
// Design: docs/factions/woudclans.md
//
// The units and the starting hero came with #9, the buildings that grow from the ground with #10, their own rules with
// #11 (woodcutters, woudherstel, kreupelhout, the bloeiseizoen and buildings that burn), and the forest magic with #42:
// the druid's shapes, the mushroom shaman, the Bijentotem, the Mosreus and the three heroes with their spells. Since #42 it
// is in the menu like the others (no longer only with ?proef).
import { wonder } from './wonder.js';

export const WOUDCLANS = {
  id: 'woudclans',
  name: 'De Woudclans',
  desc: 'Een ruig woudvolk met everzwijnen, totems en druïden: taai, en sterk in en rond het bos.',
  hall: 'clanhall',
  worker: 'woodcutter',
  hero: 'boarmaster',
  heroes: ['boarmaster', 'elder', 'falconer'],
  heroCost: [{ gold: 275, lumber: 40 }, { gold: 400, lumber: 100, requires: 'greathall' }],
  startWorkers: 5,
  buildMenu: ['roothut', 'warcamp', 'oaktotem', 'clanhall', 'boarpen', 'tannery', 'druidgrove', 'ancestortree', 'beetotem', 'starroot', 'mothertree'],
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
      name: 'Druïde', desc: 'Geneest gewonde eigen eenheden in de buurt, vanzelf (autocast), laat kreupelhout opschieten en verandert in een beer of een uil.',
      hp: 260, armor: 0, speed: 3.0, radius: 0.4, dmg: [8, 10], range: 5.5, cooldown: 1.7, windup: 0.45,
      projectile: 'seed', sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.6,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['sap', 'thicket', 'bearform', 'owlform'],
    },
    // the druid's other shapes (#42): the same unit (and the same mana), with its share of health kept
    druidbear: {
      name: 'Druïde in berenvorm', desc: 'Een druïde als grote bruine beer: een tank voor de frontlinie. Geneest niet en plant geen kreupelhout.', shapeOf: 'druid',
      hp: 620, armor: 3, speed: 3.0, radius: 0.62, dmg: [18, 22], range: 0.5, cooldown: 1.4, windup: 0.4,
      sight: 10, acquire: 8, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.8,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['humanform'],
    },
    druidowl: {
      name: 'Druïde in uilenvorm', desc: 'Een druïde als witte uil: vliegt snel, kijkt ver en over bomen heen, maar valt niet aan.', shapeOf: 'druid',
      hp: 200, armor: 0, speed: 5.2, radius: 0.4, dmg: [0, 0], range: 0, cooldown: 1, windup: 0.3, noAttack: true,
      sight: 14, acquire: 0, cost: { gold: 130, lumber: 30 }, food: 2, time: 20, xp: 45, height: 1.0, air: true, fly: 2.6,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['humanform'],
    },
    shaman: {
      name: 'Paddenstoelensjamaan', desc: 'Blaast een sporenwolk naar vijanden: wie erin staat, loopt een paar seconden doelloos rond en valt niet aan (autocast).',
      hp: 240, armor: 0, speed: 3.0, radius: 0.4, dmg: [10, 12], range: 6.0, cooldown: 1.7, windup: 0.45,
      projectile: 'seed', sight: 10, acquire: 8, cost: { gold: 140, lumber: 40 }, food: 2, time: 22, xp: 45, height: 1.5,
      mana: { max: 200, start: 100, regen: 0.8 }, abilities: ['spores'],
    },
    // Mosreus: grows near trees (+5% health and damage per tree within 4 cells, at most six) and shrinks in the open
    mossgiant: {
      name: 'Mosreus', desc: 'Een reus van mos en steen: dubbele schade aan gebouwen. Groeit naast bomen (tot +30% HP en schade), en krimpt in het open veld (15% minder schade).', requires: 'greathall',
      hp: 900, armor: 4, speed: 2.4, radius: 0.75, dmg: [28, 36], range: 0.6, cooldown: 2.0, windup: 0.55, vsBuildings: 2,
      sight: 9, acquire: 8, cost: { gold: 230, lumber: 100, stardust: 30 }, food: 4, time: 32, xp: 100, height: 2.6,
      forest: { range: 4, per: 0.05, max: 6, bare: -0.15 },
    },
    boarmaster: {
      name: 'Zwijnhoeder', desc: 'Held. Rijdt op een reuzenzwijn en stormt als eerste het gevecht in.', hero: true,
      hp: 720, armor: 4, speed: 3.6, radius: 0.66, dmg: [23, 29], range: 0.5, cooldown: 1.5, windup: 0.4,
      sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.4,
      abilities: ['rush', 'balm', 'herd'], perLevel: { hp: 70, dmg: 4, armor: 0.5 }, regen: 1.0,
      aiLearn: ['rush', 'balm', 'rush', 'balm', 'rush', 'herd'],
    },
    elder: {
      name: 'Eikenoudste', desc: 'Held. Een oude wijze met een staf van eikenhout: laat bijen zwermen, het leger groeien en het woud ontwaken.', hero: true,
      hp: 560, armor: 1, speed: 3.2, radius: 0.5, dmg: [18, 23], range: 6, cooldown: 1.6, windup: 0.45,
      projectile: 'seed', sight: 12, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.2,
      abilities: ['swarm', 'growth', 'awaken'], perLevel: { hp: 55, dmg: 3.5, armor: 0.35 }, regen: 1.0,
      aiLearn: ['swarm', 'growth', 'swarm', 'growth', 'swarm', 'awaken'],
    },
    falconer: {
      name: 'Valkenjager', desc: 'Held. Een jager met een valk op de arm: ziet wat verborgen is en vangt vijanden, ook vliegers, in een net.', hero: true,
      hp: 580, armor: 2, speed: 3.4, radius: 0.5, dmg: [19, 24], range: 6.5, cooldown: 1.5, windup: 0.45,
      projectile: 'arrow', sight: 13, acquire: 9, cost: { gold: 0, lumber: 0 }, food: 0, time: 35, xp: 200, height: 2.1,
      abilities: ['hawkeye', 'net', 'hunt'], perLevel: { hp: 58, dmg: 3.6, armor: 0.4 }, regen: 1.0,
      aiLearn: ['net', 'hawkeye', 'net', 'net', 'hawkeye', 'hunt'],
    },
    // called up by spells, for a while (no food, no cost)
    treant: {
      name: 'Woudwachter', desc: 'Een ontwaakte boom die meevecht. Wortelt na een halve minuut weer op zijn plek.', summoned: true,
      hp: 600, armor: 2, speed: 2.2, radius: 0.7, dmg: [25, 32], range: 0.6, cooldown: 1.8, windup: 0.5,
      sight: 9, acquire: 8, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 60, height: 3.0,
    },
    spiritwolf: {
      name: 'Geestwolf', desc: 'Een wolf uit de Wilde Jacht: jaagt een halve minuut met de Valkenjager mee.', summoned: true,
      hp: 280, armor: 1, speed: 4.4, radius: 0.45, dmg: [13, 17], range: 0.4, cooldown: 1.1, windup: 0.3,
      sight: 10, acquire: 8, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 25, height: 1.0,
    },
    falcon: {
      name: 'Valk', desc: 'De valk van de Valkenjager: ziet alles in de buurt, ook wat onzichtbaar is. Is niet te raken.', summoned: true,
      hp: 100, armor: 0, speed: 9, radius: 0.3, dmg: [0, 0], range: 0, cooldown: 1, windup: 0.3, noAttack: true, untargetable: true, trueSight: true,
      sight: 8, acquire: 0, cost: { gold: 0, lumber: 0 }, food: 0, time: 0, xp: 0, height: 0.6, air: true, fly: 3.2,
    },
  },
  buildings: {
    // the wonder (#59): equally strong for every faction, see js/factions/wonder.js
    mothertree: wonder('De Moederboom', 'Een reusachtige eik met huizen en lantaarns in de takken en wortels als muren.', 'greathall', 12),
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
      name: 'Druïdenbosje', desc: 'Een kring van mossige stenen rond een heilige boom. Traint druïden, paddenstoelensjamanen en (met een Woudhal) de Mosreus.',
      hp: 900, armor: 2, size: 3, food: 0, cost: { gold: 150, lumber: 120 }, time: 43, sight: 9, height: 4.4,
      trains: ['druid', 'shaman', 'mossgiant'],
    },
    ancestortree: {
      name: 'Voorouderboom', desc: 'Een eeuwenoude boom met een gezicht in de stam. Roep hier een tweede en derde held op, en laat gevallen helden herrijzen.',
      hp: 900, armor: 3, size: 3, food: 0, cost: { gold: 180, lumber: 50 }, time: 50, sight: 9, height: 4.6,
      trains: ['boarmaster', 'elder', 'falconer'], altar: true,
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
    // lets a swarm of bees loose on the biggest group of enemies close by (also on fliers)
    beetotem: {
      name: 'Bijentotem', desc: 'Een totempaal vol bijenkorven: laat elke 8 s een zwerm los op de grootste groep vijanden in de buurt (4 s lang 12 schade per seconde, en 25% trager). Raakt ook vliegers.', requires: 'greathall',
      hp: 700, armor: 3, size: 2, food: 0, cost: { gold: 150, lumber: 100 }, time: 30, sight: 11, height: 4.6,
      swarm: { every: 8, range: 8, radius: 2.5, dur: 4, dps: 12, slow: 0.25 },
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
    // the druid's shapes: 3 s to change, the share of health stays the same
    bearform: {
      name: 'Berenvorm', desc: 'De druïde verandert in 3 s in een beer: 620 HP, 3 pantser en klauwen die hard aankomen. Geneest dan niet.',
      effect: 'shift', to: 'druidbear', time: 3, cooldown: 5,
    },
    owlform: {
      name: 'Uilenvorm', desc: 'De druïde verandert in 3 s in een uil: vliegt snel, kijkt ver en over bomen heen, maar valt niet aan.',
      effect: 'shift', to: 'druidowl', time: 3, cooldown: 5,
    },
    humanform: {
      name: 'Druïdenvorm', desc: 'Terug naar de druïde (3 s).',
      effect: 'shift', to: 'druid', time: 3, cooldown: 5,
    },
    spores: {
      name: 'Sporenwolk', desc: 'Vijanden binnen 1,5 cel van een plek lopen 3 s doelloos rond en vallen niet aan. Schade maakt ze niet wakker. Een held maar 1,5 s. Daarna is iedereen 3 s klaarwakker: geen nieuwe sporenwolk (een held ook geen net).',
      // immune: wide awake after, so many shamans cannot keep a whole army walking in its sleep (#42: a computer full of
      // shamans won 59-61% against the normal one; with this and 60 mana instead of 45 it no longer does better)
      effect: 'sleepwalk', target: 'point', range: 7, radius: 1.5, duration: 3, heroDuration: 1.5, immune: 3, mana: 60, cooldown: 3, autocast: true,
    },
    // De Zwijnhoeder
    rush: {
      name: 'Stormloop', desc: 'De Zwijnhoeder stormt naar een vijand en landt met een klap: iedereen binnen 3,5 cel van het doel, en wie op de lijn staat, krijgt schade en wordt verdoofd. Er moet een vrije weg zijn.', levels: 3,
      effect: 'rush', target: 'unit', targets: 'enemy', range: 9, cooldown: 10, impact: 3.5, dmg: [60, 100, 140], stun: [1, 1.5, 2],
    },
    balm: {
      name: 'Woudbalsem', desc: 'Geneest alle eigen eenheden in de buurt.', levels: 3,
      effect: 'healNova', cooldown: 15, radius: 6, heal: [120, 180, 240],
    },
    herd: {
      name: 'Wilde Kudde', desc: 'Eindspreuk. Acht geestzwijnen denderen over een lijn van 14 cellen: alles wat ze raken krijgt 220 schade en 2 s verdoving, gebouwen de helft.', ult: true, stardust: 40,
      effect: 'herd', target: 'point', range: 14, cooldown: 180, length: 14, width: 1.8, dmg: 220, stun: 2, buildings: 0.5,
    },
    // De Eikenoudste
    swarm: {
      name: 'Bijenzwerm', desc: 'Een zwerm bijen op een plek: 6 s lang schade per seconde, en vijanden erin lopen 25% trager. Raakt ook vliegers.', levels: 3,
      effect: 'swarm', target: 'point', range: 8, cooldown: 14, radius: 2.5, duration: 6, dps: [15, 25, 35], slow: 0.25,
    },
    growth: {
      name: 'Groeikracht', desc: 'Eigen eenheden in de buurt genezen 10 s lang elke seconde wat HP, dubbel zo snel naast een boom.', levels: 3,
      effect: 'growth', cooldown: 20, radius: 6, duration: 10, hps: [4, 6, 8], treeRange: 2,
    },
    awaken: {
      name: 'Het Woud Ontwaakt', desc: 'Eindspreuk. Tot zes bomen rond de held worden 30 s lang woudwachters (600 HP, 25–32 schade). Daarna staan ze weer als boom op hun plek, zodra die vrij is. Een gesneuvelde woudwachter komt niet terug.', ult: true, stardust: 40,
      effect: 'awaken', cooldown: 180, radius: 8, count: 6, duration: 30, unit: 'treant',
    },
    // De Valkenjager
    hawkeye: {
      name: 'Valkenoog', desc: 'De valk vliegt naar een plek en laat alles in de buurt zien, ook onzichtbare eenheden. Illusies zijn daar doorzichtig.', levels: 3,
      effect: 'hawkeye', target: 'point', range: 30, cooldown: 30, radius: 8, duration: [10, 15, 20], unit: 'falcon',
    },
    net: {
      name: 'Vangnet', desc: 'Een vijand zit 2, 3 of 4 s vast in een net. Een vlieger komt erin naar beneden en is dan voor iedereen te raken. Een held is daarna 3 s klaarwakker: geen nieuw net of sporenwolk.', levels: 3,
      effect: 'net', target: 'unit', targets: 'enemy', range: 7, cooldown: 12, duration: [2, 3, 4], heroImmune: 3,
    },
    hunt: {
      name: 'De Wilde Jacht', desc: 'Eindspreuk. Zes geestwolven jagen 30 s met de Valkenjager mee.', ult: true, stardust: 40,
      effect: 'hunt', cooldown: 180, count: 6, duration: 30, unit: 'spiritwolf',
    },
  },
  // roles for the computer opponent (js/ai.js); the boar riders come from their own pen, not from the war camp
  ai: {
    farm: 'roothut', barracks: 'warcamp', tower: 'oaktotem', tower2: 'beetotem',
    melee: 'berserker', ranged: 'spearthrower', heavy: 'boarrider', heavyBuilding: 'boarpen',
    air: null, airBuilding: null,
    smith: 'tannery', casterBuilding: 'druidgrove', healer: 'druid', slower: 'shaman',
    healSpell: 'balm', siege: 'mossgiant',
    heroOrder: ['boarmaster', 'elder', 'falconer'],
    groundSpell: 'thicket', // the druids put Kreupelhout under enemies on the move
    smithMargin: 20, // the clan has wood to spare but spends all its gold on fighters: research with less gold left over
    altarMargin: 0, // the altar as soon as it can pay for it: a second hero is worth more than the gold it waits for (#42)
  },
};
