# Nieuwkomer: een mooie profielpagina met morph bouwen zonder uitleg

Rol: iemand die niets weet en in de development studio (http://localhost:5190/development/owner/studio, branch feat/inscape-huis, commit 0562c7a) een profielpagina probeert te maken. Alles met Playwright, 1600x1000, deviceScaleFactor 1. Alle 134 screenshots staan in /home/user/swarm/nieuwkomer/ (genummerd in volgorde). De 15 duidelijkste staan in /mnt/project-files/bento-paginering/swarm/nieuwkomer-shots/ (hieronder "shots/NN").

Kort oordeel: de landing en een hoofdstuk vullen lukt, met moeite. Een morph waarin een cel verschuift EN een ander werk wordt lukt in de Studio NIET (dood spoor met foutmelding). Het lukt wel in Preview > Edit met de lade, maar die weg vind je alleen als je weet dat hij bestaat. Een nieuwkomer haalt "mooie pagina met morph in 3 minuten" nu niet. Ik had ongeveer 25 minuten en zo'n 70 klikken nodig, plus code lezen om te snappen waarom pijltjes "niet werkten".

## Stap voor stap

### 0. Binnenkomen (shot 001-003)
- Verwacht: iets met "profiel". Kreeg: "SCAPE 1", een leeg canvas met twee losse werkjes en rechts een paneel "Scape" met Format/Size/Page/Texture/Font en twee rijen templates: "Templates" en "FOR A CHAPTER".
- Geraden: dat "Landing" onder "FOR A CHAPTER" mijn profielpagina is. Klik op de template doet niets zichtbaars; je moet daarna onderaan "Use Landing" vinden (2 klikken, knop zit bijna onder de vouw).
- Gevolg: Scape 1 kreeg een landing met hoofdstukbalk, maar dat is NIET je profielpagina. Dit is een valkuil: dezelfde templates staan in elke scape.
- Onduidelijk: "Scape", "FOR A CHAPTER" (er bestaat nog geen hoofdstuk), "All scapes".

### 1. Landing met profielkaart en twee tegels (shot 004-012, shots/01)
- Route: "All scapes" > tab heet daar ineens "Profile" (niet "Scapes") > "Make your Profile page". 2 klikken, maar je moet weten dat het onder "All scapes" zit.
- De landing staat meteen klaar. Goed. Maar:
  - De "profielkaart" is in de editor alleen het adres "0x1111...1111" in grote letters, geen kaart, geen foto. In Preview staat er ineens "RADAR VISUALS". Twee verschillende waarheden (shots/01 vs shots/07).
  - Lege cellen tonen "+ Add a work" / "+ Add text or an article". Dat werkt prima: klik, bibliotheek opent, klik werk, klaar. 2 klikken per tegel.
  - Daarna zit je in "Editing contents · Chapter tile 1 / Back to cells". Escape helpt niet, je moet "Back to cells" klikken. Inspector heet nu "Image · Image".
  - De tekstcel plakt een tekstvak van 560x160 midden-boven in de cel, niet de cel gevuld.
  - Het bibliotheekpaneel valt over de paginastrip en de profielkaart heen.
- Totaal: ongeveer 10 klikken. Resultaat: oké, niet mooi (veel lege donkere vlakken, kaart zonder kaart).

### 2. Hoofdstuk met één groot verkenbaar werk en twee detailcellen (shot 013-022, shots/02-04)
- "Chapter" geeft een menuutje: Index / Work explorer / Collection / Writing / Empty. Goed, 2 klikken.
- Visueel kapot: de cellen van Work explorer zijn onzichtbaar (zelfde kleur als de pagina, geen rand). Je ziet alleen losse "+ Add a work" knoppen zweven (shots/02). Hoofdstuknaam in de strip is afgekapt: "WORK EXPLOR".
- Het grote werk vullen: 2 klikken. Het werk staat onderaan links in de cel, met een grote lege bovenkant.
- Detailcellen: de template belooft "details that turn the work to them". Maar de detailcel vraagt gewoon "+ Add a work". Ik koos hetzelfde werk: je krijgt een verkleinde kopie van het HELE werk, geen detail (shots/03). Nergens kun je aanwijzen welk stuk van het werk een detail is. Dood spoor.
- Ik zocht in de celinspector: "Shows" heeft een optie "Work details". Dat bleek de titel/collectie/beschrijving als tekst over het plaatje te zetten (shots/04). Dus "Detail 1" (cel), "details" (camera) en "Work details" (metadata) betekenen drie verschillende dingen.
- In Preview doet klikken op een detailcel wel iets ("Show this detail in the work"), maar omdat het detail het hele werk is, beweegt het grote werk een paar pixels en verschijnt een reset-knopje. Een nieuwkomer denkt: kapot.
- Detail 3 die ik leeg liet: in de editor "+ Add a work", in Preview een leeg donker vak voor de bezoeker.
- Totaal: ongeveer 12 klikken, plus 6 klikken zoeken naar "hoe maak ik een detail" zonder resultaat.

### 3. Morph: een cel verschuift EN wordt een ander werk (shot 024-047, shots/05, 06, 09, 13)
- Hoe weet je dat je moet dupliceren? Alleen via de tooltip van een icoontje dat pas bij hover op de miniatuur verschijnt: "Duplicate this page: move cells on the copy to make the transition". Zonder hover vind je dit niet.
- Na dupliceren: knop "Start a chapter here" valt over de "+" voor een nieuwe pagina heen, tekst "here" en "+" overlappen (shots/05).
- Cel verslepen naar een andere plek: werkt, cellen ruilen (1 sleep). Goed.
- Ander werk in die verschoven cel: DOOD SPOOR in de Studio.
  - Klik op het plaatje in een geselecteerde cel doet niets. Je moet tab "Contents" > "Select contents" > "Replace image". 4 klikken om erbij te komen.
  - Werk kiezen geeft: "Artwork could not be placed here." in de bibliotheek, en "Image was not saved. Your saved work is unchanged; try the edit again." bij het plaatje. Bovenin: "Changes need attention", klikken daarop doet niets (shots/06).
  - Slepen uit de bibliotheek: "This element cannot accept artwork here."
  - Getest: Replace werkt wel op de landing en in een hoofdstuk met 1 pagina. Het faalt op ELKE cel die op twee pagina's staat, ook op de originele pagina 2, niet alleen op de kopie. Herhaald in een tweede hoofdstuk (Writing, pagina 4 > 5): zelfde fout.
  - Oorzaak vermoedelijk: duplicateCompositionPage kopieert alleen placements, de cel en het plaatje zijn gedeeld (src/studio/composition/compositionPages.js:347-353); de Studio-replace weigert dan (src/studio/image/ImageWindows.jsx:138, imageModuleSession.js:70-77).
- Wel gelukt via Preview > Edit (zie stap 7): werk uit de lade op de verschoven cel slepen. Pagina 2 bleef onveranderd, pagina 3 kreeg het nieuwe werk, en de morph schuift de cel en crossfadet van het ene naar het andere werk (shots/13). Dat is precies het effect dat je wilt.
- Morph zelf ziet er halverwege rommelig uit: het bewegende werk wordt afgeknipt tot een dun reepje (alleen de onderkant zichtbaar), en lege celvlakken schuiven als losse grijze rechthoeken door elkaar (shots/09, crop in /home/user/swarm/nieuwkomer/crop-morph-squash.png). Met ander werk steekt het nieuwe werk even buiten de celgrens.
- Totaal: ongeveer 25 klikken in de Studio zonder resultaat, daarna 5 acties in Edit met resultaat.

### 4. Tegel opent hoofdstuk (shot 023, 048-054, shots/07, 08)
- Verrassing: tegel 1 opende al automatisch "Work explorer" ("Opens" in de celinspector). 0 klikken. Goed bedacht.
- Maar onzichtbaar: op het canvas staat nergens dat deze tegel iets opent of welk hoofdstuk. In Preview hebben de tegels geen titel (shots/07).
- De tegel toont een ander werk dan het hoofdstuk (ik had er willekeurig iets in gezet; de app vult de tegel niet met het hoofdwerk van het hoofdstuk).
- Overgang tegel > hoofdstuk is geen morph: de landing dimt naar donker en het hoofdstuk verschijnt (shots/08). Dus de mooiste overgang (tegel groeit uit tot hoofdstuk) gebeurt niet.

### 5. Preview en lopen met pijltjes (shot 055-085, shots/10)
- Verwacht (en zo staat het in de brief): rechts/omlaag = volgende pagina over hoofdstukken heen. Werkelijk:
  - Pijl rechts/links = volgend/vorig HOOFDSTUK. Pijl omlaag/omhoog = pagina BINNEN het hoofdstuk (src/profile/ScapeRoom.jsx:232-240).
  - Op de landing doet pijl omlaag en scrollen dus niets (1 pagina). Ik dacht dat het stuk was.
  - Vanaf pagina 2 sprong pijl rechts naar Writing en sloeg mijn morph-pagina 3 over (shots/10). Pijl links vanaf pagina 5 ging naar pagina 2, niet naar 4.
  - De knopjes rechts heten ook "Previous chapter" / "Next chapter".
- De "ladder" links is twee streepjes zonder tekst; niet te snappen dat dit pagina's zijn.
- Scrollwiel boven een ingezoomd werk draait de pagina om en zet de zoom terug; het reset-icoontje blijft dan staan.
- Ctrl+wiel zoomt, slepen pant: werkt goed.
- Tekstcel met 1 zin krijgt toch een "..." (Read full text).
- Bovenin Preview staat "Back to editing" EN "Edit". Twee knoppen, elk een andere editor. Mijn eerste klik op "Edit" ging per ongeluk naar "Back to editing" omdat dat woord erin zit; als mens snap je het verschil ook niet.

### 6. Index en G-overzicht (shot 092-101, shots/11)
- G: drie kaartjes met hoofdstukken, rustig, werkt (1 toets, 1 klik). Maar de titels zijn de templatenamen "Work explorer" en "Writing", omdat je nergens gevraagd wordt je hoofdstuk een naam te geven. Een bezoeker ziet dus "Work explorer" als titel (shots/11).
- Lijst-icoon "Index": klein popupje naast de knoppenbalk met "01 Landing / 02 Work explorer / 03 Writing". Werkt. Geen hapering gemeten in headless (max frame 33 ms), maar headless zegt weinig over Kevins stotter.
- Er zijn nu vier manieren om "alle hoofdstukken" te zien: ladder, G-overzicht, Index-popup en de Index-template. Dat is te veel.

### 7. Preview > Edit met de lade (shot 102-113, shots/12, 13)
- Dit is de beste plek van de hele app: de echte pagina, een lade onderaan met je werken, één zin uitleg ("Drag onto a cell to put it there. Drag a cell onto another to swap them. Click a cell for more."), "Done" rechtsboven. Slepen werkte meteen, ook op een gedeelde cel.
- Maar:
  - "Back to editing" staat er nog steeds linksboven, terwijl je al aan het editen bent.
  - De lade toont alleen plaatjes, geen namen (commit 0562c7a zegt "picture and name"; namen zag ik niet, alleen een title-attribuut).
  - "Click a cell for more": klikken op een cel deed niets zichtbaars.
  - Tijdens slepen licht de doelcel niet op.
  - Je kunt hier geen pagina toevoegen of dupliceren, dus voor een morph moet je toch eerst naar de Studio.

### 8. Telefoon 390x844 als bezoeker (shot 114-129, shots/14)
- Niet te testen. Er is in dev alleen de studio-route (src/main.jsx:20-29). Op 390 breed zie je "Studio works on a larger screen" (shots/14), ook in Preview.
- Viewport wisselen gooit je uit Preview terug in de editor.
- 844x390 (telefoon liggend) in Preview: alles wordt één lange kolom van 438 px breed met cellen onder elkaar, header kost 52 px. Eerste scherm toont alleen "RADAR VISUALS" in een vak. Bento en morph zijn weg. Lege cellen worden lege vakken.
- Na terug naar 1600x1000 bleef het editor-canvas helemaal LEEG, ook na pagina klikken, Shift+1 en opnieuw resizen (shots/15). Een gebruiker die zijn venster verkleint of zijn tablet draait, ziet zijn werk verdwijnen.

### Extra valkuil
- Het "x" naast een hoofdstuknaam betekent "Join this chapter to the one before it". Iedereen leest x als "verwijderen". Ik klikte het en Writing verdween in Work explorer. Ctrl+Z herstelde het.
- Paginaminiaturen in de strip tonen alleen grijze vlakken, nooit de werken. Je kunt pagina 2 en 3 niet uit elkaar houden.
- Pagina 1 van de landing heeft ook een "Morph / Box / Fade" keuze en "Auto ms". Waarheen morpht de eerste pagina?

## Woorden die niet werken (letterlijk)
- "Scape", "All scapes", "SCAPE 1" naast "PROFILE PAGE" en tab "Profile".
- "FOR A CHAPTER" (templates) terwijl er nog geen hoofdstuk is.
- "Chapter" (knop), "Start a chapter here", "Join chapter ... to the one before", "Name of the opening chapter".
- "Duplicate this page: move cells on the copy to make the transition" (alleen in tooltip).
- "Morph / Box / Fade", "Auto ms", "Transition into this page".
- "Editing contents · Chapter tile 1", "Back to cells", "Back to cell", "Select contents", "Contents".
- "Shows: Work / Work details / Profile picture / Profile text / Elsewhere / Chapter index".
- "Opens: Nothing / Explore the work here / The work, whole".
- "Detail 1/2/3" vs "Work details" vs "Show this detail in the work".
- "Cell slides", "Add slide", "Link swiping with", "Layers in this cell".
- "Room: Glass plate / Parallax / Wall glow", "Depth".
- "Back to editing" vs "Edit" vs "Done".
- "All chapters (G)", "Index", "Previous chapter", "Next chapter".
- "Changes need attention" (klikbaar, doet niets).
- "Image was not saved. Your saved work is unchanged; try the edit again." / "Artwork could not be placed here." / "This element cannot accept artwork here."

## Klikken per doel (ongeveer)
| Doel | Klikken | Gelukt? |
|---|---|---|
| Profielpagina vinden | 2 (na 4 verkeerde in Scape 1) | ja |
| Landing met kaart en 2 tegels | 10 | ja, kaart is geen kaart |
| Hoofdstuk met groot werk + 2 details | 12 + 6 zoeken | half: details zijn kopieen, geen details |
| Morph met ander werk | 25 in Studio (faalt), 5 in Edit | alleen via Edit |
| Tegel opent hoofdstuk | 0 | ja, maar onzichtbaar en geen morph |
| Preview + pijltjes | 8 toetsen | verwarrend, pagina's overgeslagen |
| Index + G | 3 | ja |
| Edit met lade | 3 | ja, beste deel |
| Telefoon 390x844 | n.v.t. | niet te testen |

## Het simpelste pad (voorstel)

Doel: in 3 minuten, zonder uitleg, een mooie pagina met een morph. Daarvoor moet bijna alles weg wat je nu ziet.

### Eén plek: de echte pagina met de lade
- Maak Preview > Edit DE editor voor de profielpagina. Je opent je profiel en je staat al in die modus. Geen Studio-canvas, geen inspector, geen "Back to editing".
- Bovenin alleen: naam van je profiel, "Klaar" (of "Bekijk als bezoeker"), "Publiceer".
- Onderaan de lade met werken (met naam), zoals nu.

### Concepten die weg kunnen
- Scape vs Profile page: voor de profielpagina weg. "All scapes" niet als ingang gebruiken.
- Templates-rijen "Templates" en "FOR A CHAPTER": weg uit het profiel. Kies een vorm bij het maken van een hoofdstuk, verder nergens.
- Morph / Box / Fade en ms per pagina: weg. Altijd morph als dezelfde cel op beide pagina's staat, anders crossfade. Duur automatisch.
- "Join chapter", "Start a chapter here", "Name of the opening chapter": weg. De landing heet gewoon "Start".
- Cell slides, Link swiping, Layers in this cell, Depth, Glass plate, Parallax, Wall glow, Grid outline, Inner lines, Cell radius, Grid radius: weg uit het profiel (of achter één "Stijl" knop).
- "Shows: ..." en "Opens: ..." dropdowns: weg. Een tegel op de landing opent altijd een hoofdstuk; een groot werk in een hoofdstuk is altijd verkenbaar.
- Vier lijsten van hoofdstukken (ladder, G, Index-popup, Index-template): houd er één (G-overzicht), de rest weg.

### Woorden die anders moeten
- "Chapter" -> "Nieuw hoofdstuk" en direct vragen: "Hoe heet dit hoofdstuk?" (nooit de templatenaam als titel laten staan).
- "Duplicate page" -> knop "+ Volgende stap" onder de pagina: maakt een kopie en zegt in één regel "Versleep of vervang iets. Bezoekers zien het bewegen."
- "Detail 1/2/3" -> "Uitsnede". Bij een lege uitsnede: "Sleep over het grote werk om een stuk te kiezen". Nooit de bibliotheek openen.
- "Work details" -> "Titel en verhaal".
- "x" bij hoofdstuk -> prullenbak met "Verwijder hoofdstuk", of helemaal weg.
- "Back to editing" / "Edit" / "Done" -> één knop: "Bewerk" en in bewerkmodus "Klaar".

### Navigatie
- Eén lijn zoals de brief belooft: rechts, omlaag, scroll = volgende pagina, ook over hoofdstukken heen. Links/omhoog = terug. Nu is rechts = hoofdstuk en omlaag = pagina (ScapeRoom.jsx:232-240); dat slaat morph-pagina's over en op de landing gebeurt er bij scrollen niets.
- Ladder links met paginanummers of weg.

### Het 3-minuten-pad
1. Open profiel. Landing staat er, al gevuld met naam, foto en je 2 nieuwste werken op de tegels (de tegels vragen "Welk hoofdstuk?" en maken het meteen).
2. Klik een tegel. Hoofdstuk opent met het werk van de tegel als groot werk (de tegel groeit uit tot het grote werk: dat is je eerste morph, gratis).
3. Klik "+ Volgende stap". Sleep een ander werk uit de lade op een cel, of sleep een cel naar een andere plek.
4. Druk pijl rechts: je ziet de morph. Klaar.

### Wat eerst gerepareerd moet worden als je dit pad wilt
1. Vervangen van een werk op een gedeelde cel in de Studio faalt (shots/06). Of de Studio-weg weghalen, of dezelfde copy-on-write gebruiken als de lade.
2. Pijltjes en scroll als één lijn (ScapeRoom.jsx:232-240).
3. Tegel naar hoofdstuk als echte morph (nu fade door donker, shots/08).
4. Detail = uitsnede van het werk, niet een kopie (shots/03).
5. Morph halverwege: bewegend werk niet afknippen, lege cellen niet als losse vakken laten schuiven (shots/09).
6. Leeg canvas na venster-resize (shots/15).
7. Lege cellen nooit als leeg vak aan bezoekers tonen.
8. Profielkaart toont in de editor het adres, in Preview de naam (shots/01 vs 07).

Scripts: /home/user/swarm/nieuwkomer/driver.cjs (blijvende Playwright-sessie via HTTP, omdat niets een reload overleeft) en run.sh.
