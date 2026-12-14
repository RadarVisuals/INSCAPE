import { createProfileDocumentAssetResolver } from '../publication/domain/profileDocumentAsset.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { decodeEditorAssetDimensions } from '../studio/editor/editorAssetDimensions.js';
import { mediaWithDecodedShape } from '../artwork/mediaRectangle.js';

// Canonical source metadata belongs to Library; each receiving module adds its
// own placement/behavior only after resolution. No cache or extra saved copy.
export async function resolveLibraryImageAsset(input, decoded) {
  const id = input.stableAssetId || input.id;
  let asset = createProfileDocumentAssetResolver([{ ...(input.assetRecord || input), id }], { compactContentReference: false })(id, input.selectedMedia);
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
  return asset;
}
