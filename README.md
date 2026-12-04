# Inscape

Inscape is een plek op LUKSO Universal Profiles waar artiesten hun werk tonen
en ermee componeren. Je bezoekt een artiest via `naam.inscape.id` en ziet daar
zijn profiel, zijn gallery en (als eigenaar) zijn studio.

Wat de app doet staat in [PRODUCT.md](PRODUCT.md).
Regels voor wie (mens of AI) aan de code werkt staan in [AGENTS.md](AGENTS.md).

## Starten

Vereist: Node 24 (zie `.node-version`).

```bash
npm install
npm run dev        # lokale ontwikkelserver
npm test           # snelle tests
npm run build      # productiebuild in dist/
```

## Waar staat wat

```
src/
  app/          App, navigatie, menu's, thema, alpha-support
  profile/      profielkaart en profielpagina
  gallery/      gepubliceerde scapes bekijken
  studio/
    editor/     de canvas-editor
    saving/     opslaan, ongedaan maken, back-up, lokale drafts
    composition/  image/  text/  shape/  colour/
  library/      library, curation en de asset-browser
  artwork/      kunstwerken tekenen (SVG, rasters)
  publication/  publiceren naar IPFS en het Universal Profile
  keeper/       Keeper en zijn signalen
  wallet/       inloggen met je Universal Profile
  signIn/       het inlogscherm
  ui/           gedeelde knoppen, iconen en vensters
  types/        typebeschrijvingen voor de editor
netlify/        serverfuncties: veilig uploaden naar IPFS via Pinata
public/         lettertypes en vaste afbeeldingen
docs/           deployen, LUKSO-regels, alpha-support
scripts/        build-hulpjes
```

## Online zetten

Zie [docs/DEPLOY.md](docs/DEPLOY.md).
