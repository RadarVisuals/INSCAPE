import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link2, X } from 'lucide-react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';
import ProfileCardContent, { ElsewhereContent, ProfileCardBack, ProfileCardModel, ProfileCardPortrait, cardBack }
  from '../../profile/ProfileCardContent.jsx';
import PersonaSwipe from '../../profile/linkedProfiles/PersonaSwipe.jsx';
import FounderVeil from '../../profile/founder/FounderVeil.jsx';
import { inscapeDesignation } from '../../profile/identity/productionIdentityDossierViewModel.js';
import { useLinkedPersonas } from '../../profile/linkedProfiles/LinkedProfiles.jsx';
import { useLinkedPersonaCard } from '../../profile/linkedProfiles/useLinkedPersonaCard.js';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { profileTileStyle, DEFAULT_PROFILE_PICTURE, showsFounderCard } from './profileTileLayout.js';
import { DARK_INK } from './profileTileInk.js';
import { useProfileFit } from './profileTileFit.js';
import './compositionProfileCard.css';

const TURN = { duration: 240, fill: 'forwards' };
// In the editor the card always has a back, so the maker can see it; with
// nothing on it yet, it says where to add links.
const EMPTY_BACK = Object.freeze({ personas: [], contacts: [], elsewhere: [] });

// Turns the card over like a real card, always the same way round: it
// swings to its edge, its other side is put in place, and it swings on to
// lie flat. The whole cell turns, so nothing of the card is cut off, and the
// card is marked as turning so its background keeps its shape meanwhile.
function useCardTurn(card) {
  const [turned, setTurned] = useState(false);
  const turning = useRef(false);
  // Drawn again once a turn ends, so a side asked for meanwhile follows.
  const [, settled] = useState(0);
  // The cell keeps its own layer before, during and after a turn: text drawn
  // in a layer of its own sits on whole pixels, and would otherwise shift a
  // little as the turn begins and ends.
  useEffect(() => {
    const cell = card.current?.closest('.composition-document-cell');
    if (!cell) return undefined;
    cell.style.willChange = 'transform';
    return () => cell.style.removeProperty('will-change');
  }, [card]);
  // `atEdge` changes what the card shows at the moment its side is changed.
  const turn = (atEdge = null) => {
    const node = card.current;
    if (turning.current || !node) return;
    const cell = node.closest('[data-cell-id]');
    const flip = () => { setTurned(value => !value); atEdge?.(); };
    if (!cell.animate || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      flip();
      return;
    }
    turning.current = true;
    node.dataset.turning = '';
    // The grain lies over the cell as a layer of its own, and turns with it.
    const parts = [cell, cell.parentElement.querySelector(`:scope > [data-cell-grain="${cell.dataset.cellId}"]`)].filter(Boolean);
    const layers = parts.map(part => part.style.zIndex);
    parts.forEach((part, index) => { part.style.zIndex = 60 + index; });
    const swing = (from, to, timing) => parts.map(part => part.animate([{ transform: `perspective(1600px) rotateY(${from}deg)` },
      { transform: `perspective(1600px) rotateY(${to}deg)` }], { ...TURN, ...timing }));
    const away = swing(0, 90, { easing: 'cubic-bezier(.5, 0, .9, .6)' });
    const finished = moves => Promise.all(moves.map(move => move.finished));
    finished(away).then(() => {
      flip();
      const on = swing(-90, 0, { duration: 320, easing: 'cubic-bezier(.1, .5, .3, 1)' });
      away.forEach(move => move.cancel());
      return finished(on).then(() => on.forEach(move => move.cancel()));
    }).catch(() => {}).finally(() => {
      turning.current = false;
      delete node.dataset.turning;
      parts.forEach((part, index) => { part.style.zIndex = layers[index]; });
      settled(count => count + 1);
    });
  };
  return [turned, turn, setTurned];
}

// The profile picture, the profile text or the maker's other places as one
// bento tile, in the tile's own shape and the page's ink.
// It shows the Profile page card's content. A published page hands over
// the model it already built; the Studio builds it from the live profile and
// the draft's identity settings.
// In the editor `showBack` says which side the maker asked to see; the card
// turns over to it. On a published page the card turns by its own button.
export default function CompositionProfileCard({ address, identityPresentation, font = null, ink = '#ecebe6',
  interactive = true, tile = 'profile', layout, picture, overPicture = false, showBack }) {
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
  const [turned, turn, setTurned] = useCardTurn(tileRef);
  // A linked profile on the back: the card turns over to its front.
  const others = linked ? linked.personas.filter((_, index) => index !== shown).map(address => ({
    address, onShow: () => turn(() => setShownPersona(address)),
  })) : [];
  const editing = showBack !== undefined;
  const back = tile === 'profile' && model ? cardBack(model, others) || (editing ? EMPTY_BACK : null) : null;
  // Another persona's card starts on its front.
  useEffect(() => setTurned(false), [model?.address, setTurned]);
  // The side the editor asks for. A turn still under way ends first; the
  // side it lands on is checked again then.
  useEffect(() => {
    if (editing && back && Boolean(showBack) !== turned) turn();
  });
  useProfileFit(tileRef, model, `${tile} ${font} ${JSON.stringify(layout)} ${turned}`);
  if (!model) return null;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const arranged = profileTileStyle(layout);
  // Over a picture, a soft glow in the opposite of the ink keeps the text readable.
  const halo = ink === DARK_INK ? 'rgb(255 255 255 / .7)' : 'rgb(0 0 0 / .75)';
  const style = { '--tile-ink': ink, '--tile-halo': halo, ...arranged.style, ...(family && { '--card-heading-font': `'${family}'` }) };
  const crop = picture || DEFAULT_PROFILE_PICTURE;
  const pictureStyle = tile === 'picture' ? { '--picture-zoom': crop.zoom / 100, '--picture-x': `${crop.x}%`, '--picture-y': `${crop.y}%` } : {};
  const founder = showsFounderCard(layout) && Boolean(model.designation || inscapeDesignation(model.address));
  const card = turned && back ? <ProfileCardBack back={back} links={interactive} />
    : <ProfileCardContent key={model.address} model={model} identity={cardIdentity} Heading="h2"
      links={interactive} portrait={false} flip={Boolean(back)} founder={showsFounderCard(layout)} />;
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
    {/* A preview sits inside a button, and the editor draws its own; neither shows this one. */}
    {back && interactive && !editing && <button type="button" className="profile-card-turn" onClick={() => turn()}
      aria-pressed={turned} aria-label={turned ? 'Show the front of the card' : 'Show also known as and links'}>
      {turned ? <X aria-hidden="true" /> : <Link2 aria-hidden="true" />}
    </button>}
  </div>;
}
