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

| Map | Inhoud |
| --- | --- |
| `src/` | De app zelf (React) |
| `netlify/` | Serverfuncties: veilig uploaden naar IPFS via Pinata |
| `public/` | Lettertypes en vaste afbeeldingen |
| `docs/` | Deploy-instructies, LUKSO-regels en alpha-support |
| `scripts/` | Build-hulpjes |
| `browser-tests/` | Tests die de app in een echte browser bedienen |

## Online zetten

Zie [docs/DEPLOY.md](docs/DEPLOY.md).
