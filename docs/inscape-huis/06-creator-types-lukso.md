# 06 - Creator types and LUKSO data for Inscape

Research notes, 16 December 2026. Angle: (1) how musicians, photographers and collectors present themselves elsewhere, and which template each wants in Inscape after the first set; (2) which LUKSO fields Inscape can read to fill cells, captions, credits, "next" order and provenance; how to show sale/mint/trade intent via links; what one Publish costs.

Effort: S = 1-2 days, M = 3-5 days, L = more than a week.

Note on sources: the shared WebFetch budget for this session ran out several times, so I could open fewer creator sites than planned. I did not open VSCO, any photobook site or Catalog pages, and I could not confirm Universal Page's URL scheme (universal.page refused the proxy). Where a point comes from my own reasoning rather than a page I opened, it says so. I checked the LUKSO facts in the official docs, the LIP specs (raw GitHub), the public LUKSO indexer and the mainnet RPC.

---

## Part 1: Creator types

### 1.1 What the reference platforms do (what I saw)

**Musicians**

- **Bandcamp.** Jazzfuel's case study of three strong pages (https://jazzfuel.com/?p=64694) found that each page is built around one featured release, not a grid of everything. One page opens with a featured video. One puts **full album credits below the track list, followed by the full liner notes**, then press quotes. Another lists merch with the newest pressing first and removes items that sold out. A banner image carries the clickable social links.
  - Lesson: a musician page is "one release at a time", with credits and liner notes as reading text next to the player.
- **Sound.xyz** is in maintenance mode: existing drops stay live, there are no new uploads, and the team moved to Vault (https://sound.mirror.xyz/oSH1U7V5AEdS7wyIdR6wTRUhX-kgCFVbxDEcIc6-CQY). Vault itself has since announced it will close (https://www.musicradar.com/music-industry/streaming-sharing/we-still-believe-in-the-world-we-were-fighting-for-james-blakes-streaming-platform-vault-to-close; seen only as a search result, not opened).
  - A 2026 retrospective (https://www.chartlex.com/blog/business/music-nft-web3-post-mortem-2026) describes Catalog as a niche for 1/1 record drops with "a few thousand active collectors". It also says Sound "pivoted to Sound Premium", which contradicts Sound's own post, so treat that piece with care.
  - Lesson for Inscape: music platforms die. The artist's page must stay whole when the marketplace or platform behind a link is gone.
- **Audius Collectibles** (https://blog.audius.co/posts/audius-collectibles): a **separate Collectibles tab on the artist profile**. All NFTs in a connected wallet appear automatically, the owner picks which ones are visible, and clicking an item goes to its marketplace listing.
  - This is exactly Inscape's model: an inventory, curated into a Library, with link-outs.

**Photographers**

- **Glass** (https://www.captureone.com/blog/glass-a-new-digital-home-for-photographers): "edge-to-edge photos", **no public counts**, and "sharing your EXIF data is optional — we only display what's there".
  - **Series** (https://glass.photo/highlights/series) have a title, a series description and per-photo descriptions. **Photos in one series do not need the same aspect ratio.** Shared outside the app, a series shows in "the Glass Grid".
  - Featured Series (Jan 2025): https://glass.photo/highlights/introducing-featured-series
- **Format, "Website Strategies for Fine Art Portfolios"** (https://format.com/magazine/fine-art-portfolio-strategies, Feb 2024):
  - group work by series, exhibition or year, linked from a collection page that acts as "an image navigation";
  - put the artist statement **on the series page, "alongside your work"**, like a museum wall text, not on a separate page;
  - keep a gallery to about **20 images**;
  - keep the CV and exhibitions on their own page.

**Collectors**

- **Platform risk is real.** Nifty Gateway shut down on **23 Feb 2026** and went withdrawal-only (https://news.artnet.com/art-world/nifty-gateway-closed-down-2740267).
  - A collector's showcase that lives in their own Universal Profile, with provenance read from the chain, is the selling point. Marketplace links are a convenience, not the source of truth.
- **Audius**, again: "show what you hold, hide the rest, click through to buy" is the baseline that collectors already know.

### 1.2 Template ideas beyond the first set (all fit the fixed 1600x1000 page, 16 cells, morph, "a cell steers another cell")

#### A. "Release" template for musicians (M)

Slots, on one page:
- `cover` (big, left, about 640x640);
- `tracklist` (a list cell);
- `player` (a slim bar under the cover);
- `credits` (text);
- `liner` (Writing article, scrollable inside the cell);
- `collect` (link tile);
- up to 3 `extra` cells (photo, video, merch link).

How it works:
- **The steering is the same as the Collection carousel.** Clicking a track row sets which item `cover` and `player` show. When tracks have their own art, the cover cell morphs to the new art (same cell id, crossfade of the image inside).
- **Audio source:** LSP4Metadata `assets[]` can hold "music" files with `url` + `fileType` (LIP-4, see Part 2). Inscape already normalizes these as `fileAttachments` (`src/library/domain/normalizeProfileAsset.js`). Filter for `audio/*`, `mp3`, `wav` or `flac`. Without audio the template still works as a visual release page.
- **The player must survive page changes.** Use one `<audio>` element mounted outside the morphing pages (app shell), with the "now playing" item in a store. A mini "now playing" chip sits next to the page ladder.
  - My own reasoning: this is the single most important detail for musicians. Music that stops when you go to the next page feels broken.
- **Credits are filled automatically** from `LSP4Creators[]` (names and avatars via LSP3), plus attributes whose key looks like a role ("Producer", "Mixed by", "Featuring"). This follows Bandcamp's "credits below the track list" pattern.
- **"Next" inside the chapter:** track order is the numeric tokenId (`LSP8TokenIdFormat` 0), or an attribute "Track" or "Track number" when present, otherwise mint time. The user can override with drag in the tracklist (stored in the Inscape document).

#### B. "Series / Sequence" template for photographers (M)

Photobook logic: one photo per page, the sequence is the content.

Slots:
- `photo` (big);
- `caption` (title + description + data line);
- `filmstrip` (small cells, the steering cells);
- `statement` (only on the first page of the chapter: the series statement, per Format's "alongside your work").

How it works:
- `filmstrip` cells steer `photo`. Ctrl/arrow keys or "next" go through the sequence; the morph moves the filmstrip highlight.
- A **"spread" variant**: two photo cells side by side like a book spread (verso/recto). It is just a different arrangement of the same slots, so switching between the variants keeps content (slot names match).
- **Matte instead of crop.** The decision says images are cropped "cover", never stretched. Photographers do not want their frame cropped, and Glass explicitly allows mixed aspect ratios. Add a per-cell option **"Fit with matte"**: the image is `contain`-ed inside the cell on a passe-partout colour (the room's wall colour or paper white). This does not conflict with "never stretched". During the morph the matte (the cell background) animates and the image keeps its own aspect ratio. Effort S on its own; it is also useful for vector art with a transparent background.
- **Data line under the caption.** If attributes contain camera-style keys (`Camera`, `Lens`, `Focal length`, `Aperture`, `ISO`, `Shutter`, `Film`, `Location`, `Year`), render them in one small line, as Glass does: "we only display what's there". Nothing shows when the keys are missing. Use a simple key whitelist with case-insensitive matching.
- **No counts anywhere** (no views or likes), as on Glass.
- Keep chapters to about 20 photos (Format's advice). This also fits the 12-page maximum as a "1 statement + 11 photos" sequence, or more using spreads.
  - Open question: 12 pages per scape may be too few for a 20-photo series. A spread page or a 3x2 contact-sheet page solves it.

#### C. "Vitrine / Trophy cabinet" template for collectors (M)

Slots:
- `featured` (big cell: the selected piece);
- `shelf` (8-12 small, equal cells, like a display cabinet; each one a steering cell);
- `label` (a museum label: title, creator with avatar, collection, "acquired 12 Mar 2025");
- `provenance` (a timeline, see Part 2);
- `note` (the collector's own short text: why they bought it).

How it works:
- Clicking a shelf cell sets `featured`, `label` and `provenance`. This is the existing Collection mechanism with a different layout and more metadata.
- Variant: **"Creators I collect"**, an Index-list page generated by grouping Library items by `LSP4Creators[]` (creator name, then their pieces). Hovering a creator shows a small preview (Index-list behaviour). Effort S once the Index template exists.
- **Acquired dates** come from the indexer (`Hold.createdTimestamp` or the last incoming `Transfer`).
- **The collector's note is stored in the Inscape profile document**, per item, not on-chain on the NFT (they do not own the NFT's metadata).

#### D. Small cross-cutting cells (S each)

- **"Credits" cell**: an auto-generated list of the creators of the items on the page (avatars + names, each linking to the creator's Inscape or universaleverything.io profile). Useful in every template.
- **"Links" cell** filled from LSP3 `links[]` (title + url), with icons by domain.
- **"Now playing" chip** (see A), global.

Order of building, my judgement: the **matte option** (S) and the **Vitrine** (M, reuses the Collection mechanism) first. Then Series. Then Release (needs global audio).

---

## Part 2: LUKSO data Inscape can read

Sources:
- LSP3 docs: https://docs.lukso.tech/standards/metadata/lsp3-profile-metadata
- LSP4 docs: https://docs.lukso.tech/standards/tokens/LSP4-Digital-Asset-Metadata
- LSP8 docs: https://docs.lukso.tech/standards/tokens/LSP8-Identifiable-Digital-Asset
- Metadata JSON guide: https://docs.lukso.network/learn/digital-assets/metadata-management/metadata-preparation/
- Reading NFT metadata: https://docs.lukso.network/learn/digital-assets/nft/read-nft-metadata/
- LIP-4 spec: https://github.com/lukso-network/LIPs/blob/main/LSPs/LSP-4-DigitalAsset-Metadata.md (read via raw.githubusercontent)
- LIP-12: https://github.com/lukso-network/LIPs/blob/main/LSPs/LSP-12-IssuedAssets.md
- LIP-8: https://github.com/lukso-network/LIPs/blob/main/LSPs/LSP-8-IdentifiableDigitalAsset.md

(docs.lukso.network seems to be the newer docs domain; the docs.lukso.tech pages still serve the same standards.)

### 2.1 Field map: field, then where Inscape uses it

**LSP3Profile (the profile JSON)**

| Field | Use in Inscape |
|---|---|
| `name` | profile card title; `<title>` of chapter URLs |
| `description` | starter landing "explanation" cell (prefill, editable) |
| `links[] {title,url}` | Links cell; link tiles on the starter landing |
| `tags[]` | interest chips on the profile card ("lore/interests") |
| `profileImage[]` (sizes, or an `{address, tokenId}` NFT reference) | avatar in the profile card, credits and provenance rows; pick the size closest to the cell |
| `backgroundImage[]` (several sizes, for example 1800x1013 and 1024x576) | profile card backdrop, or the default room wall image in the starter landing |
| `avatar[]` (3D file, e.g. fbx) | ignore (no three.js in alpha) |

**LSP4 contract keys**

| Key | Use in Inscape |
|---|---|
| `LSP4TokenName` / `LSP4TokenSymbol` | collection name in captions ("from *Collection*") |
| `LSP4TokenType` (0 Token, 1 NFT, 2 Collection) | grouping in the Library. 2 = each tokenId has its own metadata ("SHOULD", LIP-4). |
| `LSP4Creators[]` + `LSP4CreatorsMap:<addr>` = `bytes4 interfaceId + uint128 index` | the credits. The interfaceId tells whether the creator is a smart contract such as a UP (`0xffffffff` = EOA or no ERC165). |

**LSP4Metadata JSON (contract-level, or per tokenId for LSP8)**

| Field | Use in Inscape |
|---|---|
| `name`, `description` | caption title + caption body (description is prefilled, the user can override it in the Inscape doc) |
| `links[] {title,url}` | "More" links in the metadata cell (for example the artist's own page for the piece) |
| `icon[]` | small collection badge in the label / shelf |
| `images[][]` (an array of arrays: sizes per image, each with `verification`; may also be `{address, tokenId}`) | the main image; extra images become **slides** inside the cell |
| `assets[]` (`url`, `fileType`, `verification`, or `{address, tokenId}`): "3d assets, high res pictures, videos, music" | audio for the Release template, video, a high-res original for the Work explorer zoom |
| `attributes[] {key, value, type: string/number/boolean}` | metadata cell rows; data line (photo keys); credits roles; "next" ordering keys |

**LSP8 keys**

| Key | Use in Inscape |
|---|---|
| `LSP8TokenIdFormat` (0 uint256, 1 string, 2 address, 3 bytes32, 4 hash; 100+ = mixed) | how the token number is displayed ("#12" only for format 0); a "next" order that sorts by number |
| `LSP8TokenMetadataBaseURI` | metadata fallback (`{base}{tokenId}`), already in the resolver order |
| `LSP8ReferenceContract` (on a tokenId-as-contract) | link back to the parent collection ("part of *X*") |

**Indexer (Envio, already used: `https://envio.lukso-mainnet.universal.tech/v1/graphql`)**

| Entity / field | Use in Inscape |
|---|---|
| `Token.transfers {from, to, timestamp, transaction_id}` | the provenance timeline |
| `Token.createdTimestamp` | "minted on", and mint-order sorting |
| `Hold.createdTimestamp` / `timestamp` | "acquired on" for collectors |
| `IssuedAsset` (LSP12) | "verified creator" check |
| `Asset.totalSupply`, `holders_aggregate` | "1 of 25" style edition line (the counts are factual, not popularity) |

Already in the code: `normalizeProfileAsset.js` reads `creators`, `attributes`, `images`/`imageGroups`, `description`, `collectionName`, `tokenType` and `fileAttachments` (= `assets`). **Most auto-fill is mapping work, not new data fetching (S).**

What is new:
- LSP3 `tags`/`links` into the starter landing (S);
- the provenance query (S);
- the LSP12 verification (S);
- the attribute-key heuristics (S).

### 2.2 Auto-fill rules (S-M)

- **Caption cell:** `name`, then the collection name (`LSP4TokenName`), then the creators, then the year (from `createdTimestamp`, or an attribute "Year" when present). The user override wins. Store only the overrides in the Inscape document, not copies of the chain metadata. This keeps the 512 KB document small.
- **Metadata cell:** attributes as a two-column list; `boolean` as yes/no; `number` right-aligned. Hide keys that start with `_`, and long hex values (heuristic).
- **Credits cell:** `LSP4Creators[]`, then the LSP3 names and avatars. Mark a creator "verified" when that creator's profile lists the asset in its `LSP12IssuedAssets[]`. LIP-12: "The asset itself MUST reference the issuer smart contract as well, for it be verifiable issued." The indexer's `IssuedAsset` entity gives this without extra RPC calls. Show a small check, never a big badge.
- **"Next" ordering in a chapter made from a collection**, in this order:
  1. the user's manual order (stored);
  2. a numeric attribute named `Track`, `Track number`, `Number`, `#`, `Edition` or `Page`;
  3. numeric tokenId when `LSP8TokenIdFormat` = 0;
  4. `createdTimestamp` (mint order);
  5. name.

  Show the active rule in the cell panel as "Order: by mint date ▾".
- **Starter landing for new profiles:** LSP3 `name` + `profileImage` gives the profile card; `description` gives the explanation cell; the first 4 `links[]` give link tiles; `backgroundImage` gives the wall. Optionally also read **LSP28 The Grid** when the user has one (see 2.6) and offer its TEXT/IMAGES/link tiles as extra starter tiles.

### 2.3 Provenance, shown nicely (S-M)

Tested against mainnet: a GraphQL query on `Token { createdTimestamp, transfers(order_by:{blockNumber:asc}) { from{id name} to{id name} timestamp transaction_id } }` returns the mint (`from: null`) and each owner with their UP name. One query per selected item, fetched lazily when the item becomes "featured".

What it looks like in Inscape (the `provenance` slot, or a fold-out row in the metadata cell):
- A **horizontal "chain of hands"**: small round avatars (LSP3 `profileImage`) joined by a thin line, left to right.
  - First node: "Minted by *creator* · 3 Nov 2025".
  - Last node: "Now with *you*", highlighted.
  - Hover or tap on a node shows name + date. Clicking the date opens the transaction on `https://explorer.lukso.network/tx/<hash>` (the explorer domain is already used in the code for addresses).
- More than 5 transfers: show the first, "··· 7 more ···" and the last two; clicking expands within the cell (scrolling inside the cell, the cell never grows).
- An EOA or unnamed address shows a short address (`0x88af…bb44`).
- **No prices.** Transfers carry amounts, not sale prices. Marketplace sale data is not in this indexer. That is fine; it keeps the page calm.
- Morph-friendly: the timeline is just a cell's content. When the featured item changes, the timeline crossfades inside its cell.

### 2.4 Sale / mint / trade intents via links (S)

Inscape should not build trading. It should show the **owner's intent** plus a link-out:
- **Per item, in the Inscape document:** `intent: none | for-sale | open-to-trade | mint`, plus an optional `url` and an optional free-text note ("DM for trades").
- **Shown as** a small tag on the label/caption ("For sale", "Open to trade", "Mint open") and a button in the metadata cell:
  - "View on Universal Page";
  - "Collect / Mint" for a drop page;
  - "Propose a trade" using the owner's LSP3 link (X, Discord, mail). No chat in Inscape.
- **Links are built from a config template per marketplace**, for example `{ id: 'universal-page', name: 'Universal Page', itemUrl: (contract, tokenId) => ... }`, plus a fallback to the LUKSO explorer and universaleverything.io (profile URLs `https://universaleverything.io/<address>` are already in the code).
  - I could not open universal.page through the proxy, so **the exact Universal Page item/collection URL pattern is not verified**. Read it from a real item page before building.
  - Universal Page markets gasless listing and has drops: https://universal.page/blog/introducing-drops and https://universal.page/blog/flexible-royalties (search results, not opened).
- **Why not on-chain intents or live prices:**
  - a price shown in Inscape goes stale the moment the listing changes;
  - marketplaces close (Nifty Gateway 2026, Sound maintenance mode).
  - If live data is wanted later, use a "Listed on Universal Page" check through the marketplace's API, behind the same config.
- A landing tile "For sale / to mint" opens a generated Index-list chapter of all items with `intent = for-sale | mint`. It reuses Index list, so S.

### 2.5 Cost and relayer realities for one Publish

What a Publish does today:
1. A SIWE signature to authorize the upload (`publication/storage/profileDocumentUploadClient.js`).
2. One `setData(INSCAPE_PROFILE_DOCUMENT_KEY, VerifiableURI)` transaction on the UP (`profileDocumentPublisher.js`).

On-chain, only the short VerifiableURI (hash + IPFS URL, about 100 bytes) is written. **The gas does not depend on the 512 KB document size.**

**Gas price:** I queried `eth_gasPrice` on `https://rpc.mainnet.lukso.network` on 2026-12-16 and got `0x46a4c31` = **0.074 gwei**; `eth_feeHistory` shows a base fee of about 0.06 gwei.

**Gas per publish (my estimate):** a `setData` through the UP and LSP6 Key Manager, updating an existing key, is about 60k-150k gas. That gives:
- 60k gas → about 0.0000044 LYX
- 100k gas → about 0.0000074 LYX
- 200k gas → about 0.000015 LYX

This is far below a cent at any realistic LYX price. **Cost is not the problem; having *any* LYX or relayer quota is.**

**Relayer (LSP25):**
- Registered UPs get a **"free monthly gas quota of 20 million gas"** via LUKSO's Transaction Relay API (`https://relayer.mainnet.lukso.network`, `POST /api/execute`, `POST /api/quota`). Source: https://docs.lukso.network/tools/apis/relayer-api/
- At about 150k gas per publish, that is roughly 130 publishes a month. Enough, unless autosave ever publishes, which it must not.
- The relay call is an LSP25 signature: EIP-191 v0 over `<KeyManager><25><chainId><nonce><validityTimestamps><value><payload>`. The controller needs the `EXECUTE_RELAY_CALL` permission (https://docs.lukso.tech/standards/accounts/lsp25-execute-relay-call).
- A dapp can deploy or register UPs for the quota via the **Relayer User API** (private beta, API key): https://docs.lukso.network/tools/apis/relayer-user-api/

**What this means for Inscape:**
- **Do not build a relayer.** The UP Browser Extension / UP app decides whether to relay or pay; Inscape just calls `setData` and the user signs once in their wallet.
  - I could not verify the extension's exact fallback when the quota is used up (support page fetch blocked). Assume it then needs LYX on the profile or controller.
- **Checking quota costs a signature** (the `/api/quota` request needs a signed `${upAddress}:${timestamp}`). So do **not** check quota before publishing: it would add a prompt and break "one signature".
  - Instead, read the UP's LYX balance with a free `eth_getBalance`. If it is 0, show a quiet hint before Publish: "Publishing is usually free via LUKSO's relayer; if it fails, the profile needs a tiny amount of LYX."
  - Map a relayer or "insufficient funds" error to that same message.
- **Getting to one signature:** the second prompt is the SIWE for upload, not the chain. My suggestion (M): let the upload endpoint accept the document without SIWE, but **pin it only provisionally**. The server keeps a CID only when a `DataChanged` for `INSCAPE_PROFILE_DOCUMENT_KEY` with that CID appears on the UP within N minutes (watch via RPC/indexer, which has a `DataChanged` entity), otherwise it unpins.
  - The on-chain transaction becomes the authorization.
  - Needs rate limiting per IP / per UP address to stop spam uploads.
  - This is a backend change in `netlify/`.

### 2.6 LSP28 The Grid: the neighbour to know about (S to read, S-M to write)

LUKSO has a draft standard, **LSP28 The Grid**: key `keccak256('LSP28TheGrid')` = `0x724141d9…23ff`, a VerifiableURI to JSON with grids of tiles `{width, height, type, properties}`. Types: `IFRAME` (mini-apps), `TEXT`, `IMAGES`, `X`, `INSTAGRAM`, `QR_CODE`, `ELFSIGHT`. It is used in production on universaleverything.io. Source: https://docs.lukso.network/learn/mini-apps/setting-your-grid/

- It is effectively a bento on the profile already. Inscape's profile bento will be compared with it.
- **Read it (S):** use the user's Grid tiles as extra starter-landing tiles (TEXT becomes a text cell, IMAGES a photo cell, X/INSTAGRAM a link tile).
- **Write to it (S-M, later):** offer "Add Inscape to my Grid", which adds one `IFRAME` tile pointing at the user's Inscape landing. This needs Inscape to allow framing from universaleverything.io (CSP `frame-ancestors`), which must be tested.
  - Writing in the same Publish would mean a `setDataBatch` with two keys: still **one** signature and one transaction. The linked-profiles writer already uses `setDataBatch`.
  - Keep it opt-in.

---

## Summary of proposals with effort

| # | Proposal | Effort |
|---|---|---|
| 1 | "Fit with matte" cell option (photographers, transparent vectors) | S |
| 2 | Auto-fill caption, metadata, credits from existing normalized fields; overrides only in the doc | S |
| 3 | Provenance "chain of hands" from Envio `Token.transfers` | S-M |
| 4 | Verified-creator check via LSP12 `IssuedAsset` | S |
| 5 | Sale/trade/mint intent per item + configurable marketplace link templates | S |
| 6 | "Next" ordering rules (manual, then attribute, then tokenId, then mint date) | S |
| 7 | Vitrine / Trophy cabinet template (+ "Creators I collect" index) | M |
| 8 | Series / Sequence template with spreads + data line | M |
| 9 | Release template with a global audio player from `assets[]` | M |
| 10 | Starter landing from LSP3 (+ optional LSP28 Grid tiles) | S-M |
| 11 | One-signature publish: drop SIWE, provisional pin confirmed by `DataChanged` | M |
| 12 | LYX-balance hint instead of a quota check; never publish on autosave | S |
