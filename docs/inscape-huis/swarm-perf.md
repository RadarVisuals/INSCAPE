# Perf: hoe soepel zijn de overgangen in het huis echt?

Door: perf (swarm). Branch feat/inscape-huis, commit 0562c7a. Gemeten op 16 december 2026.

## Kort, voor Kevin

- Op een snelle computer zijn de gewone bladzijde-overgangen bijna overal soepel: de beweging begint 10 tot 45 ms na de toets en er vallen hooguit een paar beelden weg.
- De hapering die je voelt zit **aan het begin** van een sprong naar een ander hoofdstuk: de computer is dan 50 tot 180 ms bezig voordat er iets beweegt (gemeten op een 4x tragere CPU, zoals een gewone laptop of telefoon). Daarna loopt de beweging zelf wel. Het ergste geval: vanaf de index-tegel terug naar de landing (180 ms stilstand in dev, 150 ms in de echte build), omdat de profielkaart op de landing zichzelf tientallen keren opnieuw opmeet.
- De sprong **naar** de index-pagina zelf is niet zwaarder dan andere hoofdstuk-sprongen. Wat er wel omheen hapert: met de muis over een naam in de index-tegel bouwt hij elke keer een hele pagina als voorbeeldje (frames tot 150 tot 180 ms), en terug naar de landing (zie hierboven).
- Het **overzicht (G)** is het minst soepele deel: 18 tot 22 beelden per 1,2 seconde in plaats van 72, ook als je er alleen naar kijkt. Oorzaak: een wazig glas-effect (backdrop blur) over een bewegende achtergrond die je niet eens ziet. Een tweede G sluit het overzicht niet, en Escape sluit meteen de hele Preview.
- Er zit een echte fout in de morph van de Work explorer: bij het kopiëren van een pagina en verplaatsen van de grote cel verdwijnt het grote werk in het eerste beeld en zweeft er een klein stukje rond, in plaats van dat het werk netjes krimpt. Zie de filmstrips hieronder.
- Ik heb de 6 kleinste fixes in een kopie van de code gezet en opnieuw gemeten: de rekentijd per overgang halveert ongeveer, het overzicht wordt vloeiend (64 in plaats van 22 beelden), en de morph-fout is weg. De start-hapering op een trage CPU blijft ongeveer 50 tot 140 ms: die zit in het opbouwen van een complete nieuwe pagina en is alleen echt weg te krijgen door minder per pagina te tekenen.
- Geen geheugenlek: na 30 overgangen blijft het geheugen gelijk (22 MB dev, 14,5 MB productie) en het aantal DOM-elementen ook (520 tot 625).

## Hoe gemeten

- Playwright + Chromium (headless) op http://localhost:5190/development/owner/studio, venster 1600 x 1000.
- Huis gebouwd met scripts (`/home/user/swarm/perf/house.js`): 7 pagina's in 5 hoofdstukken. Landing (2 tegels met werk, linken automatisch naar Work explorer en Collection), Work explorer (groot werk + 3 detailcellen met hetzelfde werk, die worden "details"), een kopie daarvan waarin ik in de Studio de grote cel op de plek van detail 3 heb gesleept (echte morph met dezelfde cellen), Collection (2 werken in de swipe-cel) + exacte kopie, Index (index-tegel + omslag), Writing (foto). Werken via de Edit-lade in de Preview erop gesleept.
- Per overgang: requestAnimationFrame-tijden (60 Hz = 16,7 ms per beeld), Long Animation Frames + long tasks via PerformanceObserver, tijd van toets/klik tot het eerste beeld waarin een cel beweegt (MutationObserver op style + volgende rAF), CDP Performance.getMetrics (script-, layout-, style- en totale taaktijd), DOM-telling, iframes, werken. Daarna 30 overgangen achter elkaar met GC en geheugenmeting.
- CPU-vertraging met `Emulation.setCPUThrottlingRate` 1x en 4x.
- **Dev tegenover productie**: de /development-route bestaat alleen in dev. Ik heb de repo gekopieerd naar `/home/user/swarm/perf/app` (niets in /home/user/huis veranderd), daar de dev-route en de voorbeeldwerken aangezet (`import.meta.env.DEV` vervangen door `true` in main.jsx, useProfileLibrary.js, useEditorDevelopmentAuthorities.js, usePublicationProfile.js, en de hygiene-plugin uit vite.config.js gehaald), met `vite build` gebouwd en zonder CSP geserveerd op poort 5191. React draait daar in productiemodus zonder StrictMode. Kleine kanttekening: mijn eerste build-poging met een symlink naar huis/node_modules liet Vite heel even een tijdelijk config-bestand in `/home/user/huis/node_modules/.vite-temp/` schrijven; Vite ruimt dat zelf op en de map is weer leeg, git status is schoon.
- **Let op bij het lezen**: headless Chromium heeft hier geen GPU. Alles wat de grafische kaart normaal doet (blur, WebGL, rasteren van grote plaatjes) kost hier CPU, dus die posten zijn hier zwaarder dan op Kevins Mac. De verhoudingen en de JavaScript-tijden kloppen wel.
- De voorbeeldwerken zijn allemaal webp-plaatjes: **0 iframes / SVG-werken** in elke meting. Het risico van SVG-werken (elk werk een iframe) heb ik alleen uit de code kunnen halen, zie oorzaak 8.

## Metingen

Elke cel: **tijd tot eerste bewegend beeld (ms) / langste beeld (ms) / aantal beelden in 1,2 s** (72 is perfect, 60 Hz) / langste long task als die er was. "-" = er beweegt niets dat ik meet (geen morph nodig of alleen een overlay).

- dev = Vite dev server (React dev + StrictMode). prod = productie-build.
- "zonder veld" = zelfde prod-build, maar de onzichtbare WebGL-achtergrond uitgezet (zie oorzaak 2).
- fix = productie-build met de 6 fixes uit de lijst hieronder (diff: `perf-fixes.diff` naast dit bestand).

| Overgang | dev 1x | dev 4x | prod 1x | prod 4x | prod 4x zonder veld | fix 4x | fix 1x |
|---|---|---|---|---|---|---|---|
| Landing -> Work explorer (pijl rechts, ander hoofdstuk) | 21 / 34 / 67 | 111 / 100 / 43 / LT 80 | 25 / 167 / 57 | 114 / 200 / 39 / LT 87 | 76 / 167 / 57 / LT 72 | 101 / 67 / 66 / LT 74 | 17 / 17 / 71 |
| Explorer p2 -> p3, morph naar andere indeling (pijl omlaag) | 12 / 33 / 69 | 78 / 67 / 58 / LT 57 | 10 / 17 / 71 | 75 / 67 / 57 | 53 / 50 / 69 | 66 / 50 / 70 / LT 51 | 5 / 17 / 71 |
| p3 -> p2 terug (pijl omhoog) | 18 / 33 / 70 | 50 / 50 / 59 / LT 52 | 10 / 17 / 71 | 45 / 33 / 65 | 31 / 17 / 71 | 29 / 17 / 71 | 17 / 17 / 72 |
| Klik detailcel: camera vliegt | 28 / 17 / 72 | 51 / 33 / 68 | 27 / 17 / 72 | 21 / 33 / 71 | 27 / 17 / 72 | 25 / 17 / 72 | 30 / 17 / 73 |
| Explorer -> Collection (ander hoofdstuk) | 25 / 50 / 66 | 92 / 83 / 52 / LT 63 | 12 / 33 / 69 | 76 / 67 / 51 | 63 / 33 / 68 | 71 / 33 / 66 | 17 / 33 / 70 |
| Collection p4 -> p5, exacte kopie | - / 17 / 71 | - / 50 / 68 | - / 17 / 71 | - / 17 / 72 | - / 17 / 71 | - / 33 / 70 | - / 17 / 71 |
| Collection -> Index-pagina (pijl rechts) | 20 / 33 / 63 | 66 / 50 / 56 / LT 53 | 23 / 50 / 67 | 65 / 50 / 56 | 45 / 33 / 68 | 54 / 50 / 69 | 24 / 33 / 70 |
| Index-tegel: muis op naam (voorbeeldje) | - / 17 / 71 | - / 67 / 62 | - / 17 / 71 | - / 33 / 68 | - / 17 / 71 | - / 183 / 61 | - / 150 / 63 |
| Index-tegel: klik "Landing" -> landing | 45 / 83 / 62 | 183 / 167 / 47 / LT 182 | 44 / 50 / 69 | 147 / 133 / 47 / LT 149 | 160 / 150 / 61 / LT 146 | 143 / 133 / 62 / LT 144 | 30 / 17 / 72 |
| Klik tegel op landing -> Work explorer | 29 / 50 / 65 | 102 / 83 / 48 / LT 91 | 15 / 33 / 72 | 67 / 67 / 58 / LT 59 | 78 / 67 / 66 / LT 73 | 61 / 50 / 68 / LT 62 | 14 / 17 / 73 |
| Lijst-icoon: index openen | - / 17 / 72 | - / 33 / 71 | - / 17 / 72 | - / 33 / 70 | - / 17 / 72 | - / 17 / 72 | - / 17 / 73 |
| Index-lijst: sprong Explorer -> Index | 21 / 50 / 63 | 100 / 100 / 56 / LT 73 | 13 / 33 / 70 | 84 / 83 / 57 / LT 60 | 43 / 33 / 71 | 43 / 33 / 69 | 13 / 33 / 72 |
| Index-lijst: sprong Index -> Landing | 32 / 33 / 70 | 84 / 83 / 54 / LT 83 | 12 / 33 / 68 | 77 / 67 / 53 / LT 51 | 58 / 50 / 68 / LT 55 | 77 / 50 / 67 / LT 52 | 12 / 17 / 72 |
| G: overzicht openen | 26 / 150 / 18 / LT 84 | 112 / 100 / 21 / LT 111 | 26 / 150 / 20 | 71 / 67 / 22 / LT 73 | 78 / 133 / 37 / LT 75 | 75 / 83 / 64 / LT 74 | 19 / 50 / 68 |
| Overzicht open laten staan (tweede G sluit niet) | - / 67 / 19 | - / 67 / 22 | - / 50 / 22 | - / 67 / 23 | - / 17 / 71 | - / 17 / 71 | - / 17 / 71 |
| Overzicht: kies Writing | 29 / 100 / 57 | 104 / 100 / 40 / LT 78 | 13 / 100 / 58 | 106 / 100 / 46 / LT 63 | 138 / 133 / 54 / LT 123 | 57 / 50 / 65 / LT 50 | 29 / 33 / 67 |
| Edit: lade openen | 30 / 17 / 73 | 48 / 133 / 63 / LT 58 | 30 / 17 / 73 | 39 / 33 / 71 | 61 / 17 / 72 | 44 / 17 / 72 | 30 / 17 / 73 |
| Done: lade sluiten | 28 / 17 / 72 | 46 / 17 / 72 | 25 / 17 / 72 | 73 / 33 / 69 | 45 / 17 / 72 | 45 / 17 / 72 | 30 / 17 / 73 |


Gemiddelde over 8 hoofdstuk- en paginasprongen:

| Run | Main thread bezig per meetvenster (2,2 s) | waarvan script | tijd tot eerste beweging gem. / max |
|---|---|---|---|
| dev 1x | 1078 ms | 54 ms | 26 / 45 ms |
| dev 1x zonder veld | 114 ms | 36 ms | 26 / 31 ms |
| dev 4x | 1746 ms | 163 ms | 102 / 183 ms |
| prod 4x | 1709 ms | 124 ms | 88 / 147 ms |
| prod 4x zonder veld | 380 ms | 123 ms | 72 / 160 ms |
| fix 4x | 234 ms | 86 ms | 77 / 143 ms |
| fix 1x | 59 ms | 19 ms | 16 / 30 ms |

Overige tellingen (alle runs gelijk):

| | Landing | Explorer | Collection | Index | Writing | Overzicht open |
|---|---|---|---|---|---|---|
| DOM-elementen (dev) | 558 | 584 | 549 | 541 | 524 | 787 |
| Werken (raster) / iframes | 3 / 0 | 5 / 0 | 2 / 0 | 2 / 0 | 2 / 0 | 12 / 0 |
| Gerenderde pagina's (CompositionDocumentCanvas) | 1 | 1 | 1 | 1 | 1 | 6 |

Geheugen na 1, 5, 10, ... 30 overgangen (na GC): dev 21,6 tot 22,2 MB, prod 14,2 tot 14,7 MB, event listeners 555 tot 567. Geen lek.

De ingebouwde "te traag, dan maar faden"-bewaker (`__scapeRoomFrames`) sloeg in geen enkele run aan: hoogste aandeel trage beelden 17 procent bij 4x, de drempel is 40 procent.

Filmstrips van de morph Explorer p2 -> p3 (60, 250, 450, 700 ms na de toets):
- nu: `perf-morph-nu.png` (grote werk verdwijnt meteen, klein stukje zweeft linksboven)
- met fix 2: `perf-morph-met-fix.png` (grote werk krimpt netjes naar zijn nieuwe plek)

## Oorzaken, met bewijs

### 1. Elke sprong begint met één blok werk van 50 tot 180 ms (bij 4x)
Bij een sprong naar een ander hoofdstuk delen de twee pagina's geen cellen. Toch gaat het als "morph": alle oude cellen krijgen een eigen uitgang-animatie (AnimatePresence per cel) en alle nieuwe cellen, lagen en werken zijn Motion-`layout`-elementen die Motion vooraf en achteraf opmeet. Landing -> Explorer = 32 Motion-componenten in één commit (gemeten via de React DevTools-hook, `commits.js`).
- `src/profile/ScapeRoom.jsx:152-156`: `arrival()` kiest altijd 'morph', ook als er niets te morphen valt.
- `src/studio/composition/CompositionDocumentCanvas.jsx:197-199` (elke laag `layout`), `:207-208` (elke cel `layout: true`), `src/studio/composition/CompositionImage.jsx:30-35` (elk werk nog een `layout`-doos): ongeveer 3 Motion-layout-knopen per cel.
- In de CPU-profielen (prod, 4x) zie je React-commit 60 tot 125 ms, Motion `processBatch`/`measure` 20 tot 36 ms, en daarna nog stijl + layout van de nieuwe pagina.

### 2. Een onzichtbare WebGL-achtergrond tekent de hele tijd door
`src/studio/StudioVisitorPreview.jsx:42` zet `<VisitorLightField />` onder de Preview. De kamer (`.scape-room`, `src/profile/scapeRoom.css:3`, background #020203) dekt die volledig af, maar het veld tekent toch 24 keer per seconde (`src/profile/VisitorLightField.jsx:166-185`). In de trace is dat het grootste blok: `GLES2::ReadPixels` + GPU `WebGL` ongeveer 0,4 tot 1,2 s per meting. Zonder veld zakt de bezette tijd van de main thread van ~1080 naar ~114 ms per venster (dev 1x). Een deel daarvan is een headless-effect (geen GPU), maar ook op een Mac is het een volle WebGL-context en een laag die elke 42 ms verandert, onder iets dat niemand ziet. Het maakt ook de blur van het overzicht duur (oorzaak 4).

### 3. De profielkaart meet zichzelf tientallen keren opnieuw op
`src/studio/composition/profileTileFit.js:60-86` (`useProfileFit`, aangeroepen in `CompositionProfileCard.jsx:95`): bij elke mount probeert hij tot 14 niveaus x 2 indelingen, en per poging `fitName` met tot 6 metingen. Elke poging schrijft een attribuut en leest `scrollHeight`/`scrollWidth`: een gedwongen layout per poging. Dit gebeurt bij elke terugkeer naar de landing, in elk voorbeeldje van het overzicht en bij elke hover in de index-tegel. In het prod-profiel bij 4x: `fit` 33 tot 36 ms per keer. Daarom is "Index-tegel: klik Landing" de traagste sprong (183 ms dev 4x, 149 ms prod 4x).

### 4. Overzicht (G): blur over een bewegende achtergrond + 5 complete pagina's
- `src/profile/scapeRoom.css:90`: `backdrop-filter: blur(14px)` over het hele scherm. Zonder blur: 64 in plaats van 37 beelden bij openen (prod 4x zonder veld). Met het lichtveld eronder blijft het overzicht ook stilstaand haperen (19 tot 23 beelden per 1,2 s) omdat de blur elk beeld opnieuw moet.
- `src/profile/ScapeRoomOverview.jsx:153-158`: per hoofdstuk een volledige `NativeComposition` (6 pagina-canvassen, DOM 540 -> 790), inclusief de profielkaart met oorzaak 3. Long task bij openen 73 tot 111 ms (4x).

### 5. De explorer-cel wordt bij elke stap opnieuw gebouwd (zichtbare fout)
`src/studio/composition/CompositionDocumentCanvas.jsx:285`: `<CompositionCellExplorer key={morph?.key} ...>`. `morph.key` verandert bij elke stap (`ScapeRoom.jsx:327`), dus de explorer en alles erin (lagen, het werk) wordt weggegooid en nieuw gemaakt, ook als dezelfde cel op de volgende pagina staat. Gecontroleerd: na pijl omlaag is het `.composition-explore`-element en het `<image>` erin een nieuw element (`identity.js`). Gevolg: het werk kan niet morphen, het verdwijnt in beeld 1 en verschijnt los (filmstrip `perf-morph-nu.png`). Met een SVG-werk zou hier bovendien bij elke stap een iframe opnieuw laden.

### 6. Drie extra volledige renders per overgang
Per overgang zie ik 4 tot 7 React-commits (`commits.js`):
- t = ~10 ms: de echte stap.
- t = ~12 ms: `useBounds` in `CompositionImage.jsx:8-24` en `measureOrigin` in `CompositionDocumentCanvas.jsx:73-87` zetten state in een layout-effect: tweede synchrone commit plus gedwongen layout.
- t = 25 tot 57 ms: `setMorphing(true)` in `ScapeRoom.jsx:192` laat de hele ScapeRoom opnieuw renderen. `NativeComposition` (`src/gallery/NativeComposition.jsx`) en `CompositionDocumentCanvas` zijn niet `memo`, dus de hele pagina met alle 20 tot 32 Motion-componenten rendert opnieuw, precies in de eerste beelden van de animatie. Bovendien zet `data-morphing` `overflow: hidden` op alle cellen (`scapeRoom.css:18`): stijl + layout opnieuw.
- t = ~1150 ms: `setMorphing(false)`: nog een volledige render.

### 7. Index-tegel: hover bouwt een hele pagina
`src/studio/composition/ChapterIndexTile.jsx:177,181-183` + `ScapeRoom.jsx:322-325`: elke hover/focus op een naam mount een volledige `NativeComposition` (met profielkaart, oorzaak 3) in een portal. Losse beelden van 150 tot 183 ms gemeten bij hover (niet in elke run even erg, mede door het laden van plaatjes).

### 8. Niet gemeten maar uit de code: SVG-werken
Elk SVG-werk is een eigen iframe (`src/artwork/ArtworkSvgDocument.jsx:112-120`) dat bij mount `/.netlify/functions/artwork-document` laadt, de SVG ophaalt, serialiseert en via postMessage doorgeeft. In het huis wordt een pagina bij elke stap volledig weggegooid, dus `useRetainedArtwork` (`src/artwork/useRetainedArtwork.js`) helpt niet: elke terugkeer is een koude iframe. Het voorladen slaat SVG over (`src/studio/image/ImageArtwork.jsx:242`) en start pas `seconds*1000+100` ms na aankomst (`ScapeRoom.jsx:212-219`). Met oorzaak 5 laadt de explorer met een SVG-werk zelfs bij elke stap binnen hetzelfde hoofdstuk opnieuw. Verwachting: met echte SVG-werken (zoals Kevins eigen werk) is de hapering bij binnenkomst van een pagina flink groter dan hier gemeten. Om te meten heb je een SVG-voorbeeldwerk in de dev-fixtures nodig.

### 9. De traag-dan-fade-bewaker meet het verkeerde
`ScapeRoom.jsx:25, 188-199`: hij schakelt naar fade als meer dan 40 procent van de beelden traag is. De hapering zit in één lang beeld aan het begin (50 tot 180 ms), daarna loopt het. Het aandeel trage beelden kwam nooit boven 17 procent, dus hij grijpt nooit in. Hij kost wel twee extra renders (oorzaak 6).

## Fixes, gerangschikt (kleinste ingreep met het meeste effect eerst)

De eerste 6 heb ik in de kopie gebouwd en gemeten ("fix" in de tabel). Diff: `perf-fixes.diff` (ongeveer 25 regels).

1. **Explorer niet meer opnieuw bouwen** (`CompositionDocumentCanvas.jsx:285`: `key={morph?.key}` weg; wil je de camera terugzetten bij een nieuwe pagina, doe dat met een effect op de pagina). 1 regel. Gevolg: de morph van de explorer klopt weer (`perf-morph-met-fix.png`), en SVG-werken in de explorer laden niet meer opnieuw.
2. **Lichtveld weg zodra de kamer er staat** (`StudioVisitorPreview.jsx:42`: alleen tonen zonder cellen, of `paused` doorgeven). 1 regel. Grootste winst in de meting: main thread ~1080 -> ~114 ms per venster (dev 1x). Op echte hardware kleiner, maar het is pure verspilling.
3. **Geen blur achter het overzicht** (`scapeRoom.css:90`: effen `rgba(2, 2, 3, .94)`). 1 regel. Overzicht openen 22 -> 64 beelden, stilstaand overzicht 22 -> 71 beelden.
4. **Fade (of box) als twee pagina's niets delen** (`ScapeRoom.jsx:152-156`: in `arrival` kijken of er een gedeelde `morphKey` is; zo niet, `fade`). 5 regels. Main thread per sprong 380 -> 234 ms (prod 4x), script 123 -> 86 ms. Het is ook eerlijker: er valt niets te morphen, dus geen 30 layout-metingen en per-cel-uitgangen. Morph blijft voor pagina's die cellen delen, precies het geval waar Kevin het voor bedoelt.
5. **`morphing` zonder React-state** (`ScapeRoom.jsx:145,192,196,201,342`: `roomNode.current.setAttribute/removeAttribute('data-morphing')`). 5 regels. Scheelt twee volledige page-renders per overgang (de render op t = 25 tot 57 ms valt precies in de eerste beelden).
6. **Profielkaart-fit onthouden** (`profileTileFit.js`: resultaat cachen per grootte + tekst + instellingen). 10 regels. `fit` 33 ms -> 12 ms per mount bij 4x. De rest van die sprong is opbouw van de nieuwe pagina.

Niet gebouwd, wel aanbevolen:

7. **`NativeComposition` en `CompositionDocumentCanvas` in `memo`** zodat een render van ScapeRoom (glow, overlay openen, ladder) niet de hele pagina opnieuw rendert. Klein, maar controleer dat props stabiel zijn (`room`-context verandert wel per stap, dat is goed).
8. **Overzicht en index-hover zonder live pagina's**: toon de hoofdstukken als naam + kleur of een één keer gemaakt plaatje, of schrap het overzicht en de hover-preview. Past bij Kevins "de helft eruit mag": de index-lijst (lijst-icoon) is al goedkoop en soepel (72 beelden, 0 long tasks).
9. **Minder Motion-layout-knopen per cel**: alleen de cel-groep `layout`, het werk erin als plaatje dat meeschaalt (of `layout="position"`), en lagen zonder eigen `layout`. Dat is het blok dat overblijft in de start-hapering bij 4x.
10. **SVG-werken**: voordat het huis met echte SVG-werken live gaat, een SVG-voorbeeldwerk aan de dev-fixtures toevoegen en dezelfde meting doen. Overweeg in het huis een stilstaande eerste-beeld-snapshot (`SvgFirstPaint` bestaat al) tijdens de overgang en de iframe pas na aankomst.

Wat ik zou laten: de detailcel-camera (gemeten soepel: 72 beelden, geen long tasks, CSS-transition op één transform) en de Edit-lade (soepel).

## Bijvangst (bugs)

- **Tweede G sluit het overzicht niet**: het overzicht zet de focus op een kaart in zichzelf (`ScapeRoomOverview.jsx:143`), en `ignoredTarget` (`ScapeRoom.jsx:29-32`) negeert toetsen binnen een `role="dialog"` die de kamer niet bevat. Het overzicht is zo'n dialog. Gecontroleerd met `gcheck.js`.
- **Escape in het overzicht sluit de hele Preview**: `ScapeRoomOverview.jsx:144` en `StudioVisitorPreview.jsx:41` reageren allebei op Escape; de Preview kijkt niet naar `defaultPrevented`.
- **Template toepassen op een gekopieerde pagina verandert ook het origineel**: na "Duplicate page 2" en op pagina 3 "Landing" (of "Photographer") toepassen, kreeg pagina 2 de profielkaart in de grote explorer-cel en verloor hij zijn explore-werk; "Photographer" veranderde ook de paginakleur en het lettertype van alle pagina's. Rol-eigenschappen zoals `tile` en `opens` staan op de cel, niet per pagina, en de cellen worden gedeeld (`compositionStarters.js:143-153`, `styleStarterCells` `:163-176`). Screenshot: `/home/user/swarm/perf/shots/dbg-explorer.png`.
- **Preview opent op het laatst bewerkte hoofdstuk**: de Preview leest het hoofdstuk uit de URL-hash (`scapeRoomAddress.js:28`), en die blijft staan van de vorige Preview, dus "Preview" kan midden in het huis openen in plaats van op de landing.

## Bestanden

- Scripts: `/home/user/swarm/perf/` (`house.js` bouwt het huis, `measure.js` meet, `profile.js` CPU-profiel + trace, `commits.js` React-commits, `identity.js` explorer-remount + filmstrip, `gcheck.js` G/Escape).
- Ruwe data: `/home/user/swarm/perf/result-*.json`, `profile-*.json`.
- Screenshots: `/home/user/swarm/perf/shots/` (filmstrips ook naast dit bestand als `perf-morph-nu.png` en `perf-morph-met-fix.png`).
- Gemeten fixes: `perf-fixes.diff` naast dit bestand; kopie van de app in `/home/user/swarm/perf/app` (builds in `dist`, `dist-fix`, `dist-fix-nofade`).
