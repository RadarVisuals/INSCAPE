import { hasAllowedKeys, hasExactKeys as exact } from '../../app/recordValidation.js';

// How the profile tile arranges the maker's details: how large the logo, name and small lines are, which lines show, and where
// the text block sits in the tile. Sizes are percentages of the tile's own.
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

// The logo always sits beside the name now. Pages saved before that still
// carry one of these places, which is no longer used.
export const PROFILE_TILE_LOGO_PLACES = ['above', 'beside', 'corner', 'top-left', 'bottom-left', 'bottom-right', 'hidden'];
export const PROFILE_TILE_SIZE = Object.freeze({ min: 50, max: 200 });

export const DEFAULT_PROFILE_TILE_LAYOUT = Object.freeze({
  logo: 'above',
  logoSize: 100,
  nameSize: 100,
  textSize: 100,
  role: true,
  title: true,
  aliases: true,
  alignY: 'center',
  alignX: 'left',
});

// Under a founder's card: ink and ripples, a plasma globe, a lava lamp, or
// their picture turned to smoke. Left out, ink.
export const FOUNDER_LOOKS = ['ink', 'plasma', 'lava', 'picture'];
// Its colours: the picture's, or the founder's own two. Left out, the picture's.
export const FOUNDER_COLOURS = ['picture', 'custom'];
const FOUNDER_HUES = ['founderAccent', 'founderSecond'];
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/iu.test(value);
// How strongly the founder's smoke and its rim light show, 0 to 100.
// And how it moves: its tempo, the size of its motion and how much it twists.
export const FOUNDER_LEVELS = ['founderStrength', 'founderEdge', 'founderTempo', 'founderScale', 'founderTwist'];
// A founder may show a plain card instead: false turns the founder mark and
// its moving background off. Left out, they show.
export const showsFounderCard = layout => layout?.founderCard !== false;
const level = value => Number.isInteger(value) && value >= 0 && value <= 100;

const KEYS = Object.keys(DEFAULT_PROFILE_TILE_LAYOUT);
const size = value => Number.isInteger(value) && value >= PROFILE_TILE_SIZE.min && value <= PROFILE_TILE_SIZE.max;

export function isValidProfileTileLayout(value) {
  return hasAllowedKeys(value, KEYS, ['founderCard', 'founderLook', ...FOUNDER_LEVELS, 'founderColours', ...FOUNDER_HUES])
    && (!Object.hasOwn(value, 'founderCard') || typeof value.founderCard === 'boolean')
    && (!Object.hasOwn(value, 'founderLook') || FOUNDER_LOOKS.includes(value.founderLook))
    && (!Object.hasOwn(value, 'founderColours') || FOUNDER_COLOURS.includes(value.founderColours))
    && FOUNDER_HUES.every(key => !Object.hasOwn(value, key) || hex(value[key]))
    && FOUNDER_LEVELS.every(key => !Object.hasOwn(value, key) || level(value[key]))
    && PROFILE_TILE_LOGO_PLACES.includes(value.logo)
    && size(value.logoSize)
    && size(value.nameSize)
    && size(value.textSize)
    && [value.role, value.title, value.aliases].every(shown => typeof shown === 'boolean')
    && ['top', 'center', 'bottom'].includes(value.alignY)
    && ['left', 'center'].includes(value.alignX);
}

export const profileTileLayout = cell => cell?.profileLayout || DEFAULT_PROFILE_TILE_LAYOUT;

// The tile's settings as CSS variables and data attributes on the tile.
export function profileTileStyle(layout = DEFAULT_PROFILE_TILE_LAYOUT) {
  return {
    style: {
      '--logo-scale': layout.logoSize / 100,
      '--name-scale': layout.nameSize / 100,
      '--text-scale': layout.textSize / 100,
    },
    data: {
      'data-align-y': layout.alignY,
      'data-align-x': layout.alignX,
      'data-hide-role': layout.role ? undefined : '',
      'data-hide-title': layout.title ? undefined : '',
      'data-hide-aliases': layout.aliases ? undefined : '',
    },
  };
}
