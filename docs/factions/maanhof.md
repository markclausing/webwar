# Het Maanhof — ontwerpdocument

> Status: **besproken** (issue #63). Getallen zijn startwaarden; het balans-toernooi beslist.

## Identiteit

Een feeënhof van maanlicht en illusies, verborgen in de schemering van het oude woud. Waar het Koninkrijk bouwt op stenen muren en zware ridders, vertrouwt het Maanhof op **snelheid, list en de nacht**.

- **Kleuren:** paars, zilver en zacht maanwit; lantaarns met een warme gele gloed als accent.
- **Vormen:** motvleugels, slanke gestalten, paddenstoelen, cocons en lantaarns. Gebouwen **zweven een stukje boven de grond** en wiegen zachtjes.
- **Geluid:** belletjes en glasachtige klanken; de brabbelstemmen zijn hoog en zangerig (fluisterend bij de Schemerkoningin).
- **Speelgevoel:** kwetsbaar overdag, gevaarlijk bij nacht. Je wint niet door frontaal te botsen maar door te verrassen: illusies om de vijand te misleiden, teleporteren via paddenstoelringen, en motruiters die over de bossen vliegen.

## Eenheden

Kosten als *goud / hout*, voedsel tussen haakjes. Ter vergelijking staat het Koninkrijk-equivalent erbij.

| Eenheid | Rol | Kosten | HP | Pantser | Schade | Snelheid | Bijzonder |
|---|---|---|---|---|---|---|---|
| **Dwaallicht** | werker, verkenner | 70 / 0 (1) | 160 | 0 | 3–5 | 3,4 | Zweeft; verzamelt goud en hout. Sneller maar brozer dan een boer (220 HP). |
| **Doornenridder** | melee | 110 / 15 (2) | 420 | 2 | 13–16 | 3,4 | *Doornen:* een aanvaller van dichtbij krijgt 15% van zijn schade terug. (Zwaardvechter: 420 HP, 2 pantser.) |
| **Spiegeldanseres** | afstand, illusies | 110 / 35 (2) | 255 | 0 | 16–19, bereik 6 | 3,2 | Spreuk *Spiegelbeeld*: maakt 2 illusies van een eigen eenheid (zie mechaniek). |
| **Motruiter** | vliegend | 185 / 75 (3) | 390 | 2 | 17–21, bereik 1,5 | 4,6 | Vliegt over bomen en kliffen; alleen te raken door afstandseenheden en torens. |
| **Schemerkoningin** | held | — | 650 | 3 | 20–26, bereik 5 | 3,4 | *Sterrenval*, *Maanbron*, *Sluier* en eindspreuk *Eeuwige Nacht* (zie [helden](../helden.md)). Koningin Morwen in de campagne. |

## Gebouwen

| Gebouw | Kosten | Formaat | Functie | Koninkrijk-equivalent |
|---|---|---|---|---|
| **Paddenstoelenkring** | 360 / 220 | 4×4 | Hoofdgebouw: traint dwaallichten, afleverpunt, 12 voedsel, **ring** (zie mechaniek) | Burcht |
| **Lantaarnhuis** | 55 / 50 | 2×2 | 6 voedsel; licht 's nachts op | Boerderij |
| **Doornenhof** | 140 / 110 | 3×3 | Traint doornenridders en spiegeldanseressen | Kazerne |
| **Coconkwekerij** | 160 / 140 | 3×3 | Traint motruiters | (nieuw) |
| **Feeënring** | 60 / 30 | 2×2 | Kleine ring: vergroot het bouwgebied en is een teleportpunt; geen voedsel | (nieuw) |
| **Maanspiegeltoren** | 100 / 90 | 2×2 | Verdediging: maanstraal (bereik 7,5, schade 12–16) die het doelwit **verblindt** (3 s lang 50% kans om te missen). Ziet illusies en onzichtbare eenheden. | Wachttoren |

## Mechaniek

### Nachtkracht
Het Maanhof volgt de dag/nacht-cyclus (240 s per dag, ongeveer een kwart nacht).

- **'s Nachts:** +20% snelheid, +15% schade, en 2 extra zicht.
- **Overdag:** −10% schade.
- De overgang loopt geleidelijk mee met de schemering. Het HUD toont de fase al (zon/maan); bij een Maanhof-speler gloeit het maanicoon als de nachtkracht actief is.
- **Volle maan** (elke derde nacht, vanaf de derde nacht van de partij): de nachtkracht is de helft sterker, dus +30% snelheid, +22,5% schade en 3 extra zicht. Dezelfde nacht worden de wolven in de kampen weerwolven.

*Techniek:* de dag/nacht-fase wordt nu alleen in `View.updateLighting()` berekend. Die verhuist naar een gedeelde module (`js/daynight.js`) zodat sim én beeld dezelfde fase gebruiken. Dat maakt ook de latere Koninkrijk-magie (#43) mogelijk.

### Paddenstoelringen
- Maanhof-gebouwen kunnen alleen binnen **9 cellen** van een eigen Paddenstoelenkring of Feeënring worden gebouwd. De bouwgeest toont het toegestane gebied als een zachte paarse cirkel.
- **Maanpad:** eigen eenheden binnen 4 cellen van een ring kunnen naar een andere eigen ring teleporteren. Na 2 seconden verdwijnen ze en verschijnen ze bij de andere ring. Elke ring heeft daarna 30 s afkoeltijd.
- Zo is het Maanhof sterk in verdedigen over grote afstanden en in verrassingsaanvallen vanaf een vooruitgeschoven ring, maar een ring is ook een kwetsbaar doelwit.

### Illusies
- *Spiegelbeeld* (Spiegeldanseres, 75 s afkoeltijd): maakt 2 kopieën van een eigen eenheid voor 25 s.
- Illusies zien er voor de tegenstander echt uit, lopen en vallen aan, maar **doen geen schade** en krijgen **3× zoveel schade**. Ze sneuvelen dus snel.
- De eigenaar ziet zijn illusies met een lichte paarse glans. Binnen het bereik van een vijandelijke toren (of Maanspiegeltoren) zijn illusies voor die vijand **doorzichtig**.
- De AI van de tegenstander valt illusies net zo goed aan als echte eenheden (zo werkt de list ook tegen de computer).

### De Schemerkoningin (held)
- **Sterrenval** (afkoeltijd 12 s): sterrenlicht valt op vijanden rond de koningin: schade en 3 s verblinding.
- **Maanbron** (afkoeltijd 15 s): maanlicht geneest alle eigen eenheden in de buurt.
- **Sluier** (afkoeltijd 40 s): de koningin en eigen eenheden binnen 5 cellen worden 6 s onzichtbaar. Aanvallen of een spreuk gebruiken verbreekt de sluier. Torens en vijandelijke helden binnen 6 cellen zien onzichtbare eenheden.
- **Maanpoort** (afkoeltijd 45 s): de held en eigen eenheden binnen 4 cellen teleporteren naar een plek in de buurt. Sinds v0.4 een spreuk van de **Uilenwichelaar**; zie [helden](../helden.md).
- *Wissel* (posities van twee groepen verwisselen, uit #54) schuiven we door naar later: het is lastig te besturen op een telefoon en Maanpoort geeft een vergelijkbaar gevoel.

## Sterk en zwak tegenover het Koninkrijk

| Het Maanhof is sterk in | Het Maanhof is zwak in |
|---|---|
| Mobiliteit: maanpad, Maanpoort, snelle motruiters | Brozere eenheden (minder HP en pantser) |
| Verrassen 's nachts | Overdag minder schade |
| Misleiden met illusies (ook tegen de AI) | Bouwen alleen binnen ringen; ringen zijn doelwitten |
| Luchtaanvallen over bossen heen | Torens van het Koninkrijk zien illusies en onzichtbaren |

**Tegenspel voor het Koninkrijk:** boogschutters en torens tegen motruiters, aanvallen overdag, ringen platbranden, en de Hamerslag van de Kampioen tegen groepjes illusies.

## In de campagne
Koningin Morwen van de Schemer is de Schemerkoningin. In **missie 5 — Het Hof in de Schemer** ([campagne](../campagne.md#missie-5--het-hof-in-de-schemer)) speel je eerst met Joris en Hilde, die met paddenstoelringen moeten teleporteren en zich niet door illusies moeten laten misleiden. Daarna speel je met het Maanhof zelf om het hof te verdedigen. De mechanieken uit dit document worden daar stap voor stap uitgelegd.

## Bouwvolgorde (v0.3)
1. **#41 Factie-framework:** het Koninkrijk als data, met exact dezelfde toernooi-uitslagen.
2. **Dag/nacht in de sim** (`js/daynight.js`), nodig voor nachtkracht.
3. **#44 Luchtlaag** (`d.air`): vliegers negeren bomen en kliffen; alleen afstand en torens raken ze. Eerst met de Zwanenridder van het Koninkrijk.
4. **#53 Eenheden en gebouwen** met modellen, portretten en stemmen.
5. **#54 Mechaniek:** nachtkracht, ringen en maanpad, illusies, Sluier en Maanpoort.
6. **#13 Factiekeuze** in skirmish en online, en **#12 AI-profiel** voor het Maanhof.
7. Balans: alle vier combinaties (K/K, K/M, M/K, M/M) binnen ±10% in het toernooi.

## Balans (v0.3)
In de eerste versie verloor het Maanhof bijna elke partij van het Koninkrijk (2 van 48). Eerst een experiment: het Maanhof kreeg exact de getallen van het Koninkrijk. Ook toen bleek dat niet de eenheden het verschil maakten, maar de held. De Kampioen heeft een gevechtsspreuk én een genezing; zonder die twee wint geen enkel volk. Daarom kreeg de Schemerkoningin **Sterrenval** en **Maanbron** erbij, en kwamen HP en pantser van de eenheden dicht bij hun tegenhangers in het Koninkrijk. Het eigen karakter blijft: doornen, maanstralen, vliegers, nachtkracht, ringen en illusies. Tot slot werden doornenridders en spiegeldanseressen iets goedkoper (110 goud). Resultaat over 144 gemengde partijen: het Maanhof wint 51%.

In v0.4 kreeg het Koninkrijk extra magie (vogelverschrikkers, klokkentoren, runenwachter). Om dat te compenseren werd de doornenridder 420 HP en 13–16 schade, en de spiegeldanseres 16–19 schade. Daarmee wint het Maanhof weer 50% van 144 gemengde partijen.

## Besluiten
- **Dwaallichten** verzamelen gewoon goud en hout, zodat de economie van beide volkeren vergelijkbaar blijft.
- **Overdag** krijgt het Maanhof alleen −10% schade, geen snelheidsverlies.
- Een **Feeënring** mag overal staan. Pas als hij af is, werkt hij als teleportpunt.
- De spreuk *Wissel* vervalt. De Schemerkoningin krijgt **Maanpoort** (groepsteleport), dat beter werkt op een telefoon.
