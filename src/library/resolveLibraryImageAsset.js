import { createProfileDocumentAssetResolver } from '../publication/domain/profileDocumentAsset.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { withKeptMedia } from '../publication/domain/livePicture.js';
import { livePictures } from '../artwork/livePictures.js';
import { decodeEditorAssetDimensions } from '../studio/editor/editorAssetDimensions.js';
import { mediaWithDecodedShape } from '../artwork/mediaRectangle.js';
import { luksoEnvioAttributeRepository } from './data/luksoEnvioAttributeRepository.js';

// A curated Library copy keeps only what a tile shows; the NFT's attributes
// (Burnt Pix: Iterations, Fees burnt, ...) are read when the work is placed.
async function withAttributes(asset, attributeRepository) {
  if (asset.attributes.length || !asset.tokenId || !attributeRepository) return asset;
  const found = await attributeRepository.enrich([asset.stableAssetId]).catch(() => []);
  const attributes = found.find(entry => entry.id === asset.stableAssetId)?.attributes || [];
  return attributes.length ? { ...asset, attributes: attributes.slice(0, 128).map(({ key, value, type }) => ({
    key: String(key).slice(0, 80), value: String(value ?? '').slice(0, 400), type: type ? String(type).slice(0, 40) : null })) } : asset;
}

// Canonical source metadata belongs to Library; each receiving module adds its
// own placement/behavior only after resolution. No cache or extra saved copy.
export async function resolveLibraryImageAsset(input, decoded, { attributeRepository = typeof window === 'undefined' ? null : luksoEnvioAttributeRepository } = {}) {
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
  const placed = withKeptMedia(await withAttributes(asset, attributeRepository));
  if (placed.media.url !== asset.media.url) livePictures.offer(placed.media.url, asset.media.url);
  return placed;
}
