import { useMemo } from 'react';
import { useProfileIdentity } from '../identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../identity/productionIdentityDossierViewModel.js';
import { createPublishedIdentityRackViewModel } from '../publishedIdentityRackViewModel.js';
import { usePublishedProfile } from '../../publication/state/usePublishedProfile.js';

// The profile card of one of the maker's other personas, shown in place on
// this page. It is the card that persona published; until that is read, or
// when it published nothing, the card comes from its Universal Profile.
// Reading the publication here also means the persona opens at once when
// the visitor goes there.
export function useLinkedPersonaCard(address) {
  const identity = useProfileIdentity(address);
  const [publication] = usePublishedProfile(address);
  const document = publication.document;
  const model = useMemo(() => {
    if (!address) return null;
    const published = document && createPublishedIdentityRackViewModel({ document, identity });
    if (published) return published;
    return createProductionIdentityDossierViewModel({
      identity,
      contractFacts: { address: { value: address } },
    });
  }, [address, document, identity]);
  if (!model) return null;
  return { model, identity };
}
