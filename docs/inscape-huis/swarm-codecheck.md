# codecheck: correctheid van het huis (feat/inscape-huis, 2019151..0562c7a)

Gecontroleerd: de 17 huis-commits bovenop het kamer/morph-werk, met de basis (92ab5d0..2019151) als context.
Tests: volledige suite in een kopie (`/home/user/swarm/codecheck/app`, node_modules gelinkt): 1624 van 1624 groen.
Eigen proeven (reproducties hieronder): `/home/user/swarm/codecheck/probe.test.js`, `probe2.test.js`, `probe3.test.js`
(draaien vanuit de kopie: `node --test src/zz/probe.test.js`), browserscripts `flow.js`, `house.js`, `perf.js` in dezelfde map.

Eerst een feit dat niet klopt met de brief: in commit 0562c7a is de navigatie NIET één lijn.
`src/profile/ScapeRoom.jsx:177-181`: pijl omhoog/omlaag en het wiel draaien alleen binnen het hoofdstuk (`turn` klemt op `start..end`),
links/rechts springt naar een ander hoofdstuk. De ladder (`Ladder`, regel 45-56) toont alleen de pagina's van het huidige hoofdstuk.
Gevolg: op de laatste pagina van een hoofdstuk (of op een landing van één pagina) doet pijl omlaag / scrollen niets. Gemeten met `perf.js`:
ArrowDown op de landing geeft geen enkele overgang. De werkboom is schoon, de dev-server draait op deze code. Als de één-lijn-navigatie
ergens anders gebouwd is, is ze niet gecommit.

---

## Ernstig

### 1. Een kapotte link laat het hele profiel (en de Studio) crashen
- Waar: `src/profile/scapeRoomAddress.js:22` (`decodeURIComponent` zonder try), aangeroepen in de `useState`-initializer van `ScapeRoom.jsx:141`.
- Reproductie: open een profiel (of de Studio-preview) met `#100%` of `#%E0` in de adres-balk. Gemeten: `URIError: URI malformed`, de Studio wordt volledig zwart (screenshot `/home/user/swarm/codecheck/shots/03-preview-hash.png`). Voor bezoekers vangt `StartupDestinationBoundary` het op: een foutpagina in plaats van het profiel.
- Minimale fix: `let wanted; try { wanted = decodeURIComponent(slug || '').toLowerCase(); } catch { return 0; }`.

### 2. Een sjabloon kiezen op een gedupliceerde pagina verandert stilletjes de andere pagina
- Waar: `compositionEditorScope.js:268-274` (`applyStarter` → `applyCompositionStarter` op de paginaweergave) samen met `compositionPages.js:264` en `:288` (`mergeCompositionPage`: een cel op deze pagina die werken "overneemt" haalt ze weg uit de cellen op andere pagina's; cellen met hetzelfde id delen hun `members`).
- Reproductie (probe A): 4 cellen, werk a in cel 1, werk b in cel 2, pagina dupliceren, op pagina 2 het sjabloon "Writing" kiezen. Pagina 1 heeft daarna beide werken in cel 1 en cel 2 is leeg. Pagina 1 is niet aangeraakt door de eigenaar. Ook via Edit → klik op cel → "Change the template…" (`HouseEditing.jsx:175`).
- Minimale fix: in `applyStarter` (en `generateCellLayout`) eerst elke cel van deze pagina die ook op een andere pagina staat een eigen cel geven (`ownPageCell` met `follows`), en pas dan het sjabloon toepassen. Dan blijft de morph werken en blijft pagina 1 heel.

### 3. "Alleen op deze pagina vervangen" gooit de rest van de cel weg (tekst, slides, details)
- Waar: `compositionPages.js:176-183` (`OWN_CONTENT` → de eigen cel begint met `members: []`, zonder `slides`, `captions`, `details`, `swipeLink`), gebruikt in `compositionEditorScope.js:67-75` en `:127-132`.
- Reproductie (probe B): cel met een werk en een tekst, pagina dupliceren, op pagina 2 het werk vervangen. De cel op pagina 2 houdt alleen het nieuwe werk; de tekst is weg op die pagina. Probe2: Collection-sjabloon, pagina dupliceren, werk op de carrousel van pagina 2 zetten: de 3 slides verdwijnen en de cel "Work details" op pagina 2 wijst nog naar de oude cel, die niet meer op pagina 2 staat (lege detailskaart).
- Verergerend: wie daarna pagina 1 verwijdert, verliest die tekst/slides voorgoed (alleen Undo helpt).
- Bijkomend: in `ownReplacedWorks` (`compositionEditorScope.js:127-132`) maakt de eerste vervanging de cel leeg; een tweede vervangen werk in dezelfde cel vindt daarna geen cel meer en de wijziging valt stil weg.
- Minimale fix: in `ownPageCell` de inhoud kopiëren in plaats van legen (records met nieuwe ids, `slides`/`captions`/`swipeLink` meenemen), en alleen het vervangen werk wisselen. `details` die naar de oude cel wijzen op deze pagina omzetten naar de nieuwe cel.

## Middel

### 4. "Deze pagina" en "alle pagina's" lopen door elkaar
Alleen een werk VERVANGEN in een volle gedeelde cel is pagina-eigen. Al het andere op een gedupliceerde pagina verandert ook de andere pagina('s):
- een werk in een LEGE gedeelde cel zetten (probe C, `compositionEditorScope.js:68` eist `members.length`),
- twee cellen wisselen in Edit (probe D, `houseActions.js:42`, `swapCellContents`),
- een artikel plaatsen (`houseActions.js:36`; de pagina-eigen tak geldt alleen voor `image:`-ids, regel 67),
- in de Studio een werk op een cel slepen die je aan het bewerken bent (`targetCell !== editingCell`, regel 67): dan komt er een slide bij op alle pagina's; op een niet-gedeelde cel komt er een slide bij, op een gedeelde cel wordt alles vervangen. Twee verschillende gedragingen voor hetzelfde gebaar.
- Reproductie: pagina dupliceren, in Edit op pagina 2 een werk op een lege cel slepen: het staat ook op pagina 1.
- Minimale fix: één regel: elke inhoudswijziging vanuit Edit op een gedeelde cel maakt eerst een eigen cel (`ownPageCell` met kopie, zie 3). Of het omgekeerde, maar dan consequent en zichtbaar ("verandert op 2 pagina's").

### 5. Escape op de index of het overzicht sluit de hele preview
- Waar: `StudioVisitorPreview.jsx:41` reageert op elke Escape; `ChapterIndex` (`ScapeRoom.jsx:77`) en `ScapeRoomOverview.jsx:15` doen alleen `preventDefault`, en hun window-listener komt na React's handler.
- Reproductie (gemeten met `flow.js`): Preview, lijst-icoon, Escape: de preview is dicht. Zelfde met G en Escape.
- Minimale fix: in `StudioVisitorPreview` `if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('.scape-room-index, .scape-room-overview'))`, of de overlays laten luisteren in capture-fase met `stopPropagation` (zoals `CellPanel` al doet, `HouseEditing.jsx:154`).

### 6. Geen Undo in Edit
- Reproductie (gemeten met `house.js`): Edit, werk op een cel slepen, Ctrl+Z: niets. Terug naar de Studio, Ctrl+Z: dan pas weg. Ook geen Undo-knop of toast in Edit.
- Minimale fix: in `HouseEditing` een keydown-listener voor Ctrl/Cmd+Z en Shift+Z die `store.undo()` / `store.redo()` aanroept (de store volgt al de juiste pagina via `onPage`).

### 7. Eerste pagina van een hoofdstuk verwijderen ontkoppelt de tegel, terwijl het hoofdstuk blijft
- Waar: `compositionPages.js:401-411`. De volgende pagina erft de hoofdstuknaam (`heir`), maar elke `opens: { page: verwijderdId }` wordt gewist.
- Reproductie (probe E): landing met tegel naar "Work" (2 pagina's), eerste pagina van Work verwijderen: hoofdstuk Work bestaat nog, de tegel opent niets meer.
- Minimale fix: als de erfgenaam de hoofdstuknaam overneemt (of al in hetzelfde hoofdstuk zat), `opens.page` omzetten naar `heir.id` in plaats van wissen. Hetzelfde idee bij `moveCompositionPage` (`:441`): een verplaatste eerste pagina neemt haar hoofdstuknaam mee naar elders en het restant van het hoofdstuk smelt stil samen met het vorige.

### 8. Hoofdstukadressen botsen en verschuiven
- Waar: `scapeRoomAddress.js:13-18`. Dubbele namen krijgen `-2`, maar zonder te kijken of `-2` al een echte naam is.
- Reproductie (probe F): hoofdstukken "Work", "Work", "Work 2" geven `work`, `work-2`, `work-2`; `#work-2` opent altijd het tweede, het derde is onbereikbaar via een link.
- Ook: hernoemen of een gelijknamig hoofdstuk ervoor zetten verandert het adres van een ander hoofdstuk; gedeelde links en QR-codes vallen dan zonder melding terug op de landing. Twee hoofdstukken uit hetzelfde sjabloon heten standaard allebei zoals het sjabloon (`CompositionPageStrip.jsx:146-147`).
- Minimale fix: slugs in volgorde opbouwen met een `Set` van al gebruikte slugs (tel door tot vrij). Voor stabiliteit: bij geen treffer ook proberen op pagina-id (bv. `#p-<eerste 8 tekens van page.id>`) en dat adres in "Copy link" gebruiken.

### 9. Studio-URL houdt de hash van de preview
- Waar: `ScapeRoom.jsx:185` schrijft `#hoofdstuk` met `replaceState` ook in de Studio-preview (`VisitorLanding` geeft altijd `linked`). Na sluiten blijft `.../studio#index` staan (gemeten), en de volgende preview opent op dat hoofdstuk in plaats van de landing.
- Minimale fix: `linked` alleen doorgeven op de echte publieke profielpagina, of bij unmount de hash herstellen.

### 10. Eén haperende overgang zet de morph voor de rest van het bezoek uit
- Waar: `ScapeRoom.jsx:198` `setSlow(true)` is permanent. Eén sprong waarbij beelden nog decoderen (index-sprong naar een niet-naburig hoofdstuk: `prepare` op regel 212-220 bereidt alleen buren, het volgende/vorige hoofdstuk en tegeldoelen voor) maakt van elke volgende morph een fade.
- Ik kon de hapering zelf niet meten (headless, lege sjablonen: 67 frames, 0-1 traag), dus dit is een vermoedelijke oorzaak van Kevins "stutter", niet bewezen.
- Minimale fix: pas terugvallen na 2 trage morphs op rij; en bij openen van de index alle hoofdstukstarts voorbereiden (`documentAt` + `prepareArtworkImage`) zodat de sprong niet tijdens de animatie hoeft te rekenen en te decoderen.

## Laag

- `HouseEditing.jsx:151`: `describeCell` roept `store.showPage` aan tijdens render (bijwerking in render; bij een cel op een andere pagina dan de Studio toont kan React waarschuwen en verspringt de Studio). Fix: `showPage` in een effect of in de klik, `describeCell` puur lezen.
- `HouseEditing.jsx:160`: als een tegel naar een pagina midden in een hoofdstuk wijst, toont de keuzelijst "Nothing" (die optie bestaat niet). Wie dan iets kiest, overschrijft de link. Fix: alle pagina's tonen zoals `EditorCellInspector.jsx` `pageChoices` doet.
- `StudioVisitorPreview.jsx:20`: als het opbouwen van de preview faalt, blijft stil de vorige versie staan terwijl de wijziging wel bewaard is. Fix: een zichtbare melding.
- `CompositionPageStrip.jsx:147-149`: "Chapter" met sjabloon zijn twee Undo-stappen; één Undo laat een leeg hoofdstuk achter. Fix: beide in één history-groep (`beginHistoryGroup`/`endHistoryGroup`).
- `swapCellContents` (`houseEdits.js:42`): een "Work details"-cel en een `opens: 'explore'` blijven bij de oude plek terwijl het werk verhuist (probe3). Fix: `details` die naar a of b wijzen mee omzetten.
- Een geplaatst artikel is een kopie: wordt het later in Writing aangepast, dan blijft de cel de oude tekst tonen en slaat de publicatie beide versies op (de ontdubbeling in `profileDocumentFormat.js:93-115` werkt alleen bij exact gelijke tekst). Geen dataverlies, wel verrassend.

## Wat in orde is
- Publiceren: `follows` staat in `CELL_KEYS` (`profileDocumentFormat.js:165`) en in de validatie (`compositionEditorDocument.js:137,143`); `pages` (met `chapter`, `name`, `transition`, `duration`, placements met `opens`/`follows`) gaat in zijn geheel mee (`:135`, `:159`). Round-trip test `houseRoundTrip.test.js` slaagt. Er is geen round-trip test die `follows` bevat; aan te raden, maar de code is correct.
- 512 KB: de publicatie wordt nu gemeten als het bestand (`profileDocumentValidation.js:111-122`). In het round-trip huis (6 hoofdstukken, 18 pagina's, 2 lange artikelen): Studio-draft 199.887 bytes, bestand 165.282 bytes. De Studio-draftgrens (`studioDraft.js:187`, ongecomprimeerd) is dus de eerste die je raakt; elke "vervang op deze pagina" kopieert het volledige werkrecord en maakt de draft groter.
- Listeners en timers: alle effecten in `ScapeRoom`, `ChapterIndex`, `ScapeRoomOverview`, `HouseEditing`, `CompositionCellExplorer`, `NewChapter` ruimen netjes op. Alleen `CompositionCellExplorer` krijgt elke render een nieuw `size`-object en registreert zijn wheel-listener daardoor elke render opnieuw (geen lek, wel onnodig werk tijdens morph).
- Morph-paren: `groupKey` (`CompositionDocumentCanvas.jsx`) voorkomt dubbele sleutels wanneer een volger en zijn bron op één pagina staan. Undo na een pagina-eigen vervanging herstelt pagina 2 correct (probe H).
