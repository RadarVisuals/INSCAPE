# Werken aan Inscape

Voor iedereen die aan deze code werkt, mens of AI. Lees eerst
[PRODUCT.md](PRODUCT.md). Dat is de enige productbeschrijving.

## De eigenaar

De eigenaar is een artiest, geen developer. Leg dingen uit in gewone taal,
zeg concreet wat de volgende stap is, en neem de leiding als hij erom vraagt.
Geef een eerlijk oordeel: zeg ook wat goed is.

**Hardop denken is geen opdracht.** Als de eigenaar een idee vertelt, geef je
je eerlijke mening met de reden ("goed idee, omdat…" of "zou ik niet doen,
omdat…") en bouw je niets. Pas als hij duidelijk zegt dat je het mag doen,
bouw je het. Zeg het als je het oneens bent, ook bij een opdracht: hij heeft
iemand nodig die tegenspreekt, niet iemand die overal ja op zegt.

**GitHub is Engels.** Commitberichten, branchnamen, PR-titels en
-beschrijvingen, reviews en issues schrijf je in het Engels. Met de eigenaar
praat je gewoon Nederlands.

**Zeg het als iets uit de hand loopt**, ook als niemand ernaar vraagt: een map
die blijft groeien, een schijf die volloopt, een test die steeds traag of
wankel is, iets wat de vorige sessie heeft laten liggen.

## Hou het klein

- **Verwijderen is beter dan toevoegen.** Vervang je iets, verwijder dan het
  oude pad volledig: code, CSS, tests en imports. Laat niets "voor de
  zekerheid" staan.
- **Geen achterwaartse compatibiliteit**, tenzij de eigenaar erom vraagt.
  Geen migraties of lezers voor oude formaten.
- **Geen nieuwe documenten** zoals audits, rapporten, handoffs of plannen in
  de repo. Verandert de richting van het product, pas dan PRODUCT.md aan.
- **Geen nieuwe controlesystemen.** Geen release-kandidaten, hashes,
  procesbewaking of evidence-mappen. Tests zijn er om echte fouten te vangen.
- **Geen tijdelijke mappen of logs** in de repo. Gebruik de systeem-tempmap
  en ruim op.
- **Namen volgen het product**: Profile, Gallery, Studio, Library, Curation,
  Keeper, Writing. Hernoem wat nog een oude naam draagt als je eraan werkt.
- **Leesbare code** boven compacte code: korte functies, duidelijke namen,
  één ding per regel.

## Tests

`npm test` moet groen zijn. Schrijf een test voor wat echt pijn doet als het
breekt (opslaan, back-up, publiceren, de editor in grote lijnen), niet voor
elke pixel. Een test die faalt door timing in de test zelf, maak je
eenvoudiger of verwijder je.

## Veiligheid (niet onderhandelbaar)

- Geheimen (zoals `PINATA_JWT`) nooit in browsercode of in een `VITE_`-variabele.
- Nooit uploaden, deployen, een wallet-prompt openen, ondertekenen of een
  transactie sturen zonder expliciete toestemming van de eigenaar.
- Een publicatie of opslag pas "gelukt" noemen als ze bevestigd is.

## LUKSO

Lees [docs/LUKSO.md](docs/LUKSO.md) voor je iets doet met profielen, assets of
publicatie. Houd vooral maker, uitgever, houder en controller van een asset
uit elkaar: die betekenen elk iets anders.
