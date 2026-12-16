# Sjablonen en "cellen die cellen sturen": ideeën en valkuilen

Gebaseerd op de besluiten van 16 december en op de code van `feat/bento-pages` (inscape-bento) en bento.page (nyblnet/bento). Bestanden staan onder `src/`.

## 1. Top 5 ideeën

**1. Sturen is een regel op de cel, geen extra pagina.**
Wat: een detailcel of carrouselitem verandert alleen wat de grote cel toont. Er komt geen nieuwe pagina bij.
Waarom: de gebruiker koppelt niets zelf. Het sjabloon legt de draad al. De grens van 12 pagina's blijft vrij voor echte pagina's.
Code: `cell.opens` bestaat al (`studio/composition/compositionPages.js`, `validCellOpens`) en `ScapeRoom.jsx` (`onCellOpen`) voert het uit. Een tweede veld `steers` past ernaast. `cellSlides.js` (`swipeLink`) is al een eerste vorm van gekoppelde cellen.
Moeite: M.

**2. Vaste plekken met vaste cel-id's.**
Wat: elk vak in een sjabloon heeft een naam (`hero`, `detail-1`, `tile-3`). Wissel je van sjabloon, dan verandert alleen de plek en de maat. De cel zelf, met tekst, link en camerapunten, blijft dezelfde.
Waarom: wisselen voelt veilig. Niets verdwijnt. Wat nergens past, gaat naar een vak "niet geplaatst" in de Library-lade.
Code: bento.page doet dit in `slides/src/model.ts` (`applyLayout`: eerst op id, dan op rol, rest blijft staan). Bij ons doet `applyCompositionStarter` in `compositionStarters.js` het nu anders (zie risico 3).
Moeite: M.

**3. Het werk zelf reist van tegel naar hoofdstuk.**
Wat: klik je op een tegel met werk X, dan groeit datzelfde werk door naar de grote cel van het hoofdstuk.
Waarom: een bezoeker ziet meteen waar hij heen gaat. Dat is het "aha"-moment van de kamer.
Code: de morph werkt nu alleen binnen één scape, via dezelfde React-sleutels (`CompositionDocumentCanvas.jsx` rond regel 175 tot 186, en de `sheet`-sleutel in `ScapeRoom.jsx`). Over hoofdstukken heen is een Motion `layoutId` nodig op basis van het NFT-id (`stableAssetId`). Lukt het niet vlot genoeg, dan een fade, zoals nu.
Moeite: M.

**4. Slim vullen bij slepen.**
Wat: sleep je een map uit Curation op een Collectie-sjabloon, dan vult de hele carrousel zich. Sleep je één werk op de Werkverkenner, dan stelt Inscape drie detailpunten voor (midden en twee hoeken), die je kunt verschuiven of wissen.
Waarom: na één sleep staat er al iets moois. Niemand begint met lege vakken.
Code: mappen bestaan al (`library/curationStore.js`, `folder.assetIds`). Camerapunten ook (`studio/saving/domain/cameraPoints.js`, max 32).
Moeite: S tot M.

**5. Lege vakken spreken, maar alleen in bewerken.**
Wat: in bewerkmodus toont een leeg vak wat erin hoort ("sleep hier een werk"). Voor bezoekers is een leeg vak gewoon rustige ruimte of verdwijnt het.
Waarom: een eerste gebruiker weet zonder uitleg wat hij moet doen.
Code: de starters kennen al de rol `empty` (`compositionStarters.js`). bento.page heeft `placeholder` per element. Het G-overzicht kan de bestaande `PageThumbnail` uit `CompositionPageStrip.jsx` hergebruiken.
Moeite: S.

## 2. Per sjabloon

**Landing**
- Vakken: `card` (profielkaart, alleen hier), `intro` (tekst), `tile-1` tot `tile-6`, optioneel `backdrop` (één groot werk).
- Sturen: `tile-n` opent een hoofdstuk, een externe link, of niets. Bij hover toont `intro` de korte zin van dat hoofdstuk.
- Slimme standaard: een tegel naar een hoofdstuk neemt vanzelf het hoofdwerk en de naam van dat hoofdstuk over. De kaart vult zich uit je Universal Profile (naam, avatar, bio).

**Indexlijst**
- Vakken: `title`, `list` (één cel met regels), `preview`.
- Belangrijk: de regels zijn gegevens in één cel, geen losse cellen. Anders zit je na 15 regels al aan de grens van 16 cellen.
- Sturen: hover op een regel stuurt `preview`. Klik opent het item. "Volgende op de index" volgt de volgorde van deze lijst.
- Slimme standaard: zonder hover toont `preview` het eerste item (zoals `hover.default` in bento.page). De lijst vult zich met je hoofdstukken, in hun volgorde.

**Werkverkenner**
- Vakken: `hero` (groot werk, slepen en zoomen), `text`, `detail-1` tot `detail-4`, optioneel `article`.
- Sturen: `detail-n` beweegt de camera van `hero` naar punt n. Klik je weer op hetzelfde detail, dan zoomt `hero` terug naar het hele werk.
- Slimme standaard: een detailcel is een live uitsnede van hetzelfde werk. Je sleept dus niets twee keer. De naam van het punt wordt het bijschrift. Pagina 2 toevoegen geeft een nieuwe `hero` met eigen details, en dezelfde `text`-plek.

**Collectie**
- Vakken: `title`, `carousel` (één cel met items), `hero` (gekozen item), `meta`.
- Sturen: een item in `carousel` stuurt `hero` en `meta` tegelijk.
- Slimme standaard: `meta` vult zich uit de NFT-gegevens die al gepubliceerd worden (naam, collectie, makers, attributen: `ASSET_FACTS` in `publication/domain/profileDocumentFormat.js`). `hero` toont het werk heel (niet bijgesneden), want bij een collectie telt het hele beeld.

**Writing**
- Vakken: `title`, `article`, `image-1`, `image-2`.
- Sturen: voor de alpha niets automatisch. Later kunnen koppen in het artikel een beeld sturen.
- Slimme standaard: `title` komt uit de artikeltitel. Het artikel scrolt binnen zijn cel, op minstens 20px.

## 3. Voorstel voor de gegevens

In het document (per cel en per hoofdstuk):

```
cell: {
  id: "shape:…",
  slot: "detail-1",
  members: [...],
  opens:  "work" | { page } | { chapter: "chapter:…" } | { href: "https://…" },
  steers: { slot: "hero", set: "view", view: "view:2" }
        // of { slot: "hero", set: "item" } voor een carrousel
  views:  [ { id: "view:2", name: "Oog", box: { x: 0.62, y: 0.18, w: 0.2, h: 0.2 } } ]
}
chapter (een scape): {
  id: "chapter:…", name, template: { id: "work-explorer", version: 1 },
  cells, pages, room,
  items?: [ { asset } ]   // carrousel- of lijstinhoud
}
```

- `steers` wijst naar een **plek**, niet naar een cel-id. Zo blijft de draad heel als je van sjabloon wisselt.
- `views` staan **op de cel**, in delen van het werk (0 tot 1). De huidige `cameraPoints` staan in wereldcoördinaten van de hele scape. Die breken zodra een cel van maat of plek verandert.

Het sjabloon zelf staat in de code van Inscape, niet in het document:

```
TEMPLATES["work-explorer"] = { version: 1, readingOrder: ["hero","text","detail-1",…],
  slots: [ { slot: "hero", role: "work", camera: true, grid: [0,0,8,8] },
           { slot: "detail-1", role: "view", steers: { slot: "hero", set: "view" } }, … ] }
```

Let op: nieuwe velden moeten in de lijst `CELL_KEYS` van `profileDocumentFormat.js` (regel 133). Anders vallen ze bij publiceren stil weg.

## 4. De 5 grootste technische risico's

**1. Eén bestand, met een plafond.**
Het hele profiel is één JSON van maximaal 512 KB, met maximaal 1000 verwijzingen naar NFT's (`publication/domain/constants.js`) en 30 scapes (`studio/saving/domain/compositionCollection.js`). "Onbeperkt hoofdstukken" past daar niet in. Artikels zitten in hetzelfde bestand.
Oplossing: per hoofdstuk een eigen bestand, plus een klein hoofdbestand met de lijst. Dat blijft één transactie. Of voor de alpha een eerlijke grens met een meter "ruimte gebruikt".

**2. Publiceren vraagt nu twee keer de wallet.**
Eerst een SIWE-handtekening voor de upload (`publication/storage/profileDocumentUploadClient.js` regel 104), dan de `setData`-transactie (`profileDocumentPublisher.js` regel 213). Het besluit zegt: één handtekening.
Oplossing: de toestemming voor uploaden vragen bij het inloggen, voor de hele sessie. Publiceren is dan alleen nog de transactie.

**3. Sjabloon wisselen gooit nu cellen weg.**
`applyCompositionStarter` (`compositionStarters.js`) maakt nieuwe cellen en verdeelt alleen de werken opnieuw, op volgorde. Tekst, links, `opens`, camerapunten en plaatsingen op andere pagina's raken zoek.
Oplossing: wisselen op plek, met behoud van cel-id's. Alleen de kaders per pagina veranderen. Zie idee 2.

**4. Gebaren botsen.**
`ScapeRoom.jsx` vangt het scrollwiel en de veeg op om van pagina te wisselen. Zoomen in de Werkverkenner en scrollen in een artikel hebben datzelfde wiel nodig. Alleen velden en `[data-swipe-key]` zijn nu uitgezonderd (`ignoredTarget`).
Oplossing: cellen met eigen gebaren krijgen een kenmerk. Daarin wisselt het wiel nooit van pagina. Pagina wisselen gaat daar via pijltjes, de ladder of buiten de cel.

**5. Een cel op twee pagina's is dezelfde cel.**
Pagina dupliceren deelt de cellen (`duplicateCompositionPage`, `mergeCompositionPage` in `compositionPages.js`). Vervang je het werk op pagina 2, dan verandert het ook op pagina 1. Voor "pagina 2 = volgend werk" is dat een verrassing.
Oplossing: bij slepen op een gedeelde cel maakt Inscape automatisch een eigen kopie voor deze pagina. Alleen vaste delen (titel, terug-knop) blijven gedeeld.

Ook letten op: de telefoonweergave (`stacked` in `ScapeRoom.jsx`) toont nu hele verkleinde pagina's, niet cellen in leesvolgorde. Een gedeelde cel zou daar ook meerdere keren verschijnen. Gebruik `readingOrder` uit het sjabloon en toon elke cel één keer.

## 5. De eerste 5 minuten van een nieuwe gebruiker

1. **Inloggen met de Universal Profile.** Vastlopen: geen extensie, of de verkeerde wallet.
2. **De startlanding verschijnt.** Kaart al gevuld, tegels met lege, sprekende vakken. Vastlopen: de Library is leeg, want Curation is nog niet gedaan. Oplossing: de lade toont meteen "kies een paar werken uit je profiel" en stelt de nieuwste NFT's voor. Wie helemaal geen NFT's heeft, loopt hier echt vast (geen uploads). Geef die persoon een landing met tekst en kaart, en een duidelijke weg naar minten.
3. **Bewerken aan, werk slepen.** Een werk uit de lade op de grote tegel. Vastlopen: verschil tussen slepen en klikken, en slepen op de profielkaart. Laat alleen passende vakken oplichten tijdens het slepen.
4. **Een tegel wordt een hoofdstuk.** Klik op de tegel, kies "maak hoofdstuk", kies uit vijf sjabloonkaartjes met een kort bewegend voorbeeld. Het werk van de tegel staat er al in (idee 3 en 4).
5. **Een detail maken en publiceren.** Inzoomen in het grote werk, "detail hier" klikken. Daarna voorbeeld of G om de morph te zien, en publiceren. Vastlopen: het woord "camerapunt" (noem het "detail"), de wallet-vragen, en een profiel zonder LYX of relayer-tegoed voor de transactie. Controleer dat vooraf en zeg het vóór de laatste stap.

De grootste kans op afhaken zit in stap 2: een lege Library. Los die eerst op.
