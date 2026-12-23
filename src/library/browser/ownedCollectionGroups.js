import { parseCanonicalAssetId } from '../../publication/domain/assetReference.js';

const COVER_TOKENS = 4;

function ownedTokenContract(asset) {
  if (!asset?.owned || asset.isCollection) return null;
  const identity = parseCanonicalAssetId(asset.stableAssetId);
  return identity?.tokenId ? identity.contractAddress : null;
}

function groupTile(contractAddress, tokens) {
  const first = tokens[0];
  const previewCandidates = [...new Set(tokens.slice(0, COVER_TOKENS)
    .flatMap(token => token.previewCandidates || []))];
  const name = first.collection || first.title || contractAddress;
  return {
    stableAssetId: `group:${contractAddress}`,
    id: `group:${contractAddress}`,
    isCollection: true,
    owned: true,
    title: name,
    collection: null,
    groupCount: tokens.length,
    groupAssetIds: tokens.map(token => token.stableAssetId),
    mediaType: 'image',
    previewCandidates,
    previewSrc: previewCandidates[0] || null,
    assetRecord: { ownedCollection: true, contractAddress, name, isCollection: true },
  };
}

// Owned tokens of one collection become one tile, like a folder. A collection
// of 24 tokens costs one tile, and its tokens open as the folder's contents.
export function groupOwnedCollections(assets) {
  const byContract = new Map();
  for (const asset of assets) {
    const contract = ownedTokenContract(asset);
    if (!contract) continue;
    if (!byContract.has(contract)) byContract.set(contract, []);
    byContract.get(contract).push(asset);
  }
  const placed = new Set();
  const result = [];
  for (const asset of assets) {
    const contract = ownedTokenContract(asset);
    const tokens = contract && byContract.get(contract);
    if (!tokens || tokens.length < 2) {
      result.push(asset);
      continue;
    }
    if (placed.has(contract)) continue;
    placed.add(contract);
    result.push(groupTile(contract, tokens));
  }
  return result;
}

// A tile stands for its tokens: adding it to the Library adds each of them.
export function ungroupedAssetIds(assets, ids) {
  const groups = new Map(assets.filter(asset => asset.groupAssetIds).map(asset => [asset.stableAssetId, asset.groupAssetIds]));
  return [...new Set(ids.flatMap(id => groups.get(id) || [id]))];
}

// The tile's mark: a tick once every token is in the Library, otherwise how
// many of them are.
export function groupImageSelections(assets, selections) {
  const marks = new Map(selections);
  for (const { stableAssetId, groupAssetIds } of assets) {
    const included = (groupAssetIds || []).filter(id => selections.has(id));
    if (!included.length) continue;
    marks.set(stableAssetId, included.length === groupAssetIds.length ? [] : included);
  }
  return marks;
}

export function ownedCollectionTokens(assets, contractAddress) {
  return assets.filter(asset => ownedTokenContract(asset) === contractAddress);
}
