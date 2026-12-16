# 01: Portfolio and visual storytelling sites (2024-2026), mapped to Inscape

Angle: artist portfolios, visual storytelling sites and museum online exhibitions. What can Inscape take from them for: the "who am I" landing, index lists with hover preview, storytelling transitions between pages, one big work with details, and staying calm and fast?

Written 16 December 2026. Effort: S = 1-2 days, M = 3-5 days, L = more than a week (in React, on the decided design).

**Limits of this research.** Award galleries (Awwwards, Godly, Siteinspire) show their sites as video or screenshots. The text tools can't see the motion on those pages. Two strong 2025 sites blocked automated reading: Anton Repponen's "People Look at Art" (space.repponen.com, robots) and Storm Prod (stormprod.fr, robots). The shared web-fetch budget ran out halfway through, so some claims rest on one source. Where I describe what a site does, it comes from the page I opened, as listed. Where I infer something, I say so.

---

## A. A "who am I" landing that leads into chapters

### A1. The landing as a bookshelf of chapters (Jo Iijima, Readymag Choice 2025)
- **Seen:** Readymag's "Websites of the year 2025" gives Readymag Choice to Jo Iijima's portfolio (https://joiijima.com/). One juror says it "feels like moving through a gallery." Source: https://blog.readymag.com/websites-of-the-year-2025/
- The interview (12 Feb 2026, https://blog.readymag.com/jo-iijima-interview/) describes the structure:
  - The left side of the landing is a shelf of CD/DVD "spines." Each spine is a project and "a gate" into it, and hovering a spine changes its colour.
  - Each project page opens with **one sentence**. Fuller context sits in an **info panel that slides in from the side**.
  - A separate "Universe" page lays out five years of personal work on a horizontal grid, his "personal library."
  - In his words: "structure as the constant," so the varied projects stay grounded. Scrolling is "a storytelling tool."
  - It was built entirely from Readymag presets, with no custom code. That supports "templates made by Inscape" as a sound basis.
- **Inscape:**
  - **Landing template.** Add a `tiles` layout option called "Shelf": 4 to 8 narrow, tall tiles side by side, each showing the chapter title (rotated or stacked) and a strip of its hero work. On hover, the tile takes the chapter's accent colour, and `intro` shows that chapter's one-liner (this is already idea "hover on tile-n steers intro" in ideeen-templates.md).
  - Give every chapter a **`oneLiner`** field (max ~120 characters). It is used in three places: the Landing hover, the Index list `meta` column, and the first line of the chapter's `text` slot. Write it once, show it everywhere.
  - Iijima's side "info panel" maps to the Writing article cell: short text in the cell, and the full article from the Library behind "Read more", scrolling inside its cell.
- **Effort:** Shelf layout S. `oneLiner` field S (it must go into `CELL_KEYS` or the chapter keys, or it gets lost on publish).

### A2. Statement first, works as plain lists (Tyler Hobbs)
- **Seen:** https://www.tylerxhobbs.com/process. One long text column with anchors (Artist Statement, Bio, Process, CV). Studio projects (Fidenza, QQL, ...) are plain bulleted lists that link out to Art Blocks and qql.art. Exhibitions and press are lists of the form "year, title, venue, city."
- **Lesson:** a successful generative artist's own site is mostly words and lists. The works live on platforms. For Inscape, the `intro` text can do the heavy lifting.
- **Inscape:**
  - **Landing `intro` slot.** Allow inline links in the intro text that open chapters ("I draw [mechanical birds] and [cities at night]"). Each link behaves exactly like a tile (`opens: { chapter }`). A text-only landing is then a real option for people with few NFTs, which also fixes the empty-Library dead end from ideeen-templates.md §5.
  - A **CV/Exhibitions** list is a perfect Index list with no previews (see B).
- **Effort:** S to M (the link mark in the text editor, plus the same `opens` handler).

### A3. A small set of fixed templates is how museums do it too
- **Seen:** Exhibit.so (used by the Bodleian, St Andrews and others) offers only four exhibit types: Kiosk, Scroll, Slides, Quiz. Slides is "a presentation-style layout where the user can click forward and backward." Sources: https://exhibitions.bodleian.ox.ac.uk/docs/slides-template and https://nebulousflynn.substack.com/p/a-short-introduction-to-exhibitso
- **Inscape:** this confirms the plan: 5 templates made by Inscape, no user templates in the alpha. Name them by what a visitor does ("Explore one work", "Browse a list") rather than by layout.

---

## B. Index lists with hover preview

### B1. The "Hover Index" pattern, spelled out (Framer Marketplace, 2025-26)
- **Seen:** https://www.framer.com/marketplace/components/hover-index/
  - An editorial list with large titles, a smaller meta column and a year, separated by hairline dividers.
  - When one row is active, **the other rows dim**.
  - The image follows the cursor with a slight lag.
  - **Keyboard focus also shows a row's image.**
  - **Images are preloaded, so the first hover isn't empty.** The first image shows by default.
  - **On touch screens it becomes a plain list** with no floating image.
  - Every row is a real link that can open in a new tab.
- **Related:** Storm Prod's "Hover listing artist" on Awwwards (May 2024) does the same with zoom on video previews (https://www.awwwards.com/inspiration/hover-listing-artist-storm-prod). Framer's "20 artist website examples for 2025" lists hover-reveal loops (Artemis), a "vertical dashboard index by type or theme" (Mass) and hover previews in tiled grids (Plywood) (https://www.framer.com/blog/artist-website-examples/).
- **Inscape, Index list template** (`title`, `list`, `preview`):
  - **Rows:** three columns inside the one `list` cell: title | oneLiner or collection name | year. Hairline dividers. Text at 28px, meta at 20px (above the 20px minimum).
  - **Dim the rest:** the hovered row is full opacity and the others drop to ~35%. bento.page already has this as `hover: { type: 'focus-group', dim }` in `slides/src/model.ts`.
  - **Fixed preview cell, not cursor-follow, by default.** A floating image would sit outside the cell grid and fight the room's perspective. The `preview` cell crossfades (~150 ms, opacity only) to the hovered item. Without hover it shows the first item (the bento.page `hover.default` idea).
  - Optional later: a "follow" style where the preview floats *inside the list cell's bounds* only.
  - **Keyboard:** arrow up and down move focus through the rows and steer `preview`, and Enter opens the item. This costs almost nothing and makes the list usable without a mouse.
  - **Preload:** when the list mounts, load each row's preview at the preview cell's pixel size (pick the right width from LSP4 `images`, which lists several sizes). Use `img.decode()` so the crossfade never shows a half-loaded image.
  - **Phone (stacked):** no hover. Each row gets a small 64px thumbnail at its left, or every 3rd row shows a full-width image. Tap opens.
  - **Group headings inside the list** (Mass "by type or theme"): optional section rows ("2024", "Commissions") that are not clickable. They are still data inside one cell, so the list never counts against the 16-cell limit.
  - **Click = the preview becomes the chapter.** The `preview` image carries `layoutId = stableAssetId` and morphs into the chapter's `hero` (see C1). This is the strongest moment the Index list can offer.
- **Effort:** list cell with dim, keyboard and default preview S. Preload and decode S. Click-to-hero morph across chapters M (idea 3 in ideeen-templates.md).

---

## C. Page-to-page storytelling transitions

### C1. Move one thing, not everything (CyberAgent, via Chrome's view transitions case studies)
- **Seen:** https://developer.chrome.com/blog/view-transitions-case-studies
  - CyberAgent gives **only the hero image** a shared transition between the blog list and the article. On desktop they turn even that off with `view-transition-name: none`, because the movement was too much there.
  - For news pages they gave sections separate names, so **only the new content animates.**
- **Inscape:**
  - **Inside a chapter:** the morph moves all cells with the same id (as decided).
  - **Between chapters** (tile → chapter, index row → chapter): only **one** cell travels, the clicked work (`layoutId` = asset id). Everything else crossfades. This keeps the "aha" moment without 16 cells flying across a 1600×1000 page.
  - **Rule for templates:** each template marks at most one slot as the `arrivalSlot` (Work explorer: `hero`; Collection: `hero`; Writing: `title` or `image-1`).
- **Effort:** S once the cross-chapter `layoutId` from M3 exists.

### C2. The transition hides the loading (Nykaa, redBus)
- **Seen** (same Chrome page):
  - Nykaa's product transitions replaced shimmer placeholders, and the main gain was "perception of speed."
  - redBus uses **direction-aware** slides (a `back-transition` class for going back) and waits for the transition's `ready` promise before changing the route.
- **Inscape:**
  - **Start the morph with the image you already have.** The tile or preview thumbnail is already decoded. Use it as the first frame of the travelling cell, then swap in the full-size image (or the live SVG) after the morph ends. The visitor never sees a blank `hero`.
  - **Direction tells which "next" you used.** "Next page in chapter" moves forward and back reverses. "Next on index" uses a different, lateral motion: the room slides a little sideways and the `title` cell changes. Visitors feel the difference between the two kinds of next without reading a label.
- **Effort:** S (thumbnail-first) and S (direction flag on the transition).

### C3. Motion for React: what to watch for (official docs)
- **Seen:** https://motion.dev/docs/react-layout-animations
  - `layoutId` shared elements, `AnimatePresence` to keep exiting elements, and `LayoutGroup` to sync components that don't re-render together.
  - Scale correction needs `layout` on direct children. Border radius and box shadow are corrected only when set through `style`.
  - `layout="position"` is for content that changes aspect ratio (the position animates and the size snaps).
  - "View Transitions is less performant when animating many elements."
  - **Layout animations don't support SVG elements.**
  - Borders can look stretched (the fix is a padding parent).
- **Inscape, important for a vector artist:**
  - The animated cell must be an HTML `div` wrapping the `<svg>`, never the `<svg>` itself.
  - Cell frames should be drawn as a padding parent or a box-shadow, not a CSS `border`.
  - Text cells whose box changes shape should use `layout="position"` for the text and let the box morph, so letters never squash.
  - Staying with Motion rather than native View Transitions for the 16-cell morph is right according to Motion's own note. Native view transitions could still serve the simple **Fade** fallback, but there is no need. Keep one engine.
- **Effort:** none extra. These are build rules.

### C4. Fixed structure, different reveal per project (Iijima, Cyd Stumpel)
- **Seen:**
  - Iijima: every project has its own scroll-reveal style, while lines, grid and type stay constant (interview above).
  - Cyd Stumpel (Codrops, 17 June 2026, https://tympanus.net/codrops/2026/06/17/always-building-always-learning-cyd-stumpels-journey-through-the-modern-web/) rebuilds her portfolio every year to test view transitions, anchor positioning and scroll-driven animation as **progressive enhancement**. On client sites she uses Swup for more control over page transitions.
- **Inscape:** each template gets a **default transition** (Landing → chapter: Morph with one travelling cell; inside Work explorer: Morph; Writing: Fade; Collection item change: no page change at all, just steering). The per-page Morph/Box/Fade choice stays as an override. Progressive enhancement means: if the 60 fps check fails, or `prefers-reduced-motion` is set, every transition becomes a 200 ms fade.
- **Effort:** S.

---

## D. One big work with details (Work explorer)

### D1. Camera views as relative rectangles (Micrio, the engine behind Rijksmuseum/Q42)
- **Seen:**
  - Micrio's API defines `View` as "a viewport rectangle" (`number[]`), with the example `micrio.camera.flyToView([.25,.25,.30,.30])`, i.e. fractions of the image. Source: https://doc.micr.io/client/api/4.0/modules/Micrio.html
  - Its changelog has "marker tours," "multi-image tours" and "serial tours," plus improved camera transitions (https://static.micr.io/docs/client/4.3/index.html).
- **Inscape:** this backs the proposal in ideeen-templates.md §3: store views as `{x, y, w, h}` in 0-1 **of the artwork**, not of the cell and not in scape coordinates. When flying, fit the rectangle into the hero cell's current aspect ratio with "contain," so a view still works after the template switches or the cell changes size.
- **Effort:** M (moving away from the scape-wide `cameraPoints`), but it removes a whole class of bugs.

### D2. Free wandering plus a guided tour, with UI that fades away (Rijksmuseum "Closer to Johannes Vermeer", Q42 + Fabrique)
- **Seen:** https://q42.nl/en/work/johannes-vermeer (2023, still the reference)
  - All 37 Vermeers sit on one grid, with zoom down to pigment level, smooth "even on mobile."
  - "The user interface quickly fades into the background."
  - Visitors can wander freely or follow a narrated tour.
  - Camera moves and cut-outs set paintings side by side to bring out recurring motifs (pearls, maps, light).
  - Visitors can build their own selection and share it.
- **Inscape, Work explorer** (`hero`, `text`, `detail-1..4`):
  - **UI calms while you explore.** While the visitor drags or ctrl-zooms in `hero`, the other cells dim to ~40%. They return after 1.5 s of no input. This is a CSS opacity change on the page wrapper: S.
  - **"Play details."** A small ▶ in the hero corner flies through `detail-1 … detail-4` in order, about 4 s per stop, with the `text` cell showing each detail's caption. Any drag stops it. This is a tour without a new data model, since it reuses the views: S.
  - **Shareable detail.** `/{profile}/{chapter}#detail-2` opens the chapter with the hero already at that view. A QR code at an exhibition can point straight at one detail (this fits "QR/link straight to a chapter"): S.
  - **Motif juxtaposition** (the same detail across several works) is a later template; see E2.

### D3. Detail captions as an invitation to look (Google Arts & Culture zoom stories)
- **Seen:** https://artsandculture.google.com/story/hAXhy-4s3wl8KA. Each step names the work and gives one prompt: "Zoom in to the artwork to spot the tiny horses…"
- **Inscape:** the placeholder text in an empty detail cell's caption (edit mode) should coach the same voice: "What should people look for here?" The caption shows under the detail thumbnail and in `text` when that detail is active. This is copy only: S.

### D4. Each step drives the image and the text, with layers (Telar, 2025-26)
- **Seen:** https://telar.org/. An open-source IIIF scrollytelling framework with "magnetic waypoints." Each step has **three expandable detail layers** of context, and a browser Compositor where the author **captures coordinates** by zooming the image.
- **Inscape:**
  - Make the steering rule `detail-n → hero.view` also set **`text` to detail-n's note**. When no detail is active, `text` shows the work's main text. The note is short (layer 1), and an optional "more" expands inside the text cell (layer 2, scrolls in the cell). No third layer for the alpha.
  - "Capture coordinates by zooming" equals "camera points made inside the cell" (as decided). Telar validates it as the authoring model.
- **Effort:** M (the steering rule writes to two slots, plus a `note` field per view).

### D5. A fresh detail for every visitor, and a before/after toggle (Cleveland Museum of Art, "Pintoricchio Magnified", Aug 2025 - Aug 2026)
- **Seen:** https://www.clevelandart.org/digital-process-pintoricchio-magnified
  - A 10×10 ft screen beside the real painting.
  - Zone 1 is an "attract loop."
  - Zones 3 to 8 show magnified details, with **a random selection of details for each new visitor.**
  - Visitors can **toggle between before- and after-treatment** images.
- **Inscape:**
  - **Attract drift (opt-in, off by default):** when a Work explorer page is idle for 8 s, the hero drifts very slowly toward a random detail and back. It is off by default because calm comes first (see E).
  - **Vector-native "construction" toggle.** For SVG works, a small toggle in the hero switches to outline mode: injected CSS `* { fill: none !important; stroke: currentColor; stroke-width: 0.6px; vector-effect: non-scaling-stroke }`. Visitors see the paths and anchors behind the image. This is Kevin's equivalent of "before/after treatment," and it only works because the work is vector. It needs the SVG inline or same-origin, not as an `<img>`: S-M.
  - A real before/after (sketch vs final, or two token editions) belongs in the Compare template (E1).

### D6. The room metaphor works (Estheet online museum)
- **Seen:** https://museum.estheet.com/. One hall of 110 paintings at true size in gilt frames with wall labels. You scroll to walk, and tapping a painting plays its story.
- **Inscape:** this confirms the perspective "room" as a frame people understand. The wall label is the lesson: one quiet line (title, year, medium) close to the work, with the story behind a tap. See E3 for the Collection `meta` cell.

---

## E. Calm and fast

### E1. Quiet metadata, no scores (Are.na)
- **Seen:** Pratt IxD critique of the Are.na app (Feb 2026, https://ixd.prattsi.org/2026/02/design-critique-are-na-ios-app-2/).
  - Calm comes from "deliberate restraint": no ads, no trending, no engagement metrics.
  - A two-column grid "at a human pace."
  - Small metadata lines such as "blooms / by Justin Lincoln / 4054 blocks / 8 days ago."
  - Its weak spot: channel pages where description, metadata and connections all carry the same weight. The suggested fix is progressive disclosure.
- **Inscape:**
  - **Collection `meta`:** one line by default ("Name · Collection · 2025 · by @maker"). Attributes, token id, contract and owner sit behind a "Details" disclosure inside the cell.
  - No likes, view counts or floor prices in the default visitor view. "For sale" only appears where the artist puts a sale tile.
- **Effort:** S.

### E2. Concrete speed and calm rules for every template
These are drawn from the sources above: the Hover Index preload, Nykaa's thumbnail-first, CyberAgent's "less movement," the Vermeer UI fading away, and Readymag's jury note that navigation "keeps the photographs central."

1. **One moving thing at a time.** A morph or a camera flight, never both at once. Hover effects are opacity only.
2. **Right-size every image.** LSP4 metadata lists several image sizes. Pick the smallest width ≥ cell pixel width × devicePixelRatio. Load the full original only when the visitor zooms in `hero` beyond 1:1.
3. **Decode before you show.** `await img.decode()` before any crossfade or morph uses an image.
4. **Intent prefetch.** When the pointer hovers a tile or index row for more than 100 ms, prefetch that chapter's first page images (at cell size).
5. **Pages you can't see cost nothing.** Pages other than current, next and previous are not mounted, and G overview uses the existing `PageThumbnail`.
6. **Idle motion off by default.** Parallax, glow and attract drift are opt-in (this matches decision 13).
7. **`prefers-reduced-motion`.** Every transition becomes a 200 ms fade, camera flights jump straight to the view, and Play details steps without flying.
8. **No sound, no autoplay video with sound, ever.**

Effort: S each. Together about M.

### E3. Fewer works per page is a feature (Framer template list)
- **Seen:** https://www.framer.com/blog/artist-website-examples/. "Haze: five best pieces, each on its own slide page, minimal on-page text." "Gualdi: ... up to 12 works per page."
- **Inscape:** the 16-cell and 12-page limits are not a weakness to apologise for. The starter landing should suggest **5 or 6 tiles**, not 16.

---

## F. Mapping summary: template ← pattern

| Template | Slots | Patterns to adopt | Effort |
|---|---|---|---|
| Landing | `card`, `intro`, `tile-1..6`, `backdrop` | Shelf tile layout (A1); hover tile → `intro` shows `oneLiner` (A1); inline chapter links in `intro` (A2); 5-6 tiles in starter (E3) | S |
| Index list | `title`, `list`, `preview` | Dim others, keyboard steering, default first item, preload + decode, phone thumbnails, group headings (B1); preview morphs into chapter hero on click (B1, C1) | S + M |
| Work explorer | `hero`, `text`, `detail-1..4`, `article` | Views as 0-1 rect of the artwork (D1); UI dims while exploring, Play details, `#detail-n` URL (D2); detail steers `text` too (D4); caption voice (D3); vector outline toggle, opt-in attract drift (D5) | S-M each |
| Collection | `title`, `carousel`, `hero`, `meta` | One-line `meta` with Details disclosure, no scores (E1); carousel change = steering, not page change (C4) | S |
| Writing | `title`, `article`, `image-1`, `image-2` | Article as the "info panel" behind short text elsewhere (A1); Fade as default transition (C4) | S |
| All | n/a | One travelling cell between chapters (C1); thumbnail-first morph, direction-aware next (C2); div-wrapped SVG, no CSS borders (C3); reduced-motion fade (C4, E2) | S-M |

---

## G. New template ideas for later (2-3)

### G1. Compare (two states, one camera)
- **Inspired by:** Cleveland's before/after toggle (D5) and the before/after overlay in Framer's "SynthCreator" (E3 source).
- **Slots:** `hero-a`, `hero-b` (or one `hero` with a slider), `text`, `detail-1..3`.
- **Steering:** a detail flies **both** cameras to the same 0-1 view. Dragging one hero moves the other (linked cameras).
- **Use:** sketch vs final, two editions of a token, the same motif in two works, outline vs fill for vector.
- **Feasible because** views are relative to the artwork (D1). If both works share an aspect ratio, one view fits both.
- **Effort:** M.

### G2. Guided tour (one work, every page is a step)
- **Inspired by:** Exhibit.so Slides (A3), Telar's waypoints (D4), the Vermeer narrated tours (D2) and the Google Art Zoom steps (D3).
- **Slots:** `hero` (same cell id on every page), `step-text`, `step-count`.
- **How it works:** each page in the chapter stores a **per-page view override** for `hero` plus its own `step-text`. "Next page" morphs to the next step, so the camera flies and the text changes. It uses the page morph rather than a new mechanism.
- **Watch out:** this needs per-page overrides on a shared cell, which is risk 5 in ideeen-templates.md. Store the view on the page (`page.overrides[cellId].view`), not on the cell.
- **Effort:** M.

### G3. Archive / Universe (everything, by time)
- **Inspired by:** Iijima's horizontal "Universe" page of five years of work (A1), the Vermeer grid of all 37 paintings that visitors can rearrange (D2) and Framer's "Mass" dashboard index (B1).
- **Slots:** `title`, `timeline` (one cell: a dense horizontal strip of small thumbnails with year markers, scrolls inside the cell), `hero`, `meta`.
- **How it works:** it is the Collection template with a time axis. Clicking a thumbnail steers `hero` + `meta`. It is filled automatically from all curated works sorted by mint date, so it costs the user zero effort, and it is a strong second chapter for every new profile.
- **Effort:** M (an in-cell horizontal scroll needs the gesture isolation from risk 4).

---

## Sources opened
- https://blog.readymag.com/websites-of-the-year-2025/
- https://blog.readymag.com/jo-iijima-interview/ (Feb 2026)
- https://www.tylerxhobbs.com/process
- https://www.framer.com/marketplace/components/hover-index/
- https://www.framer.com/blog/artist-website-examples/ (2025)
- https://www.awwwards.com/inspiration/hover-listing-artist-storm-prod (May 2024)
- https://muz.li/blog/top-100-most-creative-and-unique-portfolio-websites-of-2025/ (a list only, with little interaction detail)
- https://developer.chrome.com/blog/view-transitions-case-studies
- https://motion.dev/docs/react-layout-animations
- https://tympanus.net/codrops/2026/06/17/always-building-always-learning-cyd-stumpels-journey-through-the-modern-web/
- https://q42.nl/en/work/johannes-vermeer
- https://doc.micr.io/client/api/4.0/modules/Micrio.html and https://static.micr.io/docs/client/4.3/index.html
- https://artsandculture.google.com/story/hAXhy-4s3wl8KA
- https://telar.org/
- https://exhibitions.bodleian.ox.ac.uk/docs/slides-template and https://nebulousflynn.substack.com/p/a-short-introduction-to-exhibitso
- https://www.clevelandart.org/digital-process-pintoricchio-magnified (Aug 2025 - Aug 2026)
- https://museum.estheet.com/
- https://ixd.prattsi.org/2026/02/design-critique-are-na-ios-app-2/ (Feb 2026)
- Could not open: https://space.repponen.com/peoplelookatart/ (robots), https://www.stormprod.fr/talents/ (robots).
