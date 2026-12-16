# 04 — Editing on the page itself + the first 5 minutes

Research angle: edit toggle on a live page, drawer → slot drag (replace vs swap), small contextual panels, template switching that keeps content, autosave + one Publish with an "unpublished" dot, empty states, starter templates, onboarding to a beautiful page in under 3 minutes, undo. Includes what users complain about, then concrete UX specs for Inscape.

Date: 2026-12-16. Sources I opened are marked [opened]. Sources I only saw in search results (the shared fetch budget ran out) are marked [search only]. Claims from general product knowledge are marked [from memory, verify].

---

## 1. What happened to bento.me (and why it matters for Inscape)

- Linktree bought Bento (2023). On Dec 2025 Bento announced it **shuts down on 13 Feb 2026**. All user and profile data is deleted, and links redirect to Linktree. Users get an export (zip of images, videos, links, copy) from page settings plus a Linktree Pro offer. Linktree says it added "visual layouts, content blocks and media embeds" inspired by Bento. The same pattern happened with Koji in Jan 2024: bought, then shut down. [opened] https://alternativeto.net/news/2025/12/bento-to-shut-down-in-2026-as-linktree-takes-over-and-offers-migration-path , [opened] https://taplink.at/en/blog/bento-me-over.html
- Read.cv (profiles + Posts + Sites) was bought by Perplexity on 17 Jan 2025 and shut down on 16 May 2025, with an export to JSON/Markdown. [opened] https://techcrunch.com/2025/01/17/perplexity-acquires-read-cv-a-social-media-platform-for-professionals/ , [opened] https://indieweb.org/Read.cv
- Afterwards a bento-style clone appeared that stores the page on the user's own protocol account: **blento.app** ("your personal website on atproto"). It has a `mobile-editing` branch and a `layout-mirror.ts` file that derives one layout from the other. [search only / file page opened but code not shown] https://tangled.org/flo-bit.dev/blento/blob/mobile-editing/src/lib/website/layout-mirror.ts

**Lesson for Inscape:** the two best-loved "beautiful profile" products of 2023–24 both died, and users lost their pages. Inscape's profile is written to the user's own Universal Profile. That is a real selling point, so say it in the UI. Publish dialog subline: *"Your page is stored on your Universal Profile. It stays yours, even without Inscape."* Effort S (copy only).

### Bento.me onboarding (the benchmark for "beautiful in 3 minutes")
SaaSFrame captured Bento's account flow (March 2023) [opened] https://www.saasframe.io/examples/bento-account-setup?031bc465_page=1 :
1. Claim your link → 2. Create account → 3. Add social links (empty → filled) → 4. Add personal links → 5. "Profile ready" → 6. Editor.
- The editor opens **already filled** with the social cards from step 3. Only the avatar ("Upload Avatar", dashed circle), "Your name" and "Your bio..." are placeholders.
- A **floating bottom bar**: green **"Copy my Link"**, **Desktop / Mobile** toggle, black **"+"** to add.
- No Publish button. Every edit was live straight away (autosave = publish).

Inscape can do better on the first point. LSP3 already holds name, avatar, bio and links, and the UP already holds NFTs. So we can skip all the "add your stuff" steps and open on a filled page.

---

## 2. What I saw per product

| Product | Pattern | Source |
|---|---|---|
| **Framer On-Page Editing** (Aug 2025, expanded Jan 2026) | A round **"Edit"** button on the right side of the *live* site. Owners and collaborators can see it; it can be moved anywhere on screen since Jan 2026. In edit mode, editable text, images and components get **blue outlines**: hover, click, edit. The editor bar has "Add Page" and "Show All Fields". You leave with **"Finish Editing"**, which emails people who can publish; changes go live only after they publish. Jan 2026 added drag-and-drop rearranging on the page, one-click variant swaps, and **layer lock (⌘L)**. Layout templates and overlays cannot be edited on the page. | [opened] https://www.framer.com/help/articles/on-page-editing/ , [opened] https://www.framer.com/updates/on-page-editing , [opened] https://www.cmswire.com/digital-experience/framer-expands-on-page-editing-with-drag-and-drop-localization |
| **Framer publishing** | **"Publish"** at top right. Optional Staging / Production tabs and "Deploy Latest". **"View Changes"** lists the edits since the last publish, with the avatar of whoever made each one. Deploy status and errors show inline, and clicking an error jumps to the element. | [opened] https://www.framer.com/help/articles/publishing-your-framer-website/ , [opened] https://www.framer.com/updates/publishing-update |
| **Webflow Edit mode** | Enter by adding **`?update`** to any page URL, or from the dashboard. Hover shows a **blue outline**. Click shows a small **edit icon above the element**: pencil = text, link = URL, landscape = replace asset, gear = image settings. Changes **save automatically**. "Last edit wins". Managers can lock elements. CMS edits are drafts until **"Publish now"**. | [opened] https://help.webflow.com/hc/en-us/articles/33961251014931-Edit-mode |
| **Squarespace Fluid Engine** | Enter with **"Edit"** on the page. **"Add Block"** sits top-left of each section. The grid appears while dragging, and **G** toggles the grid. Users complain that blocks snap to whole cells, the **mobile layout breaks** (headings drop below buttons), mobile edits change desktop text too, images crop unexpectedly, the editor "sometimes adds extra rows", there's no tablet breakpoint, and big pages edit slowly. | [opened] https://support.squarespace.com/hc/articles/6421525446541 , [opened] https://dozro.squarespace.com/squarespace/fluid-engine-squarespace , [opened] https://launchthedamnthing.squarespace.com/blog/fluid-engine-update |
| **Carrd** | Start from a template chosen by purpose (Profile, Landing, Portfolio…) or a blank page. Click an element and an **options panel opens on the left**. Undo/redo plus continuous saving, which reviewers call "a big plus". Reviewers say you can learn it "in probably less than 10 minutes". Complaints: dragging "snaps too easily"; in two-column layouts, moving one column moves the other; one reviewer wished **edits could be pending without the site going offline**; "user-unfriendly at the start, lacks an immersive tutorial"; templates look alike. | [opened] https://firstsiteguide.com/carrd-review/ , [opened] https://www.capterra.com/p/210119/Carrd/reviews |
| **Gamma** | Select a card, then **Layouts** in the top toolbar: accent image left / right / top / none / background. **The text stays put.** "Agent" restyles the whole deck and keeps the content. An open feature request asks to "apply layout changes from one card to another", meaning no "apply to all similar" yet. | [opened] https://help.gamma.app/en/articles/11969695-how-do-i-style-cards-and-adjust-layout-settings-in-my-gamma , [search only] https://ideas.gamma.app/ideas/p/apply-layout-changes-from-card-to-another |
| **Pitch** | "Add slide", then **Layouts** tab next to Templates. New layouts take the style of the selected slide. The page does not cover switching an existing slide's layout. | [opened] https://help.pitch.com/en/articles/7003075-add-slides-to-your-deck |
| **Keynote layouts** | Format sidebar → **Slide Layout**. Reapplying a layout **does not delete content**; it resets placeholders to their default position and style. Placeholders = named slots. | [opened] https://support.apple.com/en-in/guide/keynote/apply-a-slide-layout-tan584189747/15.1/mac/1.0 |
| **Keynote Magic Move** | Duplicate the slide (**⌘D**), move or resize objects, then add Magic Move. Objects on both slides animate; objects on only one slide fade. Options: duration, "Fade Unmatched Objects", text matching by Object / Word / Character. **Complaint:** you cannot *force* which objects match. Users fake it by grouping with invisible shapes or changing transparency by 1%. PowerPoint Morph has `!!name` for this. | [opened] https://support.apple.com/en-ph/guide/keynote/tanff5ae749e/mac , [opened] https://discussions-cn-prz.apple.com/thread/254026886 |
| **Canva change template** | Templates panel → pick one. Only some categories keep your edits. Otherwise it asks **"Replace current page"** (which "will undo all edits on the page") or **"Add as new page"**. "Apply all N pages" replaces every page. The fallback is Undo. | [opened] https://www.canva.com/help/change-template |
| **Linktree (Sep 2025)** | "Smarter profile editor" with **live previews**. **"Enhance"** = a one-click suggestion of layout, wallpaper and colours based on top-performing Linktrees. Suggested Titles fills in link names. Canva integration. | [opened] https://linktr.ee/blog/smarter-design-tools |
| **Cosmos** | Curation model: everything you save is an *element*, elements live on your profile, and collections group them (they can be private). A good model for Inscape's Library vs Curation split. | [opened] https://help.cosmos.so/en/articles/11846092-intro-to-cosmos |
| **Super.so** | A Notion page becomes a website. By default it syncs automatically; there is an optional **"manual publishing"** mode, because auto-sync pushes half-finished edits live. | [search only] https://docs.super.so/manual-publishing , https://super.so/guides/how-to-manually-control-content-publishing |
| **Notion** | ⌘Z / ⌘⇧Z. Undo inside a text block is the text's own undo; outside it, undo works on block moves and deletes. Page history plus Trash for bigger restores, kept longer on paid plans. | [search only] https://www.notion.com/help/duplicate-delete-and-restore-content , [from memory, verify] |

### What users complain about (pooled)
1. **Moving one thing moves others**: snapping, reflow, extra rows (Carrd, Fluid Engine). → Inscape: fixed slots, and a drop never reflows anything.
2. **Separate mobile editing that leaks into desktop** (Fluid Engine, readymag forum). → Inscape: no phone editing; the phone view comes from reading order. Offer a read-only "Phone preview" only.
3. **Images cropped unexpectedly** (Fluid Engine). → Inscape crops by design, so show the crop *while dragging* and give a "Whole / Fill" choice in the panel.
4. **Edits go live before they're ready** (Carrd review, Super.so's reason for manual publishing). → Inscape: autosave a draft, one Publish.
5. **Changing template destroys edits** (Canva "Replace current page will undo all edits"). → Inscape: switch by slot, with nothing deleted.
6. **No control over what morphs into what** (Keynote). → Inscape matches by stable cell id and NFT id, which is better than Keynote. Show the match in the editor (see §3.6).
7. **Platform death** (bento.me, Read.cv, Koji). → Inscape stores data on the UP.
8. **No guided start** (Carrd "lacks an immersive tutorial"). → Inscape: starter landing already filled, plus 3 one-line hints.

---

## 3. UX specs for Inscape

Words to use in the UI: **Edit**, **Library**, **Layout**, **Publish**, **Detail** (never "camera point"), **Chapter**, **Not placed**.

### 3.1 Edit toggle on the live page — Effort S
- **Who sees it:** only the connected owner of this UP, on their own profile URL.
- **Where:** a round button at **bottom-right**, 44px, label **"Edit"** with a pencil icon. It sits outside the room, so it never covers a cell. (Framer: a round Edit button on the right side of the live page.)
- **Unpublished dot:** when there are unpublished changes, the Edit button carries an 8px dot (accent colour). Tooltip: *"You have changes that aren't published yet."*
- **Entering edit mode:** click Edit, press **E**, or open `/<profile>?edit` (Webflow's `?update` pattern). This works for chapter URLs too, so you edit the page you are on.
- **What changes on screen in edit mode:**
  - The room stays. Parallax and glow pause (less motion while dragging). The page shrinks to about 88% so the drawer fits on the left.
  - **Top bar** (48px, centred over the room): `[Page 2 of 4 ▾]  [Layout]  [+ Page]  ·  Saved ✓  ·  [Preview]  [Publish ●]  [Done]`
  - **Left:** Library drawer (3.3).
  - **Hover** on a cell: 2px outline in the accent colour plus the slot name as a small label top-left (`hero`, `detail 1`, `tile 3`), the way Webflow and Framer show blue outlines.
  - Empty slots show their prompt (3.7). Visitors never see these.
- **Leaving:** **"Done"** button, **E**, or **Esc** (when no panel is open). Leaving does *not* publish. If there are unpublished changes, the dot stays on the Edit button and a toast says *"Saved as draft. Visitors still see the published page. [Publish]"*.
- **Preview:** **P** or the "Preview" button shows exactly what visitors see: no outlines, full room, morph on. Esc returns to edit.
- Desktop only: below 1024px wide the Edit button does not appear. On phone the owner sees a small "Edit on a computer" note in the profile menu.

### 3.2 Autosave + one Publish + the dot — Effort M (the signature work is separate, see ideeen-templates risk 2)
- **Autosave:** each operation (drop, swap, text, layout switch, detail) saves after 600ms of quiet: first to IndexedDB (instant), then to the Inscape draft store when it exists. The status text in the top bar cycles **"Saving…" → "Saved"**. Offline: **"Saved on this computer"**. Keep the published JSON and the draft JSON side by side; "has changes" = `draftHash !== publishedHash`.
- **Publish button:** in the top bar on the right, label **"Publish"**, filled accent with a dot when there are changes. When there are no changes it is greyed out and reads **"Published"** (with a check).
- **Publish dialog** (small, centred, 420px). Pattern from Framer's "View Changes":
  - Title: **"Publish your page"**
  - A short change list made from the diff: *"Landing: 2 works replaced · New chapter 'Vectors 2024' (3 pages) · 1 article updated"*
  - Checks first, as green/red lines: *"Wallet connected"*, *"Enough LYX for the transaction"* (or relayer quota), *"Size: 214 KB of 512 KB"* (meter).
  - Subline: *"Your page is stored on your Universal Profile. It stays yours, even without Inscape."*
  - Buttons: **"Publish"** (primary) · "Cancel". Under the primary button: *"One signature in your wallet."*
  - After clicking, the steps show inline: *"Waiting for your signature…" → "Writing to LUKSO…" → "Live ✓"*, then **"View live page"** and **"Copy link"**.
  - Failure (rejected or out of gas): *"Not published. Your changes are safe as a draft."* and **"Try again"**.
- **Discard:** in the Publish button's ▾ menu: **"Discard unpublished changes…"**. The confirm shows the same change list and the button **"Discard changes"** (destructive red). This is the "big undo" back to the published version.
- **Two devices:** if a draft on another device is newer, show a banner: *"You have a newer draft from 14:32 on another device. [Use that draft] [Keep this one]"*. M; skip in alpha if drafts are local-only.

### 3.3 Library drawer — Effort M
- **Where:** a left side panel, 300px, open by default in edit mode. Toggle with **L** or the drawer edge tab "Library". The room shifts right instead of being covered.
- **Header:** "Library" + search field (*"Search your works"*) + a **"+ Add from profile"** button, which opens Curation (pick from the UP inventory).
- **Tabs:** **Works** · **Writing** · **Not placed (n)**. The last tab appears only when n > 0 and gets a badge.
- **Items:** square thumbnails, 3 per row, name on hover. Small marks: "on page" (a dot when the item is used on the current page) and "used 2×" for elsewhere. The Library is the *source*: placing an item does not remove it from the Library (unlike Bento's "add a widget" model). Cosmos model: elements → collections.
- **Folders:** Curation folders show as stacked thumbnails. Dragging a folder onto a carousel slot fills the whole carousel (idea 4 in ideeen-templates).

### 3.4 Drag: drawer → slot = replace, slot → slot = swap — Effort M
- **Drag start:** after a 4px move (shorter is a click). Use dnd-kit (`@dnd-kit/core`, PointerSensor `activationConstraint: {distance: 4}`). The thumbnail becomes a 120px ghost.
- **While dragging:**
  - **Valid slots light up**, each with a 2px dashed accent border. A slot is valid if its role accepts the item: work slots accept NFTs, article slots accept Writing. Invalid slots (profile card, text-only slots, the Index list) dim to 40% opacity. This fixes the "dragging onto the profile card" problem.
  - **Hovering a valid slot shows the crop live:** the work appears inside the slot at its real crop at 70% opacity. This answers the Fluid Engine complaint about images cropping unexpectedly.
  - Nothing else on the page moves. No reflow, no rows added.
- **Drop from drawer on a filled slot = replace.** Text, link, "opens" and steering on that cell stay; only the asset changes. Detail points belong to the old work, so they are dropped, and the toast says so. Toast (bottom-centre, 5s): *"Replaced 'Night Grid' with 'Fold 03'. [Undo]"*, plus *"3 details removed"* if any.
- **Drop from drawer on an empty slot = place.** No toast (the result is visible).
- **Drag slot → slot = swap.** Pick up a cell's content by dragging the cell itself, in edit mode with no panel open. While hovering the target, the target's content is shown as a ghost at the origin, so the swap is visible before you let go. On drop, both cells morph to their new places with the same Motion layout animation that visitors see (that's free delight, the Keynote Magic Move effect). Only *content* swaps; slot geometry is fixed by the template.
- **Drop outside any slot** cancels the drag. Dragging a cell's content **onto the Library drawer** = "remove from slot". Toast: *"Removed from 'tile 3'. [Undo]"*.
- **Shared cells** (a cell used on two pages, risk 5): dropping on a shared cell changes *this page only*, by forking the cell. Toast: *"Changed on this page only."* A small link in the cell panel, "Use on all pages", re-links it. S once fork logic exists.
- **Keyboard / click alternative** (also helps trackpad users): click an empty slot and the drawer filters to items that fit, with the header *"Choose a work for 'hero'"*. Click an item to place it. Or select a cell, focus a Library item and press **Enter** = place in the selected slot.

### 3.5 Small cell panel (only on click) — Effort M
- **Trigger:** clicking a cell in edit mode selects it (solid outline) and opens a **popover anchored to the cell edge** with the most free room. 260px wide, never over the cell itself. Only one is open at a time. **Esc** or a click on empty room closes it. Hover shows no panel (Webflow shows a small icon row above the element; we keep it to selection outline + panel).
- **Contents by slot role** (short, at most 6 rows):
  - **Work slot:** thumbnail + name → **"Replace…"** (opens the drawer filtered) · **Fit:** `Fill | Whole` (segmented) · **Details:** "3 details · Edit" (enters detail mode, 3.6) · **When clicked:** `Nothing | Open chapter ▾ | Link ▾` · **"Remove from slot"**.
  - **Text slot:** no panel needed for typing. Double-click to edit in place; the panel holds only size (`S M L`, ≥ 20px) and alignment.
  - **Tile:** **When clicked:** `Open chapter ▾ / Make a chapter… / Link / Nothing`. "Make a chapter…" opens the layout picker (3.6) with this tile's work already in `hero`.
  - **Profile card:** "Edit profile info" (LSP3) · "Show on this page" toggle.
- **Lock** (later, from Framer's ⌘L): skip in alpha.

### 3.6 Layout (template) switching that keeps content — Effort M (slot-keyed apply) + S (UI)
- **Where:** the **"Layout"** button in the edit top bar, or shortcut **⇧L**. It opens a horizontal strip of template cards *below the top bar* (not a modal). Each card is a live mini-render of **your own content** in that template (not stock art), so you see what you get. Gamma and Keynote change the layout and keep the text; Pitch shows layouts in the style of the current slide.
- **Hover a card** → the page previews that layout, morphing to it. **Mouse out** → it morphs back. **Click** = apply. **Esc** = close the strip without changes.
- **Rule:** content follows the slot name. Then role: a `hero` with no match goes to the first free work slot. Leftovers go to **Not placed** in the Library and are never deleted (unlike Canva's "Replace current page will undo all edits").
- **After applying, toast:** *"Switched to Collection. 2 works moved to Not placed. [Undo] [Show]"*.
- **Card labels** (the five alpha templates): **Landing** · **Index** · **Work explorer** · **Collection** · **Writing**. Under each, one line: *"One big work you can explore, with details"* and so on.
- **Morph pairing visibility** (fixes Keynote's complaint): in Preview, holding **Alt** shows matching numbers on cells that will morph to the next page. S, nice-to-have.

### 3.7 Empty states and the starter landing — Effort S–M
- **Empty slot (edit mode only):** a dashed border, a centred icon and one line by role: work slot *"Drag a work here"*, article slot *"Drag an article here"*, tile *"Drag a work, or click to link a chapter"*. A secondary line in small text shows the slot name. **Visitors:** an empty slot renders as quiet room surface (same material, no border). If a whole template row is empty, it collapses in the phone stack.
- **Empty Library:** a big card in the drawer: *"Pick the works you want to show"* + button **"Choose from my profile"** (opens Curation with the 12 newest NFTs **pre-selected**). One-click option: **"Use my 12 newest"**.
- **No NFTs on the UP at all:** the drawer says *"Your Universal Profile has no NFTs yet. Inscape shows works you own or made as NFTs."* + link **"How to mint your first work"** + **"Write an article instead"** (Writing tab). The landing still shows the card + intro text, so the page is not broken.
- **Starter landing (new profile):** created on first visit, *before* any question:
  - `card` = LSP3 name, avatar, links (Bento had to ask for these in 4 onboarding steps; we already have them).
  - `intro` = LSP3 description, or else *"Hi, I'm {name}."* in a large font.
  - `tile-1..6` = the 6 newest curated works (or the newest NFTs if Curation is empty). `backdrop` = the newest *created* work if one exists.
  - Not published yet. The Publish dot is on from second one.

### 3.8 Onboarding: a beautiful page in under 3 minutes — Effort M
A target script (times are goals to measure in a hallway test):

| Time | Screen | Text / action |
|---|---|---|
| 0:00 | Sign in with Universal Profile | (existing flow; ask the upload permission here for the session, so Publish needs only 1 signature later) |
| 0:20 | **"Pick your works"**, a full-screen Curation grid | Title: *"Which works do you want to show?"* The 12 newest are pre-selected. Buttons: **"Continue with 12"** · "Choose later". |
| 0:45 | Starter landing, **in edit mode**, the room visible, already filled | One hint bubble at a time (3 total, dismissable, never shown again): ① near the drawer: *"Drag a work onto any tile to swap it in."* ② near Layout: *"Try another layout. Nothing gets lost."* ③ near Publish: *"Happy? Publish puts it on your Universal Profile."* |
| 1:30 | User drags one work onto the big tile | Success toast with Undo; hint ② appears |
| 2:00 | Click a tile → "Make a chapter…" → pick **Work explorer** | The tile's work is already in `hero`; 3 suggested details already placed (idea 4) |
| 2:30 | **Preview (P)** → sees the morph from tile into chapter | Optional; the "aha" |
| 2:45 | **Publish** → 1 signature → "Live ✓" + **Copy link** | Bento's "Copy my Link" was the very first button. Same here. |

- Never block on a tutorial. Hints are anchored tooltips, max 1 visible, and Esc dismisses all of them.
- An Enhance-style shortcut (Linktree): a **"Arrange for me"** button in the Layout strip puts the most-liked/newest work in `hero` and orders tiles by colour/brightness. L if smart, S if just "newest first". Later.

### 3.9 Undo — Effort S–M
- **Shortcuts:** **⌘Z / Ctrl+Z** = undo; **⇧⌘Z / Ctrl+Shift+Z / Ctrl+Y** = redo.
- **Scope:** every document operation is one undo step: place, replace, swap, remove, layout switch (one step, even though it moves many cells), detail add/move/delete, text commit (on blur), page add/delete/reorder.
- **Inside text editing** (contenteditable focused): the browser's own text undo, as in Notion. Global undo resumes after blur.
- **Every destructive toast has an [Undo] button**, same action as ⌘Z.
- **Depth:** 100 steps per session. Use Immer `produceWithPatches` and store inverse patches (the doc is ≤512 KB, so snapshots would cost too much memory at 100 steps; patches are tiny). Undo history survives autosave but not a reload. After a reload, "Discard unpublished changes" is the way back.
- **Publish does not clear undo.** Undoing after a publish just creates new unpublished changes (the dot comes back).
- **Later (L):** "Published versions": every publish is an on-chain `setData`, so a version list could be read from past transactions/IPFS CIDs and restored. Version history for free; no other bento product has it on-chain.

### 3.10 Keyboard shortcuts (edit mode, desktop)
| Key | Action |
|---|---|
| **E** | Toggle edit mode (owner only) |
| **Esc** | Close panel → clear selection → leave edit mode (in that order) |
| **P** | Preview as visitor (Esc back) |
| **L** | Toggle Library drawer |
| **⇧L** | Open Layout strip |
| **G** | Overview of all pages (already decided; also works in edit) |
| **← / →** or **PgUp / PgDn** | Previous / next page |
| **⌘Z / ⇧⌘Z** | Undo / redo |
| **Delete / Backspace** | Remove content from the selected slot (toast with Undo) |
| **Enter** | Library item focused + slot selected → place; cell selected → open its panel |
| **Tab / ⇧Tab** | Move selection through cells in reading order |
| **D** | In a work cell in detail mode: "Add detail here" at the current camera view |
| **⌘D** | Duplicate page (Keynote habit for building a morph) |
| **?** | Shortcut sheet |
Do not bind single letters while a text field is focused.

---

## 4. What NOT to copy
- Framer's "Finish Editing → email a publisher" review step: it's for teams. Inscape alpha is one owner.
- Separate mobile layout editing (Fluid Engine, Carrd, Bento's Desktop/Mobile toggle): this is the top complaint source. Read-only "Phone preview" only (S).
- Canva's "Replace current page": a template switch must never delete.
- Free pixel placement or snapping options: fixed slots avoid every "moving one moves the other" complaint.

## 5. Effort summary
| Item | Effort |
|---|---|
| Edit toggle, top bar, hover outlines, `?edit`, E/Esc/P | S |
| Autosave to IndexedDB + "Saved" status + draft/published hash + dot | S–M |
| Publish dialog with change list, checks, steps, discard | M |
| Library drawer with tabs, search, Not placed | M |
| dnd-kit drag: valid-slot highlight, crop preview, replace/swap, toasts | M |
| Cell popover by role | M |
| Layout strip with live mini-renders + slot-keyed apply + hover preview | M |
| Empty states + starter landing from LSP3 + newest NFTs | S–M |
| Onboarding hints (3) + "Pick your works" step | S |
| Undo/redo with Immer patches | S–M |
| Published-version history from chain | L (later) |

## 6. Gaps
- I couldn't open Notion's and Super.so's help pages or the blento README (the shared fetch budget ran out). Treat those rows as unverified.
- No first-hand test of Bento's editor before shutdown; its editor details come from the SaaSFrame capture (2023).
