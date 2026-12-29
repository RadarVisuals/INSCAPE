# LUKSO in Inscape

Read this before you change anything about profiles, assets or publication.

## Provenance and authority

This baseline adapts the MIT-licensed
[`LUKSO-LLM-Coding-Starterkit`](https://github.com/lukso-network/LUKSO-LLM-Coding-Starterkit)
at commit `395112e1e7be97344c0c3c3ac55fa9ba43db0517`, retrieved 2026-08-07.
The upstream repository describes itself as portable AI context and explicitly
says it is not a source of truth.

Resolve conflicts in this order:

1. `https://lukso.network`
2. `https://docs.lukso.tech`
3. Official `https://github.com/lukso-network` repositories, especially
   `LIPs`, `lsp-smart-contracts`, `docs`, and `network-configs`
4. Other official LUKSO channels
5. Direct ecosystem-project sources
6. Third-party sources only as background

Verify volatile facts live. Do not rely on this snapshot for current RPCs,
contract addresses, product availability, migration status, counts, prices,
grants, relayer policy, or the status of a draft LSP.

## Relationship model

INSCAPE must preserve these as independent facts:

| Fact | Appropriate evidence | What it does not prove |
| --- | --- | --- |
| Profile metadata | LSP3 metadata tied to a UP | controller authority or current asset holding |
| Creator attribution | LSP4 creator metadata with token/contract scope | issuance, current holding, or contract ownership |
| Issued asset | LSP12 Issued Assets entry plus any required direct verification | current holding or sole creative authorship |
| Received asset | LSP5 Received Assets discovery followed by a current contract check | a positive current balance by itself |
| Current LSP7 holding | positive `balanceOf(profile)` | sole ownership; LSP7 can have multiple holders |
| Current LSP8 holding | token returned by `tokenIdsOf(profile)` or an equivalent authoritative owner read | creator or issuer status |
| Contract ownership | the relevant contract ownership interface/state | token holding or UP controller permission |
| UP authoring authority | active supported chain, current provider state, and verified controller permissions | identity merely matching a URL or cached profile |

Product language must follow the proven relationship. Use `creator-attributed`
for LSP4 evidence, `issued` only for LSP12/direct issuance evidence, and `held`
or `currently held` for verified current LSP7/LSP8 state. Avoid the ambiguous
word `owned` where an LSP7 balance or contract ownership could be confused.

## Relevant standards

- LSP0: Universal Profile / ERC725 account foundation.
- LSP1: Universal Receiver notifications.
- LSP2: ERC725Y JSON schema and data-key encoding.
- LSP3: Universal Profile metadata.
- LSP4: LSP7/LSP8 digital-asset metadata.
- LSP5: received-assets registry; discovery requires a current holding check.
- LSP6: Key Manager permissions and controller authority.
- LSP7: digital asset with balances and potentially multiple holders.
- LSP8: identifiable digital asset with token IDs and token-level metadata.
- LSP12: assets issued by a profile.
- LSP25: relay execution; it does not mean every transaction is free.
- LSP26: follower system.
- LSP28: Grid-related work requires live spec-status verification.

This list is a routing aid. Read the official spec before implementing or
changing the corresponding behavior.

## Implementation rules

- Prefer `@erc725/erc725.js`, `@lukso/lsp-smart-contracts`, `@lukso/lsp-utils`,
  `@lukso/up-provider`, official schemas, and official chain configuration over
  copied constants.
- Centralize network identity, RPC endpoints, explorer roots, interface IDs,
  data keys, and schema imports. Do not add a second literal when a project
  constant already exists.
- Retain token-versus-contract scope and source provenance through normalization,
  caching, union projection, publication, and rendering.
- Treat indexers and gateways as fallible read providers. Bound requests, reject
  malformed or cross-profile results, and preserve an honest unavailable state.
- Direct RPC verification must be generation-safe and chain-scoped. Cached or
  indexer data cannot grant authoring authority.
- Public documents may contain validated publication facts, but must not imply
  that a publication-time holding snapshot is live ownership.
- Do not publish private provider data, wallet details, query strings, internal
  errors, or unbounded raw metadata.

## The published document (`inscape.profile`, version 1)

One JSON file per profile, on IPFS, referenced from the profile key
`INSCAPE_PROFILE_DOCUMENT_KEY`. At the top: `type`, `version`, `revision`,
`createdAt`, `publishedAt`, `chainId`. Below that:

- `profile` and `identityPresentation`: the profile and how it is shown.
- `assets`: every NFT used, once (`id` = `chainId:contract:tokenId`).
  A use refers to it with `{ id, media }`: which work, which image.
- `companions`: each with a `kind` (currently always `"keeper"`).
- `compositions`: each scape with `id`, `name`, `introduction`,
  `thumbnailCrop`, `canvas` (size, background, frame, bento layout),
  `layers` (every part once, with `type` `text`, `image` or `shape`;
  the order is the layer order), and optionally `companions`,
  `canvasGroups`, `cameraPoints`. A bento cell is stored as `cell` in its shape.
- `articles`: a listing of each published Writing article: `id`, `title`,
  `introduction`, `opening` (its first words), optionally `cover`, its dates,
  and `file`: the `url` of its own file and its `verification`, written as in
  LSP3 and LSP4 (`{ method: "keccak256(utf8)", data }`).

The words of an article are not in this document. Each article is one JSON
file on IPFS (`inscape.article`, version 1) with `id`, `title`,
`introduction`, `font` and `body`. A reader fetches it when the article is
opened and checks it against the hash. So the document grows by a short
listing per article, however long the article is.

Inscape works internally with a different shape (the way the editor stores
its data). `src/publication/domain/profileDocumentFormat.js` translates in
both directions. Pictures on IPFS are published by their `ipfs://` address;
inside the app they are gateway URLs. A picture that is stored whole on the
blockchain (a `data:` image in the token's LSP4Metadata, such as Burnt Pix) can
keep changing, so its `media` (or the `cover` of an article) names the token, as
LSP3 and LSP4 do for an NFT as a picture: `{ address, tokenId }`, without a
`url`. Inside the app that is a `web3://` URL (ERC-6860) for
`getDataForTokenId(tokenId, LSP4Metadata)`. Its traits are left out of `assets`; a reader takes the picture and the traits from the blockchain,
checked against the hash in the metadata (`src/artwork/livePictures.js`). The hash on LUKSO proves that a file is
unaltered, so a reader does not ask for exact bytes; only the upload function
does. Other types or versions are not read: publish again from Studio.

## Linked profiles (`LinkedProfiles[]`)

The other Universal Profiles this profile says belong to the same person.
LUKSO has no standard for this yet. The keys are named without a prefix so
any app can use them, and stored the way LSP12 stores issued assets: an LSP2
Array plus a Map for a direct check of one address.

```json
[
  {
    "name": "LinkedProfiles[]",
    "key": "0xd462dd4a84e0b00c60c03dd8550c7fddd07e1ce8f8a037194ee5d45ddd257ded",
    "keyType": "Array",
    "valueType": "address",
    "valueContent": "Address"
  },
  {
    "name": "LinkedProfilesMap:<address>",
    "key": "0x8f0921cca2973ba17f3d0000<address>",
    "keyType": "Mapping",
    "valueType": "(bytes4,uint128)",
    "valueContent": "(Bytes4,Number)"
  }
]
```

The Map value is the LSP0 interface id plus the profile's index in the Array.
A link only counts when both profiles list each other, because only a
profile's own controllers can write its keys. One side alone proves nothing
and is never shown to visitors. Code: `src/profile/linkedProfiles/`.

## Verification

For a LUKSO change: look up the LSPs involved in the official docs, update
the normalisation tests and run `npm test`.
