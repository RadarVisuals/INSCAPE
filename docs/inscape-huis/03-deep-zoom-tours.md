# 03 - Deep-zoom tours: the Work explorer and "a cell steers another cell"

Research angle: guided deep zoom (museums, map fly-to, scrollytelling, linked views). How a camera flight should feel, how to show which detail is active, how to get back to the overview, how zoom and page navigation share the wheel and the swipe, touch, and a better data shape for camera points.

Date: 2026-12-16. Source note: the shared WebFetch budget ran out partway through. **Opened** means I read the page. **Search only** means I saw the URL in search results but could not open it; the content I describe there comes from what I already knew, so check it before relying on it.

---

## 0. What the current code does (inscape-bento, read-only)

- **Storage.** `src/studio/saving/domain/cameraPoints.js`: `{ points: [{ id, name, view: { left, top, width, height }, visibility, follow? }], startId, tour?: { travel, pause } }`. The `view` is a rectangle in **scape-wide world coordinates**. `follow` anchors the rectangle to a canvas-group member and stores an `origin`, so the point moves with the group. The limit is 32 points. In the published document, `view` is renamed `{x, y, width, height}` (`profileDocumentFormat.js`, around lines 223 and 242).
- **Flight.** `useCanvasViewport.travel()` (`src/gallery/useCanvasViewport.js` ~120) animates with rAF. If the duration is over 600 ms it uses cubic in-out, otherwise cubic out. The interpolation is `interpolateSpaceCamera` (`src/canvas/spaceNavigation.js:45`), which is **linear in `scale` and linear in screen `offset`**.
  - Linear scale makes zooming in rush at the start and crawl at the end. Going from scale 1 to 8, the perceived zoom rate (d log s / dt) falls from 7 to 0.9, about 8x. Zooming out does the reverse.
  - Linear offset while the scale changes makes the target drift sideways, and sometimes off screen, before it settles. This is the main reason a flight can feel "off".
- **Tour.** `useCameraTour` (`src/gallery/CanvasExplorer.jsx:265`) gives every hop the same `travel` seconds, whatever the distance. Any pointerdown, wheel or key stops it (good).
- **Gesture clash (bug risk).** `ScapeRoom.jsx:173` turns the page on wheel unless the target matches `ignoredTarget` (fields, `[data-swipe-key]`, dialogs). Its wheel handler does **not** check `event.defaultPrevented`. Once the canvas viewport (which calls `preventDefault`) sits inside a room cell, one wheel tick will pan the work **and** turn the page, because both listeners fire on bubbling. The touch swipe (`pointerdown`/`pointerup`, 48 px) has the same problem. The keyboard handler does check `defaultPrevented`.

---

## 1. What makes a camera flight feel good

### 1.1 The optimal path: van Wijk & Nuij (2003)
- In "Smooth and efficient zooming and panning", van Wijk & Nuij treat the camera as (center u, width w). The best path is a geodesic in (u, w) space: zoom out a little, pan, zoom in. The parameter **rho** trades zooming against panning. The model predicts rho = 6^(1/4) ≈ 1.565. In their user study **26 people preferred rho ≈ 1.42 (SD 0.47)**, and the paper suggests √2. The speed parameter **V** came out at **0.90 (SD 0.43)**. **Duration T = S / V**, where S is the path length. rho and V were uncorrelated. Opened: https://scispace.com/pdf/smooth-and-efficient-zooming-and-panning-339ds7zmn1.pdf (redirected from typeset.io).
- **d3.interpolateZoom** implements this. A view is `[cx, cy, width]`, the default rho is √2, and the interpolator has a `.duration` property ("based on the path length of the curved trajectory... multiply this by an arbitrary scale factor (V as described in the original paper)"). Opened: https://d3js.org/d3-interpolate/zoom
- **Mapbox and MapLibre flyTo** use the same algorithm. Defaults: `curve` 1.42, `speed` 1.2. When no duration is given, `duration = 1000 * S / V`. `screenSpeed` is in screenfuls per second. `maxDuration` makes the move a **jump** (duration 0) when the computed flight would be too long. With `prefers-reduced-motion`, flyTo becomes `jumpTo` unless `essential: true`. Opened: https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/FlyToOptions/ and source https://unpkg.com/maplibre-gl@5.24.0/src/ui/camera.ts
- **Interruptions.** Reach & North (2018) point out that the van Wijk path starts and ends at zero velocity. Retargeting mid-flight therefore causes a velocity jump. They fix it with cascaded "geodesic one-pole filters" in hyperbolic space (4 stages at 6 Hz, max-speed clip at 1 Hz), which keeps position, velocity, acceleration and jerk continuous. Opened: https://arxiv.org/pdf/1801.09358

### 1.2 Concrete rules for Inscape (detail cell → hero camera)
1. **Path:** use van Wijk on `[cx, cy, w]` in **work fractions**. In a bento cell the hero is small, so the pull-back would barely show. Use **rho = 1.2** for detail-to-detail hops and √2 only when the two boxes are far apart. The full formula is about 35 lines and can be ported from d3-interpolate (ISC licence), or `d3-interpolate` can be added and only `interpolateZoom` imported (tree-shaken, a few KB). **S.**
2. **Timing:** `duration = clamp(1000 * S / V, 450, 1400)` ms with **V ≈ 1.1** (between van Wijk's 0.9 and Mapbox's 1.2). Apply an **ease-in-out** to the path parameter; Mapbox applies `defaultEasing` the same way. For a pure small pan (S < 0.3), use 300 ms ease-out. If the computed duration is over about 2.2 s (a huge zoom ratio), do what Mapbox's maxDuration does, but softer: a 250 ms crossfade instead of an animated jump. The page morph lasts 0.8 s, so detail flights should be about as long or shorter. They should never feel slower than turning a page.
3. **Fix the interpolation even without van Wijk:** interpolate the **world center** and **log(width)** instead of screen offset and linear scale. This alone removes the drift and the rush-then-crawl. **S** (change `interpolateSpaceCamera`).
4. **Retargeting:** when the visitor clicks detail 3 while flying to detail 2, start the new flight from the live camera. Better: blend for the first 120 ms, or run the camera on three Motion `MotionValue`s (`cx`, `cy`, `logW`) animated with a critically damped spring. Motion keeps velocity when a value is retargeted, which is the cheap version of Reach & North. Motion is already a dependency (`motion` ^15). Use springs for **free** input (a release after drag or wheel, keyboard nudges) and van Wijk for deliberate **flights**. **M.**
5. **Tour hops:** compute each hop's travel from its S instead of a fixed `travel`. Set the pause to the reading time of the caption: 1.5 s plus 250 ms per word, capped at 8 s. The tour then works like an audio guide. **S.**
6. **Reduced motion:** jump, or a 150 ms crossfade between two still frames, like Mapbox's `essential` fallback. The code already commits immediately (`travel()` checks `prefers-reduced-motion`). Keep that. **S.**
7. **60 fps:** animate a single `transform: translate() scale()` on one layer. Re-render at the right resolution only at rest. The current code already does this with `motionTransform` and `settle`. Keep it. Vector works may re-rasterize while the scale changes; set `will-change: transform` only during a flight.

---

## 2. How guided deep zoom is done elsewhere (what I saw)

- **Google Arts & Culture stories.** "12 artworks you'll love to zoom into" is a vertical story, one step per work. Each step has a title, a bold hook and a caption that **names a findable detail**: "Zoom in to the artwork to spot the tiny horses...", "...to see what's reflected in the hare's eye...", "...to spot the optical illusion of a skull...". The hook is a *task* ("spot", "find"), not a description. Opened: https://artsandculture.google.com/story/hAXhy-4s3wl8KA. Art Zoom (2020) uses musicians as narrated guides through Art Camera gigapixel images; the blog post only links to the videos. Opened: https://blog.google/outreach-initiatives/arts-culture/art-zoom/
  - **For Inscape:** detail names should read as hooks ("The hidden fox", "Look at the eye"), not "Detail 1". The editor's placeholder could say: "Name what the visitor should look for".
- **Rijksmuseum (Night Watch).** The 717-gigapixel image is a plain free zoom at rijksmuseum.nl/Nightwatch. The press release says nothing about guided points. Opened: https://www.rijksmuseum.nl/en/press/press-releases/rijksmuseum-publishes-717-gigapixel-photograph-of-the-night-watch. The storytelling ("The Night Watch: every inch a story") is a **separate six-part video series** with hook titles ("Did Rembrandt steal a dog?"), not hotspots on the image. Opened: https://www.rijksmuseum.nl/en/stories/operation-night-watch/the-night-watch-every-inch-a-story
  - **Lesson:** even top museums keep "free zoom" and "the story about details" apart. Inscape's Work explorer combines them in one page (hero + detail cells + text), and that is the distinctive part. Hook-style titles are what make the details feel worth clicking.
- **IIIF.** Regions are addressed as `#xywh=x,y,w,h` on a canvas, "in the Canvas coordinate space, not the image pixel dimensions space". Presentation 4.0 is still a **draft** (4.0.0-draft) and adds Scenes, Cameras and "Guided Viewing and Storytelling" use cases, mainly for 3D. Opened: https://iiif.io/api/presentation/4.0/. The IIIF Image API region syntax supports percentages: `pct:0,0,50,50` is the top-left quadrant. Opened: https://iiif.io/api/annex/openannotation/
- **Media Fragments.** `xywh=percent:25,25,50,50` is the standard way to write "a box in fractions of the media". MDN: percent "seems to work unreliably" in browsers, so it is useful as a **notation**, not as a rendering mechanism. Opened: https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Media_fragments
- **OpenSeadragon.** Uses spring-based viewport animation (`animationTime`, `springStiffness`), a **navigator** minimap that shows the viewport rectangle over a thumbnail, and per-device `gestureSettings*` (scrollToZoom, clickToZoom, dblClickToZoom, pinchToZoom, flickEnabled). Search only: https://openseadragon.github.io/docs/OpenSeadragon.html
- **Google Maps `gestureHandling: 'cooperative'`.** On desktop a plain scroll goes to the page; ctrl or ⌘ + scroll zooms the map, and a plain scroll shows the overlay "Use ctrl + scroll to zoom the map". On touch, one finger scrolls the page and two fingers move the map ("Use two fingers to move the map"). Mapbox has `cooperativeGestures` with the same behaviour. Search only: https://developers.google.com/maps/documentation/javascript/examples/interaction-cooperative and https://docs.mapbox.com/mapbox-gl-js/example/cooperative-gestures.md
- **Scrollytelling (The Pudding, Scrollama).** A sticky graphic sits beside or behind scrolling "steps". When a step crosses an offset line (IntersectionObserver), the graphic moves to that state and the step text is highlighted. On mobile the steps overlay the sticky graphic in semi-transparent boxes. Search only: https://pudding.cool/process/scrollytelling-sticky/ and https://pudding.cool/process/introducing-scrollama/
- **Linked views / brushing.** The standard data-viz pattern: hovering an item in one view highlights the matching mark in another view, before any click. This is the "preview of where you'll go" idea below. (General pattern, no single source opened.)

---

## 3. Proposals for the Work explorer

Slots used below (from ideeen-templates.md): `hero`, `text`, `detail-1..4`.

### 3.1 The detail cell *is* the destination (live crop) - S
Each detail cell renders **the same work, cropped to the view box**. For an SVG, set `viewBox` to the box, or put the same `<img>` in an `overflow:hidden` frame with a transform. The button looks like the place it takes you to, so visitors need no legend. Below it goes a one-line hook caption (the view's `name`). Because the crop is computed from the same fractions as the hero camera, the flight ends on exactly the image the visitor clicked.

### 3.2 Showing what is active - S
- The active detail cell gets an accent ring and `aria-pressed="true"`. The other detail cells dim to about 70% opacity.
- In the hero, **during the flight**, a thin outline of the target box (the same accent colour) draws in and lands on the cell frame at arrival, then fades out over 400 ms. This links the two views without leaving anything on the art.
- **Hover preview (linked brushing):** hovering or focusing a detail cell shows its outline in the hero at the current zoom, before any click. On touch, skip this.
- **Loose state:** when the visitor drags or zooms so that less than about 50% of the active box is still in view, the active ring becomes a hollow ring ("you were here"). Clicking the cell again flies back to it.
- Optional overview pins: when the hero is fitted, small numbered dots (1-4) sit at each box centre, like audio-guide stop numbers. They match small numerals in the corners of the detail cells. Visibility is a toggle in the template, off by default, so the artwork stays clean.
- **Text cell follows:** the steer can drive two slots. `detail-n` sets `hero.camera` **and** `text.caption` (the view's longer note, when there is one). This is the scrollytelling "step text" in bento form. With no note, `text` keeps the chapter text.

### 3.3 Getting back to the overview - S
- A second click on the active detail returns to the whole work. This is already in ideeen-templates.md.
- A "Whole work" control appears in the hero's corner **only when it is not fitted**: a small frame icon plus the label "Whole work". It works like the Maps "re-centre" button.
- Keys: `Escape` or `Home` while the hero has focus (the code already maps `Home` → `choose(null)`). Double-click or double-tap when zoomed in → overview. Double-click when fitted → zoom 2x at the point.
- A minimap (OpenSeadragon navigator style) shows only when zoomed in past 3x: a 64 px thumbnail in the hero's corner with the viewport rectangle; click it to fly. **M**, optional.
- Leaving the page resets the hero to the overview, or to the chapter's start detail (`startId`). Coming **back** in the same session restores the last camera, like browser scroll restoration.

### 3.4 Wheel, swipe and zoom without fighting page navigation - S/M
This is the cooperative-gestures model adapted to a paged room:

| State of hero | Plain wheel / trackpad two-finger scroll | Ctrl/⌘ + wheel, trackpad pinch | Drag (mouse) |
|---|---|---|---|
| **Fitted (overview)** | turns the page (hero is just a picture) | zooms the hero and **captures** it | pans (does nothing useful at fit) |
| **Zoomed in (captured)** | pans the hero | zooms | pans |

- A captured hero gets `data-gesture-owner` (and a subtle inner border, so the state is visible). `ScapeRoom.ignoredTarget` must match `[data-gesture-owner]`, and the room's wheel and swipe handlers must also return on `event.defaultPrevented`. This fixes the bug in §0. It is about 3 lines.
- When the visitor returns to the overview (by any route), the capture is released and the plain wheel turns pages again.
- A first plain wheel over a fitted hero shows a one-time hint chip for 1.5 s: "Pinch or Ctrl + scroll to explore". After that, never again (localStorage).
- While captured, the visitor turns the page with the ladder, the arrow keys (outside the hero focus), or by wheeling **outside** the hero cell. Do not use "overscroll the edge to turn the page", because it fights the pan.
- Keyboard inside a focused hero: ←/→ go to the previous or next detail (the audio-guide "next stop"), and `+`/`-` zoom (exists). ↑/↓/PageUp/PageDown stay page navigation. The current hero code uses the arrows for nudging; move nudging to Shift+arrows.

### 3.5 Touch - M
- **Tablet or landscape room:** one-finger swipe on a fitted hero → page swipe (room rule). **Two fingers** → pinch zoom/pan, which captures the hero (`useCanvasViewport` already has two-pointer pinch). While captured, one finger pans. Double-tap toggles overview / 2x. Set `touch-action: none` on the hero and decide everything in JS.
- **Phone (stacked, native scroll):** make the hero `position: sticky; top: 0` (about 55vh tall) and let the detail cells and the text scroll **under** it as steps. Use an IntersectionObserver (threshold 0.6) on each detail cell: when it becomes the main step, fly the hero to it (shorter, 450-700 ms). Tapping a detail also flies to it. The phone version of the Work explorer then becomes Pudding-style scrollytelling with no morph and no extra layout. Hero `touch-action: pan-y` lets one finger scroll the page; a two-finger pinch zooms the hero. iOS Safari needs `gesturestart` `preventDefault` to block page zoom. Test this on a real iPhone. **M.**
- On phone, tapping the hero opens it full-screen (the existing `CanvasPresentation` dialog) for real free exploration. A sticky 55vh hero is too small for serious panning.

### 3.6 Making details in the editor - S
- In the hero's edit mode, the visitor-style zoom works as usual. A "Detail here" button stores the **current visible box** as a new view. A crosshair drag on the fitted hero draws a box directly.
- Smart start (ideeen-templates idea 4): when a work is dropped on `hero`, offer 3 suggested boxes (centre at 1/3 width, and the two most "busy" corners). For SVG, a cheap busy-ness measure is element density per grid cell from `getBBox()` of the paths.
- Each detail gets a **name** (hook, ≤40 chars) and an optional **note** (≤280 chars, shown in `text` when active).

---

## 4. Better data shape: views as fractions of the work

### Why the current shape breaks in a bento
`view` is in scape-wide world coordinates (and `follow` origins). In the bento a work lives in a **cell** whose size and position change per page, per template and per device. The camera point has to belong to the **work**, not to the room.

### Proposal
Store views **on the work** (keyed by its stable asset id), as **fractions of the work's own bounds** (the SVG viewBox or the image's natural size). This is the same convention as IIIF `pct:` and Media Fragments `xywh=percent:`, but as 0..1 numbers.

```js
// profile document, top level (or per chapter if chapters become separate files)
works: {
  "lsp8:0xabc…:0x0042": {            // stableAssetId of the NFT
    views: [
      { id: "view:eye",  name: "Look at the eye",
        box: { x: 0.612, y: 0.184, w: 0.180, h: 0.120 },   // fractions of the work: x,w of width; y,h of height
        note: "Drawn with one continuous path." },          // optional, shown in the text slot
      { id: "view:fox",  name: "The hidden fox", box: { x: 0.05, y: 0.71, w: 0.22, h: 0.22 } }
    ],
    startView: null            // or "view:eye"; null = whole work
  }
}

// template-driven cell wiring (what steers what), by SLOT not by cell id
cell: { id, slot: "detail-1", work: "lsp8:0xabc…:0x0042",
        steers: { slot: "hero", view: "view:eye" } }   // plus text caption via the template rule
chapter.tour?: { autoplay: false, speed: 1.0 }          // speed multiplies V; durations are computed
```

Rules:
- **Fit:** the camera shows the box with "contain" plus 6% padding in whatever cell aspect it lands in, centred on the box centre. The hero and the detail-cell crop use the same function (`fitBox(box, workSize, cellSize)`), so the thumbnail and the destination always match. For a detail cell, use "cover" so the crop fills the cell. The box centre is always inside it.
- **Validation:** `0 ≤ x, y` and `x + w ≤ 1`, `y + h ≤ 1` (allow −0.25..1.25 if framing beyond the edge is wanted), and `w, h ≥ 0.004` (about 250x max zoom, ample for vector). Round to 4 decimals. At about 70 bytes per view and the 512 KB document cap, this is negligible. Keep `MAX_CAMERA_POINTS` per work, 32 → 12 suggested.
- **Visibility:** keep `PUBLIC`/`PRIVATE` in the draft only, as now (`projectCameraPoints`).
- **Ids:** `view:` + slug, unique per work. The cell references `(work, viewId)`. When the hero's work is replaced, any detail cell whose `work` no longer matches shows "detail of a different work" in edit mode and is hidden for visitors.
- **Why on the work and not on the cell** (refines ideeen-templates.md §3, which put `views` on the cell): the same NFT can appear in a Collection hero, a landing tile and a Work explorer, and its details should come with it. Switching templates or moving the work to another slot never touches the views. Duplicated pages that share cells do not duplicate views.
- **Camera state at runtime** (not stored): `{ cx, cy, w }` in work fractions (the d3/van Wijk view). Width alone is enough because the cell aspect gives the height. Flights interpolate this triple. Convert to a CSS transform only at the edge: `scale = cellWidth / (w * workWidth)`.

### Migration from current `cameraPoints` - S
For each point: resolve its world rectangle (`resolveCameraPoint`, which includes `follow`), find the image module or shape whose frame contains the rectangle's centre, and convert to fractions of that frame: `x = (left - frame.left) / frame.width`, and so on. Points whose centre is in no work are dropped and listed in the editor ("2 camera points could not be placed"). `follow` disappears, because a fraction already moves with the work. `tour.travel` becomes a speed factor (`travel 2.5 s` → `speed 1.0`). `tour.pause` is replaced by the reading-time rule, unless the user set a value.

---

## 5. Effort summary

| Item | Effort |
|---|---|
| Fix room wheel/swipe: respect `defaultPrevented` + `[data-gesture-owner]` | S |
| Interpolate centre + log(width) (drift fix) | S |
| van Wijk path + S/V duration with clamp | S |
| Views as work fractions + migration + validation | S-M |
| Detail cell as live crop, active ring, flight outline, hover preview | S |
| Cooperative capture model (fitted vs zoomed) + one-time hint | S |
| "Whole work" control, Esc/Home/double-tap, second-click-returns | S |
| Text slot follows active detail (steer two slots) | S |
| Spring retargeting on Motion values | M |
| Phone: sticky hero + IntersectionObserver steps | M |
| Minimap navigator | M (optional) |

## Sources
Opened:
- van Wijk & Nuij 2003, Smooth and efficient zooming and panning: https://scispace.com/pdf/smooth-and-efficient-zooming-and-panning-339ds7zmn1.pdf
- d3 interpolateZoom: https://d3js.org/d3-interpolate/zoom
- MapLibre FlyToOptions: https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/FlyToOptions/
- MapLibre camera.ts (flyTo source): https://unpkg.com/maplibre-gl@5.24.0/src/ui/camera.ts
- Reach & North 2018, Smooth, Efficient, and Interruptible Zooming and Panning: https://arxiv.org/pdf/1801.09358
- Google Arts & Culture, 12 artworks you'll love to zoom into: https://artsandculture.google.com/story/hAXhy-4s3wl8KA
- Google blog, Art Zoom: https://blog.google/outreach-initiatives/arts-culture/art-zoom/
- Rijksmuseum 717 gigapixel press release: https://www.rijksmuseum.nl/en/press/press-releases/rijksmuseum-publishes-717-gigapixel-photograph-of-the-night-watch
- Rijksmuseum, The Night Watch: every inch a story: https://www.rijksmuseum.nl/en/stories/operation-night-watch/the-night-watch-every-inch-a-story
- IIIF Presentation 4.0 (draft): https://iiif.io/api/presentation/4.0/
- IIIF Open Annotation annex (pct: region): https://iiif.io/api/annex/openannotation/
- MDN Media fragments (xywh=percent:): https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Media_fragments

Search only (not opened; fetch budget ran out):
- Google Maps cooperative gesture handling: https://developers.google.com/maps/documentation/javascript/examples/interaction-cooperative
- Mapbox cooperative gestures: https://docs.mapbox.com/mapbox-gl-js/example/cooperative-gestures.md
- OpenSeadragon options: https://openseadragon.github.io/docs/OpenSeadragon.html
- The Pudding, sticky scrollytelling: https://pudding.cool/process/scrollytelling-sticky/
- The Pudding, Scrollama: https://pudding.cool/process/introducing-scrollama/
