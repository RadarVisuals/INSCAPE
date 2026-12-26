import { createProfileDocumentAssetResolver } from '../publication/domain/profileDocumentAsset.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { keptMedia, isLivePictureUrl, livePictureUrl } from '../publication/domain/livePicture.js';
import { livePictures } from '../artwork/livePictures.js';
import { decodeEditorAssetDimensions } from '../studio/editor/editorAssetDimensions.js';
import { mediaWithDecodedShape } from '../artwork/mediaRectangle.js';
import { luksoEnvioAttributeRepository } from './data/luksoEnvioAttributeRepository.js';
import { lsp8CollectionMetadataResolver } from './data/lsp8TokenMetadataResolver.js';

const inBrowser = typeof window !== 'undefined';

// Placing a work never waits longer than this for a source that is slow or
// silent; the work then lands with what the Library already holds. Work details
// read missing attributes again (NftDetailsCard.jsx).
const ANSWER_MS = 1_500;
function inTime(answer, fallback) {
  let timer;
  const tooLate = new Promise(resolve => { timer = setTimeout(resolve, ANSWER_MS, fallback); });
  return Promise.race([answer.catch(() => fallback), tooLate]).finally(() => clearTimeout(timer));
}

// A curated Library copy keeps only what a tile shows; the NFT's attributes
// (Burnt Pix: Iterations, Fees burnt, ...) are read when the work is placed.
async function withAttributes(asset, attributeRepository) {
  if (asset.attributes.length || !asset.tokenId || !attributeRepository) return asset;
  const found = await inTime(attributeRepository.enrich([asset.stableAssetId]), []);
  const attributes = found.find(entry => entry.id === asset.stableAssetId)?.attributes || [];
  return attributes.length ? { ...asset, attributes: attributes.slice(0, 128).map(({ key, value, type }) => ({
    key: String(key).slice(0, 80), value: String(value ?? '').slice(0, 400), type: type ? String(type).slice(0, 40) : null })) } : asset;
}

// The Library may hold an indexer's copy of a picture that is stored on the
// blockchain. Only the token's own metadata tells, so ask it once on placement.
export async function readKeptMedia(asset, metadataResolver = lsp8CollectionMetadataResolver) {
  let media = keptMedia(asset);
  if (!isLivePictureUrl(media.url) && metadataResolver && asset.tokenStandard === 'LSP8' && asset.tokenId) {
    const tokens = await inTime(metadataResolver.resolve(asset.contractAddress, [asset], { strict: true }), new Map());
    const images = tokens.get(asset.tokenId)?.images || [];
    // With several pictures the address would not say which one was chosen.
    if (images.length === 1 && /^data:/iu.test(images[0].url)) media = { ...media, url: livePictureUrl(asset) };
  }
  if (media.url !== asset.media.url) livePictures.offer(media.url, resolvePublishedAssetUrl(asset.media.url));
  return media;
}

// Canonical source metadata belongs to Library; each receiving module adds its
// own placement/behavior only after resolution. No cache or extra saved copy.
export async function resolveLibraryImageAsset(input, decoded, {
  attributeRepository = inBrowser ? luksoEnvioAttributeRepository : null,
  metadataResolver = inBrowser ? lsp8CollectionMetadataResolver : null,
} = {}) {
  const id = input.stableAssetId || input.id;
  let asset = createProfileDocumentAssetResolver([{ ...(input.assetRecord || input), id }])(id, input.selectedMedia);
  if (asset.media.type !== 'image' || !asset.media.url) throw new Error('Choose a Library image.');
  const src = resolvePublishedAssetUrl(asset.media.url);
  const known = decoded?.source === src || decoded?.source === asset.media.url ? decoded : null;
  if (known && asset.media.width && asset.media.height) {
    asset = { ...asset, media: mediaWithDecodedShape(asset.media, known) };
  }
  if (!asset.media.width || !asset.media.height) {
    const dimensions = known || await decodeEditorAssetDimensions({ src });
    if (!dimensions) throw new Error('The artwork dimensions could not be read. Try dropping the image again.');
    asset = { ...asset, media: { ...asset.media, width: dimensions.width, height: dimensions.height } };
  }
  const [described, media] = await Promise.all([withAttributes(asset, attributeRepository), readKeptMedia(asset, metadataResolver)]);
  return { ...described, media };
}
