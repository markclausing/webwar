# Wonderen — ontwerp (#59)

> Status: **speelbaar** (#59). De getallen hieronder zijn gemeten met de misbruiktest en de balansmatrix. De keuzes die nog niet besproken zijn, staan onderaan onder *Besluiten*.

## Waarom
Een tweede manier om te winnen. Een speler die verdedigt, heeft zo een doel, en een lange partij krijgt een climax: als iemand aan een wonder begint, moet de rest erop af.

## De vijf wonderen

| Volk | Wonder | Hoe het eruitziet |
|---|---|---|
| Het Koninkrijk | **Kathedraal van het Ochtendlicht** | Witte steen met gouden spitsen, een roosvenster dat in de ochtendzon gloeit, en klokken in twee torens. |
| Het Maanhof | **De Maanspiegel** | Een zilveren spiegel zo groot als een huis, op een boog van doornen en paddenstoelen, die het maanlicht vangt en terugkaatst. |
| De Woudclans | **De Moederboom** | Een reusachtige eik met huizen en lantaarns in de takken, wortels als muren, en vogels om de kruin. |
| De Getijdenkust | **De Grote Vuurtoren** | Een toren van schelpen en koraal met een draaiend licht, zo hoog dat hij over de hele kaart schijnt. |
| Het Smidsvolk | **Het Hart van de Askam** | Een smidse in de vorm van een kleine vulkaan, met een gloeiend lavahart dat klopt, schoorstenen en ketens. |

Alle vijf zijn **even sterk**. Ze verschillen alleen in hoe ze eruitzien (zie *Besluiten*).

## Regels
- **Vereist** het grote hoofdgebouw van je volk: Kasteel, Paddenstoelenpaleis, Grote Hal, Parelpaleis of Hoogoven.
- **Kosten:** 1000 goud, 600 hout en 100 sterrenstof. **5000 HP, 5 pantser, 5×5 cellen.**
- **Bouwtijd: 150 s**, hoeveel werkers er ook aan bouwen. De Moederboom groeit vanzelf, net als de andere gebouwen van de Woudclans, ook in 150 s. De plaatsregels van je volk gelden ook voor je wonder: de ring van het Maanhof en de kust van de Getijdenkust.
- **Hoogstens één wonder per speler**, in aanbouw of af. In 2 tegen 2 mag elke speler er een bouwen.
- **Iedereen ziet het.** Vanaf de eerste steen is het wonder voor elke speler te zien, met een kring van 8 cellen eromheen, ook in de mist. Op de minimap staat het met een eigen teken.
- **Iedereen hoort het:**
  - Begint iemand aan een wonder, dan krijgt elke speler een melding met een ping op de minimap: *"Computer bouwt een wonder: De Maanspiegel! Verwoest het voordat het af is."*
  - Is het af, dan komt er een melding en loopt er voor iedereen een klok in de bovenbalk: *★ 5:00*, in de kleur van de bouwer. In de laatste minuut knippert hij.
  - Er komt een melding als er nog één minuut over is, en een melding als het wonder verwoest is.
- **Spreuken lappen een wonder maar half op.** Een geannuleerd wonder geeft 75% terug, ook van het sterrenstof.
- **Winnen:** staat het wonder **5 minuten** nadat het af is, dan wint de speler die het bouwde, met zijn team. Wordt het verwoest, dan begint een nieuw wonder weer bij nul.
- **In de lobby** (tegen de computer en online) zet je wonderen aan of uit. Ze staan standaard aan. De keuze gaat mee in de replay.

## De computer
- **Bouwt een wonder** als hij het zich kan veroorloven en zijn leger staat:
  - de partij duurt al 12 minuten en zijn leger telt minstens 16. Dan gaat hij sparen, en hij blijft sparen tot zijn leger onder de 10 zakt;
  - tijdens het sparen traint hij niets anders. Hij bouwt een leytoren als hij geen sterrenstof heeft, en werkt zijn hoofdgebouw op tot het grote hoofdgebouw;
  - hij zet het wonder op de plek die het verst van de vijand ligt (vijf plekken achter zijn hoofdgebouw), niet op een plek die hij al voor iets anders heeft gekozen;
  - staat zijn bouwer 40 s vast, dan kiest hij opnieuw.
- Op weg naar een wonder loopt zijn leger om een slapende draak heen (zie *Besluiten*).
- De misbruik-computer (`abuse: 'wonder'`) begint al bij een leger van 10, zonder wachttijd.
- **Valt een wonder aan:** zodra een tegenstander aan een wonder bouwt, wordt dat zijn doel. Is het af, dan gaat hij erop af met alles wat hij heeft, ook als zijn leger zwakker is.
- **Verdedigt zijn wonder** zoals de rest van zijn basis.

## Misbruik nabootsen
Net als bij de volken spelen we elk misbruik zo erg mogelijk na voordat de getallen vastliggen (`tools/abusetest.mjs`).

| Misbruik | Opstelling | Meten | Grens |
|---|---|---|---|
| **Wonderrace** | De misbruik-computer (`abuse: 'wonder'`) gaat zo snel mogelijk voor het grote hoofdgebouw, een leytoren en het wonder, en zet er torens omheen. | Hoe vaak hij wint, in hele partijen, tegen de gewone computer (wonderen aan). | Niet vaker dan de gewone computer (50%, binnen de ruis 5%). |
| **Verstoppen** | Een af wonder op de plek die het verst van de vijand ligt, op elke kaart. De gewone computer heeft een leger van 20. | Hoe lang het duurt voor zijn leger bij het wonder is. | Op elke kaart binnen 2 minuten: ruim binnen de 5. |
| **Oplappen** | Zes lavasmeden lappen het Hart van de Askam op; de Moederboom geneest naast bomen. Zestien zwaardvechters vallen aan. | Hoe lang het wonder overeind blijft. | Korter dan 3 minuten: oplappen redt de klok niet. |
| **Snel bouwen** | Tien werkers bouwen tegelijk aan één wonder. | De bouwtijd. | Nooit korter dan 150 s. |

**Uitslag van de misbruiktest** (`node tools/abusetest.mjs`):

| Misbruik | Gemeten | Grens | |
|---|---|---|---|
| Wonderrace | de misbruik-computer wint 15% tegen de gewone (koninkrijk 25%, maanhof 6%, woudclans 10%, getijdenkust 19%, smidsvolk 17%); 0 partijen beslist door een wonder | ≤ 55% | ✅ |
| Verstoppen | hoogstens 117, 54, 54, 56 en 85 s op de vijf kaarten (de traagste van vier worpen van de computer) | ≤ 120 s | ✅ |
| Oplappen | 95 s; met zes lavasmeden 164 s; de Moederboom tussen bomen 95 s | < 180 s | ✅ |
| Snel bouwen | 150, 150, 153, 150 en 150 s | ≥ 149 s | ✅ |

Van de oudere grenzen verschuift er één: bij *Overal opduiken (Smidsvolk)* komt Kroonvallei op 77 van 128 (60,2%), waar het bij #125 76 van 128 was. Dat is één partij van meer dan 12 minuten waarin wonderen meespelen, en het valt binnen de ruis (±8,5).

**Balans** (`node tools/balans.mjs`, 3600 partijen met wonderen aan): alle 25 combinaties blijven binnen 40–60%, en geen enkele verschuift meer dan 2 punten tegenover #125. De diagonaal van het Smidsvolk (+4, ±8) is de enige uitzondering. Alle partijen die binnen 12 minuten eindigen, zijn gelijk aan #125. In de 971 partijen die langer duurden, begon de computer 96 keer aan een wonder (121 wonderen, de eerste steen na gemiddeld 17,7 minuten). 72 wonderen kwamen af en 21 werden verwoest. **16 partijen werden door een wonder beslist** (0,4%), 15 daarvan op Eilandrijk, waar partijen het langst duren. De Getijdenkust begon de helft van alle wonderen. Met wonderen uit zijn alle 248 partijen van `tools/tournament.mjs` byte voor byte gelijk aan #125.

## Besluiten
Deze keuzes heb ik zelf gemaakt; ze staan open voor bespreking.
- **Alle wonderen zijn even sterk**, zonder eigen kracht. Een eigen kracht per wonder is een tweede ontwerp met een tweede misbruiktest. Het wonder is al een doel op zich, en elk volk moet er even goed mee kunnen winnen.
- **Meer werkers bouwen niet sneller.** Anders bouwen vijftien werkers een wonder in 16 s, en dan is de melding te laat.
- **Iedereen ziet het wonder, vanaf de eerste steen.** Een wonder in een verre hoek waar niemand kijkt, is geen climax maar een verstoppertje.
- **De klok is 5 minuten**, zoals het issue zegt. Bij verwoesting begint een nieuw wonder weer bij nul.
- **Wonderen staan standaard aan.** De balansmatrix meet dus met wonderen.
- **Op weg naar een wonder loopt het leger om de slapende draak heen.** De eerste meting van *Verstoppen* gebruikte maar één worp van de computer per kaart. Met acht worpen kwam zijn leger op Vier Hoeken één keer nooit aan, en drie keer pas na 131–157 s. Het leger liep over de diagonaal langs het nest en duwde de draak van zijn plek. Een draak die terugloopt naar zijn nest telt niet meer als slapend, dus de soldaten vielen hem aan en de mars eindigde daar. Wie zijn wonder achter de draak verstopte, won zo. Nu kiest de computer op weg naar een wonder een omweg langs een punt naast het nest, de kortste kant (`pastDragon` in `ai.js`). Daarmee haalt hij het op Vier Hoeken in 75–85 s en op Twee Rivieren in 51–55 s.
  - Dat een draak die opzij geduwd wordt wakker wordt, is een oude fout die in elke partij speelt. Een fix in de sim veranderde 1099 van de 3600 partijen van de balansmatrix, en op Vier Hoeken won speler 1 in de spiegelpartijen nog 43% in plaats van 54%. De plek van het nest is in #42 afgesteld met deze fout erin. Die fix hoort dus bij een eigen issue met een eigen balansmeting, niet bij de wonderen.
- **Spreuken lappen een wonder maar half op** (`WONDER.mend = 0.5`). Met volle genezing hielden zes lavasmeden het Hart van de Askam 185 s overeind tegen zestien zwaardvechters, boven de grens van 3 minuten.
