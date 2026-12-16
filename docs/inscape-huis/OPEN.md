# Inscape huis: what is ready to merge and what is still open (16 Dec, late)

Four checkers ran against 0562c7a (real browser, CPU throttled 1x and 4x, dev and production build).
Full reports (Dutch) are in this folder: swarm-perf.md, swarm-codecheck.md, swarm-nieuwkomer.md, swarm-schrappen.md.

## Ready: branch `fix/huis-perf-en-fouten` (one commit, 125f1a8, on top of d52cbf5)
Lint clean, 1630 tests pass, production build passes, walked through in a real browser with a recording.
Merge it into feat/inscape-huis (fast-forward if nothing moved).
- Pages that share no cell turn as one layer (sink and rise) instead of measuring and animating every cell; pages that share a cell still morph. This removes most of the 50-180 ms stall before the first moving frame on a jump (measured at 4x CPU).
- The explorer keeps its work through a morph: `key={morph?.key}` on CompositionCellExplorer rebuilt it every step, so the big work vanished in frame 1.
- No backdrop blur behind the G overview (18-22 frames per 1.2 s became 64-71).
- VisitorLightField holds still while a room covers it (it kept drawing 24 fps under an opaque room).
- `#100%` in the address no longer crashes the page (decodeURIComponent threw in a useState initializer).
- Chapter addresses never collide (Work, Work, Work 2).
- Escape closes the index or overview only, not the whole preview.
- Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y work in Edit mode.

## Still open, in the order I would do them
### Looks broken to a newcomer
1. Studio: "Replace image" on a cell that is on two pages fails ("Image was not saved...", "Artwork could not be placed here."), also on the original page (ImageWindows.jsx:138, imageModuleSession.js:70-77). The same edit works through Preview > Edit. Verify on the newest commit.
2. Swap in Edit trades contents, not places (houseEdits.js swapCellContents). On a copied page the two tiles should trade frames on that page, so visitors see them glide past each other.
3. Morph halfway looks messy: the moving work is cut to a thin strip and empty cell backgrounds slide as loose grey boxes (swarm nieuwkomer shot 09, crop-morph-squash.png).
4. Detail cells are not details: there is no way to pick a part of the work; they show the whole work small. Simplest: in Edit, drag a box over the big work to make a detail; store it as fractions (0..1) of the work.
5. A tile opening a chapter is a turn, not a morph. Let the clicked tile's work travel into the chapter's big cell (only that one thing travels).
6. Editor: Work explorer cells are invisible (only floating "+ Add a work"); page thumbnails never show works; the index cell runs entries together ("01Landing02Work explorer"); the Index thumbnail in the G overview shows placeholder chapter names.
7. Resizing the window kicks you out of Preview and can leave the editor canvas blank.
8. Preview can open in the middle of the house from a stale #hash; the Studio URL keeps #index after Preview closes.
9. Verify the newest `ownPageCell` against probes B and probe2 in swarm-codecheck.md (text, slides, the "Work details" cell on the copy).

### Still costs frames
10. Hovering a name in the index tile mounts a full live page each time (ChapterIndexTile.jsx:177-183): single frames of 150-183 ms. Use a still thumbnail.
11. The G overview mounts full pages (ScapeRoomOverview.jsx:153-158). Use thumbnails.
12. The profile card re-measures up to 28 layouts on every mount (profileTileFit.js:60-86, about 33 ms at 4x). A cache must include font state.
13. SVG works are iframes that start cold on every page visit and are skipped by preloading (ImageArtwork.jsx:242). Show a still during motion. Needs an SVG sample in the dev fixtures to measure; all seven samples are webp.
14. About three Motion layout nodes per cell; fewer would remove the last 50-140 ms stall at 4x.

### Make it obvious (from swarm-schrappen.md, steps that each leave the app working)
15. Open the Profile page straight into the room in Edit: one View | Edit switch instead of Studio, Preview and Edit.
16. Chapters become an optional page name ("Name this page..."); the index lists named pages.
17. Templates become "Layout" applied to the current page, keeping the same tiles (a new relayoutPage; not applyCompositionStarter, which empties cells).
18. Say "tile" everywhere a visitor or owner reads it.
19. Four first-run hints, one at a time, with "Got it".

## For Kevin to decide
- "Tile" or "cell" as the word.
- Keep the Work explorer in the alpha, or bring it back after the basics feel right.
- Should the index list only pages with a name.
