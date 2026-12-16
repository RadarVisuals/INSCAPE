# Inscape huis: research to fold into the build

Notes only. Never merge this branch. Requested by Kevin on 16 Dec 2026 ("stuur agents het internet op ... in combinatie met onze shit"). Kevin-facing Dutch summary: https://claude.ai/artifact/84LnAUV16Xw2vBcSCYugHv
Full notes with sources: the other files in this folder.

## Take into the build now (feat/inscape-huis)
1. Gesture ownership (S). ScapeRoom wheel/swipe handlers ignore defaultPrevented, so one wheel tick over an explorable work can pan it AND turn the page. Model (Google Maps "cooperative"): work at fit -> plain wheel/1-finger swipe turns the page; Ctrl/Cmd+wheel, trackpad pinch or two fingers captures the work (data-gesture-owner); while captured it owns the wheel until back at whole-work view (Esc/Home/double-click). One-time hint "Pinch or Ctrl + scroll to explore". Article cells: overscroll-behavior: contain. (03, 05)
2. Camera flight curve (S). interpolateSpaceCamera (src/canvas/spaceNavigation.js) interpolates scale linearly: deep zooms rush then crawl and the target drifts. Use van Wijk & Nuij path (d3.interpolateZoom on [cx, cy, width], rho ~1.42), duration from distance clamped 450-1400 ms; reduced motion -> jump/crossfade. Retarget mid-flight with a critically damped spring on cx, cy, log(width). (03)
3. Nothing live flies (S-M). During morph, flight or G overview the moving work is a still poster (SVG as plain <img>, no scripts); the live iframe mounts at rest. Detail cells are poster crops, not extra live copies. Keep the existing "move during motion, redraw sharp at rest" approach in gallery/useCanvasViewport.js. (05)
4. Detail views as fractions of the work (S). Store views on the work, not the cell: works[stableAssetId].views = [{id, name, box:{x,y,w,h} in 0..1, note?}]; cells reference with steers:{slot:'hero', view}. Travels with the NFT across templates, slots and duplicated pages. Migrate the world-coordinate cameraPoints. (03, ideeen-templates)
5. Cross-chapter morph: only one thing travels (M). One room mounted for the whole profile, one LayoutGroup, layoutId on exactly two elements (clicked tile's work and the chapter hero). Everything else crossfades. Back plays it in reverse. Vector works inside a div (Motion layout doesn't animate SVG elements), no CSS borders on cell frames. pageTransition.js must skip when only chapter/page changes inside one profile. (01, 05)
6. Template switch must not lose content (M). applyCompositionStarter recreates cells and only redistributes works by order. Named slots + stable cell ids; leftovers go to a "Not placed" tab in the drawer; one undo step; toast [Undo] [Show]. (ideeen-templates, 04)
7. Duplicated pages share cells (S). duplicateCompositionPage / mergeCompositionPage: replacing a work on page 2 changes page 1. Copy-on-write when dropping onto a shared cell; toast "Changed on this page only". (ideeen-templates)
8. CELL_KEYS (S). Every new cell field (slot, steers, views, oneLiner...) must be added to CELL_KEYS in profileDocumentFormat.js or publishing silently drops it. Add a round-trip test. (ideeen-templates)
9. One wallet prompt (M). Today: SIWE upload signature (profileDocumentUploadClient.js) + setData tx (profileDocumentPublisher.js). Options in 06. Do not sign or publish during testing.
10. Size limits (M). Profile is one JSON (512 KB, 1000 NFT refs, 30 scapes). "Unlimited chapters" needs one file per chapter + small index, still one tx, or an honest limit with a "space used" meter. (ideeen-templates)

## Edit mode details (04)
- Round "Edit" button bottom-right, 8px dot when unpublished changes. E / ?edit to enter, Esc or "Done" to leave, P preview, G overview, Ctrl+Z / Ctrl+Shift+Z (100 steps, template switch = 1 step).
- While dragging: only slots that accept the item light up (never the profile card), nothing else moves, show the real crop before drop. dnd 4px threshold to tell drag from click.
- Replace keeps text, link and steering of the slot; slot to slot swap uses the same morph visitors see; dragging a cell onto the drawer removes it.
- Status "Saving..." -> "Saved"; Publish button reads "Published" when nothing new; dialog lists changes and says "Your page is stored on your Universal Profile. It stays yours, even without Inscape." then "Copy link".

## First 5 minutes (04, 06)
- Starter landing opens filled from LSP3 (name, avatar, links, tags) and already in edit mode. "Which works do you want to show?" with the 12 newest pre-selected; empty Library -> "Use my 12 newest".
- No NFTs at all: landing with card + text, links "How to mint your first work" / "Write an article first".
- Call camera points "details" in the UI.

## Per template (01, 03, 02)
- Landing: per-chapter oneLiner shown as tile hover, index meta and chapter text. Optional "Begin" tile.
- Index: other rows dim on hover, arrow keys steer the preview, preload + img.decode(), fixed preview cell (not cursor-follow), plain list with thumbs on phone; list lives in one cell.
- Work explorer: detail names are hooks; clicking a detail puts its note in the text cell; active detail ring + aria-pressed; target outline draws during flight; "Whole work" chip when zoomed; arrows step through details; other cells dim while exploring; phone = sticky hero with details scrolling under it (IntersectionObserver steers).
- Collection: one calm meta line + "Details", no prices/likes, auto-filled from ASSET_FACTS; big cell shows the whole work uncropped; drag a whole collection onto the carousel.
