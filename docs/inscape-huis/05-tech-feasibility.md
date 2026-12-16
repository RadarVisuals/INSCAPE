# 05 · Technical feasibility and performance (state: 16 Dec 2026)

Angle: can the decided design (one bento profile, chapters with their own URL, morph between pages and chapters, explorable big vector work with detail cells, G overview, stacked phone view) run smoothly in React 18 + Vite + Motion in late 2026? What should we keep from the existing room code, and what should change?

Code read: `src/profile/ScapeRoom.jsx`, `src/studio/composition/compositionMorph.js`, `CompositionDocumentCanvas.jsx` (morph rendering), `gallery/useCanvasViewport.js` (current pan/zoom), `artwork/ProjectedSvgArtwork.jsx` + `scripts/artworkDocumentHost.js` (how SVG works are drawn), `app/navigation/pageTransition.js` + `useApplicationNavigation.js` (routing), `CompositionPageStrip.jsx` (`PageThumbnail`), `scapeRoom.css`.

A note on sources: the shared WebFetch budget ran out partway through this research. Section 11 splits the sources into pages I opened and pages I only found through search. Claims that rest only on the second group are marked *(unverified)*.

---

## 0. Short answer

- **Everything is feasible in days to weeks, with no new engine.** Motion (already `motion@^15`, already lazy-loaded with `domMax`) does the within-chapter morph, the tile-to-chapter flight (`layoutId` inside one `LayoutGroup`) and the G overview zoom. The browser View Transitions API is now well supported, but for the room it is the wrong tool: it blocks input, it cannot be interrupted, and it shows a frozen picture of the old state. Inscape's live SVG works sit in sandboxed iframes, and that frozen picture makes them look dead.
- **The single biggest performance rule: nothing live flies.** During any morph, flight or overview zoom, the moving work is a *poster* (a static image of the SVG). The live iframe SVG mounts or re-sharpens only when the motion is over. The camera code already does this ("transform while moving, re-render at rest", `useCanvasViewport.js` `motionTransform`/`settle`). We extend the same idea to morphs.
- **Gestures need one explicit ownership rule.** Today a vertical drag or a wheel inside a zoomable cell also turns the room's page. Both are real bugs in the current code (section 6).
- **Camera flights need log-scale interpolation.** `interpolateSpaceCamera` interpolates scale linearly. On deep zooms (1x to 8x) that makes the flight feel like it speeds up and drifts. Replace it with van Wijk–Nuij (`d3-interpolate`'s `interpolateZoom`) or at least a log-scale mix. Effort S.

---

## 1. What exists today (facts from the code)

| Piece | Where | What it does | Verdict |
|---|---|---|---|
| Page morph | `ScapeRoom.jsx` l.214 + `compositionMorph.js` + `CompositionDocumentCanvas.jsx` l.174-188 | One `NativeComposition` inside `AnimatePresence`. The sheet keeps its key during a morph, so cells with the same React key (`cell.id`) re-layout with `layout` and `layoutDependency={morph.key}`. New cells rise with a stagger, gone cells sink and darken. Images use full `layout`, text uses `layout="position"` (no stretch). | **Keep.** It is correct and cheap. It only works *within one scape*, because the matching rides on React keys inside one tree. |
| fps guard | `ScapeRoom.jsx` l.124-138 | Counts rAF frames during a morph. If more than 40% of frames are over 34 ms, later morphs in that room become fades (`slow`). | **Keep.** Also log the numbers in production (section 8). |
| Rushed navigation | l.108-121 | A page asked for during a transition finishes at once, never queues. | **Keep.** This is why Motion beats View Transitions here: VT cannot be interrupted. |
| Inert old sheet, image prewarm of nearby/linked pages | l.142-155 | | **Keep.** Extend the prewarm to *chapters* that tiles open (section 9a). |
| Lazy `domMax` | `scapeRoomMotion.js` | Layout features load only when a room opens. | **Keep.** `layoutId` needs `domMax`, which is already loaded. |
| Wheel/swipe/keys paging | l.156-192 | Wheel lock 700 ms, gesture gap 160 ms, swipe of 48 px. `ignoredTarget` excludes only fields, `[data-swipe-key]` and dialogs. | **Change** (section 6): zoom and scroll cells must own their gestures. |
| Phone | l.218-221 `stacked` | Shows each *whole page* shrunk and stacked. | **Replace** with cells in reading order (section 7). |
| Pan/zoom engine | `gallery/useCanvasViewport.js` | During motion only one CSS `matrix()` sits on the layer (`.composition-overview-canvas { will-change: transform }`). React re-renders sharp 120 ms after the camera rests (`SETTLE_DELAY`). Pinch, a one-thumb "joystick", inertial coast, ctrl/meta-wheel zoom, plain wheel pan, `travel()` flights, `choose(id)` for camera points. | **Keep the engine; change the flight curve and the wheel ownership.** Move it out of `gallery/` so a cell can use it. |
| SVG works | `ProjectedSvgArtwork.jsx`, `artworkDocumentHost.js` | Each SVG work is a **sandboxed, opaque-origin iframe inside an iframe** (CSP `sandbox allow-scripts`). The parent posts the SVG text. Density messages (`inscape:artwork-density`) re-raster embedded bitmaps at rest. | **Keep for the hero** (scripted or animated works need it). **Do not use it for tiles, detail cells, thumbnails or anything that flies** (section 5). |
| Route transitions | `app/navigation/pageTransition.js` | Already uses same-document `document.startViewTransition({ types, update })` between app pages, with a `ready()` handshake. Only on browsers with VT *types* (Firefox's first implementation lacks types). | **Keep for app-level route changes. Exclude chapter changes inside one profile**, or VT and Motion would both animate (section 4). |
| Page thumbnails | `CompositionPageStrip.jsx` `PageThumbnail` | An SVG with grey rectangles per placement. | **Extend** with poster images for G (section 9c). |

---

## 2. Motion for React: shared layout across "routes"

What Motion says (motion.dev/docs/react-layout-animations, opened):
- "Motion performs all layout animations using the CSS `transform` property." It adds `will-change: transform` while an element moves, and uses "adaptive acceleration" to cap how many layers exist at once.
- `layoutId`: "a new element with a matching `layoutId` animates out from the old one". If both are mounted, they crossfade. Wrap conditional elements in `AnimatePresence` so the leaving one stays until its exit ends. **For a shared transition, the `transition` of the element being animated *to* is used.**
- `LayoutGroup` is needed when siblings that don't re-render together affect each other's layout.
- Children distort under `scale`. Give direct children `layout` to correct it. Border radius and box-shadow are corrected only when set through `style`/`animate`. For images that change aspect ratio, use `layout="position"`.
- Motion's own comparison: its layout animations work on live elements, can be interrupted, and don't block pointer events. View Transitions use screenshots and can't be interrupted.

**What it costs (my analysis of how projection works, plus the current code):**
- At the start of each layout animation, Motion measures every element with `layout`/`layoutId` in the affected tree (`getBoundingClientRect`, a forced layout). That is a one-time hitch, proportional to node count. In the current morph each cell has 1 group + 1 per layer + 1 shade span with `layout`/variants: about **3 projection nodes per cell, ~50 per 16-cell page**.
- Every frame, Motion computes the projection tree **on the main thread** (rAF) and writes transforms. Unlike plain `opacity`/`transform` keyframes, layout animations cannot run on the compositor thread, because children need per-frame scale correction. So **a busy main thread = a janky morph**, whatever the GPU can do.
- The biggest real cost is not Motion. It is what React and the browser do **in the same frames**: committing the new page (a 16-cell React render), creating iframes, parsing SVG, decoding images. Those land as long tasks right in frame 1-3 of the morph.

**"Across routes" in a SPA means one tree.** `layoutId` only matches elements that live in the same React tree, under the same `LayoutGroup` (and `LazyMotion`), at the same moment. So a "route" (chapter) change must not unmount the room. The room stays mounted. The route only changes which chapter document the room shows. Section 4 describes the URL wiring.

**Motion's `AnimateView`** (motion.dev/docs/react-animate-view, opened) wraps the native View Transition API with React's `<ViewTransition>`. It **requires React and React DOM 19.3 or later**. Inscape is on React 18.2. It also inherits VT's limits: "not interruptible", and "If there is more than one element with a specific `name` … the animation will fail." → **Not for the alpha.** Revisit only if we upgrade React for other reasons (React 19.3 made `<ViewTransition>` stable, react.dev/blog/2026/09/09/react-19-3 *(found, not opened)*).

---

## 3. View Transitions API, Dec 2026

- **Same-document VT is Baseline Newly available since 14 Oct 2025** (Firefox 144 joined). Firefox's first version includes `view-transition-class`, `match-element` and `:active-view-transition`, but **not VT types** (web.dev, opened). This matters for us: `pageTransition.js` checks for `types`, so Firefox users currently get no route VT. That is fine.
- **Cross-document VT:** Chrome/Edge 126+, Safari 18.2+ (macOS and iOS). Firefox: partial 144-161, full only from 162. caniuse lists no Samsung Internet version as supporting it. Global ~88% full + 1.5% partial (caniuse, opened). Inscape is a SPA, so cross-document VT doesn't apply anyway, except as a progressive extra for chapter links opened in a new load. **Not needed.**
- **2025-26 additions** (developer.chrome.com "view transitions in 2025", opened): `match-element` names (Chrome 137, Firefox 144, Safari 18.4). **Nested view-transition groups** (Chrome 140 only; keep clipping and 3D in the snapshot tree). **Element-scoped transitions** `element.startViewTransition()`, which block pointer events only in that subtree (flag in Chrome 140; listed for Chrome 147; Chrome only). `document.activeViewTransition` (Chrome 142).

**Why live SVG/canvas "freezes" in a VT** (MDN "Using the View Transition API", opened):
- "The snapshot of the old UI state is a **static image**, so that the user can't interact with it as it animates out." The new state is a live region. Both render as replaced content (like `<img>`), styled with `object-fit`/`object-position`.
- So a scripted or animated SVG, `<canvas>` or `<video>` in the *old* state stops at the frame captured when the transition starts. In our case that is a cross-origin iframe, whose pixels the browser captures but whose script keeps running unseen.
- The *new* state is live but **only what has painted at capture time**. An iframe that hasn't loaded its SVG yet shows empty or transparent. Delaying `update`/`ready()` until it loads keeps the frozen old snapshot on screen longer, and the page takes no input meanwhile.
- In document-wide VTs (all browsers except Chrome's scoped VT), the `::view-transition` overlay sits on top and **pointer events are blocked for the whole document** until the transition ends. A VT also can't be interrupted: a second navigation has to `skipTransition()` the first (a hard cut).
- An aspect-ratio change between old and new (tile 1:1 to hero 16:10) needs explicit CSS: `::view-transition-old/new(x) { height: 100%; object-fit: cover }` plus `overflow: clip` on the group. Without it the default scales the snapshot by width, and the picture either jumps or distorts.

**Verdict for the room:** Motion stays the engine (already decided, besluit 16). VT stays where it is now, for app-level route changes (profile ↔ studio etc.), and **must be switched off for chapter/page changes inside the room**.

---

## 4. Per-chapter URLs in the Vite SPA with smooth transitions

What exists: a home-grown router (`readApplicationRoute`/`applicationRouteUrl`, `history.pushState` + `popstate`, history index for back detection, departure guard). Netlify already rewrites `/* → /index.html`.

Proposal (effort **S-M**):
1. **URL shape:** `/<profile>/<chapter-slug>` with the page as `?p=2` (or `/<chapter-slug>/2`). The landing is `/<profile>`. Slugs come from the chapter name, kept unique per profile, with the chapter id as fallback. QR codes and links point straight at a chapter (besluit: "QR / link kan meteen naar een hoofdstuk").
2. **Route object:** `{ kind: 'profile', address, chapter, page, via }`. `via` (the index list you came from) goes in `history.state`, not in the URL. It is what "next on the index" needs, and it doesn't belong in a shared link.
3. **`pageTransition.js`:** treat `from.address === to.address && kind profile` with only chapter/page changed as **no route transition**, so no VT. Instead the room gets `{chapter, page, direction}` and runs its own Motion morph or flight.
4. **History:** a page turn *inside* a chapter uses `replaceState`, so the back button doesn't walk 12 pages. Opening a chapter uses `pushState`. **Back** = the reverse flight (hero → the tile it came from), which works if `history.state` stores `fromCellId`. A deep link or reload just fades in: there is no "from".
5. **Navigation API:** Baseline Newly available since early 2026 (web.dev, opened). Its `navigate` event with `intercept()` routes links, back/forward and form submissions through one handler, and `event.scroll()` restores scroll after async render. That is nicer than `popstate`, but the existing router works. **Don't migrate for the alpha.** Optional later.
6. **Share previews:** the SPA returns the same `index.html` for every chapter. For per-chapter Open Graph cards (name + hero image), add a small Netlify edge function that injects meta tags for `/<profile>/<chapter>`. Effort S, can come later.

---

## 5. Very large SVG works: smooth pan/zoom

The options:

| Technique | Per-frame cost | Sharpness | Use for |
|---|---|---|---|
| CSS `transform` on a composited layer (`will-change: transform`) | Compositor only. The GPU scales an existing bitmap. Near zero main-thread work. | **Blurry when scaled up.** Chrome keeps the raster at the scale it was made at while `will-change: transform` is set, and re-rasters only when that is removed or toggled (Chrome "Re-rastering composited layers on scale change" *(found, not opened)*). | **During** every pan, zoom and flight. |
| Change `viewBox` (or the camera transform inside the SVG) every frame | The browser re-rasterizes the *whole* vector work every frame. Cost scales with path count and filters. | Always sharp. | Only small works. Kills mid-range phones on dense vector art (10k+ paths, blurs, masks). |
| **Rasterize at rest** (transform while moving, then one re-render at the new scale) | One re-raster ~120 ms after motion stops. | Blurry in motion, sharp at rest. | **What `useCanvasViewport` already does.** Keep it. |
| Tiles/LOD (pre-rendered bitmap tiles per zoom level, like maps) | Cheap at any zoom. | Sharp. | Overkill for the alpha (L). Consider only if single works are truly huge, e.g. murals. |

Inscape-specific points:
- **The hero is an iframe.** Scaling the iframe element is a compositor operation on its surface: cheap, blurry until rest. At rest, `setPixelScale` → `inscape:artwork-density` re-rasters embedded bitmaps. Keep.
- **Shrink, never stretch, during flights.** The upsampling blur shows on *zoom-in* flights. For a known destination (detail cell → camera point), first render the layer **at the destination scale**, then animate with transform ratios ≤ 1 (downscaling looks fine). A comment in `ProjectedSvgArtwork.jsx` ("Camera motion has already prepared its largest layout…") shows the editor camera already does this. Port it to `useCanvasViewport.travel()`. Cap it by pixel area: with `scale × cellArea × DPR²` above ~16 Mpx, clamp and accept a little blur. Mid-range GPUs and Chrome's tile memory budget are limited.
- **No `will-change` everywhere.** Use it only on the moving layer, and only while it moves. Today `.composition-overview-canvas` has it permanently. Fine for a full-screen viewer, but in a bento page with up to 16 cells, each permanent `will-change` is a GPU layer held in memory. Set it on pointerdown/flight start and remove it at `settle`. Removing it is also what triggers the sharp re-raster.
- **`<img src="…svg">` is the cheap, safe poster.** An SVG loaded as an *image* runs no script and loads no external resources (spec behaviour for SVG-as-image), and `img.decode()` can be awaited. The parent already has the SVG text, because it posts it into the iframe. Make a `blob:` URL with type `image/svg+xml` and use it for tiles, detail cells, G thumbnails and the flying stand-in. One check: the app CSP must allow `img-src blob:`.
- **Detail crops without rasterizing the whole work:** SVG fragment views `#svgView(viewBox(x,y,w,h))` on the image URL let the browser rasterize only that region at cell size. I haven't verified that this works on `blob:` URLs in all three engines. **Spike it (S).** Fallback: put the poster `<img>` inside an `overflow:hidden` cell with a transform, capping the img's rendered size.
- Animated or scripted SVG NFTs (e.g. on-chain generative works): the poster shows a still. Acceptable for tiles and thumbnails. Only the hero needs to be live, and only at rest.

---

## 6. Gesture arbitration (page wheel/swipe vs in-cell zoom/scroll)

**Current bugs** (from the code):
1. `ScapeRoom` wheel handler (`node` = room, passive: false) and `useCanvasViewport` wheel handler (on the cell host) both `preventDefault`, and **neither stops propagation**. A plain wheel over a zoomable cell **pans the work and turns the page**.
2. The room's swipe uses `pointerdown`/`pointerup` on the room and ignores only `[data-swipe-key]`. A vertical one-finger drag **inside the hero** on a tablet pans the work *and* turns the page on release.
3. An article cell that scrolls would lose its wheel to the room the same way.

**Rule (one attribute, effort S):** every cell that owns gestures gets `data-gesture-owner="zoom" | "scroll" | "swipe"` (the last replaces `data-swipe-key`). The room's `ignoredTarget` asks the owner instead of a hard-coded selector:

| Input | Over a **zoom** cell at fit (not zoomed) | Over a zoom cell **zoomed in** | Over a **scroll** cell (article) | Elsewhere |
|---|---|---|---|---|
| Plain wheel / 2-finger trackpad scroll | **room: page turn** (cell lets it through, no preventDefault) | cell: pan (consumes, `stopPropagation`) | cell scrolls natively; at the end of its scroll the room does **not** turn (`overscroll-behavior: contain`) | room: page turn |
| ctrl/meta + wheel, trackpad pinch (arrives as `wheel` with `ctrlKey` in Chromium/Firefox) | cell: zoom (this "engages" the cell) | cell: zoom | nothing | nothing (block browser zoom only inside the room) |
| Safari macOS trackpad pinch | also listen to the non-standard `gesturestart/gesturechange` events (use-gesture does the same for its pinch) *(unverified detail)* | | | |
| 1-finger drag (tablet, paged) | cell: pan (`touch-action: none` already on the explorer viewport) | cell: pan | native scroll | room: vertical swipe = page |
| 2-finger pinch | cell zoom | cell zoom | browser zoom | browser zoom (`pinch-zoom` stays allowed) |
| Keys ←→↑↓ PgUp/PgDn | room, unless focus is in the cell (then arrows pan, as today in `onKeyDown`) | | | room |
| Escape / Home in a zoomed cell | back to fit → the wheel belongs to the room again | | | |

Why "fit = the room owns the wheel": a visitor who scrolls over a big hero that fills half the page expects the page to turn, not a work that doesn't move. Once they zoom in, they are clearly exploring. A small "fit" button and Escape give the wheel back. The rule is easy to explain in one line of onboarding.

Other details:
- **Inertia:** trackpads keep sending decaying wheel events for ~0.5-1 s. The room's `WHEEL_LOCK`/`WHEEL_GESTURE_GAP` already eats the tail after a page turn. Keep. With ownership, the tail of a pan inside the cell never leaks to the room, because a zoomed cell consumes everything.
- **`overscroll-behavior`:** `contain` on article cells and the G overlay (stops scroll chaining and pull-to-refresh). `overscroll-behavior-x: none` on the room stops Chrome desktop's two-finger "swipe back" from firing while someone pans horizontally. Keep the browser's swipe-back for the stacked phone view.
- **Library:** `@use-gesture/react` is still the common choice, but its last releases date from 2024 *(npm page found, not opened)*. `useCanvasViewport` already has working pinch, pan, coast and joystick code. **Don't add a dependency.** Extract the existing code into `useCellCamera` (S-M).
- **Edit mode (desktop):** a drag in a cell = move or swap slot. Exploring the work then needs the cell to be "entered" (double-click or the cell panel). Keep the two modes apart. Never both on one drag.

---

## 7. Reading-order stacking on phones

The current `stacked` view shows *shrunk whole pages*. Text then shrinks with the page, against the 20 px minimum. Shared cells also repeat on every page they appear on.

Proposal (effort **M**):
- Each template defines `readingOrder: [slot…]` (the idea in `ideeen-templates.md`). The phone view renders **each cell once**, in that order, in a single column. The DOM order *is* the reading order, so focus and screen-reader order are right for free.
- Don't rely on CSS `reading-flow`. MDN marks it "Limited availability … not Baseline" and experimental (opened).
- Cell height on the phone: the template gives each slot a phone aspect (hero 4:5, text auto, detail 1:1 in a 2- or 4-column mini grid, carousel as a horizontal scroll-snap row). No morph and no room. Optional: a slight walls tint as background.
- **Hero on the phone:** `touch-action: pan-y` on the hero. One finger scrolls the *page* (no trap), and two fingers pinch or pan the work, because `pan-y` leaves multi-touch to JS. This is the "use two fingers to move the map" pattern. A tap opens the full-screen viewer (`ScapeWork` dialog exists; give it the camera engine). Keep the joystick mode only in that full-screen viewer.
- **Detail cells on the phone:** the hero is `position: sticky` at the top (≈45 svh), with the detail chips scrolling under it. Tapping a chip flies the sticky hero's camera. The "cell steers cell" link stays visible on a small screen. S on top of the stack.
- Mount live iframes only when in view (`useArtworkVisibility` exists). Everything else is posters. On a phone, **at most 1 live SVG iframe** at a time.

---

## 8. 60 fps budget on a mid-range Android

Numbers to design against (my working budget, based on Chrome rendering-pipeline basics and the real-device reports in section 11):
- 60 Hz = **16.7 ms per frame**. The browser needs part of it for style, layout, paint and composite, so the **main-thread JS budget during a morph is about 4-6 ms per frame**. Many mid-range phones now run at 90/120 Hz. rAF then fires at 11.1/8.3 ms intervals and Motion does its per-frame work 1.5-2× as often, so the budget per frame is tighter. The existing guard (34 ms = "below 30 fps") is a sound *fallback* line, not a quality target.
- **Projection nodes during a morph: ≤ ~50** (16 cells × 3, today's count). Don't add per-layer Motion nodes for captions, grain, number badges and the like. Let them ride inside their cell group.
- **Live SVG iframes painting during a transition: 0.** All motion uses posters. Mount or reveal iframes after `onLayoutAnimationComplete` (or after the existing `state.seconds` timer).
- **No React commit during the animation.** Render the new page *before* the first frame (Motion measures after commit anyway). Keep that commit light: posters only, no iframe creation, no Tiptap, no `NftDetailsCard` fetches until rest.
- **Avoid animating:** `filter`, `backdrop-filter`, `box-shadow` (Motion re-corrects shadows every frame), `clip-path` with a changing path, and `mix-blend-mode` on big areas (the wall glow uses `screen`, so let it *transition* its colour, not run during morph frames if it hurts). Opacity and transform only.
- **GPU memory:** every `will-change`/animated element is a layer. 16 cells × DPR 2.6 × cell area adds up fast on 4 GB phones. Motion's adaptive acceleration caps layers. Don't fight it with permanent `will-change`.
- **Measure in production:** the guard already writes `__scapeRoomFrames` in DEV. Send `{frames, slow, deviceMemory, hardwareConcurrency, dpr, refresh}` once per session to the existing diagnostics (`app/diagnostics.js`). Also start in fade mode when `navigator.deviceMemory <= 2` (Chromium only) or `prefers-reduced-motion`. Effort S.
- **Test devices:** one real mid-range Android (e.g. a Moto G or Galaxy A series from 2023-24) over USB with Chrome DevTools "Performance" and "Rendering → Frame rendering stats". Lab CPU throttling on a MacBook doesn't reproduce GPU raster limits.

---

## 9. Concretely: keep and change, per feature

### 9a. Tile → chapter morph (across chapters)

**Approach: Motion `layoutId` on exactly one pair, with a poster flying. Effort M (≈3-5 days including back navigation).**

1. **One room for the whole profile.** Rename or extend `ScapeRoom({composition})` to `ProfileRoom({profile, route})`. State `{ chapterId, index, from: {chapterId, index}, sheet, travel }`. `documents` are memoized *per chapter*, lazily (only the current chapter, the one it came from, and chapters that visible tiles open). The sheet key becomes `${chapterId}:${sheet}`, so a chapter change always replaces the sheet (sink/rise). The *one* travelling work is the exception.
2. Wrap the sheets in `<LayoutGroup id="room">` inside the existing `LazyMotion` (domMax is already there). `AnimatePresence` keeps the old sheet mounted while the new one enters. Use the default `sync` mode with absolute-positioned sheets (they already are: `.scape-room-sheet { position:absolute; inset:0 }`).
3. **Only two elements get a `layoutId`:** the clicked tile's work layer and the target chapter's hero layer, both `layoutId="travel"`, set only while `state.travel` names them. Don't key layoutIds on the NFT id for everything: the same NFT in two tiles, or on the landing and in the chapter, would cross-match by accident (with VT, duplicate names even make it fail).
4. **What flies is a poster.** The tile already shows a poster (`<img>` of the SVG blob, section 5). The hero renders its poster first, with the live iframe under it, `opacity: 0`. When `onLayoutAnimationComplete` fires *and* `inscape:artwork-loaded` arrives, the iframe fades in over 150 ms. The flight never waits for the iframe.
5. **Crop, don't stretch:** reuse the existing image morph (`CompositionImage.jsx` `composition-morph-artwork` with its own `layout` inside the clipping layer = besluit 12). Tile 1:1 → hero 16:10 is then a moving cover-crop.
6. **Other cells:** old landing cells use the existing `exit` (sink, darken). New chapter cells use `enter` with the existing stagger (`entering` = all cells except the hero). Duration from the target chapter's first page (0.8 s default).
7. **Intent prefetch:** on `pointerenter`/`focus` of a tile with `opens.chapter`, fetch and parse that chapter's document and decode the hero poster (`img.decode()`). On a hover that gives a 150-400 ms head start.
8. **Back:** `history.state.fromCellId` → `travel = {from: heroLayer, to: tileLayer}`, the same code reversed. Deep link or reload: no travel, fade in.
9. **Fallbacks:** `slow`/reduced motion → existing fade. Rushed navigation (a click mid-flight) → existing `rushed` path: Motion jumps to the end, no queue.
10. Switch route VT off for this (section 4.3).

Why not VT here: input is blocked during the flight, the flight can't be interrupted, the old snapshot freezes, and an empty new hero snapshot appears unless we hold the update. It also works without VT types on Firefox, needs no React upgrade, and keeps one engine.

### 9b. Detail cell → camera flight in the big cell

**Keep** `useCanvasViewport`'s engine (transform in motion, `settle` at rest, `choose(id)`, `travel()`, pinch/coast/joystick). **Change** five things. Effort **M** in total (≈3-4 days):

1. **Flight curve (S):** replace `interpolateSpaceCamera`'s linear scale mix with van Wijk–Nuij smooth zoom. `d3-interpolate`'s `interpolateZoom([cx, cy, w], [cx, cy, w])` returns an interpolator **plus a recommended duration proportional to the path length** (d3js.org/d3-interpolate/zoom *(found, not opened)*). Either the ~1 kB package, or copy the 30-line function. A minimum is a log-scale mix: `scale = s0 * (s1/s0) ** t`, with the *world point at the view centre* interpolated linearly. Use `duration = clamp(400, pathLength * k, 1400) ms` instead of the fixed 360 ms, so a short hop feels quick and a deep dive readable. The paper (arXiv 1801.09358 *(found, not opened)*) also covers *interruptible* zoom: a second detail click mid-flight starts from the live camera, which `travel()` already does (`start = live.current`).
2. **Pre-render at the larger scale (S-M):** for zoom-in flights, settle the layer at the destination scale *before* the first frame (capped at ~16 Mpx). Then animate with shrinking transforms. Zoom-out flights are already fine (they shrink the existing raster).
3. **Camera points in cell-relative coordinates (S):** store `views[].box` as 0-1 of the *work* (as `ideeen-templates.md` proposes). Convert to world coordinates with the cell's current `area` at flight time (`fit(region)` exists). Today's `cameraPoints` are scape-world coordinates and break when the hero changes size between pages or on the phone.
4. **Steering wiring (S):** the detail cell's click → `room.steer({slot:'hero', view:'view:2'})` → the hero's `useCellCamera` calls `choose(viewId)`. A second click on the active detail → `choose(null)` (back to fit). The active detail gets `aria-pressed`. A detail cell is a *poster crop* (`#svgView(viewBox(...))` or a cropped poster), **not** a second live iframe of the same work: that would be 5 copies of one big SVG on a page.
5. **Gesture ownership (S):** the hero gets `data-gesture-owner="zoom"`, with the rules in section 6. `will-change` only during motion.

### 9c. G overview of all pages

**Approach: a single-element zoom-out into a grid of posters. Effort M (≈2-4 days).**

- **Layout:** an overlay inside the room. Rows = chapters (landing first, in index order), columns = pages (max 12). Each thumbnail is 1600×1000 scaled. With 30 chapters × 12 pages that is up to 360 thumbnails, so put `content-visibility: auto` on each row and `loading="lazy"` on posters.
- **Thumbnail content:** extend `PageThumbnail` (already an SVG with the 1600×1000 viewBox and placement rects) with a poster `<image href=blob/raster>` per work cell and the text cells' first line. No iframes and no `NativeComposition` per thumbnail: 12 × 16 live cells would be up to 192 iframes.
- **Transition in:** the current sheet is the shared element. Swap its live iframes to posters (they already exist from section 9a). Then one Motion `layoutId="page:<id>"` from the full sheet to its thumbnail slot, or simply animate the sheet's transform to the slot rect (FLIP of one element). The other thumbnails fade in with a short stagger by distance from the current one. One moving element = trivially 60 fps.
- **Transition out:** picking a thumbnail flies it back to full size, then the live content mounts at rest. A different chapter → the new sheet starts from that thumbnail's rect (same mechanism as 9a).
- **Keys:** `G` toggles. Arrows move the selection (row = chapter, column = page), Enter opens, Escape closes. `G` is ignored in fields (`ignoredTarget`). On phones there is no G; the stacked view is already the overview.
- **URL:** no own URL (it's a lens, not a place). Use `history.state.overview = true` with `replaceState`, so Back closes it on Android.

---

## 10. Spikes to run first (each ≤ 1 day)

1. **Poster pipeline:** SVG text → `blob:` `image/svg+xml` → `<img>` + `decode()`. Check that `#svgView(viewBox())` works on blob URLs in Chrome, Safari and Firefox, and what CSP changes are needed. Measure decode time for the heaviest real NFT SVG on a mid-range Android.
2. **Cross-chapter `layoutId` flight** with both sheets mounted, 16 + 16 cells, posters only. Record the fps-guard numbers on that Android phone.
3. **Gesture ownership** on a MacBook trackpad (Chrome + Safari), a mouse wheel, an iPad and an Android tablet: plain scroll over a hero at fit turns the page; a pinch never turns the page.
4. **Zoom-in flight pre-rendered at the destination scale:** check the sharpness mid-flight and GPU memory (DevTools → Layers) at DPR 3.

---

## 11. Sources

Opened and read during this research:
- Motion, React layout animations (layoutId, LayoutGroup, AnimatePresence, transform-only, distortion, VT comparison): https://motion.dev/docs/react-layout-animations
- Motion, AnimateView (needs React 19.3, built on React `<ViewTransition>`, not interruptible, duplicate names fail): https://motion.dev/docs/react-animate-view
- web.dev, same-document view transitions Baseline (Firefox 144, Oct 2025; no types in Firefox): https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available
- caniuse, cross-document view transitions (Chrome/Edge 126, Safari 18.2, Firefox 162 full / 144-161 partial, ~88% global): https://caniuse.com/cross-document-view-transitions
- Chrome for Developers, what's new in view transitions 2025 (scoped VT, nested groups, match-element versions): https://developer.chrome.com/blog/view-transitions-in-2025
- MDN, Using the View Transition API (old = static image, new = live, replaced content with object-fit): https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using
- web.dev, Navigation API Baseline (early 2026; intercept, scroll restoration, VT integration): https://web.dev/blog/baseline-navigation-api
- MDN, `reading-flow` (not Baseline, experimental): https://developer.mozilla.org/en-US/docs/Web/CSS/reading-flow

Found by search and relevant, but not opened (the WebFetch budget ran out). Treat the related claims as *unverified*:
- Chrome, re-rastering composited layers on scale change (`will-change: transform` keeps the raster scale): https://developer.chrome.com/blog/re-rastering-composite
- React 19.3 release (ViewTransition stable): https://react.dev/blog/2026/09/09/react-19-3
- d3 `interpolateZoom`: https://d3js.org/d3-interpolate/zoom · van Wijk-style "Smooth, Efficient, and Interruptible Zooming and Panning": https://arxiv.org/pdf/1801.09358
- Motion, web animation performance tier list: https://motion.dev/magazine/web-animation-performance-tier-list
- Harry Roberts, low- and mid-tier mobile for the real world (2025): https://raw.githubusercontent.com/csswizardry/csswizardry.github.com/refs/heads/master/_posts/2025-08-18-low-and-mid-tier-mobile-for-the-real-world-2025.md
- Felt, "From SVG to Canvas" (why large SVG panning gets slow): https://felt.com/blog/from-svg-to-canvas-part-1-making-felt-faster
- tldraw culling and performance docs: https://tldraw.dev/sdk-features/culling
- MDN `touch-action`: https://developer.mozilla.org/Web/CSS/touch-action · Chrome `overscroll-behavior`: https://developer.chrome.com/blog/overscroll-behavior
- use-gesture docs (pinch handles Safari gesture events): https://use-gesture.netlify.app/docs/gestures
