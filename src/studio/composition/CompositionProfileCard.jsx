import { useContext, useMemo, useRef, useState } from 'react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';
import ProfileCardContent, { ElsewhereContent, ProfileCardModel, ProfileCardPortrait } from '../../profile/ProfileCardContent.jsx';
import PersonaSwipe from '../../profile/linkedProfiles/PersonaSwipe.jsx';
import FounderVeil from '../../profile/founder/FounderVeil.jsx';
import { inscapeDesignation } from '../../profile/identity/productionIdentityDossierViewModel.js';
import { useLinkedPersonas } from '../../profile/linkedProfiles/LinkedProfiles.jsx';
import { useLinkedPersonaCard } from '../../profile/linkedProfiles/useLinkedPersonaCard.js';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { profileTileStyle, DEFAULT_PROFILE_PICTURE } from './profileTileLayout.js';
import { DARK_INK } from './profileTileInk.js';
import { useProfileFit } from './profileTileFit.js';
import './compositionProfileCard.css';

// The profile picture, the profile text or the maker's other places as one
// bento tile, in the tile's own shape and the page's ink.
// It shows the Profile page card's content. A published page hands over
// the model it already built; the Studio builds it from the live profile and
// the draft's identity settings.
export default function CompositionProfileCard({ address, identityPresentation, font = null, ink = '#ecebe6', interactive = true, tile = 'profile', layout, picture, overPicture = false }) {
  const provided = useContext(ProfileCardModel);
  const identity = useProfileIdentity(address);
  const built = useMemo(() => createProductionIdentityDossierViewModel({
    identity, identityPresentation, contractFacts: { address: { value: address } },
  }), [identity, identityPresentation, address]);
  const own = provided || built;
  // On a published page, the profile tile can show the card of the maker's
  // other personas in place.
  const linked = useLinkedPersonas(interactive && tile === 'profile' ? address : null);
  const [shownPersona, setShownPersona] = useState(null);
  const shown = linked ? Math.max(0, linked.personas.indexOf(shownPersona)) : 0;
  const other = useLinkedPersonaCard(shown > 0 ? shownPersona : null);
  const model = other?.model || own;
  const cardIdentity = other?.identity || identity;
  const tileRef = useRef(null);
  useProfileFit(tileRef, model, `${tile} ${font} ${JSON.stringify(layout)}`);
  if (!model) return null;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const arranged = profileTileStyle(layout);
  // Over a picture, a soft glow in the opposite of the ink keeps the text readable.
  const halo = ink === DARK_INK ? 'rgb(255 255 255 / .7)' : 'rgb(0 0 0 / .75)';
  const style = { '--tile-ink': ink, '--tile-halo': halo, ...arranged.style, ...(family && { '--card-heading-font': `'${family}'` }) };
  const crop = picture || DEFAULT_PROFILE_PICTURE;
  const pictureStyle = tile === 'picture' ? { '--picture-zoom': crop.zoom / 100, '--picture-x': `${crop.x}%`, '--picture-y': `${crop.y}%` } : {};
  const founder = Boolean(model.designation || inscapeDesignation(model.address));
  const card = <ProfileCardContent key={model.address} model={model} identity={cardIdentity} Heading="h2"
    links={interactive} portrait={false} flip />;
  return <div ref={tileRef} className="composition-profile-card" data-tile={tile} data-shape={tile === 'picture' ? crop.shape : undefined}
    data-over-picture={overPicture || undefined}
    style={{ ...style, ...pictureStyle }} {...arranged.data}>
    {/* Outside the swipe, so only the card's content swipes and the veil
        flows from one persona's colours to the next. */}
    {founder && tile === 'profile' && <FounderVeil model={model} identity={cardIdentity} look={layout?.founderLook}
      strength={layout?.founderStrength} edge={layout?.founderEdge} colours={layout?.founderColours}
      accent={layout?.founderAccent} second={layout?.founderSecond} tempo={layout?.founderTempo}
      scale={layout?.founderScale} twist={layout?.founderTwist} />}
    {tile === 'picture' ? <ProfileCardPortrait key={model.address} identity={identity} model={model} />
      : tile === 'elsewhere' ? <ElsewhereContent model={model} links={interactive} />
        : linked ? <PersonaSwipe personas={linked.personas} shown={shown}
          onShow={index => setShownPersona(linked.personas[index])} onVisit={linked.visit}>
          {card}
        </PersonaSwipe> : card}
  </div>;
}
