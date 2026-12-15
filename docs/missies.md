# Missies schrijven

*De scripttaal voor de tutorial en de campagne ([#32](https://github.com/markclausing/webwar/issues/32)). Het verhaal staat in [campagne.md](campagne.md).*

Een missie is een gewone partij met een script erbovenop. Het script zet doelen neer, laat personages praten, zet eenheden op de kaart en beslist wanneer je wint of verliest. Een missie kan openen met een **tussenfilmpje** ([#33](https://github.com/markclausing/webwar/issues/33)). De tutorial **Het Eerste Dorp** en missie 1 **Het Gestolen Goud** draaien allebei op dit systeem.

## Waar het staat

| Bestand | Wat |
|---|---|
| `js/mission.js` | De logica: scripts draaien, wachten, doelen, dialogen, winnen en verliezen. Raakt de pagina niet aan, dus draait ook in Node (de simtests). |
| `js/missionui.js` | Wat je ziet: het dialoogvenster met portret, de doelenlijst rechtsboven, de instructiedoos met pijl van de tutorial, de zwarte balken en ondertitels van een scène, en de camera. |
| `js/missions/index.js` | De lijst met missies, en de volgorde van de campagne. |
| `js/campaign.js` | De voortgang: welke missies je gewonnen hebt en op welke moeilijkheid, en welke missies open zijn. |
| `js/campaignui.js` | Het campagnemenu: per akte een kaart op perkament met de missies erop. |
| `js/missions/mapkit.js` | Hulp voor de kaart van een missie: een dal met open plekken, paden, bos en heuvels. |
| `js/missions/tutorial.js`, `m1.js` … `m8.js` | De missies zelf. |

## Een missie

```js
export default {
  id: 'm1',
  title: 'Het Gestolen Goud',
  map: () => buildCustomMap(emberdal(), 'missie-1-emberdal'),
  players: [{ faction: 'koninkrijk' }, { faction: 'koninkrijk', name: 'Dikke Dirk', empty: true }],
  ai: { 1: 'normal' },            // (optioneel) stoelen die de computer speelt
  speakers: { joris: { name: 'Joris IJzerhart', unit: 'champion', pid: 0 } },
  setup(m) { /* de wereld klaarzetten, vóór de eerste tik */ },
  *intro(m) { /* het openingsfilmpje (zie Tussenfilmpjes) */ },
  *script(m) { /* het verhaal, na het filmpje */ },
};
```

- **`players`**: de stoelen. Stoel 0 ben jij. Met **`empty: true`** blijft een stoel leeg: geen burcht, geen werkers, geen held. Missie 1 gebruikt zo'n lege stoel, omdat de bandieten de neutrale wezens van de kaart zijn.
- **`speakers`**: wie er praat. `unit` geeft het 3D-portret (hetzelfde als in het spel), `pid` de kleur.
- **`guide: true`**: de instructiedoos met de pijl van de tutorial. **`lose: false`**: je verliest niet als je laatste gebouw valt, maar alleen als het script `m.lose()` zegt (of als je opgeeft). Zonder die optie verlies je als je laatste gebouw valt, zoals in een gewoon spel. Missie 3 heeft alleen een leger en geen dorp; daar verlies je met Joris, of als je te weinig soldaten over hebt.
- **`food: false`**: geen voedselteller bovenin. Dat is voor een leger zonder boerderijen: anders staat er een rode 20/0. Het mag ook een functie zijn, `food: (m) => !!m.vars.forge`: dan komt de teller pas als die `true` zegt. In missie 7 heb je eerst alleen twee helden en een paar dwaallichten, en pas met de Grote Smidse een dorp.
- **`ai`**: de stoelen die de computer speelt, met zijn moeilijkheid. Die computer bouwt een dorp en een leger, net als in een gewoon spel. Zet je hem met `W.players[pid].team` in jouw team (in `setup`), dan is hij een bondgenoot. In missie 8 zijn Hilde en Gorm zo twee computerspelers aan jouw kant, en in missie 9 zijn het er vier tegelijk: een missie heeft tot zes stoelen (jij, de vijand en vier anderen). Met `m.ally(pid)` krijgt het script de computer van die stoel in handen (zie Wat je kunt doen). Let op: de computer telt een goudmijn alleen als basis als die **binnen 12 van zijn hoofdgebouw** ligt. Ligt de mijn verder weg, dan verzamelt hij wel goud, maar traint hij geen werkers en bouwt hij geen kazerne.
- Wonderen staan in een missie altijd uit, en er wordt geen replay gemaakt (zie Besluiten).

## Het script

Het script is een *generatorfunctie*. Het doet dingen, en met `yield` wacht het. Na elke tik van de simulatie loopt het verder tot het weer op iets wacht. Het ziet de wereld dus precies zoals de tik haar achterliet.

```js
*script(m) {
  yield m.talk([
    ['teun', 'Joris! Dikke Dirk heeft onze goudmijn ingepikt!'],
    ['joris', 'Daar ga ik even met mijn hamer over praten.'],
  ]);
  m.goal('mine', 'Herover de goudmijn');
  yield m.killed('guards');
  m.done('mine');
  m.win('Het goud is terug in Emberdal.');
}
```

Wil je twee dingen tegelijk volgen, zoals een overval om de twee minuten naast het verhaal, start dan een tweede script met `m.thread(gen)`.

### Waar je op kunt wachten

| | |
|---|---|
| `m.wait(s)` | `s` seconden speltijd |
| `m.until(fn)` | tot `fn(m)` waar is |
| `m.entered({ x, z, r }, owner)` | een eenheid van `owner` (standaard jij) staat in de cirkel |
| `m.killed(wie)` | alles van een tag, een lijst of één eenheid is dood of weg |
| `m.built(type, n)` | `n` afgebouwde gebouwen van dat type |
| `m.have(type, n)` | `n` levende eenheden van dat type |
| `m.event(type, fn)` | een gebeurtenis van de simulatie in deze tik, zoals `'heroDied'` of `'death'`. De waarde van de `yield` is de gebeurtenis. |
| `m.any(...)`, `m.all(...)` | een van, of al deze dingen |
| `m.say(wie, tekst)` | één regel dialoog, tot hij gelezen is |
| `m.talk([[wie, tekst], …])` | een heel gesprek. **Overslaan** slaat de rest over. |
| `m.guide(stap, i, n)` | een stap van de tutorial (zie `tutorial.js`) |

Een kale `yield` wacht één tik.

### Wat je kunt doen

| | |
|---|---|
| `m.goal(id, tekst, { optional })`, `m.done(id)`, `m.fail(id)` | doelen in de lijst rechtsboven, met een melding en een geluid. Met `{ quiet: true }` verandert alleen de tekst van een doel dat er al staat, zonder "Nieuw doel": handig voor een teller, zoals "nog 4 van 6". |
| `m.spawn(type, owner, x, z, { tag, title, hp, home, big })` | een eenheid. Met `title` krijgt ze een eigen naam (zoals "Dikke Dirk"). Met `home` bewaakt ze die plek, zoals een kamp. `big` tekent haar groter, voor een baas. |
| `u.calm = true`, `u.invisT = Infinity` | een eenheid die nooit uit zichzelf een gevecht begint, en een sluier die nooit afgaat: vijanden zien haar niet, bondgenoten wel. Zo verstopt Morwen zich tussen haar spiegelbeelden: de schimmen laten ze met rust, en zij vallen de schimmen niet aan. Een gewone sluier gaat af zodra je aanvalt of een spreuk doet. |
| `m.spawnGroup(types, owner, x, z, opts)` | een groepje in een kring |
| `m.build(type, owner, x, z)` | een afgebouwd gebouw op de eerste vrije plek in de buurt |
| `m.tag(naam, wie)`, `m.alive(wie)` | een naam voor een groep, en wie er nog van leeft |
| `m.order(wie, 'amove' \| 'move', x, z)` | eenheden ergens heen sturen (`amove` vecht onderweg) |
| `m.remove(wie)`, `m.clearPlayer(pid)` | weg van de kaart |
| `m.landmark(type, x, z, { name, desc, size, height })` | een herkenningspunt uit het verhaal, zoals de omgehakte Moederboom of een stapel bijlen. Het is neutraal: je kunt het selecteren, maar het staat in de weg en is niet kapot te maken. De view tekent het model met dezelfde naam als `type`. Zet dat model ook in `js/gfx/icons.js` voor het portret. Met `walk: true` loop je eroverheen, zoals over een paddenstoelring. Een gebouw wordt nooit gedraaid, een herkenningspunt wel als je `rot` meegeeft (in radialen om de y-as). De ijzeren hekken van missie 7 staan zo dwars op hun gang. Zonder `rot` wijst het model zoals het gebouwd is: de pier van missie 6 loopt naar het noorden (-z), van de kant het water in. |
| `m.fell(boom => …)` | bomen die al vóór de missie zijn omgehakt: ze zijn weg, en er staat meteen een stronk. Zo maak je een spoor van stronken. |
| `m.give(pid, { gold, lumber, stardust })` | grondstoffen erbij (of eraf) |
| `m.sky({ moon: 'red', beam: { x, z }, drain: { x, z, tx, tz }, drains: [ … ], dome: { x, z, r, power } })` | alleen wat je ziet: de volle maan kleurt zilverrood, een dunne straal licht komt uit de lucht neer op x, z, en sterrenstof stroomt uit een leylijn weg naar tx, tz. `drains` zijn er meer tegelijk, elk met een eigen hoogte `ty` om naartoe te stromen. `dome` is een koepel van bleek licht met straal r; `power` (0 tot 1) is hoe sterk hij nog gloeit. Met `null` gaat het weer weg; een koepel springt dan in scherven. |
| `m.credits(regels, tijd = 30)` | de aftiteling, over het hele scherm, en wacht tot hij voorbij is. Een regel met `# ` is de titel, `## ` een kopje, `wie \| wat` een naam met zijn rol, en een regel met `!` de laatste. Zet hem in een eigen scène, dan slaat Overslaan alleen de aftiteling over. |
| `m.night(true, { shine })`, `m.night(false)` | de nacht vasthouden, zoals in het Maanhof: het blijft nacht, zonder volle maan, en de klok bovenin zegt "Hier is het altijd nacht." Dat zit in de simulatie, dus de nachtkracht van de Maanhof-eenheden telt mee. `shine` (0 tot 1) is alleen hoe helder de maan in beeld schijnt. |
| `m.hold(tekst, nacht = 0)` | de tijd vasthouden zonder nacht: geen dag en geen nacht, en de klok bovenin zegt `tekst`. Zoals `m.night`, maar dan met nacht 0, dus het Maanhof krijgt er niets van. Missie 7 speelt diep in een vulkaan, waar de zon niet komt. |
| `m.faction(pid, volk)` | een speler gaat verder als een ander volk, zoals in missie 6 van het Koninkrijk naar de Getijdenkust. Het bouwmenu, de heldknop en de werkersknop gaan mee. Wat de speler al had, blijft van hem en blijft werken: een kazerne van het Koninkrijk traint gewoon verder. |
| `m.msg(tekst)`, `m.ping(x, z)`, `m.camera(x, z, { dist, time })` | een melding, een ping op de minimap, de camera rustig verplaatsen |
| `m.hero(pid)` | de levende held van een speler |
| `d.crown` (0 tot 1, in `js/config.js`) | wat er overblijft van een klap van iemand die geen held is. Sibrand draagt in missie 9 de Vale Kroon (`crown: 0.12` in `js/config.js`): gewone soldaten doen hem bijna niets, Joris wel. |
| `u.spared = true` | een eenheid gaat niet dood: bij 0 leven houdt ze er 1 over. Een baas die het script nog nodig heeft (Sibrand wordt verslagen, niet gedood) wacht zo op zijn slotscène, ook als een Hemelhamer hem in één klap van 15% naar nul zou slaan. |
| `u.guardR` | een schildwacht met `home` kijkt en jaagt niet verder dan dit van zijn post. De wachters bij de torens van missie 9 laten zo de houthakkers van je bondgenoten met rust. |
| `m.ally(pid)` | de computer van een stoel uit `ai` (of `null`). Drie knoppen sturen hem: `guard = { x, z, r }` (hij verdedigt die plek alsof het zijn eigen dorp is), `hold = true` (hij bouwt en traint, maar valt niet aan en gaat niet op jacht) en `target = een gebouw` (zijn leger gaat daarop af in plaats van op het dichtstbijzijnde vijandelijke gebouw). Verder: `defendR` (standaard 13: hoe dicht bij zijn gebouwen een vijand als aanval telt), `rallyD` (standaard 9: hoe ver van zijn hal, richting het midden van de kaart, nieuwe soldaten verzamelen), `buildR` (standaard 16: hoe ver van zijn hal hij hoogstens bouwt) en `armyCap` (hoe groot zijn leger hoogstens wordt). Een schildwacht van de missie (een eenheid met `guardR`) die op zijn post staat, telt niet als aanval op zijn dorp. In missie 8 bewaken Hilde en Gorm zo het nest, en aan het eind gaan ze samen op de Vale Banier af. |
| `d.guard: true` (in `js/config.js`) | een eenheid die je niet kunt besturen, ook al is ze van jou: geen bevelknoppen, en een sleepselectie pakt haar niet. De computer laat haar ook links liggen. Zo werkte de levende vogelverschrikker al, en Asvleugel in missie 8 nu ook: ze vecht aan jouw kant, met `home` bij haar nest, maar ze luistert naar niemand. |
| `m.win(tekst)`, `m.lose(tekst)` | het einde, met de tekst op het eindscherm. Daar staat **Probeer opnieuw** onder. |

`m.diff` is de moeilijkheid (`'easy'`, `'normal'`, `'hard'`, uit het menu). `m.vars` is vrije ruimte voor de eigen gegevens van een missie.

## Dialogen

- Elke regel staat in een venster onderaan, met het portret en de naam in de kleur van de speler.
- Verder gaat met een klik, een tik of de spatiebalk. **Overslaan** (of Esc) slaat de rest van het gesprek over.
- Een regel zet de wereld stil tot hij gelezen is. Met `{ pause: false }` loopt de wereld door, voor een kreet midden in een gevecht. Zo'n regel gaat vanzelf verder als hij lang genoeg in beeld was: niemand hoeft midden in een gevecht te klikken, en het script blijft er niet op hangen.
- De richtlijn uit [campagne.md](campagne.md): hoogstens drie zinnen per regel, en elk gesprek is over te slaan.

## Tussenfilmpjes

Elke campagnemissie opent met een korte scène: `intro` in de missie. Een scène kan ook midden in een missie, met `yield m.scene(function* (m) { … })`.

Tijdens een scène:
- komen er **zwarte balken** boven en onder, en gaat de HUD weg;
- kun je geen bevelen geven;
- is de mist weg, zodat de camera overal kan kijken. Wat je zo ziet, telt niet als verkend. Met `m.scene(fn, { fog: true })` blijft de mist;
- loopt de wereld gewoon door, zodat acteurs kunnen lopen;
- is een regel dialoog een **ondertitel** in de onderste balk. Die gaat vanzelf verder als hij lang genoeg in beeld was; met een klik, een tik of de spatiebalk gaat het sneller. `m.say(null, …)` is de verteller, cursief en zonder naam;
- slaat **Overslaan** (of Esc) de rest van de scène in één keer over: er wordt nergens meer op gewacht, wie onderweg is staat meteen op zijn plek, en de camera springt naar het eind van zijn beweging. Daarna gaat de camera rustig terug naar de gewone stand, met de zoom die je had.

| | |
|---|---|
| `m.shot({ x, z, dist, yaw, pitch }, s)` | de camera in `s` seconden naar die plek, rustig op gang komend en afremmend. Zonder `s` is het een harde overgang. `yaw` draait de camera om het punt (0 is van het zuiden, zoals in het spel), `pitch` is de hoek naar beneden (zonder: die van de gewone camera). Wacht tot de beweging klaar is. |
| `m.shot({ follow: eenheid, dist, yaw, pitch }, s)` | de camera volgt een eenheid, tot de volgende shot |
| `m.walk(wie, x, z, { face })` | acteurs lopen ergens heen (een groep in een kringetje). Wacht tot ze er zijn, en wie vastloopt staat er na 25 s gewoon. Met `face` kijken ze daarna naar iets of iemand. Een bewaker (`home`) bewaakt voortaan zijn nieuwe plek. |
| `m.place(wie, x, z)` | ergens neerzetten, meteen |
| `m.face(wie, naar)` | draaien naar een eenheid of een plek |
| `m.cast('teun', eenheid)` | deze eenheid speelt die spreker. Als hij praat, praat de eenheid met haar handen, ook buiten een scène. |

Een shot zonder `yield` laat de camera bewegen terwijl het script verdergaat, bijvoorbeeld een langzame zwenk onder twee regels tekst:

```js
*intro(m) {
  m.place(m.vars.dirk, 54.5, 46);
  yield m.shot({ x: 55, z: 44, dist: 13, yaw: -0.75, pitch: 0.68 });   // harde overgang naar de mijn
  m.shot({ x: 54, z: 45, dist: 11, yaw: -0.55, pitch: 0.64 }, 7);      // en langzaam dichterbij
  yield m.say(null, 'Emberdal. Een dorp, een goudmijn, en nooit iets aan de hand.');
  yield m.say('dirk', 'Ho, ho! Dat is voortaan van Dikke Dirk!');
  m.walk(m.vars.dirk, 77, 20);                                         // hij loopt weg met de buit
  yield m.shot({ follow: m.vars.dirk, dist: 17 }, 2.5);
}
```

## De kaart

`valley()` uit `mapkit.js` maakt een Kaartenmaker-document. Daarin beschrijf je de open plekken (cirkels en paden). Om alles heen komt een rand bos van `forest` cellen breed, en daarachter heuvels met kliffen, zodat de missie in een dal ligt.

```js
valley({
  name: 'Emberdal', seed: 5,
  open: [{ c: [22, 72], r: 13 }, { a: [28, 64], b: [44, 50], w: 2.6 }, { c: [53, 43], r: 9 }],
  dirt: [{ a: [26, 68], b: [44, 50], w: 1.1 }],
  starts: [{ x: 22, z: 72 }, { x: 88, z: 88 }], mines: [{ x: 56, z: 40 }],
  camps: [{ x: 51.5, z: 45.5, kind: 'bandit' }],
});
```

Met `clear: [{ x, z, r }]` haal je bomen, rotsen en struiken weg rond een punt, zonder dat die plek bij de open plekken hoeft te horen. Zo staat een paddenstoelring of een spiegel niet half in een struik.

Een kust maak je met `sea`: diep water (`deep`), ondiepe riffen of zandbanken erdoorheen (`shoals`), eilanden (`isles`) en een strook zand langs het water (`beach`, in cellen). Alle drie zijn lijsten met vormen, net als `open`. Langs de kust groeit geen bos.

```js
sea: {
  deep: [{ a: [-14, 18], b: [110, 26], w: 30 }],
  shoals: [{ a: [77, 60], b: [66, 45], w: 1.6 }],
  isles: [{ c: [58, 33], r: 4.2 }],
  beach: 3,
},
```

Een landschap kan alleen voor missies zijn: met `mission: true` in `js/landscapes.js` staat het niet in de Kaartenmaker en niet bij het kiezen van een kaart. De Askam van missie 7 is zo'n landschap: as en basalt, verkoolde bomen (de modellen `deadPine` en `deadOak`) en lava in plaats van water (`water.lava: 1`). `light.dim` maakt de zon en de lucht zwakker en `light.glow` laat vuur en lampen gloeien alsof het nacht is, ook al is het dat niet.

Een start hoeft geen mijn in de buurt te hebben. De werkers wachten dan voor hun burcht in plaats van goud te gaan halen.

Een rivier is een lijn door een paar punten met een halve breedte. Een oversteek is een brug of een doorwaadbare plek (`kind: 'ford'`). Bij een brug kan een trol wonen: Grommel, met zijn tol en zijn tolkist zoals op de gewone kaarten. Bruggen en trollen horen niet in een Kaartenmaker-document. Maak de kaart daarom met `build()` en niet met `buildCustomMap()`. Leg de oevers ook in `open`, anders groeit het bos tot aan het water.

```js
const doc = valley({
  …,
  rivers: [{ pts: [[-6, 40], [32, 42], [66, 40], [102, 42]], w: 2.2 }],
  crossings: [{ a: [50, 50], b: [50, 38], w: 1.8, kind: 'bridge' }],
  trolls: [{ x: 53.5, z: 52.5, bridge: 0 }],
});
map: () => build(doc, 'missie-3-rivier'),
```

## Testen

- **`tools/simtest.mjs`** draait de scripts zonder scherm: daar is elke regel dialoog meteen gelezen. Missie 1 wordt op alle drie de moeilijkheden van begin tot eind gespeeld, met een paar kortere wegen (de bewakers vallen om, Dirk krijgt een klap). Een scène wordt zowel uitgekeken als overgeslagen.
- **In de browser**: met `?proef` in de adresbalk staan in het campagnemenu alle missies open, ook als je de vorige nog niet gewonnen hebt.

## De campagne

In het menu staat de knop **Campagne**. Die opent de kaart van een akte, met de missies als medaillons langs een weg:
- een gewonnen missie krijgt een vinkje, met één tot drie sterren voor de moeilijkheid waarop je won;
- de volgende missie gloeit op;
- de rest zit op slot.

Een missie gaat open als je de missie ervoor gewonnen hebt, op welke moeilijkheid dan ook. Na een overwinning brengt **Volgende missie** je meteen verder, en **Naar de kaart** brengt je terug naar de kaart. Aktes zonder missies staan er al wel, als "komt eraan".

De voortgang staat in `localStorage` onder `ww_campaign`, als `{ v: 1, done: { m1: 'hard', m2: 'normal' } }`. Daarin staat per missie de beste moeilijkheid waarop je won. Een kapotte of onbekende opslag begint gewoon opnieuw. Een missie die niet bestaat of een moeilijkheid die niet bestaat, wordt overgeslagen. Iemand kan zijn opslag zelf aanpassen, maar dat geeft niets: de campagne speel je alleen.

Een missie krijgt in het menu een `place` (de naam op de kaart) en een `blurb` (twee zinnen over wat je te doen staat).

## Besluiten

- **Generators, geen lijst met regels.** Een verhaal is een volgorde: eerst dit, dan wachten op dat. Een generator schrijft dat op zoals je het vertelt. Een lijst met triggers (JSON) moet die volgorde met vlaggen nabootsen. Generators lopen bovendien synchroon, per tik, dus een script ziet altijd dezelfde wereld. Met `async`/`await` zou het script pas verder lopen na een hele frame vol tikken.
- **Missies zitten (nog) niet in de replays.** De tutorial kijkt naar wat je selecteert en welk menu open staat, en dat staat niet in een replay. Een campagnemissie kijkt alleen naar de wereld en zou dus wel terug te kijken zijn. Dat kan later, als de missie-id in de replay komt.
- **De wereld staat stil tijdens een gesprek.** Zo mis je niets terwijl je leest, ook op een telefoon. Voor een kreet in een gevecht is er `{ pause: false }`.
- **Een scène speelt in de echte wereld, niet in een filmpje.** De acteurs zijn de eenheden van de missie zelf, dus na het filmpje staat alles waar het filmpje het liet. Overslaan zet ze direct daar neer. Een opgenomen video zou niet kloppen met jouw dorp, je moeilijkheid of je kleur.
- **De eeuwige nacht zit in de simulatie, niet alleen in het beeld.** De nacht maakt de eenheden van het Maanhof sterker, en een volle maan nog meer. Als alleen het beeld donker was, zou de wereld eronder gewoon dag en nacht blijven wisselen, en zou je in het Maanhof zwakker zijn dan het verhaal zegt. `m.night` zet daarom `sim.held`. In een gewone partij is dat `null`, dus daar verandert niets: een toernooi van 93 partijen gaf precies dezelfde uitslagen als ervoor.
- **Het ei van Asvleugel is een herkenningspunt, geen voorwerp.** Een drakenei op de grond pakt elke held op die erlangs loopt, ook een computerheld, en die brengt het naar zijn burcht. Hilde en Gorm deden dat in de eerste versies binnen een minuut. Daarom ligt het ei in het nest als herkenningspunt. Alleen een held van jou die je er bewust heen stuurt (een rechtsklik op het ei), pakt het op. Wie er in een gevecht overheen loopt, laat het liggen. Pas als een asgier het laat vallen, ligt het als gewoon voorwerp op de grond. De computer laat het in deze missie liggen (`W.nestEgg`), en een computerheld die het toch heeft, legt het meteen terug.
- **Een gier pakt het ei maar één keer per golf.** Wie de drager neerschiet, ziet de andere gieren schrikken en wegvliegen. Anders pikte de volgende gier het ei meteen weer op, vlak bij het kamp, en hielp neerschieten niets. De gieren wachten ook boven de pas tot de soldaten van de golf bij het nest zijn. Met het ei vliegen ze half zo snel, zodat je boogschutters ze kunnen halen. En een gier die hard genoeg geraakt wordt, laat het ei vallen (`grip`: op makkelijk onder 70% van zijn leven, op normaal onder 55%, op moeilijk onder 40%). Zonder die regel haalde een gier met nog een derde van zijn leven het kamp, en dan had al dat schieten niets opgeleverd.
- **Een eierdief verliest niet, maar Asvleugel kwijt.** Breng je het ei naar je burcht, dan komt er een jonge draak uit (zoals in een gewoon spel). Asvleugel vertrekt dan, de golven gaan op je burcht af, en aan het eind neemt ze haar jong terug. De missie is nog steeds te winnen: het is een keuze in het verhaal, geen val.
- **De adem van een draak raakt alleen vijanden.** Eerst raakte de vuurstoot iedereen in de kegel die niet van de draak zelf was, dus ook bondgenoten en hun soldaten. Nu raakt hij alleen wie volgens `isEnemy` een vijand is. In een gewoon spel verandert daar niets aan: daar is de draak neutraal en is iedereen zijn vijand.
- **Een dwaallicht in missie 7 is onzichtbaar, niet onkwetsbaar.** Het krijgt dezelfde sluier als een sluipende eenheid (`invisT`), maar dan voor altijd. Zo werkt alles wat de sluier al kent: een vijandelijke held en een toren met wapens zien hem van dichtbij. De kanontorens in de Sintelhal zijn dus geen nieuwe regel, maar de oude. Zonder die torens zou een dwaallicht de hele vulkaan voor je verkennen en is er niets te sluipen. Raakt het script een dwaallicht kwijt, dan komt er na 20 seconden een nieuw, zodat je niet vast komt te zitten.
- **In missie 9 komen de bondgenoten een voor een.** Hilde, Morwen, Marijn en Gorm wachten met `hold` op hun beurt (`release` per moeilijkheid), en dan gaat er een op zijn eigen toren af, met een zin erbij. In de eerste versies vielen ze alle vier binnen een paar minuten aan, ook als jij niets deed: hun dorpen groeiden naar de torens toe, de wachters joegen hun houthakkers na, en de golven liepen langs hun huizen. Daarom bouwen ze nu dichter bij huis (`buildR`), verzamelen ze bij hun hal (`rallyD`), staan de wachters stil tot iemand voor hun toren komt (`calm`, dan `guardR`), en komen de golven over de voorde, recht op jouw dorp af. Nog steeds kan een bondgenoot wat eerder gaan dan zijn beurt: dat is de computer, en dat mag.
- **Een toren valt niet van knabbelen.** De citadel vult de wachters bij een toren om de zoveel tijd weer aan (`refill`). Zo moet een aanval doorzetten, en helpt het om met je eigen leger bij een bondgenoot aan te sluiten.
- **De kroon maakt het gevecht van Joris.** Sibrand laat zich door gewone soldaten bijna niet raken (`crown`), dus een groot leger alleen is niet genoeg: je held moet erbij. Het leger houdt de schimmen en de wachters van het eiland van hem af. Zijn sterrenregen valt om de beurt op je held en op de grootste groep. Hij geneest bovendien bijna niet als hij terugloopt (`leashHeal`); anders was hij met 10% per seconde weer heel geweest.
- **De tutorial bleef dezelfde.** Dezelfde zes stappen met dezelfde teksten. Alleen het mechaniek (de doos, de pijl, wat te doen als je held valt) zit nu in de engine.
