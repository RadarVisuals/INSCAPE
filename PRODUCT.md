# Inscape — what it is

This is the only product description. When you change the direction of the
app, update this file: rewrite what is no longer true. Don't add "this
replaces the earlier decision" paragraphs, and keep it short.

## Why

Digital art on LUKSO is stuck in standard NFT cards and drowns among
everything else. Inscape gives an artist a space of their own (an "inner
space"): a calm place to really show large works, and a studio to make new
scapes with their own assets. The layers of a work (characters,
backgrounds, line work, patterns) stay reusable, instead of one flat export.

Later: collaborating with other artists on one canvas, with LUKSO keeping
track of the origin (lineage) of every asset.

## Words

Use these words everywhere, in the buttons and in the code:

| Word | Meaning |
| --- | --- |
| **Scape** | What you make in the studio: assets, text and shapes in layers on a canvas |
| **Draft** | A scape saved locally in the browser |
| **Published** | A scape that is in the Gallery |
| **Canvas** | The surface on which you build a scape |
| **My Inscape** | The owner's home button: back to your own space |

## Parts

**Profile** — an artist's first page: a clean profile card based on the
LSP3 data of the Universal Profile. Shows identity only, no scapes.

**Gallery** — the artist's published scapes. This is the only place where
scapes appear publicly.

**Studio** (owner only) — the editor. A canvas on which you drag and arrange
assets from your library:
- *Image*: library assets on the canvas, with layers, scaling and cropping
- *Text*: typing on the canvas, also in linked text frames
- *Shape*: colour areas
- bento grids, groups and stacks, camera points, undo
- *Manage scapes*: overview of published scapes and local drafts
- *Publish*: puts a scape in the Gallery (upload to IPFS + a transaction on your profile)

**Curation / Library** — shows your full Universal Profile inventory next to
your Inscape library. You only drag what you really want to use into your
library, in folders and sections. The studio then loads only that selection.
That keeps it workable for people with thousands of NFTs.

**Keeper** — a living creature from the artist's work that lives in the
studio as an assistant. It can read metadata and respond. Idea for later:
welcoming visitors based on their LSP3 profile or the work's metadata.

**Writing** — articles on the profile, separate from scapes. An article is a
page: title, short introduction and text, with images from your library
between the text. In the Studio, Writing has its own room where you write
large and without distraction; an article never sits in a frame or on a
canvas. Published means: it is in Writing.
- Reading goes page by page: you turn long stories instead of scrolling.
- Phrases can be linked to a camera point in a work. Tap such a phrase and
  the work appears beside the text and the camera flies to that point.
- It also works the other way round: from a work in the Gallery you open the
  article beside it, and at a camera point the text turns to the phrase that
  belongs to it.

Done: the Writing room in the Studio (writing and saving locally). Still to
do: images in the text, publishing, the reading view and the links.

## Storage and publication

- Drafts live locally in the browser (IndexedDB), with offline backup and
  restore as a JSON file.
- Publishing: the scape becomes a public document on IPFS (via Pinata, only
  through our server function) and a reference in an ERC725Y key on the
  artist's Universal Profile.
- Backward compatibility is **not** needed: there are no other users yet.
  Old formats may disappear.

## Alpha

Small, closed alpha with a handful of known LUKSO people. Studio works on
desktop Chrome and Edge. See [docs/ALPHA_SUPPORT.md](docs/ALPHA_SUPPORT.md).
