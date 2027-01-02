import { gradientGround } from '../../profile/cardGradientColours.js';
import { DEFAULT_CARD, PICTURE_COLOUR, shownCard } from '../../profile/identity/domain/profileBrand.js';
import { LIGHT_INK } from './profileTileInk.js';
import { hasFounderVeil, showsFounderCard } from './profileTileLayout.js';

export const FOUNDER_PAIR = Object.freeze({ founderAccent: '#7a2cff', founderSecond: '#2a0a4a' });

// The gradient behind a card's words: the maker's own two colours, or those
// of their picture. None for a founder's own background, for a founder who
// turned that off and chose nothing else, and over a picture, which it would
// cover.
export function cardGradient({ card, layout, founder, overPicture }) {
  if (overPicture || founder && hasFounderVeil(layout)) return null;
  if (founder && showsFounderCard(layout)) {
    if (layout.founderColours !== 'custom') return DEFAULT_CARD;
    const { founderAccent, founderSecond } = { ...FOUNDER_PAIR, ...layout };
    return { look: 'gradient', colour: founderAccent, second: founderSecond };
  }
  const shown = shownCard(card) || (founder ? null : DEFAULT_CARD);
  return shown?.look === 'gradient' ? shown : null;
}

// The ink of a card's words: light on a founder's own background, what the
// maker's two colours ask for, or else the ink of the cell.
export function cardInk({ cellInk, ...ground }) {
  if (ground.founder && hasFounderVeil(ground.layout)) return LIGHT_INK;
  const gradient = cardGradient(ground);
  return gradient && gradient.colour !== PICTURE_COLOUR ? gradientGround(gradient.colour, gradient.second).ink : cellInk;
}
