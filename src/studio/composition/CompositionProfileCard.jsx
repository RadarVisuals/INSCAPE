import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link2, X } from 'lucide-react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';
import ProfileCardContent, { ElsewhereContent, ProfileCardBack, ProfileCardModel, ProfileCardPortrait, cardBack, profileCardName }
  from '../../profile/ProfileCardContent.jsx';
import ProfileCardIndex from '../../profile/ProfileCardIndex.jsx';
import { usePageDoors } from '../../profile/doors.js';
import PersonaAvatars from '../../profile/linkedProfiles/PersonaAvatars.jsx';
import PersonaSwipe from '../../profile/linkedProfiles/PersonaSwipe.jsx';
import CardContours from '../../profile/CardContours.jsx';
import FounderMark from '../../profile/founder/FounderMark.jsx';
import FounderVeil from '../../profile/founder/FounderVeil.jsx';
import { DEFAULT_CARD, PICTURE_COLOUR } from '../../profile/identity/domain/profileBrand.js';
import { inscapeDesignation } from '../../profile/identity/ownBranding.js';
import { useLinkedPersonas, useOtherPersonas } from '../../profile/linkedProfiles/LinkedProfiles.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { profileTileData, DEFAULT_PROFILE_PICTURE, hasFounderVeil, showsFounderCard, showsFounderMark } from './profileTileLayout.js';
import { DARK_INK, LIGHT_INK } from './profileTileInk.js';
import { useProfileFit } from './profileTileFit.js';
import './compositionProfileCard.css';

const TURN = { duration: 240, fill: 'forwards' };
const GRAIN_TURNED = 1.3;
// In the editor the card always has a back, so the maker can see it; with
// nothing on it yet, it says where to add links.
const EMPTY_BACK = Object.freeze({ personas: [], aliases: [], contacts: [], elsewhere: [] });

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
  const turn = () => {
    const node = card.current;
    if (turning.current || !node) return;
    const cell = node.closest('[data-cell-id]');
    const flip = () => setTurned(value => !value);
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
    const strengths = parts.map(part => Number(getComputedStyle(part).opacity));
    // At an angle the browser smooths the grain, which would look duller:
    // it lies on a little stronger there.
    const swing = (from, to, timing) => parts.map((part, index) => part.animate([from, from + (to - from) * (from ? .8 : .2), to]
      .map(angle => ({ transform: `perspective(1600px) rotateY(${angle}deg)`, opacity: strengths[index] * (index && angle ? GRAIN_TURNED : 1),
        ...(angle && Math.abs(angle) < 90 && { offset: from ? .8 : .2 }) })), { ...TURN, ...timing }));
    const away = swing(0, 90, { easing: 'cubic-bezier(.5, 0, .9, .6)' });
    const finished = moves => Promise.all(moves.map(move => move.finished));
    finished(away).then(() => {
      // Drawn at once, on its edge: a later drawing would show the side from
      // before for a moment, already swinging on.
      flushSync(flip);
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
  return [turned, turn];
}

// What moves behind the words: the founder's own background, or the quiet
// contour lines every maker has, which a founder may choose too. A founder
// who turned their background off, and a card on a picture, stay plain until
// the maker chooses the lines.
function CardGround({ model, identity, layout, founder, plain, ink }) {
  if (founder && hasFounderVeil(layout)) {
    return <FounderVeil model={model} identity={identity} look={layout?.founderLook}
      strength={layout?.founderStrength} tempo={layout?.founderTempo} colours={layout?.founderColours}
      accent={layout?.founderAccent} second={layout?.founderSecond} />;
  }
  const chosen = founder && showsFounderCard(layout)
    ? { look: 'contours', colour: layout?.founderColours === 'custom' && layout.founderAccent || PICTURE_COLOUR } : layout?.card || model.brand?.card;
  const card = chosen || (plain ? null : DEFAULT_CARD);
  if (card?.look !== 'contours') return null;
  return <CardContours model={model} identity={identity} card={card} dark={ink === DARK_INK} />;
}

// The profile picture, the profile text or the maker's other places as one
// bento tile, in the tile's own shape and the page's ink.
// It shows the Profile page card's content. A published page hands over
// the model it already built; the Studio builds it from the live profile and
// the draft's identity settings.
// In the editor `showBack` says which side the maker asked to see; the card
// turns over to it. On a published page the card turns by its own button.
// `edit` makes the texts of a selected card ones to type in (CardField.jsx).
export default function CompositionProfileCard({ address, identityPresentation, font = null, ink: cellInk = LIGHT_INK,
  interactive = true, tile = 'profile', layout: ownLayout, picture, overPicture = false, showBack, edit }) {
  const provided = useContext(ProfileCardModel);
  const identity = useProfileIdentity(address);
  const built = useMemo(() => createProductionIdentityDossierViewModel({
    identity, identityPresentation, contractFacts: { address: { value: address } },
  }), [identity, identityPresentation, address]);
  const model = provided || built;
  // In a folder the card is the index, which only leads to the page and its folders.
  const pages = usePageDoors(), index = Boolean(tile === 'profile' && pages?.current);
  const who = tile === 'profile' && !index;
  // On a published page, the profile tile leads to the maker's other profiles.
  const linked = useLinkedPersonas(interactive && who ? address : null);
  // In the Studio it only shows them, so the maker sees the card as it will be.
  const shown = useOtherPersonas(!interactive && who ? address : null);
  const tileRef = useRef(null);
  const [turned, turn] = useCardTurn(tileRef);
  const others = (linked ? linked.personas.slice(1) : shown).map(other => ({
    address: other, onVisit: () => linked?.visit(other),
  }));
  // The index looks like the card on the Profile page until it gets a background of its own.
  const layout = index ? { ...pages.cardLayout, ...model?.brand?.index } : ownLayout;
  const editing = showBack !== undefined && !index;
  const back = who && model ? cardBack(model, others) || (editing ? EMPTY_BACK : null) : null;
  // The side the editor asks for. A turn still under way ends first; the
  // side it lands on is checked again then.
  useEffect(() => {
    if (editing && back && Boolean(showBack) !== turned) turn();
  });
  useProfileFit(tileRef, model, `${tile} ${font} ${JSON.stringify(layout)} ${turned} ${edit ? edit.active : false}`);
  if (!model) return null;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const founder = tile === 'profile' && (model.designation || inscapeDesignation(model.address));
  const ink = founder && hasFounderVeil(layout) ? LIGHT_INK : cellInk;
  // Over a picture, a soft glow in the opposite of the ink keeps the text readable.
  const halo = ink === DARK_INK ? 'rgb(255 255 255 / .7)' : 'rgb(0 0 0 / .75)';
  const style = { '--tile-ink': ink, '--tile-halo': halo, ...(family && { '--card-heading-font': `'${family}'` }) };
  const crop = picture || DEFAULT_PROFILE_PICTURE;
  const pictureStyle = tile === 'picture' ? { '--picture-zoom': crop.zoom / 100, '--picture-x': `${crop.x}%`, '--picture-y': `${crop.y}%` } : {};
  const openDoor = interactive ? pages?.open : undefined;
  const card = index ? <ProfileCardIndex name={profileCardName(model)} doors={pages.doors} current={pages.current} onOpen={openDoor} />
    : turned && back ? <ProfileCardBack back={back} links={interactive} />
    : <ProfileCardContent model={model} identity={identity} Heading="h2"
      links={interactive} portrait={false} flip={Boolean(back)} founder={false} edit={edit} />;
  return <div ref={tileRef} className="composition-profile-card" data-tile={tile} data-shape={tile === 'picture' ? crop.shape : undefined}
    data-over-picture={overPicture || undefined} data-index={index || undefined}
    style={{ ...style, ...pictureStyle, '--card-others': `${Math.min(others.length, 3) * 30}px` }} {...profileTileData(layout)}>
    {tile === 'profile' && <CardGround model={model} identity={identity} layout={layout} founder={founder} ink={ink}
      plain={overPicture || !showsFounderCard(layout)} />}
    {tile === 'picture' ? <ProfileCardPortrait key={model.address} identity={identity} model={model} />
      : tile === 'elsewhere' ? <ElsewhereContent model={model} links={interactive} />
        : linked ? <PersonaSwipe personas={linked.personas} onVisit={linked.visit}>{card}</PersonaSwipe> : card}
    {/* One line along the bottom, on both sides of the card: whose mark it
        carries, the maker's other profiles and the way to the back. */}
    {who && <footer className="profile-card-foot">
      {edit?.active && <span className="card-unseen-note">Visitors don&#8217;t see the faint part at this size</span>}
      {founder && showsFounderMark(layout) && <FounderMark title={founder.title} />}
      {linked && !turned && <PersonaAvatars others={linked.personas.slice(1)} onVisit={linked.visit} onMore={turn} />}
      {shown.length > 0 && !turned && <PersonaAvatars others={shown} />}
      {/* A preview sits inside a button, and the editor lays its own in this
          one's place; neither shows this one. */}
      {editing && <span className="profile-card-turn" aria-hidden="true" />}
      {back && interactive && !editing && <button type="button" className="profile-card-turn" onClick={turn}
        aria-pressed={turned} aria-label={turned ? 'Show the front of the card' : 'Show also known as and links'}>
        {turned ? <X aria-hidden="true" /> : <Link2 aria-hidden="true" />}
      </button>}
    </footer>}
  </div>;
}
