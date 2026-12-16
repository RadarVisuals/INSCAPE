# Besluiten: bento-pagina's, morph en de kamer

Stand op 16 december 2026, na de vragenronde met Kevin. Prototype: https://claude.ai/artifact/GyBCnFHouTkkW6TPEoYHhF
Achtergrond: "Bento (bento.page) als referentie voor Inscape" (https://claude.ai/artifact/2GaMZQLbCzgxv3SbXGmnZL)

## Beslist
1. Elke bento-pagina is vast 1600×1000 (onzichtbaar raster). Format-keuze en vrije B/H verdwijnen.
2. Pagina's horen bij een scape. Een scape is een verzameling cellen met content in de kamer.
3. 16 cellen per pagina, maximaal 12 pagina's.
5. Telefoon: pagina's onder elkaar, zonder morph.
6. Geen migratie nodig: er zijn nog geen bestaande scapes.
7. Een paginastrip met + tussen de pagina's vervangt de + knopjes aan de rand van het grid.
8. De swipe-pagina's binnen een cel heten "Slides". "Pagina" is alleen de bento-pagina.
9. Overgangen maak je door een pagina te dupliceren en cellen te verschuiven, niet met keyframes.
10. Editor: pagina's onder elkaar als artboards. De overgang speelt in preview en voor bezoekers.
11. Morph is de standaard. Per pagina: Morph, Doos of Fade, plus optioneel een duur. Geen easing per cel.
12. Beelden worden bijgesneden, nooit uitgerekt: de lichte versie (transform + tegen-schaal, elk frame "cover" voor het kader van dat moment).
13. De kamer is altijd zichtbaar, diepte per cel mag. Parallax en gloed zijn opties per scape, standaard uit. De glazen plaat is voorlopig een optie (aan/uit).
14. Cellen kunnen linken naar een pagina (morph) of naar "open werk".
15. De founder card staat op pagina 1. Op andere pagina's alleen als je hem laat staan (dan blijft hij staan). Hij is uit te zetten.
16. Motion for React is de motor voor overgangen en morph, en alleen daarvoor.
- Prestaties: elke overgang moet 60 fps halen op een gemiddelde telefoon. Lukt dat niet, dan wordt het een fade. Meten bij de bouw.

- 4. Tekstgrootte: standaard 28px in bento-cellen blijft. Het minimum in bento-cellen gaat van 8 naar 20px (bijschriften 18px). Gepagineerd met morph alleen vanaf ~65% schaal (laptop, desktop, tablet liggend), anders gestapeld. Geen tekstminimum meer bij het schalen.

## Later
17. Kaarten: een cel die andere cellen bijeenhoudt (geneste bento) en als één geheel morpht. Pas nadat pagina's en morph werken.

- Een overgang van de kamer naar een three.js-ruimte, als speciaal paginatype.

## Richting: profiel als bento (gesprek 16 december, nog niets gebouwd)
Kevin wil eerst alles uitdenken. Dit is wat er nu ligt:
- Het profiel is één bento. De landingspagina hoeft geen index te zijn: het kan een volledige "wie ben ik" pagina zijn (profielkaart, lore, interesses), met tegels die naar de rest leiden.
- Alles kan een tegel zijn: Writing, een indexlijst van werken, collecties, te koop / te minten, "wil ik traden", mini-apps, externe links, een foto of tekst zonder hoofdstuk erachter.
- Een tegel kan een hoofdstuk openen. Een hoofdstuk start vanuit een presentatiesjabloon per soort inhoud (werkverkenner met groot werk en detailcellen, carrousel met grote cel en metadata, genre, sectie).
- Een hoofdstuk heeft standaard één pagina. Wie wil, voegt er pagina's bij (bv. meer werken in dezelfde categorie).
- Twee soorten "volgende": volgende binnen de reeks van dit hoofdstuk, en volgende punt op de index.
- Een detailcel klikken laat de camera in het grote werk naar dat punt bewegen. Geen cellen die groeien.
- Sjabloon wisselen houdt de inhoud: sjablonen hebben vaste plekken (tegel 1, tegel 2 ...), en de inhoud volgt die plek naar het nieuwe sjabloon.
- Het woord "Gallery" en het desktop-idee verdwijnen: de pagina zelf is de navigatie. Er kan een klein vast menu blijven (bv. terug naar index).
- Vrij canvas valt weg voor de alpha. Later mogelijk terug, eventueel als cel. De editortools blijven nodig voor cellen.
- Open: de rest van Kevins antwoorden (vragen 6 tot 9), mobiel, overzichtsgebaar, wat met de Gallery-commit in PR 64.

### Aanvulling 16 december, 18u
- Inscape draait om tonen eerst, maken later. Niet iedereen wil creëren; velen willen gewoon goed tentoonstellen. De volledige vrije editor komt later.
- Kernflow: Curation (kiezen uit je UP-inventory, autosave, blijft) → een losgekoppelde Library/inventory → slepen op de vakken van sjablonen, rechtstreeks op je eigen pagina. Writing vult de Library met artikels.
- De Studio wordt veel eenvoudiger: in essentie twee zijbalken rond je pagina.
- Camerapunten maak je in de cel zelf. Hoe minder apart, hoe beter.
- Bezoeker mag vrij slepen en zoomen in het grote werk, zoals de huidige gallery viewer.
- Tekst: allebei. Tekst in de cel (typografie kan deel van het werk zijn) en een artikel uit Writing ernaast.
- QR / link kan meteen naar een hoofdstuk.
- Later: samenwerken met anderen.

### Aanvulling 16 december, 18u10
- Alleen NFT's uit je Universal Profile (via Curation) plus artikels uit Writing. Geen eigen uploads: wie iets wil tonen, mint het eerst (bv. een LSP8-collectie). Dat geeft herkomst en metadata, en geen opslag op Inscape's IPFS.
- Bewerken op de pagina zelf eerst uitproberen náást de bestaande Studio. De Studio blijft tot bewezen is dat het werkt.
- Sjablonen maken alleen wij. Eigen sjablonen (eventueel te koop) later.
- Nieuw profiel krijgt meteen een startpagina.
- Eén knop "publiceer". Wat op je pagina staat is gepubliceerd; geen apart drafts/gallery-menu nodig. Drafts (zoals artikels) leven in de Library.
- Bewerken alleen op de computer voor de alpha.
