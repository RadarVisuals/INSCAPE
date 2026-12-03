# Inscape — wat het is

Dit is de enige productbeschrijving. Verander je iets aan de richting van de
app, pas dan dit bestand aan: herschrijf wat niet meer klopt. Voeg geen
"dit vervangt de eerdere beslissing"-alinea's toe en hou het kort.

## Waarom

Digitale kunst op LUKSO zit vast in standaard NFT-kaartjes en verdrinkt tussen
al de rest. Inscape geeft een artiest een eigen ruimte ("innerlijke ruimte"):
een rustige plek om grote werken echt te tonen, en een studio om met de eigen
assets nieuwe scapes te maken. De lagen van een werk (personages,
achtergronden, lijnwerk, patronen) blijven herbruikbaar, in plaats van één
platte export.

Later: samenwerken met andere artiesten op één canvas, waarbij LUKSO de
herkomst (lineage) van elk asset bijhoudt.

## Woorden

Gebruik deze woorden overal, in de knoppen en in de code:

| Woord | Betekenis |
| --- | --- |
| **Scape** | Wat je maakt in de studio: assets, tekst en vlakken in lagen op een canvas |
| **Draft** | Een scape die lokaal in de browser opgeslagen is |
| **Published** | Een scape die in de Gallery staat |
| **Canvas** | Het werkvlak waarop je een scape bouwt |
| **My Inscape** | De home-knop van de eigenaar: terug naar je eigen ruimte |

## Onderdelen

**Profile** — de eerste pagina van een artiest: een propere profielkaart op
basis van de LSP3-gegevens van het Universal Profile. Toont enkel identiteit,
geen scapes.

**Gallery** — de gepubliceerde scapes van de artiest. Dit is de enige plek
waar scapes publiek verschijnen.

**Studio** (enkel voor de eigenaar) — de editor. Een canvas waarop je assets
uit je library sleept en schikt:
- *Image*: assets uit de library op het canvas, met lagen, verschalen en bijsnijden
- *Text*: typen op het canvas, ook in gekoppelde tekstkaders
- *Shape*: kleurvlakken
- bento-grids, groepen en stacks, camerapunten, ongedaan maken
- *Manage scapes*: overzicht van gepubliceerde scapes en lokale drafts
- *Publish*: zet een scape in de Gallery (upload naar IPFS + transactie op je profiel)

**Curation / Library** — toont je volledige Universal Profile-inventaris naast
je Inscape-library. Je sleept enkel wat je echt wil gebruiken naar je library,
in mappen en secties. De studio laadt daarna alleen die selectie. Zo blijft het
werkbaar voor wie duizenden NFT's heeft.

**Keeper** — een levend wezen uit het werk van de artiest dat als assistent in
de studio leeft. Kan metadata lezen en reageren. Idee voor later: bezoekers
onthalen op basis van hun LSP3-profiel of de metadata van het werk.

**Writing** — artikels op het profiel, los van scapes. Een artikel is een
blad: titel, korte inleiding en tekst, met afbeeldingen uit je library tussen
de tekst. In de Studio heeft Writing een eigen ruimte waar je groot en zonder
afleiding schrijft; een artikel zit nooit in een kader of op een canvas.
Gepubliceerd betekent: het staat in Writing.
- Lezen gaat per blad: lange verhalen sla je om in plaats van te scrollen.
- Zinnen kunnen aan een camerapunt in een werk gekoppeld zijn. Tik je op zo'n
  zin, dan komt het werk naast de tekst en vliegt de camera naar dat punt.
- Het werkt ook omgekeerd: vanuit een werk in de Gallery open je het artikel
  ernaast, en bij een camerapunt slaat de tekst om naar de zin die erbij hoort.

Klaar: de Writing-ruimte in de Studio (schrijven en lokaal bewaren). Nog te
doen: afbeeldingen in de tekst, publiceren, de leesweergave en de koppelingen.

## Opslag en publicatie

- Drafts staan lokaal in de browser (IndexedDB), met offline back-up en
  herstel als JSON-bestand.
- Publiceren: de scape wordt een publiek document op IPFS (via Pinata,
  enkel via onze serverfunctie) en een verwijzing in een ERC725Y-key op het
  Universal Profile van de artiest.
- Achterwaartse compatibiliteit is **niet** nodig: er zijn nog geen andere
  gebruikers. Oude formaten mogen verdwijnen.

## Alpha

Kleine, gesloten alpha met een handvol bekende LUKSO-mensen. Studio werkt op
desktop Chrome en Edge. Zie [docs/ALPHA_SUPPORT.md](docs/ALPHA_SUPPORT.md).
