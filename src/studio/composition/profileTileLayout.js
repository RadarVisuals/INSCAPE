import { hasAllowedKeys, hasExactKeys as exact } from '../../app/recordValidation.js';

// Which of the maker's details the profile tile shows. The card arranges
// them itself, and picks its own text sizes.
// What a profile tile shows: the picture, the text or Elsewhere.
export const PROFILE_TILES = ['picture', 'profile', 'elsewhere'];
export const PICTURE_SHAPES = ['square', 'round'];

// How the profile picture sits in its tile: square or round, how far it is
// zoomed in, and which point of the picture stays in view (percentages).
export const PICTURE_ZOOM = Object.freeze({ min: 100, max: 400 });
export const DEFAULT_PROFILE_PICTURE = Object.freeze({ shape: 'square', zoom: 100, x: 50, y: 32 });
const percent = value => Number.isInteger(value) && value >= 0 && value <= 100;
export function isValidProfilePicture(value) {
  return exact(value, Object.keys(DEFAULT_PROFILE_PICTURE)) && PICTURE_SHAPES.includes(value.shape)
    && Number.isInteger(value.zoom) && value.zoom >= PICTURE_ZOOM.min && value.zoom <= PICTURE_ZOOM.max
    && percent(value.x) && percent(value.y);
}
export const profilePicture = cell => cell?.picture || DEFAULT_PROFILE_PICTURE;

export const DEFAULT_PROFILE_TILE_LAYOUT = Object.freeze({
  role: true,
  title: true,
});

// Two more the maker can hide. Left out, they show.
const HIDEABLE = ['about', 'tags'];
export const showsText = (layout, field) => layout?.[field] !== false;
// Every text but the name.
export const canHide = field => Object.hasOwn(DEFAULT_PROFILE_TILE_LAYOUT, field) || HIDEABLE.includes(field);

// Settings the card no longer has: it places and sizes its own text, and the
// founder's background its own rim, scale and turbulence. Pages published
// before that still carry them; they are read and left out of the next save.
const RETIRED = ['alignY', 'alignX', 'logo', 'logoSize', 'nameSize', 'textSize', 'aliases', 'founderEdge', 'founderScale', 'founderTwist'];

// Under a founder's card: ink and ripples, a plasma globe, a lava lamp, or
// their picture turned to smoke, or the gradient every maker can have. Left
// out, ink. The contour lines of before are still read, as the gradient.
export const FOUNDER_LOOKS = ['ink', 'plasma', 'lava', 'picture', 'gradient', 'contours'];
// Its colours: the picture's, or the founder's own two. Left out, the picture's.
export const FOUNDER_COLOURS = ['picture', 'custom'];
const FOUNDER_HUES = ['founderAccent', 'founderSecond'];
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/iu.test(value);
// How strongly the founder's smoke shows and how fast it moves, 0 to 100.
export const FOUNDER_LEVELS = ['founderStrength', 'founderTempo'];
// A founder may have a card like everyone's: false turns the founder's
// background off. The founder mark stays, until founderMark turns it off.
export const showsFounderCard = layout => layout?.founderCard !== false;
export const showsFounderMark = layout => layout?.founderMark !== false;
const isGradient = look => look === 'gradient' || look === 'contours';
export const shownFounderLook = look => (isGradient(look) ? 'gradient' : look || 'ink');
// The founder's own backgrounds are dark whatever the cell's colour is; the
// gradient has an ink of its own (cardGround.js).
export const hasFounderVeil = layout => showsFounderCard(layout) && !isGradient(layout?.founderLook);
const level = value => Number.isInteger(value) && value >= 0 && value <= 100;

const FOUNDER_KEYS = ['founderCard', 'founderMark', 'founderLook', ...FOUNDER_LEVELS, 'founderColours', ...FOUNDER_HUES];
export const isValidFounderLook = value => hasAllowedKeys(value, [], FOUNDER_KEYS)
  && ['founderCard', 'founderMark'].every(key => !Object.hasOwn(value, key) || typeof value[key] === 'boolean')
  && (!Object.hasOwn(value, 'founderLook') || FOUNDER_LOOKS.includes(value.founderLook))
  && (!Object.hasOwn(value, 'founderColours') || FOUNDER_COLOURS.includes(value.founderColours))
  && FOUNDER_HUES.every(key => !Object.hasOwn(value, key) || hex(value[key]))
  && FOUNDER_LEVELS.every(key => !Object.hasOwn(value, key) || level(value[key]));
export const founderLookOf = layout => Object.fromEntries(Object.entries(layout || {}).filter(([key]) => FOUNDER_KEYS.includes(key)));

const KEYS = Object.keys(DEFAULT_PROFILE_TILE_LAYOUT);

export function isValidProfileTileLayout(value) {
  return hasAllowedKeys(value, KEYS, [...HIDEABLE, ...FOUNDER_KEYS, ...RETIRED])
    && isValidFounderLook(founderLookOf(value)) && HIDEABLE.every(key => !Object.hasOwn(value, key) || typeof value[key] === 'boolean')
    && RETIRED.every(key => !Object.hasOwn(value, key) || ['string', 'number', 'boolean'].includes(typeof value[key]))
    && [value.role, value.title].every(shown => typeof shown === 'boolean');
}

// The tile's settings, without those the card no longer has.
export function profileTileLayout(cell) {
  if (!cell?.profileLayout) return DEFAULT_PROFILE_TILE_LAYOUT;
  return Object.fromEntries(Object.entries(cell.profileLayout).filter(([key]) => !RETIRED.includes(key)));
}

// The tile's settings as data attributes on the tile.
export const profileTileData = (layout = DEFAULT_PROFILE_TILE_LAYOUT) => ({
  ...Object.fromEntries(['role', 'title', ...HIDEABLE].map(field =>
    [`data-hide-${field}`, showsText(layout, field) ? undefined : ''])),
});

// Where the card's turn button sits from the card's right and bottom edge,
// for the editor's own button over it: the same steps as the card's bottom
// line (.profile-card-foot in compositionProfileCard.css).
export function cardTurnPlace({ width, height }) {
  if (width >= 480 && height >= 440) return { right: 30, bottom: 20 };
  if (width >= 300 && height >= 300) return { right: 18, bottom: 14 };
  return { right: 10, bottom: 8 };
}
