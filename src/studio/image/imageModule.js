import { exact } from '../text/domain/article.js';
import { MIN_CROP_PROJECTION_ZOOM } from '../../artwork/focus/focusCrop.js';
import { CELL_IMAGE_LIMITS } from '../composition/editorCellGeometry.js';
import { validateProfileDocumentAsset } from '../../publication/domain/profileDocumentAsset.js';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';

export const MAX_IMAGE_MODULES = 16;
export const IMAGE_FILL_CROP = Object.freeze({ x: .5, y: .5, zoom: 1 });
export const IMAGE_MODULE_ID = /^image:[A-Za-z0-9_-]{1,80}$/u;
const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const validCrop = (crop, minimumZoom) => crop === null || exact(crop, ['x', 'y', 'zoom']) && number(crop.x, 0, 1) && number(crop.y, 0, 1) && number(crop.zoom, minimumZoom, 4);
export const IMAGE_SIZE_LIMITS = Object.freeze({ minimumWidth: 32, minimumHeight: 32, maximumWidth: 4096, maximumHeight: 4096 });
export const imageSizeLimits = inCell => inCell ? CELL_IMAGE_LIMITS : IMAGE_SIZE_LIMITS;
export const imageSize = (v, min = IMAGE_SIZE_LIMITS.minimumWidth, max = IMAGE_SIZE_LIMITS.maximumWidth) => Number.isInteger(v) && number(v, min, max);
// One canvas pixel for each pixel of the file, turned with the artwork. A file
// beyond the Image limits keeps its proportions at the nearest size.
export function originalImageSize({ width, height }, quarterTurns = 0) {
  const turned = quarterTurns % 2 === 1;
  const size = turned ? { width: height, height: width } : { width, height };
  const { minimumWidth, minimumHeight, maximumWidth, maximumHeight } = IMAGE_SIZE_LIMITS;
  const larger = Math.max(1, minimumWidth / size.width, minimumHeight / size.height);
  const factor = Math.min(larger, maximumWidth / size.width, maximumHeight / size.height);
  return {
    width: Math.max(minimumWidth, Math.round(size.width * factor)),
    height: Math.max(minimumHeight, Math.round(size.height * factor)),
  };
}
export function validImageModules(items, published = false, { minimumCropZoom = MIN_CROP_PROJECTION_ZOOM, isCellMember, pages = 1 } = {}) {
  if (!Array.isArray(items) || items.length > MAX_IMAGE_MODULES * pages) return false;
  const ids = new Set();
  return items.every(item => {
    const limits = imageSizeLimits(isCellMember?.(item?.id));
    if (!exact(item, ['id', 'name', 'width', 'height', 'artwork', ...(!published ? ['visibility'] : [])])
      || !IMAGE_MODULE_ID.test(item.id) || ids.has(item.id)
      || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 48 || /[\u0000-\u001f\u007f]/u.test(item.name)
      || !imageSize(item.width, limits.minimumWidth, limits.maximumWidth) || !imageSize(item.height, limits.minimumHeight, limits.maximumHeight)
      || !published && !['PRIVATE', 'PUBLIC'].includes(item.visibility)) return false;
    ids.add(item.id);
    const artwork = item.artwork;
    if (artwork === null) return true;
    if (!exact(artwork, ['id', 'asset', 'crop', 'transform']) || !/^artwork:[A-Za-z0-9_-]{1,80}$/u.test(artwork.id)
      || !validateProfileDocumentAsset(artwork.asset) || artwork.asset.media.type !== 'image' || !artwork.asset.media.url
      || !Number.isSafeInteger(artwork.asset.media.width) || artwork.asset.media.width <= 0
      || !Number.isSafeInteger(artwork.asset.media.height) || artwork.asset.media.height <= 0
      || !validCrop(artwork.crop, minimumCropZoom)
      || !exact(artwork.transform, ['quarterTurns', 'mirrorX', 'mirrorY'])
      || !Number.isInteger(artwork.transform.quarterTurns) || !number(artwork.transform.quarterTurns, 0, 3)
      || typeof artwork.transform.mirrorX !== 'boolean' || typeof artwork.transform.mirrorY !== 'boolean') return false;
    return true;
  });
}
export const imageReferenceCount = items => Array.isArray(items) ? items.filter(item => item?.artwork).length : 0;
export const projectImageModules = items => structuredClone(items.filter(item => item.visibility === 'PUBLIC').map(({ visibility, ...item }) => item));
export { restoreModuleRecords as restoreImageModules } from '../saving/domain/restoreModuleRecords.js';
export const createImagePresentation = (id, index = 0) => ({ id, open: true, position: { left: 140 + index * 24, top: 100 + index * 24 } });
export function imageFocusEntry(artwork) {
  return { placement: { id: artwork.id, crop: artwork.crop, transform: artwork.transform,
    inspectionMode: 'LIFT' },
  media: { src: resolvePublishedAssetUrl(artwork.asset.media.url) }, focusDimensions: { width: artwork.asset.media.width, height: artwork.asset.media.height },
  accessibleLabel: artwork.asset.name || 'Artwork' };
}
