import { PAGE_LIMIT } from '../../composition/compositionPages.js';
import { isRecord as record, hasExactKeys as exactKeys } from '../../../app/recordValidation.js';
import { compositionReferenceCount } from '../../composition/compositionReferenceCount.js';
import { COMPOSITION_LAYOUT_KEYS, validCompositionArtwork } from '../../composition/compositionEditorDocument.js';
import { validCameraPoints } from './cameraPoints.js';
import { validArtworkLayers } from './artworkLayers.js';
import { validCanvasGroups } from './canvasGroups.js';
import { normalizeProfileAddress } from '../../../library/config.js';
import { parseCanonicalAssetId } from '../../../publication/domain/assetReference.js';
import { PROFILE_DOCUMENT_LIMITS } from '../../../publication/domain/constants.js';
import { isValidPlacementMedia } from './placementMedia.js';
import { isValidIdentityCard } from '../../../profile/identity/domain/identityCard.js';
import { isValidBrand } from '../../../profile/identity/domain/profileBrand.js';
import { isValidCanvasLayout } from '../../../publication/domain/canvasLayout.js';
import { validImageModules } from '../../image/imageModule.js';
import { validTextModules } from '../../text/domain/article.js';
import { validShapes } from '../../shape/shapes.js';
import { validKeeperDocks, keeperReferenceCount } from '../../../keeper/keeper.js';
import { STUDIO_GRID_PRECISION, isStudioGridCoordinate } from './gridCoordinates.js';
import { MIN_CROP_PROJECTION_ZOOM } from '../../../artwork/focus/focusCrop.js';
export { STUDIO_GRID_PRECISION, isStudioGridCoordinate, quantizeStudioGridCoordinate } from './gridCoordinates.js';

export const STUDIO_DRAFT_VERSION = 4;
export const STUDIO_WORLD_BOUNDS = Object.freeze({
  minimumColumn: -4096,
  minimumRow: -4096,
  maximumColumn: 4096,
  maximumRow: 4096,
  maximumSpan: 512,
});
export const STUDIO_VISIBILITY = Object.freeze({ PUBLIC: 'PUBLIC', PRIVATE: 'PRIVATE' });
export const STUDIO_GUIDE_MODES = Object.freeze(['LINES', 'DOTS', 'NONE']);
export const STUDIO_LABEL_ANCHORS = Object.freeze([
  'top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right',
]);
export const STUDIO_LIMITS = Object.freeze({
  ...PROFILE_DOCUMENT_LIMITS,
});

const DRAFT_KEYS = ['profileAddress', 'draftVersion', 'identityPresentation'];
const IDENTITY_KEYS = ['alias', 'avatar', 'bio', 'tags', 'visibility'];
const GRID_ID = /^grid:[A-Za-z0-9_-]+$/u;
const textEncoder = new TextEncoder();

const safeText = (value, maximum, { empty = true } = {}) => typeof value === 'string'
  && (empty || value.length > 0)
  && value.length <= maximum
  && !/[\u0000-\u001f\u007f]/u.test(value);

function operationError(code, message) {
  return Object.assign(new TypeError(message), { code });
}

function defaultRandomId() {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    throw operationError('STUDIO_ID_GENERATOR_UNAVAILABLE', 'Secure ID generation is unavailable');
  }
  return globalThis.crypto.randomUUID();
}

// The retired presentation slot must never become an ordinary public scene.
export function isStudioGridId(id) {
  return typeof id === 'string' && id !== 'grid:world-cover'
    && GRID_ID.test(id) && id.length <= STUDIO_LIMITS.maxIdLength;
}

export function createStudioGridId(usedIdsInput = [], { generateId = defaultRandomId } = {}) {
  const usedIds = new Set(usedIdsInput);
  if (typeof generateId !== 'function') {
    throw operationError('STUDIO_ID_GENERATOR_INVALID', 'A secure Grid ID generator is required');
  }
  for (let attempt = 1; attempt <= 32; attempt += 1) {
    let token;
    try { token = generateId(attempt); }
    catch (error) {
      if (error?.code === 'STUDIO_ID_GENERATOR_UNAVAILABLE') throw error;
      throw operationError('STUDIO_ID_GENERATION_FAILED', 'Secure Grid ID generation failed');
    }
    const candidate = `grid:${String(token || '')}`;
    if (!isStudioGridId(candidate)) {
      throw operationError('STUDIO_ID_CANDIDATE_INVALID', 'Grid ID generator returned an invalid candidate');
    }
    if (!usedIds.has(candidate)) return candidate;
  }
  throw operationError('STUDIO_ID_EXHAUSTED', 'No unused Grid ID was found within the bounded search');
}

export function createEmptyStudioIdentityPresentation() {
  return {
    alias: '',
    avatar: { mode: 'official', stableAssetId: null, shape: 'square' },
    bio: { mode: 'official', customText: '' },
    tags: { includeOfficial: true, additional: [] },
    visibility: { links: true, network: true, counts: true, publicationDate: true },
  };
}

export function createBlankCompositionDraft(profileAddress) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!profile) throw operationError('STUDIO_PROFILE_INVALID', 'A valid profile address is required');
  return {
    profileAddress: profile,
    draftVersion: STUDIO_DRAFT_VERSION,
    identityPresentation: createEmptyStudioIdentityPresentation(),
  };
}

export const createEmptyStudioDraft = createBlankCompositionDraft;

function validateIdentity(value, fail) {
  if (!exactKeys(value, [...IDENTITY_KEYS, ...['card', 'brand'].filter(key => Object.hasOwn(value || {}, key))])) return fail('identityPresentation', 'invalid_identity_structure', 'Invalid identity');
  if (Object.hasOwn(value, 'card') && !isValidIdentityCard(value.card)) fail('identityPresentation.card', 'invalid_identity_card', 'Invalid Identity card settings');
  if (Object.hasOwn(value, 'brand') && !isValidBrand(value.brand)) fail('identityPresentation.brand', 'invalid_identity_brand', 'Invalid profile details');
  if (!safeText(value.alias, 80)) fail('identityPresentation.alias', 'invalid_alias', 'Invalid alias');
  if (!exactKeys(value.avatar, Object.hasOwn(value.avatar || {}, 'selectedMedia') ? ['mode', 'stableAssetId', 'shape', 'selectedMedia'] : ['mode', 'stableAssetId', 'shape'])
    || (Object.hasOwn(value.avatar || {}, 'selectedMedia') && (!isValidPlacementMedia(value.avatar.selectedMedia) || value.avatar.mode !== 'inscape' || !value.avatar.stableAssetId))
    || !['official', 'inscape'].includes(value.avatar?.mode)
    || !['round', 'square'].includes(value.avatar?.shape)
    || !(value.avatar?.stableAssetId === null || parseCanonicalAssetId(value.avatar?.stableAssetId))) {
    fail('identityPresentation.avatar', 'invalid_avatar', 'Invalid avatar');
  }
  if (!exactKeys(value.bio, ['mode', 'customText'])
    || !['official', 'inscape', 'hidden'].includes(value.bio?.mode)
    || !safeText(value.bio?.customText, 480)) fail('identityPresentation.bio', 'invalid_bio', 'Invalid bio');
  if (!exactKeys(value.tags, ['includeOfficial', 'additional'])
    || typeof value.tags?.includeOfficial !== 'boolean'
    || !Array.isArray(value.tags?.additional)
    || value.tags.additional.length > 16
    || value.tags.additional.some((tag) => !safeText(tag, 48, { empty: false }))) {
    fail('identityPresentation.tags', 'invalid_tags', 'Invalid tags');
  }
  if (!exactKeys(value.visibility, ['links', 'network', 'counts', 'publicationDate'])
    || Object.values(value.visibility || {}).some((entry) => typeof entry !== 'boolean')) {
    fail('identityPresentation.visibility', 'invalid_identity_visibility', 'Invalid identity visibility');
  }
}

export function isValidStudioPlacementGeometry(value) {
  return isStudioGridCoordinate(value?.column)
    && isStudioGridCoordinate(value?.row)
    && isStudioGridCoordinate(value?.columnSpan) && value.columnSpan >= 1 / STUDIO_GRID_PRECISION
    && isStudioGridCoordinate(value?.rowSpan) && value.rowSpan >= 1 / STUDIO_GRID_PRECISION
    && value.columnSpan <= STUDIO_WORLD_BOUNDS.maximumSpan
    && value.rowSpan <= STUDIO_WORLD_BOUNDS.maximumSpan
    && value.column >= STUDIO_WORLD_BOUNDS.minimumColumn
    && value.row >= STUDIO_WORLD_BOUNDS.minimumRow
    && value.column + value.columnSpan <= STUDIO_WORLD_BOUNDS.maximumColumn
    && value.row + value.rowSpan <= STUDIO_WORLD_BOUNDS.maximumRow;
}

export function validateStudioDraft(input) {
  const errors = [];
  const fail = (path, code, message) => errors.push({ path, code, message });
  // A scape with pages holds up to the usual limits on each of its pages.
  const pages = Array.isArray(input?.pages) ? Math.min(input.pages.length, PAGE_LIMIT) : 1;
  const allowedKeys = [...DRAFT_KEYS, 'canvas', 'texts', 'imageModules', 'shapes', 'companions', 'canvasGroups', 'cameraPoints', 'artworkLayers', ...COMPOSITION_LAYOUT_KEYS];
  if (!exactKeys(input, allowedKeys.filter(key => DRAFT_KEYS.includes(key) || Object.hasOwn(input || {}, key)))) {
    const missing = DRAFT_KEYS.filter(key => !Object.hasOwn(input || {}, key));
    const unexpected = record(input) ? Object.keys(input).filter(key => !allowedKeys.includes(key)) : [];
    fail('$', 'invalid_draft_structure', `Invalid draft. Missing fields: ${missing.join(', ') || 'none'}. Unexpected fields: ${unexpected.slice(0, 20).map(key => key.slice(0, 80)).join(', ') || 'none'}.`);
    return { valid: false, errors, value: null };
  }
  if (!normalizeProfileAddress(input.profileAddress) || input.profileAddress !== input.profileAddress.toLowerCase()) fail('profileAddress', 'invalid_profile_address', 'Invalid profile address');
  if (input.draftVersion !== STUDIO_DRAFT_VERSION) fail('draftVersion', 'unsupported_draft_version', 'Unsupported draft version');
  validateIdentity(input.identityPresentation, fail);
  if (COMPOSITION_LAYOUT_KEYS.some(key => Object.hasOwn(input, key)) && !validCompositionArtwork(input))
    fail('cells', 'invalid_composition', 'Invalid Studio cells or artwork');
  if (Object.hasOwn(input, 'cameraPoints') && !validCameraPoints(input.cameraPoints, input)) fail('cameraPoints', 'invalid_space_index', 'Invalid camera points');
  if (Object.hasOwn(input, 'artworkLayers') && !validArtworkLayers(input.artworkLayers, input)) fail('artworkLayers', 'invalid_artwork_layers', 'Invalid artwork order or composition block');
  if (Object.hasOwn(input, 'canvasGroups') && !validCanvasGroups(input.canvasGroups, input)) fail('canvasGroups', 'invalid_space_groups', 'Invalid Groups');
  if (Object.hasOwn(input, 'companions') && !validKeeperDocks(input.companions)) fail('companions', 'invalid_keepers', 'Invalid Keeper');
  if (Array.isArray(input.canvas?.companions) && input.canvas.companions.some(item => !Array.isArray(input.companions) || !input.companions.some(keeper => keeper?.id === item?.id))) fail('canvas.companions', 'unknown_keeper', 'Dock refers to an unavailable Keeper');
  if (Object.hasOwn(input, 'texts') && !validTextModules(input.texts, false, pages)) fail('texts', 'invalid_texts', 'Invalid Text element');
  if (Object.hasOwn(input, 'shapes') && !validShapes(input.shapes, false, pages)) fail('shapes', 'invalid_shapes', 'Invalid Shape');
  if (Array.isArray(input.canvas?.shapes) && input.canvas.shapes.some(item => !Array.isArray(input.shapes) || !input.shapes.some(shape => shape?.id === item?.id))) fail('canvas.shapes', 'unknown_shape', 'Window refers to an unavailable Shape');
  if (Object.hasOwn(input, 'imageModules') && !validImageModules(input.imageModules, false, Array.isArray(input.cells) ? {
    minimumCropZoom: MIN_CROP_PROJECTION_ZOOM, pages,
    isCellMember: id => input.cells?.some(cell => Array.isArray(cell?.members) && cell.members.includes(id)),
  } : { pages })) fail('imageModules', 'invalid_images', 'Invalid Image element');
  if (Array.isArray(input.canvas?.imageModules) && input.canvas.imageModules.some(item => !Array.isArray(input.imageModules) || !input.imageModules.some(image => image?.id === item?.id))) fail('canvas.imageModules', 'unknown_image', 'Window refers to an unavailable Image element');
  if (Array.isArray(input.canvas?.texts) && input.canvas.texts.some(item => !Array.isArray(input.texts) || !input.texts.some(text => text?.id === item?.id))) fail('canvas.texts', 'unknown_text', 'Window refers to an unavailable Text element');
  if (Object.hasOwn(input, 'canvas') && !isValidCanvasLayout(input.canvas, Array.isArray(input.cells) ? input.cells : [], { pages })) fail('canvas', 'invalid_canvas', 'Invalid canvas');
  const allReferences = keeperReferenceCount(input.companions) + compositionReferenceCount(input)
    + (input.identityPresentation?.avatar?.stableAssetId ? 1 : 0);
  if (allReferences > STUDIO_LIMITS.maxTotalAssetReferences) fail('$', 'too_many_asset_references', 'Too many asset references');
  try {
    if (textEncoder.encode(JSON.stringify(input)).byteLength > STUDIO_LIMITS.maxJsonBytes) {
      fail('$', 'draft_too_large', 'Draft exceeds the byte limit');
    }
  } catch {
    fail('$', 'draft_not_serializable', 'Draft is not serializable');
  }
  return { valid: errors.length === 0, errors, value: errors.length ? null : structuredClone(input) };
}

export function assertValidStudioDraft(input) {
  const result = validateStudioDraft(input);
  if (!result.valid) throw Object.assign(new TypeError(result.errors[0].message), { errors: result.errors });
  return result.value;
}
