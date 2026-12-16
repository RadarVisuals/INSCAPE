import { PAGE_LIMIT } from '../../studio/composition/compositionPages.js';
import { MIN_CROP_PROJECTION_ZOOM } from '../../artwork/focus/focusCrop.js';
import { isRecord as record, hasExactKeys as exactKeys, hasAllowedKeys as allowedKeys } from '../../app/recordValidation.js';
import { compositionReferenceCount } from '../../studio/composition/compositionReferenceCount.js';
import { COMPOSITION_LAYOUT_KEYS, validCompositionArtwork } from '../../studio/composition/compositionEditorDocument.js';
import { compositionLinkProblems } from './compositionLinks.js';
import { publishedPresentationSnapshot } from '../../gallery/presentationSources.js';
import { COMPOSITION_CONTENT_KEYS, publishedCompositions, validatePublishedCompositions } from './publishedCompositions.js';
import { validCameraPoints } from '../../studio/saving/domain/cameraPoints.js';
import { validArtworkLayers } from '../../studio/saving/domain/artworkLayers.js';
import { validPublishedCanvasGroups } from './publishedCanvasGroups.js';
import { normalizeProfileAddress } from '../../library/config.js';
import {
  STUDIO_LIMITS,
} from '../../studio/saving/domain/studioDraft.js';
import {
  INSCAPE_PROFILE_DOCUMENT_TYPE,
  INSCAPE_PROFILE_DOCUMENT_VERSION,
  PROFILE_DOCUMENT_NETWORK,
} from './constants.js';
import { isValidPublishedAssetUrl } from './publishedAssetUrl.js';
import { assertCanonicalProfileFile, canonicalProfileFile, decodeProfileDocument, ProfileDocumentFormatError } from './profileDocumentFormat.js';
import { validArticleEntries } from '../../writing/domain/writingCollection.js';
import { validateProfileDocumentAsset } from './profileDocumentAsset.js';
import { isValidIdentityCard } from '../../profile/identity/domain/identityCard.js';
import { isValidBrand } from '../../profile/identity/domain/profileBrand.js';
import { isValidCanvasLayout } from './canvasLayout.js';
import { validImageModules } from '../../studio/image/imageModule.js';
import { validShapes } from '../../studio/shape/shapes.js';
import { validKeeperDocks, keeperReferenceCount } from '../../keeper/keeper.js';
import { validTextModules, assertArticle, ARTICLE_TYPE } from '../../studio/text/domain/article.js';

const DOCUMENT_KEYS = [
  'documentType', 'version', 'documentId', 'revision', 'createdAt', 'exportedAt',
  'network', 'profile', 'identityPresentation',
];
const IDENTITY_KEYS = ['alias', 'avatar', 'bio', 'tags', 'visibility'];
const ID = /^[A-Za-z0-9:_-]+$/u;
const safeText = (value, maximum, { empty = true } = {}) => typeof value === 'string'
  && (empty || value.length > 0)
  && value.length <= maximum
  && !/[\u0000-\u001f\u007f]/u.test(value);
const safeId = (value) => safeText(value, STUDIO_LIMITS.maxIdLength, { empty: false }) && ID.test(value);
const safeInteger = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const validIsoTime = (value) => {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
};

function depth(value, current = 0) {
  if (!value || typeof value !== 'object') return current;
  // Articles enforce their own bounded rich-text depth/node/byte limits. Their
  // internal tree is not extra nesting in the surrounding document envelope.
  if (value.documentType === ARTICLE_TYPE) {
    try { assertArticle(value); return current; } catch { /* Report invalid trees through normal validation. */ }
  }
  if (current > STUDIO_LIMITS.maxDepth) return current;
  return Object.values(value).reduce((maximum, child) => Math.max(maximum, depth(child, current + 1)), current);
}

function validateIdentity(value, fail) {
  if (!allowedKeys(value, IDENTITY_KEYS, ['card', 'brand'])) return fail('identityPresentation', 'invalid_identity_structure', 'Invalid identity presentation');
  if (Object.hasOwn(value, 'card') && !isValidIdentityCard(value.card, { published: true })) fail('identityPresentation.card', 'invalid_identity_card', 'Invalid public Identity card');
  if (Object.hasOwn(value, 'brand') && !isValidBrand(value.brand)) fail('identityPresentation.brand', 'invalid_identity_brand', 'Invalid public profile details');
  if (!safeText(value.alias, 80)) fail('identityPresentation.alias', 'invalid_alias', 'Invalid identity alias');
  if (!exactKeys(value.avatar, ['mode', 'asset', 'shape'])
    || !['official', 'inscape'].includes(value.avatar?.mode)
    || !['round', 'square'].includes(value.avatar?.shape)
    || !(value.avatar?.asset === null || validateProfileDocumentAsset(value.avatar.asset))
    || value.avatar?.mode !== 'inscape' && value.avatar?.asset !== null) {
    fail('identityPresentation.avatar', 'invalid_avatar', 'Invalid public avatar');
  }
  if (!exactKeys(value.bio, ['mode', 'customText'])
    || !['official', 'inscape', 'hidden'].includes(value.bio?.mode)
    || !safeText(value.bio?.customText, 480)
    || value.bio?.mode !== 'inscape' && value.bio?.customText !== '') {
    fail('identityPresentation.bio', 'invalid_bio', 'Invalid public bio');
  }
  if (!exactKeys(value.tags, ['includeOfficial', 'additional'])
    || typeof value.tags?.includeOfficial !== 'boolean'
    || !Array.isArray(value.tags?.additional)
    || value.tags.additional.length > 16
    || value.tags.additional.some((tag) => !safeText(tag, 48, { empty: false }))) {
    fail('identityPresentation.tags', 'invalid_tags', 'Invalid public tags');
  }
  if (!exactKeys(value.visibility, ['links', 'network', 'counts', 'publicationDate'])
    || Object.values(value.visibility || {}).some((entry) => typeof entry !== 'boolean')) {
    fail('identityPresentation.visibility', 'invalid_identity_visibility', 'Invalid identity visibility');
  }
}

export class ProfileDocumentValidationError extends Error {
  constructor(errors) {
    super(errors[0]?.message || 'Invalid INSCAPE Profile Document');
    this.name = 'ProfileDocumentValidationError';
    this.errors = errors;
  }
}

// A profile document is the published envelope: shared profile data plus the
// list of compositions. A composition document is one composition combined
// with the shared data; that flat form is what the Studio builds and restores.
export function validateProfileDocument(input, options) {
  return validateDocument(input, options, true);
}
export function validateCompositionDocument(input, options) {
  return validateDocument(input, options, false);
}
// A publication is measured as the file it becomes, which keeps each work's
// facts once; a scape, or anything that cannot become a file, as it is.
function documentSize(input, envelope) {
  const bytes = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
  if (envelope) try { return bytes(canonicalProfileFile(input)); } catch { /* measured as it is */ }
  try { return bytes(input); } catch { return Infinity; }
}
function validateDocument(input, { rawSize } = {}, envelope) {
  const errors = [];
  const fail = (path, code, message) => errors.push({ path, code, message });
  // A scape with pages holds up to the usual limits on each of its pages.
  const pages = Array.isArray(input?.pages) ? Math.min(input.pages.length, PAGE_LIMIT) : 1;
  const measuredSize = rawSize ?? documentSize(input, envelope);
  if (measuredSize > STUDIO_LIMITS.maxJsonBytes) fail('$', 'document_too_large', `Document exceeds ${STUDIO_LIMITS.maxJsonBytes} bytes`);
  // Each composition is validated as a complete composition document below.
  // The list itself must not consume a composition's depth budget.
  const depthInput = record(input) ? Object.fromEntries(Object.entries(input).filter(([key]) => key !== 'compositions')) : input;
  if (depth(depthInput) > STUDIO_LIMITS.maxDepth) fail('$', 'excessive_depth', 'Document nesting is too deep');
  if (envelope ? !allowedKeys(input, [...DOCUMENT_KEYS, 'compositions'], ['companions', 'articles'])
    : !allowedKeys(input, DOCUMENT_KEYS, ['companions', ...COMPOSITION_CONTENT_KEYS])) {
    fail('$', 'unexpected_fields', 'Document contains unexpected or missing fields');
    return { valid: false, errors, value: null, size: measuredSize };
  }
  if (input.documentType !== INSCAPE_PROFILE_DOCUMENT_TYPE) fail('documentType', 'wrong_document_type', 'Not an INSCAPE profile document');
  if (input.version !== INSCAPE_PROFILE_DOCUMENT_VERSION) fail('version', 'unsupported_version', `Unsupported profile document version: ${String(input.version)}`);
  if (!safeId(input.documentId)) fail('documentId', 'invalid_id', 'Invalid document ID');
  if (!safeInteger(input.revision, 1)) fail('revision', 'invalid_revision', 'Revision must be a positive integer');
  if (!validIsoTime(input.createdAt) || !validIsoTime(input.exportedAt)
    || Date.parse(input.createdAt) > Date.parse(input.exportedAt)) fail('timestamps', 'invalid_timestamp', 'Invalid document timestamps');
  if (!exactKeys(input.network, ['name', 'chainId'])
    || input.network.name !== PROFILE_DOCUMENT_NETWORK.name
    || input.network.chainId !== PROFILE_DOCUMENT_NETWORK.chainId) fail('network', 'invalid_network', 'Only LUKSO mainnet (42) is supported');
  const address = normalizeProfileAddress(input.profile?.address);
  if (!exactKeys(input.profile, ['address', 'cachedIdentity']) || !address || input.profile.address !== address) {
    fail('profile', 'invalid_profile', 'Invalid Universal Profile authority');
  }
  const cached = input.profile?.cachedIdentity;
  if (!allowedKeys(cached, ['address'], ['name', 'avatarUrl'])
    || normalizeProfileAddress(cached?.address) !== address || cached?.address !== address
    || Object.hasOwn(cached || {}, 'name') && !safeText(cached.name, 80, { empty: false })
    || Object.hasOwn(cached || {}, 'avatarUrl') && !(safeText(cached.avatarUrl, STUDIO_LIMITS.maxUrlLength, { empty: false }) && isValidPublishedAssetUrl(cached.avatarUrl))) {
    fail('profile.cachedIdentity', 'invalid_identity', 'Invalid cached public identity fallback');
  }
  validateIdentity(input.identityPresentation, fail);
  if (COMPOSITION_LAYOUT_KEYS.some(key => Object.hasOwn(input, key)) && !validCompositionArtwork(input, true))
    fail('cells', 'invalid_composition', 'Invalid published Studio artwork or cells');
  if (Object.hasOwn(input, 'articles') && !validArticleEntries(input.articles)) fail('articles', 'invalid_articles', 'Invalid published article');
  if (Object.hasOwn(input, 'companions') && !validKeeperDocks(input.companions, true)) fail('companions', 'invalid_keepers', 'Invalid published Keeper');
  if (Array.isArray(input.canvas?.companions) && input.canvas.companions.some(item => !Array.isArray(input.companions) || !input.companions.some(keeper => keeper?.id === item?.id))) fail('canvas.companions', 'unknown_companion', 'The canvas refers to an unavailable Keeper');
  if (Object.hasOwn(input, 'texts') && !validTextModules(input.texts, true, pages)) fail('texts', 'invalid_texts', 'Invalid published Text element');
  if (Object.hasOwn(input, 'shapes') && !validShapes(input.shapes, true, pages)) fail('shapes', 'invalid_shapes', 'Invalid published Shape');
  if (Array.isArray(input.canvas?.shapes) && input.canvas.shapes.some(item => !Array.isArray(input.shapes) || !input.shapes.some(shape => shape?.id === item?.id))) fail('canvas.shapes', 'unknown_shape', 'Window refers to an unavailable Shape');
  if (Object.hasOwn(input, 'imageModules') && !validImageModules(input.imageModules, true, { minimumCropZoom: MIN_CROP_PROJECTION_ZOOM, pages,
    isCellMember: id => Array.isArray(input.cells) && input.cells.some(cell => Array.isArray(cell?.members) && cell.members.includes(id)) })) fail('imageModules', 'invalid_images', 'Invalid published Image element');
  if (Array.isArray(input.canvas?.imageModules) && input.canvas.imageModules.some(item => !Array.isArray(input.imageModules) || !input.imageModules.some(image => image?.id === item?.id))) fail('canvas.imageModules', 'unknown_image', 'Window refers to an unavailable Image element');
  if (Array.isArray(input.canvas?.texts) && input.canvas.texts.some(item => !Array.isArray(input.texts) || !input.texts.some(text => text?.id === item?.id))) fail('canvas.texts', 'unknown_text', 'Window refers to an unavailable Text element');
  if (Object.hasOwn(input, 'cameraPoints') && !validCameraPoints(input.cameraPoints, input, true)) fail('cameraPoints', 'invalid_space_index', 'Invalid published camera points');
  if (Object.hasOwn(input, 'artworkLayers') && !validArtworkLayers(input.artworkLayers, input, true)) fail('artworkLayers', 'invalid_artwork_layers', 'Invalid public artwork order');
  if (Object.hasOwn(input, 'canvasGroups') && !validPublishedCanvasGroups(input.canvasGroups, input)) fail('canvasGroups', 'invalid_space_groups', 'Invalid public Groups or unavailable members');
  if (Object.hasOwn(input, 'canvas') && !isValidCanvasLayout(input.canvas, Array.isArray(input.cells) ? input.cells : [], { published: true, pages })) fail('canvas', 'invalid_canvas', 'Invalid public canvas');
  const documentAssetReferences = (input.identityPresentation?.avatar?.asset ? 1 : 0)
    + keeperReferenceCount(input.companions) + compositionReferenceCount(input);
  if (documentAssetReferences > STUDIO_LIMITS.maxTotalAssetReferences) {
    fail('$', 'too_many_asset_references', 'Too many total asset references');
  }
  if (envelope) validatePublishedCompositions(input, document => validateDocument(document, {}, false), fail);
  if (envelope && !errors.length) {
    const linked = publishedCompositions(input).filter(entry => entry.content.links?.length);
    if (linked.length) {
      const snapshot = publishedPresentationSnapshot(input);
      for (const entry of linked) for (const issue of compositionLinkProblems(entry.content, snapshot))
        errors.push({ path: 'compositions.' + entry.id + '.links.' + issue.id, code: 'unavailable_composition_link', message: issue.reason, compositionName: entry.name });
    }
  }
  return { valid: errors.length === 0, errors, value: errors.length ? null : structuredClone(input), size: measuredSize };
}

export function assertValidProfileDocument(input, options) {
  const result = validateProfileDocument(input, options);
  if (!result.valid) throw new ProfileDocumentValidationError(result.errors);
  return result.value;
}

// A single composition cannot resolve links to other compositions; the final
// publication is always checked whole with assertValidProfileDocument.
export function assertValidCompositionDocument(input) {
  const result = validateCompositionDocument(input);
  if (!result.valid) throw new ProfileDocumentValidationError(result.errors);
  return result.value;
}

export function parseProfileDocumentJson(raw) {
  if (typeof raw !== 'string') throw new ProfileDocumentValidationError([{ path: '$', code: 'invalid_json', message: 'Imported document must be JSON text' }]);
  const size = new TextEncoder().encode(raw).byteLength;
  if (size > STUDIO_LIMITS.maxJsonBytes) {
    throw new ProfileDocumentValidationError([{ path: '$', code: 'document_too_large', message: `Document exceeds ${STUDIO_LIMITS.maxJsonBytes} bytes` }]);
  }
  let file;
  try { file = JSON.parse(raw); } catch {
    throw new ProfileDocumentValidationError([{ path: '$', code: 'invalid_json', message: 'Malformed JSON' }]);
  }
  // Read the file into Inscape's working form, check that, and accept the file
  // only if it is exactly what Inscape writes for that content.
  try {
    const document = assertValidProfileDocument(decodeProfileDocument(file), { rawSize: size });
    assertCanonicalProfileFile(file, document);
    return document;
  } catch (error) {
    if (error instanceof ProfileDocumentFormatError) throw new ProfileDocumentValidationError([{ path: '$', code: 'invalid_format', message: error.message }]);
    throw error;
  }
}
