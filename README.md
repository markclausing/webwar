# WebWar — Strijd om het Rijk

Een origineel, middeleeuws en licht cartoonesk real-time strategy spel voor de browser, geïnspireerd door het genre van klassieke RTS-games. Gebouwd met **three.js**, volledig procedureel (geen externe 3D-assets) en speelbaar op desktop én mobiel.

**Speel:** https://markclausing.github.io/webwar/

## Features
- Procedurele, symmetrische kaart met meer, kliffen, bossen, goudmijnen en neutrale kampen (bandieten & wolven)
- Economie: goud delven, hout hakken, boerderijen voor voedsel
- Eenheden: Boer, Zwaardvechter, Boogschutter, Ridder en held **Kampioen** (niveaus, Hamerslag & Zegening)
- Gebouwen: Burcht, Boerderij, Kazerne, Wachttoren — met bouwsteigers en brandende schade
- Fog of war, dag/nacht-cyclus, cel-shading, schaduwen, deeltjes-effecten, gesynthetiseerde geluiden & muziek
- Computertegenstander (makkelijk / normaal / moeilijk)
- **Online multiplayer** (1 tegen 1) via WebRTC peer-to-peer (PeerJS) — host deelt een code of link
- Touch-besturing: tik = selecteren/bevelen, slepen = camera, knijpen = zoom, lang drukken + slepen = selectiekader

## Lokaal draaien
Geen build-stap nodig:
```
python3 -m http.server 8000
```
en open http://localhost:8000

## Structuur
- `js/sim.js` — autoritatieve simulatie (pure JS), `js/ai.js` — computer
- `js/map.js`, `js/path.js` — kaartgeneratie & A* pathfinding
- `js/net.js`, `js/mirror.js` — multiplayer (host-snapshots, gast-replica)
- `js/gfx/*` — modellen, materialen, terrein, fog of war, rendering
- `js/ui.js`, `js/input.js`, `js/game.js`, `js/main.js` — HUD, besturing, wedstrijd, menu's
