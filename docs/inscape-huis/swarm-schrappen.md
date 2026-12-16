# Schrappen: het eenvoudigste bento-overgangsding

Agent: schrappen. Branch feat/inscape-huis, commit 0562c7a (dev server op :5190 draait uit /home/user/huis, werkboom schoon).
Screenshots: /home/user/swarm/schrappen/ (scripts shot1.js t/m shot6.js staan ernaast). De belangrijkste staan ook in /mnt/project-files/bento-paginering/swarm/schrappen/.

## 1. In vijf zinnen

Een profiel is een rij pagina's. "+ Next page" maakt altijd een kopie van de pagina waar je bent. Wat je daarna op de kopie verplaatst, verwisselt of van layout verandert, beweegt vanzelf als de bezoeker verder scrolt. Je werkt op één plek: je eigen pagina, met één schakelaar View / Edit. Hoofdstukken bestaan niet meer, alleen een optionele naam op een pagina (een bladwijzer in de index en in de link).

Het mooie: dit model vraagt geen nieuw dataformaat. Pagina's, gedeelde cellen en de morph op cel-id bestaan al. Het is vooral weghalen, plus één bug die het hele idee nu breekt (zie 2.1).

## 2. Wat ik zag

### 2.1 De bug die het idee nu breekt: "swap" verwisselt inhoud, niet plaatsen
Test (shot5.js): landing met twee werken, "Duplicate page 1", Preview, Edit, op pagina 2 een cel op een andere slepen.
- Op pagina 2 wisselen de twee werken: 16-edit-page2-before-swap.png, 17-edit-page2-after-swap.png.
- Terug op pagina 1: daar zijn ze óók gewisseld: 18-page1-after-swap-on-page2.png.
- Gevolg: tussen pagina 1 en 2 beweegt er niets, en pagina 1 is stuk gemaakt.
Oorzaak: `swapCellContents` in src/studio/house/houseEdits.js:42-55 ruilt `members` tussen twee cellen. De cellen staan op beide pagina's (zelfde id), dus de inhoud ruilt overal mee, en de kaders blijven staan. Aangeroepen via houseActions.js:42-44 en HouseEditing.jsx:69. De copy-on-write van commit 6dbc93e (`ownReplacedWorks`, compositionEditorScope.js:125-131) vangt dit niet: het image-record houdt dezelfde artwork, het verhuist alleen van cel.
Oplossing: op een pagina ruil je de plaatsen (de `frame` van de twee placements op déze pagina), niet de inhoud. Dan reist het werk mee met zijn cel en morpht het. Zie stap 1.

### 2.2 Wat een nieuwkomer nu op het Profile-scherm krijgt (03-profile-editor.png, 05-page2.png, 10-strip-3chapters.png)
Ik telde meer dan 50 bedieningselementen op één scherm:
- Bovenbalk: "Gallery", "All scapes", "Publish", afspeelknop (Preview).
- Paginastrip links: kop "LANDING", miniatuur, veld "Page 1", keuzelijst "Morph / Box / Fade", veld "Auto" ms, "+", knop "Chapter" met menu "Index / Work explorer / Collection / Writing / Empty", per pagina "Duplicate page" en "Delete page", "Start a chapter here", hoofdstukkop met X "Join chapter ... to the one before". Lange namen worden afgekapt ("WORK EXPLOR").
- Gereedschap onderaan: "Select tool", "Cell tool", "Rectangle tool", "Shapes", "Text tool", "Artwork library", "Actions".
- Inspector "Scape": "Spacing" (Between cells, Margin), "Grid" (Cell radius, Grid radius, Show grid outline, Show inner lines, Grid outline), "Room" (Glass plate, Parallax, Wall glow), "Page" (Color, Texture, Font), "Templates" met "Photographer, Editorial, Musician, Shop" en daaronder "FOR A CHAPTER: Landing, Index, Work explorer, Collection, Writing".
- Preview (11-preview-landing-multichapter.png): "Back to editing", "Edit" / "Done", ladder links, rechts vier knoppen "All chapters (G)", "Index", "Previous chapter", "Next chapter".
- Edit in de preview (14-edit-cellpanel.png): lade "Works / Writing", uitleg "Drag onto a cell to put it there. Drag a cell onto another to swap them. Click a cell for more.", celpaneel met "Opens" (Nothing, Explore the work here, The work, whole, hoofdstukken) en "This page: Change the template…".

Drie plekken om te werken (Studio-canvas, Preview, Edit in Preview), twee soorten "nieuwe pagina" (+ geeft een lege pagina met één cel, `addCompositionPage` compositionPages.js:358; de kopie zit verstopt achter het Copy-icoon, `duplicateCompositionPage` :347), en twee soorten "volgende" (op/neer binnen een hoofdstuk, links/rechts tussen hoofdstukken).

### 2.3 Navigatie is in deze commit nog niet één lijn
De brief zegt dat rechts/omlaag/scroll nu altijd "volgende pagina" is. In 0562c7a klopt dat niet: ScapeRoom.jsx:177-184 (`turn` blijft binnen het hoofdstuk), :232-240 (pijlen op/neer = pagina, links/rechts = hoofdstuk), :260-261 (verticaal wielen = pagina, horizontaal = hoofdstuk), :273-274 (swipe idem). De ladder toont alleen de pagina's van het huidige hoofdstuk (Ladder, :45-56). Als dit al elders gebouwd is, valt stap 4 weg.

### 2.4 Kleinere dingen onderweg
- De index-cel in de Studio toont "01Landing 02Work explorer 03Index" zonder spaties (10-strip-3chapters.png); het G-overzicht toont in de Index-miniatuur voorbeeldnamen ("Landing, A chapter, Another chapter") in plaats van de echte (13-overview-G.png).
- Een sjabloon kiezen (`applyCompositionStarter`, compositionStarters.js:136-146) maakt alle cellen leeg en verdeelt de werken opnieuw op volgorde (`takeWorks`). Op een gekopieerde pagina met gedeelde cellen verandert dat ook de andere pagina's. Dus: in het nieuwe model nooit deze functie gebruiken voor een layoutwissel (zie stap 7).
- Er bestaat nog geen feature-flag-mechanisme in de code (geen `VITE_` vlaggen behalve gateways). Stap 0 voegt er een piepklein toe.

## 3. Het model (wat een nieuwkomer zonder uitleg moet snappen)

Vijf regels, meer niet:
1. Je profiel is een rij pagina's. Bezoekers scrollen erdoor: verder is verder, terug is terug.
2. Een pagina is een paar tegels. Een tegel toont een werk, een tekst, of je profielkaart.
3. "+ Next page" maakt een kopie van deze pagina, direct erachter.
4. Alles wat je op de kopie verandert, beweegt voor de bezoeker. Tegel op een andere slepen = ze ruilen van plaats. Andere layout kiezen = de tegels schuiven naar hun nieuwe plek. Nieuw werk op een tegel = het oude vervaagt in het nieuwe, alleen op deze pagina.
5. Een pagina mag een naam hebben. Dan staat ze in de index en krijgt ze een eigen link (#naam).

Wat wegvalt als begrip: hoofdstuk, dupliceren, overgang kiezen, duur, Box, Fade, Studio vs Preview vs Edit, scape-sjablonen, format, kamer-opties, cel-gedrag (verkennen, details, slides, index-cel).

Waarom dit "het gekste" wordt en toch simpel: de enige animatie is de morph, en die maak je zonder het te weten. Wie twee keer "+ Next page" drukt en telkens één tegel verplaatst, heeft al een bewegende bento. Met de layout "Full" groeit een werk naar de hele pagina: dat is inzoomen zonder camerapunten.

Data: niets nieuws. De naam van een pagina bewaren we in het bestaande `page.chapter` (die start in de huidige code een "hoofdstuk"; zonder hoofdstuk-UI is dat alleen nog een bladwijzer en werkt de #link uit scapeRoomAddress.js meteen). `page.name`, `transition` en `duration` schrijft de UI niet meer. Geen wijziging aan CELL_KEYS of het publicatieformaat nodig.

## 4. Wat de nieuwkomer ziet, met exacte UI-woorden (Engels)

Woord in de UI: **tile** (niet "cell"). De code blijft `cell`.

Bovenbalk, alleen voor de eigenaar op zijn eigen Profile page:
- Schakelaar met twee standen: **View** | **Edit** (toets E wisselt). View is standaard.
- Status: **Saving…** / **Saved on this device**
- **Publish** (met stip als er iets nieuw is), grijs **Published** als er niets nieuw is.
- **Close** (terug naar het Studio-overzicht)

Onderaan, alleen in Edit: de paginarij
- Miniaturen genummerd 1, 2, 3; onder een pagina met naam staat die naam.
- **+ Next page** (tooltip: "Add a copy of this page right after it")
- Menu ⋯ op een miniatuur: **Name this page…**, **Remove name**, **Delete page**
- Slepen om te herschikken (tooltip: "Drag to change the order")
- Naamveld: placeholder **Name (optional)**, hulptekst **Named pages appear in the index and get their own link.**

Pagina-knoppen in Edit (boven de paginarij):
- **Layout** opent vijf vormen: **Intro**, **Focus**, **Split**, **Grid**, **Full**
- **Style** opent **Background** (kleur) en **Font**
- **Undo** (Ctrl+Z)

De lade in Edit:
- Tabs **Works**, **Writing**
- Hulp: **Drag onto a tile.**
- Leeg: **Curate works in your Library first.** / **Write an article in Writing first.**

Paneel na klik op een tegel:
- Kop: de naam van de tegel
- **Opens**: **Nothing**, **The work, full screen**, **Page 2**, **Page 3 · About** (nummer plus naam als die er is)
- **Fill the page** (optionele stap 10)
- **Remove from this page**

Meldingen:
- Na + Next page: **Page 3 is a copy of page 2. Move a tile and it travels.**
- Nieuw werk op een gedeelde tegel: **Changed on this page only.** met **Undo**

Voor bezoekers (en de eigenaar in View):
- **All pages (G)** en **Index** (de index toont alleen pagina's met een naam; zonder namen verdwijnt de knop)
- De ladder toont alle pagina's.

Eerste keer (elk één keer, per toestel bewaard, met knop **Got it**):
1. Eerste keer in Edit: **Drag a work from below onto a tile.**
2. Na het eerste werk: **Now press + Next page. It starts as a copy of this one.**
3. Eerste keer op een kopie: **Drag a tile onto another, or pick a Layout. Whatever changes, moves.**
4. Na de eerste verandering op een kopie: **Press View and scroll to watch it move.**

Studio-overzicht, tab Profile:
- Intro wordt: **Your Profile page is a row of pages. Visitors scroll through it, and tiles move from page to page.** (nu StudioProfileRoom.jsx:11)
- Leeg: **Make your Profile page** blijft; tekst :35 wordt **It starts with your profile card and a few tiles.**
- Menu van de Profile-kaart: **Open**, **Publish**, **Delete draft** / **Unpublish Profile page**.

## 5. Per onderdeel: weg, samenvoegen of achter een vlag

Moeite: S = tot een halve dag, M = een halve tot twee dagen, L = meer. "Vlag" = verbergen achter `classic` (stap 0), code blijft. "Weg" = verwijderen.

| # | Nu (labels) | Wordt | Bestanden | Risico | Moeite | Vlag of weg |
|---|---|---|---|---|---|---|
| A | "+" (lege pagina met één cel) en apart Copy-icoon "Duplicate page N" | **+ Next page**, altijd een kopie | CompositionPageStrip.jsx:114-116 (`run('add')` wordt `run('duplicate')`), :135-136 weg; later de paginarij in de kamer | Laag. Wel: tekst in een gedeelde tegel aanpassen verandert nu beide pagina's (geen copy-on-write voor tekst, alleen voor werken). Zie stap 10 | S | Duplicate-knop weg; `addCompositionPage` blijft (classic, en voor de allereerste pagina) |
| B | Cel op cel slepen ruilt de inhoud (bug 2.1) | Ruilt de plaatsen op deze pagina | houseEdits.js:42-55, houseActions.js:42-44, HouseEditing.jsx:69, test in houseEdits.test.js | Middel: werk in een kader met een andere verhouding moet opnieuw "cover" passen (`coverFrame`/`workFrames` bestaan al) | S tot M | Oude gedrag weg |
| C | "Morph / Box / Fade" en "Auto" ms per pagina | Niets. Altijd morph; vanzelf fade bij reduced motion of trage telefoon (bestaat al: ScapeRoom.jsx:152-156, :187-202) | CompositionPageStrip.jsx:34-40; ScapeRoom.jsx:20, :36-42, :152-156; compositionPages.js:64-65, :106-108, :423-431 | Laag (er zijn nog geen bestaande scapes, besluit 6) | S | UI weg; Box-code later weg |
| D | Knop "Chapter" met menu (Index, Work explorer, Collection, Writing, Empty), "Start a chapter here", hoofdstukkop met X, kop "LANDING", grens 12 pagina's per hoofdstuk | Optionele **Name** per pagina (= bladwijzer) | CompositionPageStrip.jsx:24-85, :121, :141, :145-150; compositionPages.js:23, :104, :336-345, :377-393, :433, :443 (hoofdstukgrens eruit, alleen PAGE_LIMIT) | Laag tot middel: `linkChapterTile` (:385-393) koppelde een landingstegel automatisch aan een nieuw hoofdstuk; dat valt weg, de eigenaar kiest "Opens" zelf | S tot M | Vlag, na een week weg |
| E | Twee assen: op/neer = pagina, links/rechts = hoofdstuk; ladder per hoofdstuk; "Previous chapter", "Next chapter" | Eén lijn; ladder over alle pagina's; alleen **All pages (G)** en **Index** | ScapeRoom.jsx:45-70, :177-184, :232-240, :251-261, :269-274; ScapeRoomOverview.jsx | Laag | S | Weg |
| F | Drie plekken: Studio-canvas met paginastrip en inspector, "Preview" (afspeelknop), "Back to editing", "Edit"/"Done" | Eén plek: de kamer met **View** / **Edit** en de paginarij onderaan | EditorRuntime.jsx:289-291 en :586-594 (Profile page opent meteen de kamer in Edit); StudioVisitorPreview.jsx:28-53 (balk en teksten); HouseEditing.jsx (paginarij, Layout, Style); nieuw HousePages.jsx die `PageThumbnail` uit CompositionPageStrip.jsx:9-21 hergebruikt; ScapeRoom.jsx krijgt een gestuurde `page` + `onPage` (nu interne state :140-143), zodat paginarij, store (`store.showPage`) en kamer gelijk lopen | Hoogste: pagina-sync tussen kamer en store, pijltjestoetsen in Edit, en het Studio-canvas blijft onder het portaal hangen. `useLivePreview` (StudioVisitorPreview.jsx:16-24) bouwt bij elke wijziging het hele previewdocument opnieuw (houseDocument.js); goed om te meten | M tot L | Studio-canvas voor de Profile page achter vlag ("Open in Studio" in classic) |
| G | Templates "Photographer, Editorial, Musician, Shop", "FOR A CHAPTER: Landing, Index, Work explorer, Collection, Writing", knop "Use …", en "Change the template…" in het celpaneel | **Layout**: Intro, Focus, Split, Grid, Full. Werkt alleen op deze pagina en houdt de tegels (zelfde id's, dus morph) | Nieuw `relayoutPage(full, index, layoutId)` in compositionPages.js: zet alleen de `frame` van placements op deze pagina, op volgorde; overtollige tegels verlaten deze pagina (vervagen), ontbrekende worden lege tegels. Vormen uit compositionStarters.js (Intro = landing, Focus = vorm van Work explorer zonder gedrag, Split = vorm van Writing, Grid = 2x2 nieuw, Full = één tegel). ScapeSettings.jsx:243-265 verbergen voor de landing; HouseEditing.jsx:173-178 | Middel: niet `applyCompositionStarter` gebruiken (2.4) | M | Scape-sjablonen op de Profile page: vlag. Chapter-sjablonen met gedrag: vlag |
| H | Celgedrag: "Explore the work here" en detailcellen, slides (Collection, Musician), "Work details", index-cel, link-tegels | Een tegel is een werk, een tekst of de profielkaart. **Opens**: Nothing, The work, full screen, Page N | HouseEditing.jsx:160-172; compositionStarters.js (rollen explore, detail, swipe, details, index, tile) | Laag. Het verkennen van één groot werk was een wens; "Full" op een kopie geeft hetzelfde gevoel zonder camerapunten | S | Vlag (renderen blijft, maken niet) |
| I | Inspector "Scape": Spacing, Grid (Cell radius, Grid radius, Show grid outline, Show inner lines, Grid outline), Room (Glass plate, Parallax, Wall glow), Texture | **Style**: Background en Font. De rest vaste standaard (gap 16, glass aan, parallax en glow uit) | ScapeSettings.jsx:112-240 | Laag | S | Vlag |
| J | Menu van de Profile-kaart: "Edit", "View as visitor", "Camera points", "Rename and describe", "Choose thumbnail" | **Open**, **Publish**, **Delete draft** / **Unpublish Profile page** | StudioScapes.jsx:40-49 (voorwaarde `scape.landing`) | Laag | S | Vlag |
| K | Teksten "a landing and the chapters it opens", "Back to Scapes", "Editing your Profile page. It is saved on this device; nothing is published." | Teksten uit sectie 4 | StudioProfileRoom.jsx:11, :35; StudioVisitorPreview.jsx:46-47 | Geen | S | Weg |
| L | Twee namen per pagina (`name` en `chapter`), ladderlabels "1 · Page 1" | Eén naam | CompositionPageStrip.jsx:32-33; ScapeRoom.jsx:49 | Laag | S | Weg (valt samen met D) |

## 6. Volgorde: elke stap laat de app werken

Stap 0 (S). Vlag. Nieuw bestand src/studio/house/houseFlags.js: `export const CLASSIC = new URLSearchParams(location.search).has('classic') || localStorage.getItem('inscape:classic') === '1';`. Standaard is de eenvoudige versie aan; Kevin kan met ?classic alles terugzien.

Stap 1 (S tot M). Ruilen = plaatsen ruilen (rij B). Nieuwe test: na duplicate en swap op pagina 2 is pagina 1 onveranderd en hebben de twee cellen op pagina 2 elkaars frame. Vanaf hier werkt "Duplicate, sleep, Preview" al als bewegende bento, nog in de oude UI.

Stap 2 (S). "+" kopieert, Duplicate-knop weg, hoofdstukgrens van 12 eruit (rij A, deel van D). Test in compositionPages.test.js.

Stap 3 (S). Overgangskeuze weg, altijd morph (rij C).

Stap 4 (S). Eén lijn navigatie, ladder over alle pagina's, alleen G en Index (rij E). Index toont pagina's met naam.

Stap 5 (S tot M). Hoofdstukken worden namen (rij D en L). Paginastrip in de Studio toont nog maar: miniatuur, + Next page, ⋯ (Name this page…, Delete page). De kamer, de #link en de index werken ongewijzigd op `page.chapter`.

Stap 6 (S tot M). Profile page opruimen achter de vlag: inspector naar Background en Font (rij I), scape-sjablonen weg op de landing (deel G), kaartmenu (rij J), teksten (rij K), celgedrag verbergen (rij H).

Stap 7 (M). Layout per pagina die de tegels houdt (rij G). Test: relayout behoudt cel-id's, verandert alleen placements van die ene pagina, andere pagina's identiek.

Stap 8 (M tot L). Eén plek (rij F). Profile page opent meteen in de kamer in Edit. Paginarij, Layout, Style en Publish in de kamer. View / Edit schakelaar. Studio-canvas voor de Profile page alleen in classic. Na deze stap ziet een nieuwkomer nooit meer het Studio-canvas voor zijn profiel.

Stap 9 (S). De vier eerste-keer-hints uit sectie 4.

Stap 10 (S tot M, optioneel). "Fill the page" op een tegel (de tegel krijgt de hele pagina, de andere tegels verlaten deze pagina), en copy-on-write voor tekst in een gedeelde tegel (zelfde aanpak als `ownPageCell`, compositionPages.js:177-195).

Stap 11 (M, na een week testen). Classic-code weghalen: PageSettings, ChapterHeading, NewChapter in CompositionPageStrip.jsx; Box/Fade in ScapeRoom.jsx en de validatie in compositionPages.js; `addCompositionChapter`/`linkChapterTile`; ChapterControls.

Stappen 1 tot en met 5 samen zijn ongeveer anderhalve dag en maken het in de huidige Studio al begrijpelijk. Stap 8 is het grote stuk.

## 7. Wat ik bewust laat staan

- De profielkaart staat op pagina 1 en reist mee naar elke kopie; wie hem niet wil op pagina 2 kiest "Remove from this page" (past bij besluit 15).
- Publish, Library, Writing en de lade blijven zoals ze zijn.
- Gewone scapes (niet de Profile page) houden hun Studio, sjablonen en formats. Alles hierboven geldt alleen voor de Profile page.
- Telefoon: pagina's onder elkaar zonder morph, zoals nu.

## 8. Open vragen voor Kevin

1. Woord: "tile" of "cell" in de UI? Ik koos tile (zo heet het in bento-land en in "tiles that open your chapters").
2. Mag "Work explorer" (slepen en zoomen in één groot werk) echt weg voor de alpha, met "Full" op een kopie als vervanger?
3. Index: alleen pagina's met een naam, of alle pagina's? Ik koos alleen met naam, dan is een naam geven precies "zet dit in de inhoudsopgave".
