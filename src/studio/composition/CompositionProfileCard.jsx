import { useContext, useMemo } from 'react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';
import ProfileCardContent, { ElsewhereContent, ProfileCardModel } from '../../profile/ProfileCardContent.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { profileTileStyle } from './profileTileLayout.js';
import './compositionProfileCard.css';

// The profile, or the maker's other places, as one bento tile, in the tile's own shape and the page's ink.
// It shows the Profile page card's content. A published page hands over
// the model it already built; the Studio builds it from the live profile and
// the draft's identity settings.
export default function CompositionProfileCard({ address, identityPresentation, font = null, ink = '#ecebe6', interactive = true, elsewhere = false, layout }) {
  const provided = useContext(ProfileCardModel);
  const identity = useProfileIdentity(address);
  const built = useMemo(() => createProductionIdentityDossierViewModel({
    identity, identityPresentation, contractFacts: { address: { value: address } },
  }), [identity, identityPresentation, address]);
  const model = provided || built;
  if (!model) return null;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const arranged = profileTileStyle(layout);
  const style = { '--tile-ink': ink, ...arranged.style, ...(family && { '--card-heading-font': `'${family}'` }) };
  return <div className="composition-profile-card" style={style} {...arranged.data}>
    {elsewhere ? <ElsewhereContent model={model} links={interactive} />
      : <ProfileCardContent model={model} identity={identity} Heading="h2" links={interactive} />}
  </div>;
}
