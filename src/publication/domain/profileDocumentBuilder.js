import { compositionReferenceCount } from '../../studio/composition/compositionReferenceCount.js';
import { projectCompositionEditorDocument } from '../../studio/composition/compositionEditorDocument.js';
import { projectCameraPoints } from '../../studio/saving/domain/cameraPoints.js';
import { projectPublishedCanvasGroups } from './publishedCanvasGroups.js';
import { normalizeProfileAddress } from '../../library/config.js';
import { currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import {
  INSCAPE_PROFILE_DOCUMENT_TYPE,
  INSCAPE_PROFILE_DOCUMENT_VERSION,
  PROFILE_DOCUMENT_NETWORK,
} from './constants.js';
import { parsePublishedAssetUrl } from './publishedAssetUrl.js';
import { createProfileDocumentAssetResolver } from './profileDocumentAsset.js';
import { withCurrentAssetFacts } from './currentAssetFacts.js';
import { assertValidProfileDocument, assertValidCompositionDocument } from './profileDocumentValidation.js';
import { compositionContent, compositionDetails, compositionDocument, sharedProfileFields } from './publishedCompositions.js';
import { normalizeProfileDocument } from './profileDocumentFormat.js';
import { FIRST_COMPOSITION_ID } from '../../studio/saving/domain/compositionCollection.js';
import { projectIdentityCard } from '../../profile/identity/domain/identityCard.js';
import { projectKeeperDocks, keeperReferenceCount } from '../../keeper/keeper.js';

function timestamp(value, label) {
  const milliseconds = value instanceof Date ? value.getTime()
    : typeof value === 'number' ? value
      : Date.parse(value);
  if (!Number.isFinite(milliseconds)) throw new TypeError(`${label} must be a valid timestamp`);
  return new Date(milliseconds).toISOString();
}

function cachedIdentity(profileIdentity, address) {
  const name = typeof profileIdentity?.name === 'string' ? profileIdentity.name.trim().slice(0, 80) : '';
  const avatarCandidate = typeof profileIdentity?.avatarUrl === 'string'
    ? profileIdentity.avatarUrl.trim().slice(0, 2048)
    : '';
  const avatarUrl = parsePublishedAssetUrl(avatarCandidate)?.value;
  return { address, ...(name ? { name } : {}), ...(avatarUrl ? { avatarUrl } : {}) };
}

function publicationError(code, message) {
  return Object.assign(new TypeError(message), { code });
}

// A profile document with one composition. Studio publishes through
// buildCompositionPublication; this is the single-composition shortcut.
export function buildProfileDocument({ composition, ...input }) {
  return profileDocumentFromComposition(buildCompositionDocument(input), composition);
}
export function profileDocumentFromComposition(flat, composition = { id: FIRST_COMPOSITION_ID, name: 'Scape 1' }) {
  return assertValidProfileDocument(normalizeProfileDocument({ ...sharedProfileFields(flat),
    compositions: [{ ...compositionDetails(composition), content: compositionContent(flat) }] }));
}

// A composition document in the form it reads back from a published file.
function normalizeCompositionDocument(flat) {
  const envelope = normalizeProfileDocument({ ...sharedProfileFields(flat),
    compositions: [{ ...compositionDetails({ id: FIRST_COMPOSITION_ID, name: 'Scape' }), content: compositionContent(flat) }] });
  return compositionDocument(envelope, envelope.compositions[0]);
}

// A profile picture from the Library is only there once the Library has loaded it.
function chosenAvatar({ mode, stableAssetId, selectedMedia }, assetRecords) {
  if (mode !== 'inscape' || !stableAssetId) return null;
  const records = assetRecords instanceof Map ? [...assetRecords.values()] : assetRecords;
  if (!records.some(asset => asset?.id === stableAssetId)) {
    throw publicationError('INSCAPE_PROFILE_PICTURE_UNAVAILABLE',
      'Your profile picture is still loading from your Library. Try again in a moment.');
  }
  return createProfileDocumentAssetResolver(assetRecords)(stableAssetId, selectedMedia);
}

// One composition combined with the shared profile data (see publishedCompositions.js).
export function buildCompositionDocument({
  assetRecords = [],
  createdAt,
  documentId,
  exportedAt,
  profileAddress,
  profileIdentity,
  revision = 1,
  studioDraft,
  canvas: canvas,
}) {
  const address = normalizeProfileAddress(profileAddress);
  if (!address) throw new TypeError('A valid Universal Profile address is required');
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw publicationError('INSCAPE_PROFILE_REVISION_INVALID', 'Profile document revision must be a positive integer');
  }
  const draft = currentStudioDraft(studioDraft);
  if (draft.profileAddress !== address) {
    throw new TypeError('The draft must belong to the same profile as the document');
  }
  const created = timestamp(createdAt ?? 0, 'Document creation time');
  const exported = timestamp(exportedAt ?? createdAt ?? 0, 'Document export time');
  if (Date.parse(created) > Date.parse(exported)) throw new TypeError('Document creation time cannot follow export time');
  const identity = structuredClone(draft.identityPresentation);
  const avatarAsset = chosenAvatar(identity.avatar, assetRecords);
  const { version: _artworkVersion, ...publicArtwork } = projectCompositionEditorDocument({ ...draft, canvas: canvas || draft.canvas });
  const { shapes, imageModules, texts, canvas: publicSpace } = publicArtwork;
  const companions = draft.companions ? projectKeeperDocks(draft.companions) : undefined;
  const canvasGroups = projectPublishedCanvasGroups(draft.canvasGroups, { texts, imageModules, shapes, companions });
  const cameraPoints = projectCameraPoints(draft.cameraPoints, { canvas: publicSpace, canvasGroups, texts, imageModules, shapes, companions });
  return assertValidCompositionDocument(normalizeCompositionDocument(assertValidCompositionDocument(withCurrentAssetFacts(structuredClone({
    documentType: INSCAPE_PROFILE_DOCUMENT_TYPE,
    version: INSCAPE_PROFILE_DOCUMENT_VERSION,
    documentId: documentId || `profile:${address}`,
    revision,
    createdAt: created,
    exportedAt: exported,
    network: { ...PROFILE_DOCUMENT_NETWORK },
    profile: { address, cachedIdentity: cachedIdentity(profileIdentity, address) },
    identityPresentation: {
      ...(identity.card ? { card: projectIdentityCard(identity.card) } : {}),
      ...(identity.brand ? { brand: structuredClone(identity.brand) } : {}),
      alias: identity.alias,
      avatar: { mode: identity.avatar.mode, asset: avatarAsset, shape: identity.avatar.shape },
      bio: {
        mode: identity.bio.mode,
        customText: identity.bio.mode === 'inscape' ? identity.bio.customText : '',
      },
      tags: structuredClone(identity.tags),
      visibility: { ...identity.visibility },
    },
    ...publicArtwork,
    ...(canvasGroups.length ? { canvasGroups } : {}),
    ...(cameraPoints ? { cameraPoints } : {}),
    ...(companions?.length ? { companions } : {}),
  }), assetRecords))));
}

// Asset references in one composition document, including the shared avatar and Keepers.
export function countCompositionDocumentAssets(document) {
  const value = assertValidCompositionDocument(document);
  return compositionReferenceCount(value) + (value.identityPresentation.avatar.asset ? 1 : 0) + keeperReferenceCount(value.companions);
}
