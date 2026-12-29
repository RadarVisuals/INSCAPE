import { buildProfileDocumentAsset } from './profileDocumentAsset.js';

const ASSET_FACTS = ['name', 'description', 'collectionName', 'creators', 'attributes'];

const isAssetNode = node => typeof node.stableAssetId === 'string' && typeof node.tokenStandard === 'string';

function assetNodes(document) {
  const nodes = [];
  const visit = node => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node || typeof node !== 'object') return;
    if (isAssetNode(node)) nodes.push(node);
    Object.values(node).forEach(visit);
  };
  visit(document);
  return nodes;
}

// The same work without those facts: only what the artist chose.
export function withoutAssetFacts(value) {
  if (Array.isArray(value)) return value.map(withoutAssetFacts);
  if (!value || typeof value !== 'object') return value;
  const kept = isAssetNode(value) ? Object.entries(value).filter(([key]) => !ASSET_FACTS.includes(key)) : Object.entries(value);
  return Object.fromEntries(kept.map(([key, item]) => [key, withoutAssetFacts(item)]));
}

const pickFacts = source => Object.fromEntries(ASSET_FACTS
  .filter(key => Object.hasOwn(source, key))
  .map(key => [key, structuredClone(source[key])]));

// How much a copy of an NFT's facts says, to keep the fullest one when the
// Library no longer has the NFT.
const richness = facts => (facts.description?.length || 0) + (facts.collectionName ? 1 : 0)
  + 10 * ((facts.creators?.length || 0) + (facts.attributes?.length || 0));

function libraryFacts(records, id) {
  if (!records.has(id)) return null;
  try {
    return pickFacts(buildProfileDocumentAsset(records.get(id), id));
  } catch {
    return null;
  }
}

// A Library copy that leaves out a description or attributes (curated
// snapshots keep only what a tile shows) does not erase the ones placed with the work.
function withPlacedFacts(known, copy) {
  if (!copy) return known;
  return { ...known,
    ...(!known.description && copy.description ? { description: copy.description } : {}),
    ...(!known.attributes?.length && copy.attributes?.length ? { attributes: copy.attributes } : {}) };
}

// One NFT can sit in a scape more than once: as the profile picture and as a
// work, or placed twice at different times. Each place keeps the NFT's name,
// description, creators and attributes as they were then, so the copies can
// differ. Every place now takes the Library's current facts, or else the
// fullest copy, so a publication describes each NFT once.
export function withCurrentAssetFacts(document, assetRecords) {
  const records = new Map([...(assetRecords || [])]
    .map(record => Array.isArray(record) ? record : [record.id, record]));
  const nodes = assetNodes(document);
  const facts = new Map();
  const placed = new Map();
  for (const node of nodes) {
    const id = node.stableAssetId;
    if (!facts.has(id)) facts.set(id, libraryFacts(records, id) ?? { fallback: pickFacts(node) });
    const known = facts.get(id);
    if (known.fallback && richness(pickFacts(node)) > richness(known.fallback)) known.fallback = pickFacts(node);
    const copy = pickFacts(node);
    if (!placed.has(id) || richness(copy) > richness(placed.get(id))) placed.set(id, copy);
  }
  for (const node of nodes) {
    const known = facts.get(node.stableAssetId);
    for (const key of ASSET_FACTS) delete node[key];
    Object.assign(node, structuredClone(known.fallback ?? withPlacedFacts(known, placed.get(node.stableAssetId))));
  }
  return document;
}
