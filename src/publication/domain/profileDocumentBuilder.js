import { compositionReferenceCount } from '../../studio/composition/compositionReferenceCount.js';
import { projectCompositionEditorDocument } from '../../studio/composition/compositionEditorDocument.js';
import { projectWorkbenchIndex } from '../../studio/saving/domain/cameraPoints.js';
import { projectPublishedWorkbenchGroups } from './publishedWorkbenchGroups.js';
import { normalizeProfileAddress } from '../../library/config.js';
import { currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import {
  INSCAPE_PROFILE_DOCUMENT_TYPE,
  INSCAPE_PROFILE_DOCUMENT_VERSION,
  PROFILE_DOCUMENT_NETWORK,
} from './constants.js';
import { parsePublishedAssetUrl } from './publishedAssetUrl.js';
import { createProfileDocumentAssetResolver } from './profileDocumentAsset.js';
import { assertValidProfileDocument, assertValidCompositionDocument } from './profileDocumentValidation.js';
import { compositionContent, compositionDetails, sharedProfileFields } from './publishedCompositions.js';
import { FIRST_WORKBENCH_ID } from '../../studio/saving/domain/workbenchCollection.js';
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
export function profileDocumentFromComposition(flat, composition = { id: FIRST_WORKBENCH_ID, name: 'Scape 1' }) {
  return assertValidProfileDocument({ ...sharedProfileFields(flat),
    compositions: [{ ...compositionDetails(composition), content: compositionContent(flat) }] });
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
  canvas: workbench,
}) {
  const address = normalizeProfileAddress(profileAddress);
  if (!address) throw new TypeError('A valid Universal Profile address is required');
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw publicationError('INSCAPE_PROFILE_REVISION_INVALID', 'Profile document revision must be a positive integer');
  }
  const draft = currentStudioDraft(studioDraft);
  if (draft.profileAddress !== address) {
    throw new TypeError('The System Workflow draft must match the profile document authority');
  }
  const created = timestamp(createdAt ?? 0, 'Document creation time');
  const exported = timestamp(exportedAt ?? createdAt ?? 0, 'Document export time');
  if (Date.parse(created) > Date.parse(exported)) throw new TypeError('Document creation time cannot follow export time');
  const resolveAvatarAsset = createProfileDocumentAssetResolver(assetRecords, { compactContentReference: false });
  const identity = structuredClone(draft.identityPresentation);
  const avatarAsset = identity.avatar.mode === 'inscape' && identity.avatar.stableAssetId
    ? resolveAvatarAsset(identity.avatar.stableAssetId, identity.avatar.selectedMedia)
    : null;
  const { version: _artworkVersion, ...publicArtwork } = projectCompositionEditorDocument({ ...draft, canvas: workbench || draft.canvas });
  const { shapes, imageModules, texts, canvas: publicWorkbench } = publicArtwork;
  const companions = draft.companions ? projectKeeperDocks(draft.companions) : undefined;
  const canvasGroups = projectPublishedWorkbenchGroups(draft.canvasGroups, { texts, imageModules, shapes, companions });
  const cameraPoints = projectWorkbenchIndex(draft.cameraPoints, { canvas: publicWorkbench, canvasGroups, texts, imageModules, shapes, companions });
  return assertValidCompositionDocument({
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
  });
}

// Asset references in one composition document, including the shared avatar and Keepers.
export function countCompositionDocumentAssets(document) {
  const value = assertValidCompositionDocument(document);
  return compositionReferenceCount(value) + (value.identityPresentation.avatar.asset ? 1 : 0) + keeperReferenceCount(value.companions);
}
