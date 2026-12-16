# 02: How web3 platforms let artists and collectors present work (2024-2026)

Research for Inscape "profile as bento". Written 16 December 2026.
Angle: Gallery.so, Deca, OnCyber, Foundation (Worlds, Galleries, Story), Zora, objkt, Highlight, Manifold (Gallery / Curate pages), Exchange.art, Sound.xyz, OpenSea (as a baseline), and LUKSO (LSP28 Grid on universaleverything.io, mini-apps, Universal Page, LSP5/LSP12, BurntPix).

Method note: the shared WebFetch budget ran out several times during this run, so some pages could not be opened. Where I state something I could not open a page for, it is marked **(unverified)**. Everything else comes from the page linked next to it.

---

## 0. Ten-line summary

1. **The big story of 2026 is platform death, not editor features.** Nifty Gateway (closed 23-26 Feb 2026), Rodeo (read-only 10 Feb, off 10 Mar 2026), Gallery.so (wind-down announced 12 Mar 2026), Foundation (offline April 2026), Exchange.art (closed 1 Aug 2026), fxhash (farewell, Aug 2026), Sound.xyz (maintenance mode, then its successor Vault closes 31 Dec 2026). Every one of these took its profile pages, galleries and links with it.
2. **What survives is what lives on chain.** Tokens survived; hosted gallery views, listing pages, curator text and links did not. Foundation's IPFS pinning is only promised until 27 April 2027. Inscape's plan (the profile is written to the Universal Profile) is the right answer, and Inscape should say so loudly and make it true for links and media too.
3. **The editors that people praised were plain.** A Gallery.so user: "the simplicity of it... Anything more takes away from the art on the screen", plus "I can quickly share my custom URL". Gallery's own rebrand made "collections the hero", using off-white and off-black so the works stand out.
4. **Grouping beats grids.** Deca galleries group works under "[Series] by [Artist]" headings, with an intro and a featured work. Manifold Gallery has "sections to group related works". Sound had "Shelves" (one item can be on several shelves).
5. **Speculation pivots drove artists away.** Zora turned every post into a tradeable coin (April 2025). Its former head of community said the focus moved "from culture" to "speculation". Gallery's founding post said marketplaces put attention on prices and bids. Do not lead with price.
6. **Storytelling blocks around works are valued.** Foundation's exhibition "Story" tab used text blocks (max 1,000 chars), images, video and the exhibition's own NFTs (each only once), reordered by drag.
7. **Live status works better than a price tag.** Manifold Gallery shows live-drop status for claims and burns. Foundation had "Spotlight" for one featured item. Sound let collectors feature one item at the top: "Set it & forget it or change it as often as you'd like".
8. **3D rooms fail when there is no sequence.** MoMAA (May 2025): "Without sequence, the visitor doesn't journey. They drift." and "Don't build a teleport. Build a threshold." Inscape's paged room with a ladder and chapters already answers this. Keep it paged.
9. **LUKSO already has a profile-layout standard: LSP28 The Grid.** It uses tabs, 2-4 columns, tiles 1-3 wide/high, and types IFRAME/TEXT/IMAGES/X/INSTAGRAM/QR_CODE. It is shown on universaleverything.io. Mini-apps run in an iframe and get the grid owner as `contextAccounts` and the visitor as `accounts` (UP Provider). Inscape can be a Grid tile at little cost.
10. **Inventory hygiene is a solved pattern.** OpenSea uses multi-select, an eye icon and a Status dropdown (Visible/Hidden). Alchemy flags spam by contract behaviour. On LUKSO, the LSP1 receiver writes LSP5 entries automatically when assets arrive, so unsolicited assets do show up in the inventory.

---

## 1. Status board, December 2026

| Platform | Status | When | Source |
|---|---|---|---|
| Nifty Gateway | Closed. Media moved to Arweave, old metadata hosted "indefinitely" | Withdrawal-only, closed Feb 2026 | https://www.theblock.co/amp/post/387310/nifty-gateway-promises-permanent-nft-hosting-shutdown-update , https://www.theartnewspaper.com/2026/03/11/nifty-gateway-shut-down-nft-marketplace-evolving |
| Rodeo (Foundation team's social app) | Closed. Read-only 10 Feb, off 10 Mar. Media/metadata export to Arweave, migration assistant | Announced 27 Jan 2026 | https://cointelegraph.com/news/rodeo-becomes-2nd-nft-platform-announce-closure-this-week |
| Gallery.so | "Gallery as a company is winding down" | X post of 12 Mar 2026 (date decoded from the post ID). The post could not be opened (robots); the text is from the search result title | https://x.com/GALLERY/status/2032184859305644396 |
| Foundation | Offline indefinitely after the Blackdove sale fell through. Frontend, listing pages and "hosted gallery views" removed. IPFS pinning until 27 Apr 2027 | April 2026 | https://cointelegraph.com/news/foundation-nft-marketplace-shutdown-failed-sale , https://extinction.zkm.de/events/foundation-app-shutdown |
| Exchange.art (Solana) | Closed, "fully inaccessible". Users told to download sales history, collection info, artwork files and metadata themselves | 1 Aug 2026 | https://www.coingabbar.com/en/crypto-currency-news/exchange-art-shutdown-august-2026-solana-nft-platform |
| fxhash | Ended ("a sad sequence of closures of Web3's vital market infrastructure") | Article of 24 Aug 2026 | https://www.rightclicksave.com/article/farewell-to-fxhash-a-heartbreaking-moment-in-the-history-of-digital-art |
| Sound.xyz | Maintenance mode: new uploads and artist applications off, existing drops stay live. Team moved to Vault.fm | (undated post) | https://sound.mirror.xyz/oSH1U7V5AEdS7wyIdR6wTRUhX-kgCFVbxDEcIc6-CQY |
| Vault.fm (Sound's successor) | Closing 31 Dec 2026: "couldn't make the business work" | Announced 7 Dec 2026 | https://www.musicradar.com/music-industry/streaming-sharing/we-still-believe-in-the-world-we-were-fighting-for-james-blakes-streaming-platform-vault-to-close |
| Zora | Alive, pivoted to "content coins". Every post is a coin; the ZORA token launched 23 Apr 2025 | 2025 | https://cointelegraph.com/magazine/zora-airdrop-whats-next-web3-creator-economy |
| Deca | Alive. Galleries page footer "© 2026 Pattern Engine, Inc.", galleries updated Jan 2026 | 2026 | https://deca.art/artblocks_io/Collectivus |
| Manifold | Alive. Curate pages moved to manifold.gallery (old curate.page links deprecated 1 Dec 2024) | Oct 2024 | https://forum.manifold.xyz/t/introducing-manifold-gallery-and-support-for-curate-pages/7607 |
| OnCyber | Listed as a 3D/VR world builder with templates and multi-chain NFT display. No status news found | n/a | https://dapps.alchemy.com/dapps/oncyber |
| Highlight, objkt | Alive. No profile-editor changes found that I could open (Highlight changelog pages render empty without JS) | n/a | see section 2 |
| LUKSO Grid (LSP28) | Draft standard, live on universaleverything.io | 2025-2026 | https://docs.lukso.network/learn/mini-apps/setting-your-grid/ |

**Lesson for Inscape:** the reason users abandon these tools in 2026 is not a bad editor. The tool disappears, and their curation (order, text, groupings, links) disappears with it. Inscape stores the curation itself on the user's Universal Profile, which is a real competitive advantage. It should be visible in the product (see P1, P5).

---

## 2. Per platform: what they did well and badly

### Gallery.so (2021 to March 2026)
- **Good:** Collection-first presentation. Their brand post says the brackets in the logo "allow collections to be the hero", with off-white/off-black UI and one "Hyper Blue" accent only for important information (https://gallery.mirror.xyz/1jgwdWHqYF1dUQ0YoYf-hEpd-OgJ79dZ5L00ArBQzac). A collector featured on their blog: "the best tool I have come across for displaying my collection... I can quickly share my custom URL... no matter what device they are on... the simplicity of it. Anything more takes away from the art on the screen." (https://gallery.mirror.xyz/utDhkih6U5vR9xHWwJ8DmobXa3zQHzSIXdzI7oKIn_E). The founding post: marketplaces focus attention on prices and bids, and each person should have a space where "the meaning, story, and gravity are appreciated" (https://gallery.mirror.xyz/O2YrmosdwlErSJSZGRUAEA3UdFa_CrIaIBxa2nYMaqI).
- **Later product:** a feed where posts show "the digital object itself, not a JPEG". Collection pages focus "on community and context, not price". The feed is curated by what you own or create, not by engagement (https://gallery.mirror.xyz/HNEYLQJ6vtTYqqotGjZG7pFFn8IE71_rbZkCU0R-MSk).
- **Bad / why it ended:** it went from gallery to social network to mobile app, and then wound down (March 2026). The pivot to a social feed did not create a business. **(unverified, from memory of the product)** The editor was: a gallery made of collections, each collection made of sections with a chosen column count, a wallet sidebar with search and chain filter, hide/show per token, and spam hidden by default. This is close to what Inscape's Curation does now.

### Deca (alive)
- **Seen on https://deca.art/artblocks_io/Collectivus:** H1 title, handle, a stats line ("Works 84, Views 1.9K, Likes 41, Updated Jan 1, 2026"), subtitle, a **featured-work credit** ("The Field by Beervanger"), an intro paragraph, then works **grouped under "[Series] by [Artist]" headings**, with text blocks between groups. The show uses **collective curation**: visitors "like" tokens, and the most-liked mints get selected.
- An older description: "creating your own galleries of NFTs and socializing", with colour options for background and text, and badges that show owned collections on the profile (https://cyberbrokers.substack.com/p/cyberbrokers-x-deca).
- **Good:** exhibition structure (intro, featured work, grouped sections) and the "Updated" date as a sign of life.
- **Bad:** the item captions are just "Cargo #217". The token number is the caption and there is no context.

### OnCyber
- 3D/VR worlds from templates, multi-chain NFT display, trending and curated collections (https://dapps.alchemy.com/dapps/oncyber). No 2025-26 news found.
- **The general critique of 3D galleries** (MoMAA, 30 May 2025, https://momaa.org/the-metaverse-museum-problem-why-virtual-galleries-fail-to-matter/): "Without sequence, the visitor doesn't journey. They drift."; "Infinite space is useless without meaning"; "laggy load times"; "Don't build a teleport. Build a threshold." Recommendations: an entrance, curated movement (beginning, midpoint, climax, exit), and context and provenance around each work.
- **For Inscape:** the perspective room is a *frame*, not a space to walk around in. Paged chapters, the ladder and "next" are exactly the "sequence" that MoMAA asks for. Do not add free 3D walking (three.js is already out of alpha; keep it that way).

### Foundation (Worlds, Galleries, exhibitions, Story)
- **Exhibition "Story" tab** (https://help.foundation.app/hc/en-us/articles/16662528611227): blocks of text (paragraph, H1, H2, quote; max 1,000 chars each), YouTube, images (caption max 100 chars), and any NFT listed in the exhibition, **each item only once**. Drag to reorder, then Save. Also **Spotlight** ("Add Spotlight +") to feature one item on the gallery home, an **Inventory** view with status, price, page views and sales, and a stats overview (views, most viewed, top sales).
- **Worlds** (https://foundation.app/blog/the-world-is-yours, Oct 2023): each world is an NFT in its own contract, and "a record of your world's curatorial history". Worlds made up 40% of sales. A curator could take a fee.
- **Good:** curation as a first-class, credited role. Story blocks that place works in context.
- **Bad / end:** when the company died, the frontend, listing pages and **hosted gallery views** went with it (https://extinction.zkm.de/events/foundation-app-shutdown). Putting the world itself on chain did not save the presentation, because the layout and text lived on Foundation's servers.

### Zora
- In 2025 posts became "content coins" (1% supply to the creator, 50% of fees). Complaints: poor communication, the token price halved in two hours, and the focus shifted "from culture" to "speculation" (Latashá). Vérité "won't sell NFTs to fans" (https://cointelegraph.com/magazine/zora-airdrop-whats-next-web3-creator-economy).
- **For Inscape:** artists did not leave Zora because of the profile UI. They left because the profile became a trading screen. Keep money secondary in Inscape: status chips and outbound links, no tickers.

### objkt (Tezos)
- Profile data comes from tzprofiles. Open-edition collections deploy the artist's own contract. objkt.one is a separate curated 1/1 platform (https://spotlight.tezos.com/refine-objkt-thriving-tezos-nft-marketplace-objkt-com-steps-its-game-up-with-cool-new-features/, Apr 2023). There was an "Objkt + Curation feature" Spaces session (https://alphagrowth.io/spaces/all-about-the-new-objkt-curation-feature). I could not open details on the profile editor.
- **For Inscape:** objkt reads identity from an external, user-owned profile (tzprofiles), the same idea as LSP3. Inscape should never ask for a name or avatar again; read LSP3.

### Highlight
- "A single profile on Highlight" gathers an artist's work "regardless of the smart contract they used". Work is shown with "the intended aspect ratios, formats, interactivity, dynamism, and real-time animation" (https://highlight.mirror.xyz/1BuWfv-Y7RCtdOSPgNlvbg5TdeVsaevRNG--1IYcLs0).
- **For Inscape:** (a) the "made by me" view should group across contracts automatically (LSP12, see LUKSO below). (b) In the Collection hero the work is shown whole, live if it is generative or interactive, and never cropped.

### Manifold (Studio profile, Curate pages, manifold.gallery)
- manifold.gallery (Oct 2024) "connect[s] everything you've created on the blockchain". Curated galleries can include **any on-chain work** (also Zora, Foundation, OpenSea works), **external links**, **sections to group related works**, and **live-drop status for Claims and Burns**. Only the creator edits, but a page can show other artists' work (https://forum.manifold.xyz/t/introducing-manifold-gallery-and-support-for-curate-pages/7607).
- **User feedback in that thread:** praise for the uncluttered, responsive, dark UI. Complaints: Base works did not show; **old gallery links broke after the domain move** (Manifold called it a regression); "too many requests" errors; two links pointed to the wrong artist; **a 10-edition gallery "couldn't be scrolled through"**, and the user asked for the layout of the setup preview; a request for themes and collaborative editing.
- **For Inscape:** links must survive every rename. What you see in the editor must be what visitors get (Inscape's edit-on-the-page already does this). Multi-edition items need a clear browse affordance.

### Exchange.art (Solana, closed 1 Aug 2026)
- "Could not find a financially viable path forward". Users had to save their own sales history, collection info, files and metadata before the deadline (https://www.coingabbar.com/en/crypto-currency-news/exchange-art-shutdown-august-2026-solana-nft-platform).

### Sound.xyz (music)
- **New profiles** (https://sound.mirror.xyz/oYUAU1xuYzRspPaaL2WHkNo-O_ef6HiLJ8sZmJaLq-Y): collectors can **feature one Sound at the top** ("Set it & forget it or change it as often as you'd like"). **"Shelves"** are their spin on playlists: one Sound can be on several shelves, and only owned Sounds can be added. Artist profiles show releases **including splits** the artist was part of, the **top 10 collectors** and the **earliest 10 collectors**, and waveform comments.
- Then maintenance mode ("Focus is life or death at a startup"), and the successor Vault closes 31 Dec 2026.
- **For Inscape (musicians are a target group):** "earliest collectors" and "collected by" are identity signals that do not involve price. A Collection meta cell could show "first collected by" as small LSP3 avatars.

### OpenSea (baseline for inventory hygiene)
- Hide: select items, then the eye icon in the bottom action bar. A "Status" dropdown switches to Hidden to unhide. There is no automatic spam hide on that page (https://support.opensea.io/en/articles/8866963-how-do-i-hide-items-from-my-opensea-profile).
- Alchemy's spam heuristics are contract-level: ERC721 violations, "honeypot mints" to famous addresses, and a dishonest totalSupply (https://support.alchemy.com/articles/4928477995-how-are-nfts-classified-as-spam-and-why).

### LUKSO ecosystem
- **LSP28 The Grid** (https://docs.lukso.network/learn/mini-apps/setting-your-grid/): one ERC725Y key holding a VerifiableURI to JSON. `LSP28TheGrid` is an array of tabs, each with `title`, `gridColumns` (2-4), `visibility` and `grid[]`. Each tile has `width`/`height` 1-3, a `type` (IFRAME, TEXT with Markdown, IMAGES grid or carousel, X, INSTAGRAM, QR_CODE, ELFSIGHT, custom) and `properties`. The doc notes that `visibility: "private"` is only a UI hint, because the data stays public on chain. It is shown on universaleverything.io.
- **Mini-apps** (https://docs.lukso.network/learn/mini-apps/connect-upprovider/): they run in an iframe of the host page. `provider.contextAccounts` is the grid owner's UP and `provider.accounts` is the connected visitor, with `contextAccountsChanged` / `accountsChanged` events. You create the provider with `createClientUPProvider()` from `@lukso/up-provider`.
- **Profile-native data** (https://docs.lukso.network/learn/why-lukso/build/profile-native-apps/): "A profile-native app reads the account, not its own database." LSP3 holds name, avatar, bio and links. **LSP5 = assets received/owned. LSP12 = assets issued (created).** LSP26 = followers. The LSP1 receiver writes LSP5 entries automatically when assets arrive, so unsolicited assets appear in LSP5. Accept/reject is configurable (https://docs.lukso.network/learn/universal-profile/universal-receiver/accept-reject-assets/).
- **Universal Page** (LUKSO marketplace, also on Base): attribute filtering and sorting ("One of the most requested features") and "personalized NFT storefronts" linked to the UP (https://nftplazas.com/universal-page-nft-customization/). It is the natural place for "for sale" links on LUKSO.
- **BurntPix:** I found no web source in this run. From the Inscape code: an on-chain SVG of 4,096 shapes, rendered as a static image for smooth panning (`src/artwork/useSvgArtwork.js`), contract `0x3983…5f82` (`luksoRpcProfileRepository.test.js`). It is a dynamic token whose image changes over time, so the metadata shown must be "as of" a moment.

---

## 3. Cross-cutting patterns

| Question | What platforms do | Best seen at | Inscape fit |
|---|---|---|---|
| Curating from a big inventory | Hide/show with multi-select; spam hidden; filter by chain/collection; folders/shelves where one item can be in several | OpenSea action bar; Sound Shelves; (Gallery, unverified) | Curation = an explicit allow-list (already the plan). Add bulk select, group by collection, and "Made / Owned" split |
| Ordering | Manual drag (Foundation Story, Gallery); grouping headings (Deca, Manifold sections) | Foundation Story drag; Deca "[Series] by [Artist]" | Manual order in carousel/list, plus one-time "sort by..." to start |
| Metadata display | Usually too thin ("Cargo #217") or too price-heavy (marketplaces). Good ones: title, artist, series, story text, provenance | Foundation Story text blocks; Sound "collected by / earliest collectors" | `meta` cell with a fixed order, plus an optional collector's note |
| Collections | Gallery: collections as hero. Deca: groups by series. Highlight: one artist profile across contracts | Gallery, Highlight | Collection template; auto-group the drawer by LSP4 collection; "Made" view via LSP12 |
| For sale / mint / trade | Foundation Spotlight + Inventory status; Manifold live-drop status; Zora coins (backlash) | Manifold live status | Status chips and tiles that link out. No price on the landing |
| Sharing | Custom URL valued (Gallery user); broken links after domain moves (Manifold); everything gone after shutdowns | Gallery custom URL; Manifold as a counter-example | Stable chapter URLs plus a slug-history redirect; per-item deep link; QR |
| Identity | Read from an external owned profile (objkt/tzprofiles, LUKSO LSP3) | objkt, LUKSO | Profile card reads LSP3 only; no duplicate name/bio fields |

---

## 4. Concrete ideas for Inscape

Effort: S = 1-2 days, M = 3-5 days, L = more than a week. Each idea names where the pattern was seen.

### Library drawer

**L1. Three source tabs: Made · Owned · Writing.** (S)
- Seen: Highlight's "single profile... regardless of the smart contract", Sound artist profiles "including splits", LUKSO LSP12 vs LSP5.
- In Inscape: the drawer header gets three pills. **Made** = LSP12 issued assets, plus tokens where the LSP4 creators list contains the UP. **Owned** = the curated LSP5 items. **Writing** = articles. An artist like Kevin starts in Made; a collector starts in Owned (pick the default by which list is longer). It only filters the already-curated set, so nothing new is stored.

**L2. Group by collection, drag a whole group.** (S)
- Seen: Deca's "[Series] by [Artist]" headings; Manifold's "sections to group related works".
- In Inscape: drawer items collapse into rows per LSP4 collection: name, count badge, and 3 stacked thumbnails. Expand to see items. Dragging the group header onto a Collection `carousel` slot fills it in that order. This matches idea 4 in `ideeen-templates.md`, and folders keep working as a second grouping.

**L3. "Used in" badge per drawer item.** (S)
- Seen: Foundation Story allows each item "only once" per exhibition. Inscape should allow reuse, but make it visible.
- In Inscape: a small number in the corner of the thumbnail (for example "2") and, on hover, "Landing · Chapter 'Vectors' p2". Click it to jump there. An "Unplaced" filter shows curated items not used anywhere, which is also where slot-less content goes after a template switch.

**L4. Curation inbox for new arrivals and spam.** (S-M)
- Seen: OpenSea's multi-select, eye icon and Status dropdown; Alchemy's contract heuristics; on LUKSO the LSP1 receiver writes LSP5 entries automatically, so unsolicited assets appear.
- In Inscape: Curation gets a "New since last visit" strip. Items there are never auto-added to the Library. A "Likely unsolicited" flag is set when the item came from an address the UP never interacted with, has no verified LSP4 creator, or the same contract sent the token to many profiles at once. Bulk actions: Add to Library / Ignore. "Ignore" is stored in the curation workspace (already autosaved), not on chain.

**L5. Media health dot.** (S-M)
- Seen: Foundation's IPFS pinning ends April 2027, and works that are not re-pinned "may become unreachable" (ZKM). RightClickSave: "~40% of NFTs are on private servers". Nifty Gateway moved media to Arweave.
- In Inscape: each drawer thumbnail shows a tiny dot. Green = fully on chain (data URI, like BurntPix) or Arweave. Grey = IPFS (fetched through more than one gateway at curation time). Orange = plain HTTPS on a platform domain. The tooltip says why. There are no uploads, so Inscape cannot fix this, but the artist learns which works to re-pin or re-mint. The check reuses `resolveContentUrl.js` and the existing image header probing.

**L6. Multi-image tokens: pick the face.** (exists, polish S)
- The curation store already has `curatedImageSelections` per folder. Surface it in the drawer as "3 images" on the card, with a small picker on click. This is the Inscape answer to Manifold's complaint that a 10-edition item "couldn't be scrolled through".

### Collection template

**C1. Hero = the work as intended, never cropped, live if possible.** (S)
- Seen: Highlight: "the intended aspect ratios, formats, interactivity... real-time animation".
- In Inscape: the `hero` uses contain with a room-coloured mat. Interactive or HTML works run live **only** in the hero. The carousel always shows a static poster. Safe on-chain SVG (BurntPix) uses the static image path, as in `useSvgArtwork.js`. During the morph, the hero cross-fades from cover to contain at the end, so the "crop, never stretch" rule still holds.

**C2. Fixed-order `meta` cell, provenance before price.** (S-M)
- Seen: Deca's thin captions ("Cargo #217") as the counter-example; Foundation Story text; Sound's earliest collectors; MoMAA: "Provide context and provenance around each work".
- In Inscape, `meta` reads top to bottom:
  1. Title (28px)
  2. Creator(s) as LSP3 avatar + name, with a check mark when the asset is in the creator's LSP12
  3. Collection · #tokenId or edition "3/10"
  4. Attributes as chips (max 8, "+n")
  5. One provenance line: "Minted Mar 2024 · in this collection since Jun 2025"
  6. **Collector's note**: the profile owner's own sentence about this item (max 280 chars, stored per item in the profile JSON, so mind the 512 KB limit)
  7. Status chip (see C4)
  All of this comes from `ASSET_FACTS`, except the note, which is new. For dynamic tokens (BurntPix) add "as of 12 Dec 2026" next to the attributes.

**C3. Carousel with group headings.** (S)
- Seen: Deca's series groups; Manifold sections.
- In Inscape: if the carousel holds more than one LSP4 collection, it shows a thin label at each group change ("Burnt Pix · 12"). Order: manual drag. A "Sort once by: date acquired / mint date / title" button sets an initial order, which you can then drag.

**C4. Status chips, not prices.** (S for manual, M for live)
- Seen: Manifold's live-drop status; Foundation Spotlight and Inventory status; Zora's coin backlash and Gallery's "attention on prices and bids" critique.
- In Inscape: three optional chips per item: **For sale** (links to the Universal Page listing), **Minting** (links to the mint page; can show "ends in 2d"), **Open to trade** (opens the visitor's way to contact the owner: LSP3 links or a prefilled message). Alpha: the chips are set manually with a URL. Later: read Universal Page listings live. A price appears only after the click, on the external page.

**C5. Deep link per item.** (S-M)
- Seen: the Gallery user valued "share my custom URL"; Manifold gives each token its own gallery link.
- In Inscape: carousel selection is URL state, `/@name/collection-slug?item=<stableAssetId>`. Opening that URL morphs straight to that item. The share button on the meta cell copies it, and the QR code (decided) can also point to one item. If the OG image service exists (P3), the item image becomes the preview.

**C6. "Collected by" strip (collector profiles, musicians).** (M)
- Seen: Sound's top 10 and earliest 10 collectors.
- In Inscape: for items in **Made**, an optional line in `meta` with up to 5 holder avatars from LSP3, read from the indexer (Envio is already used). Each links to that collector's Inscape profile if one exists. This links profiles to each other without building a feed.

### Landing tiles

**T1. Status tiles that count.** (S-M)
- Seen: Foundation Spotlight; Sound's "feature one Sound at the top"; Manifold's live status.
- In Inscape: Landing tile types "For sale (3)", "Minting now", "Open to trade". Each opens a Collection chapter filtered to items with that chip (C4). The tile picture is the first item. With zero items the tile is hidden for visitors and shows a placeholder in edit mode (matches idea 5 in `ideeen-templates.md`).

**T2. One "Featured" tile, quick to swap.** (S)
- Seen: Sound ("Set it & forget it or change it as often as you'd like"); Foundation "Add Spotlight +".
- In Inscape: one landing slot named `featured` that accepts a single NFT dragged from the drawer. Since editing is on the page, swapping it takes one drag and one publish. Show a tiny "featured since 3 Dec" line for visitors, so the page feels alive.

**T3. Profile card: read LSP3, show "Updated".** (S)
- Seen: Deca's "Works 84 · Updated Jan 1, 2026"; objkt's tzprofiles; LUKSO profile-native ("reads the account, not its own database").
- In Inscape: the card shows LSP3 name, avatar, bio and links only (no Inscape copies), plus one quiet line "84 works · updated 12 Dec 2026" taken from the publish time. No views or likes: vanity numbers invite the engagement game that the Nifty Gateway post-mortem blamed (https://www.theartnewspaper.com/2026/03/18/nifty-gateway-nft-bubble-post-mortem).

**T4. Threshold tile: "Begin".** (S)
- Seen: MoMAA: "Don't build a teleport. Build a threshold"; "beginning, midpoint, climax, exit".
- In Inscape: the starter landing includes a tile that starts the index order (the first chapter, after which "next on index" carries on). The ladder shows the visitor where they are. This is cheap because "next on index" is already decided.

**T5. Inscape as a LUKSO Grid tile (mini-app).** (M)
- Seen: LSP28 Grid IFRAME type and the UP Provider `contextAccounts` (docs above).
- In Inscape: a route `/grid` that runs inside the universaleverything.io iframe. It reads `contextAccounts[0]`, loads that UP's published Inscape document and renders the **landing page in stacked phone mode** (already needed for phone), with each tile opening the full chapter on inscape in a new tab. At publish time, offer "Add Inscape to my Grid": append an IFRAME tile (width 2, height 2) to the user's LSP28 data. This is a separate `setData`, so a second signature, which must be optional and clearly explained. This puts Inscape where LUKSO users already look at profiles.

### Publishing

**P1. Make "it lives on your profile" visible, and keep links alive.** (S-M)
- Seen: Foundation, Exchange.art, Gallery, Rodeo all removed their profile pages. Manifold broke links when it moved domain.
- In Inscape: (a) the publish dialog says, in one line, "Saved to your Universal Profile. Any app can show it, even if Inscape stops." (b) Chapter URLs use slugs. The document keeps `previousSlugs[]` per chapter, so renamed chapters redirect (this costs a few bytes). (c) The URL form `/@lsp3name` also resolves by address, `/0xabc…`, which never breaks. (d) Publish the document format spec as a public page. That is what "any app can show it" requires.

**P2. Pre-publish check: media and size.** (S)
- Seen: the ZKM preservation notes; the 512 KB / 1000-ref limits in `ideeen-templates.md`.
- In Inscape: before signing, list problems: "2 works are served only from a platform domain (orange dot)", "profile is 410 KB of 512 KB", "1 tile links to an empty chapter". These are warnings, not blocks.

**P3. Share preview per chapter and per item.** (M)
- Seen: Gallery users loved sharing their URL. Manifold gives a link per token.
- In Inscape: an edge function renders an OG image for `/@name/chapter` (first page as a 1200x630 crop of the bento thumbnail, reusing `PageThumbnail` logic server-side or a precomputed image) and for `?item=` (the item image plus title). Until that exists, use the chapter's hero image URL as `og:image`, which is S.

**P4. Honest "public" wording.** (S)
- Seen: LSP28: "private" is only a UI hint, and the data stays readable on chain.
- In Inscape: never offer "private chapter" in alpha. Drafts live only in the Library and autosave. The publish button says "Publish to profile (public)".

**P5. Leave a portable exit.** (S)
- Seen: Exchange.art users had to scrape their own data before the deadline. Rodeo and Nifty Gateway built late migration tools.
- In Inscape: a "Download my Inscape" button in settings that saves the published JSON plus a list of media URLs. It is trivial to build and good for trust.

---

## 5. What not to copy

- **Price and coin mechanics on the profile** (Zora 2025). Artists read it as a move "from culture" to "speculation".
- **Free 3D walking spaces** (OnCyber-style). MoMAA: visitors "drift". Inscape's paged room is better.
- **Vanity stats** (views, likes) on the landing: they drive the engagement curation that the Nifty Gateway post-mortem criticised.
- **Platform-hosted curator text with no on-chain anchor** (Foundation Worlds: the world NFT survived, the presentation did not).
- **A domain or URL migration without redirects** (Manifold curate.page to manifold.gallery).

---

## 6. Gaps

- I could not open Gallery.so's own help pages or the wind-down post text (Notion and X block fetching). Its editor details above are marked unverified.
- No web source found for BurntPix. The details come from the Inscape code.
- OnCyber's 2025-26 status, Highlight's changelog and objkt's 2025 curation feature details could not be read (JS-only pages or the fetch budget ran out).
