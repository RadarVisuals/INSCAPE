import { buildProfileDocumentV9Candidate } from '../publication/domain/profileDocumentV9Builder.js';
import { assertValidProfileDocumentV9 } from '../publication/domain/profileDocumentV9Validation.js';

export function buildEditorPreviewDocument({
  assetRecords,
  createdAt = 0,
  exportedAt = createdAt,
  profile,
  profileAddress,
  revision = 1,
  studioDraft,
  canvas: workbench,
}) {
  return buildProfileDocumentV9Candidate({
    assetRecords,
    createdAt,
    exportedAt,
    profileAddress,
    profileIdentity: profile,
    revision,
    studioDraft,
    canvas: workbench,
  });
}

export function buildEditorPublicationDocument({ previousDocument = null, ...input }) {
  const previous = previousDocument === null ? null : assertValidProfileDocumentV9(previousDocument);
  if (previous && previous.profile.address !== input.profileAddress) {
    throw new TypeError('The previous publication belongs to a different profile');
  }
  const exportedAt = input.exportedAt ?? new Date();
  return assertValidProfileDocumentV9(buildEditorPreviewDocument({
    ...input,
    createdAt: previous?.createdAt ?? exportedAt,
    exportedAt,
    revision: previous ? previous.revision + 1 : 1,
  }));
}
