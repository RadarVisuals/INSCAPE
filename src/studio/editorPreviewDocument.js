import { buildCompositionDocument, buildProfileDocument } from '../publication/domain/profileDocumentBuilder.js';
import { assertValidProfileDocument } from '../publication/domain/profileDocumentValidation.js';

const builderInput = ({ assetRecords, createdAt = 0, exportedAt = createdAt, profile, profileAddress, revision = 1, studioDraft, canvas }) =>
  ({ assetRecords, createdAt, exportedAt, profileAddress, profileIdentity: profile, revision, studioDraft, canvas });

// One composition with the shared profile data, as the editor previews it.
export function buildEditorPreviewDocument(input) {
  return buildCompositionDocument(builderInput(input));
}

// A profile document holding only the current composition.
export function buildEditorPublicationDocument({ previousDocument = null, ...input }) {
  const previous = previousDocument === null ? null : assertValidProfileDocument(previousDocument);
  if (previous && previous.profile.address !== input.profileAddress) {
    throw new TypeError('The previous publication belongs to a different profile');
  }
  const exportedAt = input.exportedAt ?? new Date();
  return buildProfileDocument(builderInput({
    ...input,
    createdAt: previous?.createdAt ?? exportedAt,
    exportedAt,
    revision: previous ? previous.revision + 1 : 1,
  }));
}
