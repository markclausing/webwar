# Missies schrijven

*De scripttaal voor de tutorial en de campagne ([#32](https://github.com/markclausing/webwar/issues/32)). Het verhaal staat in [campagne.md](campagne.md).*

Een missie is een gewone partij met een script erbovenop. Het script zet doelen neer, laat personages praten, zet eenheden op de kaart en beslist wanneer je wint of verliest. De tutorial **Het Eerste Dorp** en missie 1 **Het Gestolen Goud** draaien allebei op dit systeem.

## Waar het staat

| Bestand | Wat |
|---|---|
| `js/mission.js` | De logica: scripts draaien, wachten, doelen, dialogen, winnen en verliezen. Raakt de pagina niet aan, dus draait ook in Node (de simtests). |
| `js/missionui.js` | Wat je ziet: het dialoogvenster met portret, de doelenlijst rechtsboven, de instructiedoos met pijl van de tutorial, en de camera. |
| `js/missions/index.js` | De lijst met missies, en de volgorde van de campagne. |
| `js/missions/mapkit.js` | Hulp voor de kaart van een missie: een dal met open plekken, paden, bos en heuvels. |
| `js/missions/tutorial.js`, `m1.js` | De missies zelf. |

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
  *script(m) { /* het verhaal */ },
};
```

- **`players`**: de stoelen. Stoel 0 ben jij. Met **`empty: true`** blijft een stoel leeg: geen burcht, geen werkers, geen held. Missie 1 gebruikt zo'n lege stoel, omdat de bandieten de neutrale wezens van de kaart zijn.
- **`speakers`**: wie er praat. `unit` geeft het 3D-portret (hetzelfde als in het spel), `pid` de kleur.
- **`guide: true`**: de instructiedoos met de pijl van de tutorial. **`lose: false`**: je kunt niet verliezen. Anders verlies je als je laatste gebouw valt, of als je opgeeft.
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
| `m.goal(id, tekst, { optional })`, `m.done(id)`, `m.fail(id)` | doelen in de lijst rechtsboven, met een melding en een geluid |
| `m.spawn(type, owner, x, z, { tag, title, hp, home })` | een eenheid. Met `title` krijgt ze een eigen naam (zoals "Dikke Dirk"). Met `home` bewaakt ze die plek, zoals een kamp. |
| `m.spawnGroup(types, owner, x, z, opts)` | een groepje in een kring |
| `m.build(type, owner, x, z)` | een afgebouwd gebouw op de eerste vrije plek in de buurt |
| `m.tag(naam, wie)`, `m.alive(wie)` | een naam voor een groep, en wie er nog van leeft |
| `m.order(wie, 'amove' \| 'move', x, z)` | eenheden ergens heen sturen (`amove` vecht onderweg) |
| `m.remove(wie)`, `m.clearPlayer(pid)` | weg van de kaart |
| `m.give(pid, { gold, lumber, stardust })` | grondstoffen erbij (of eraf) |
| `m.msg(tekst)`, `m.ping(x, z)`, `m.camera(x, z, { dist, time })` | een melding, een ping op de minimap, de camera rustig verplaatsen |
| `m.hero(pid)` | de levende held van een speler |
| `m.win(tekst)`, `m.lose(tekst)` | het einde, met de tekst op het eindscherm. Daar staat **Probeer opnieuw** onder. |

`m.diff` is de moeilijkheid (`'easy'`, `'normal'`, `'hard'`, uit het menu). `m.vars` is vrije ruimte voor de eigen gegevens van een missie.

## Dialogen

- Elke regel staat in een venster onderaan, met het portret en de naam in de kleur van de speler.
- Verder gaat met een klik, een tik of de spatiebalk. **Overslaan** (of Esc) slaat de rest van het gesprek over.
- Een regel zet de wereld stil tot hij gelezen is. Met `{ pause: false }` loopt de wereld door, voor een kreet midden in een gevecht.
- De richtlijn uit [campagne.md](campagne.md): hoogstens drie zinnen per regel, en elk gesprek is over te slaan.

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

Een start hoeft geen mijn in de buurt te hebben. De werkers wachten dan voor hun burcht in plaats van goud te gaan halen.

## Testen

- **`tools/simtest.mjs`** draait de scripts zonder scherm: daar is elke regel dialoog meteen gelezen. Missie 1 wordt op alle drie de moeilijkheden van begin tot eind gespeeld, met een paar kortere wegen (de bewakers vallen om, Dirk krijgt een klap).
- **In de browser**: de knop **Campagne** staat in het menu met `?proef` in de adresbalk, tot Akte I af is ([#60](https://github.com/markclausing/webwar/issues/60)).

## Besluiten

- **Generators, geen lijst met regels.** Een verhaal is een volgorde: eerst dit, dan wachten op dat. Een generator schrijft dat op zoals je het vertelt. Een lijst met triggers (JSON) moet die volgorde met vlaggen nabootsen. Generators lopen bovendien synchroon, per tik, dus een script ziet altijd dezelfde wereld. Met `async`/`await` zou het script pas verder lopen na een hele frame vol tikken.
- **Missies zitten (nog) niet in de replays.** De tutorial kijkt naar wat je selecteert en welk menu open staat, en dat staat niet in een replay. Een campagnemissie kijkt alleen naar de wereld en zou dus wel terug te kijken zijn. Dat kan later, als de missie-id in de replay komt.
- **De wereld staat stil tijdens een gesprek.** Zo mis je niets terwijl je leest, ook op een telefoon. Voor een kreet in een gevecht is er `{ pause: false }`.
- **De tutorial bleef dezelfde.** Dezelfde zes stappen met dezelfde teksten. Alleen het mechaniek (de doos, de pijl, wat te doen als je held valt) zit nu in de engine.
