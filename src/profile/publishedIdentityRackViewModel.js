import { createProductionIdentityDossierViewModel } from './identity/productionIdentityDossierViewModel.js';

export function createPublishedIdentityRackViewModel({ contractFacts, document, identity, locationLike = globalThis.location } = {}) {
  if (!document?.identityPresentation) return null;
  return createProductionIdentityDossierViewModel({
    cachedIdentity: document.profile.cachedIdentity,
    contractFacts,
    identity,
    identityPresentation: document.identityPresentation,
    locationLike,
    presentationScope: 'published',
    publishedResolution: { status: 'RESOLVED', document },
  });
}
