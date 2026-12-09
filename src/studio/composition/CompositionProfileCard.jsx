import { useContext, useMemo } from 'react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';
import ProfileCardContent, { ProfileCardModel } from '../../profile/ProfileCardContent.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import './compositionProfileCard.css';

// The Profile page's own card as one bento tile. A published page hands over
// the model it already built; the Studio builds it from the live profile and
// the draft's identity settings.
export default function CompositionProfileCard({ address, identityPresentation, font = null, interactive = true }) {
  const provided = useContext(ProfileCardModel);
  const identity = useProfileIdentity(address);
  const built = useMemo(() => createProductionIdentityDossierViewModel({
    identity, identityPresentation, contractFacts: { address: { value: address } },
  }), [identity, identityPresentation, address]);
  const model = provided || built;
  if (!model) return null;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  return <div className="composition-profile-card" style={family ? { '--card-heading-font': `'${family}'` } : undefined}>
    <ProfileCardContent model={model} identity={identity} Heading="h2" links={interactive} />
  </div>;
}
