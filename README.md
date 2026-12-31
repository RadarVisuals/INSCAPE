# Inscape

Inscape is a place on LUKSO Universal Profiles where artists show their work
and compose with it. You visit an artist at `name.inscape.id` and see their
profile, their gallery and (as the owner) their studio.

What the app does is in [PRODUCT.md](PRODUCT.md).
Rules for whoever (human or AI) works on the code are in [AGENTS.md](AGENTS.md).

## Getting started

Requires: Node 24 (see `.node-version`).

```bash
npm install
npm run dev        # local development server
npm test           # fast tests
npm run test:browser  # builds, then uses Inscape in Chrome with a pretend wallet
                      # BROWSER=webkit or BROWSER=firefox uses another browser, once installed:
                      # npx playwright-core install webkit firefox
npm run build      # production build in dist/
```

## Where things are

```
src/
  app/          App, navigation, menus, theme, alpha support
  profile/      profile card and profile page
  gallery/      viewing published scapes
  studio/
    editor/     the canvas editor
    saving/     saving, undo, backup, local drafts
    composition/  image/  text/  shape/  colour/
  library/      library, curation and the asset browser
  writing/      writing and reading articles
  canvas/       moving and zooming over a canvas, shared by Studio and Gallery
  artwork/      drawing artworks (SVG, rasters)
  publication/  publishing to IPFS and the Universal Profile
  keeper/       Keeper and its signals
  wallet/       signing in with your Universal Profile
  signIn/       the sign-in screen
  ui/           shared buttons, icons and dialogs
  types/        type descriptions for the editor
netlify/        server functions: safe upload to IPFS via Pinata
public/         fonts and fixed images
docs/           deploying, LUKSO rules, alpha support
scripts/        build helpers
browser-tests/  using Inscape in a real browser; world/ stands in for LUKSO,
                IPFS and the wallet, so nothing is ever published
```

## Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md).
