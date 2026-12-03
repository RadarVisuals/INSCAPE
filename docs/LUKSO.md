# LUKSO in Inscape

Lees dit voor je iets verandert aan profielen, assets of publicatie.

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

## Het gepubliceerde document (`inscape.profile`, versie 1)

Eén JSON-bestand per profiel, op IPFS, met een verwijzing in de profielsleutel
`INSCAPE_PROFILE_DOCUMENT_KEY`. Bovenaan: `type`, `version`, `revision`,
`createdAt`, `publishedAt`, `chainId`. Daaronder:

- `profile` en `identityPresentation`: het profiel en hoe het getoond wordt.
- `assets`: elke gebruikte NFT één keer (`id` = `chainId:contract:tokenId`).
  Een gebruik verwijst ernaar met `{ id, media }`: welk werk, welk beeld.
- `companions`: elk met `kind` (nu altijd `"keeper"`).
- `compositions`: elke scape met `id`, `name`, `introduction`,
  `thumbnailCrop`, `canvas` (grootte, achtergrond, rand, bento-indeling),
  `layers` (elk onderdeel één keer, met `type` `text`, `image` of `shape`;
  de volgorde is de volgorde van de lagen), en optioneel `companions`,
  `canvasGroups`, `cameraPoints`. Een bento-cel staat als `cell` in haar vorm.
- `articles`: de gepubliceerde Writing-artikels.

Inscape werkt intern met een andere vorm (zoals de editor zijn gegevens
bewaart). `src/publication/domain/profileDocumentFormat.js` vertaalt in beide
richtingen. Een bestand wordt alleen aanvaard als het exact is wat Inscape zelf
schrijft. Andere types of versies worden niet gelezen: publiceer opnieuw
vanuit Studio.

## Verificatie

Bij een LUKSO-wijziging: zoek de betrokken LSP's op in de officiële docs,
pas de tests voor normalisatie aan en draai `npm test`.
