// The published file: `type` and `version` (see profileDocumentFormat.js).
export const INSCAPE_PROFILE_DOCUMENT_TYPE = 'inscape.profile';
export const INSCAPE_PROFILE_DOCUMENT_VERSION = 1;

// Update the service capability whenever the canonical upload format changes incompatibly.
export const PROFILE_PUBLICATION_FORMAT = 'inscape.profile-4';

export const PROFILE_DOCUMENT_PUBLICATION_VERSIONS = Object.freeze([
  INSCAPE_PROFILE_DOCUMENT_VERSION,
]);
export function assertProfileDocumentPublicationVersion(document) {
  if (!PROFILE_DOCUMENT_PUBLICATION_VERSIONS.includes(document?.version)) {
    throw new TypeError(`Profile document version ${String(document?.version)} is readable but not publishable`);
  }
  return document;
}
export const PROFILE_DOCUMENT_LIMITS = Object.freeze({
  maxJsonBytes: 512 * 1024, maxDepth: 10, maxSpaces: 24, maxAssetsPerSpace: 200,
  maxTotalAssetReferences: 1000, maxLabelLength: 80, maxNameLength: 80,
  maxIdLength: 200, maxUrlLength: 2048, maxCanvasObjects: 48,
  // One article file, and the most one upload holds: a document with one article.
  maxArticleBytes: 200 * 1024, maxUploadBytes: 712 * 1024 + 1
});
export const PROFILE_DOCUMENT_NETWORK = Object.freeze({ name: 'lukso-mainnet', chainId: 42 });
