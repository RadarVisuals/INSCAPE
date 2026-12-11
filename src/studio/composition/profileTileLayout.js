import { hasExactKeys as exact } from '../../app/recordValidation.js';

// How the profile tile arranges the maker's details: where the logo sits,
// how large the logo, name and small lines are, which lines show, and where
// the text block sits in the tile. Sizes are percentages of the tile's own.
// What a profile tile shows: the picture, the text or Elsewhere.
export const PROFILE_TILES = ['picture', 'profile', 'elsewhere'];
export const PICTURE_SHAPES = ['square', 'round'];

export const PROFILE_TILE_LOGO_PLACES = ['above', 'beside', 'corner', 'hidden'];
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

const KEYS = Object.keys(DEFAULT_PROFILE_TILE_LAYOUT);
const size = value => Number.isInteger(value) && value >= PROFILE_TILE_SIZE.min && value <= PROFILE_TILE_SIZE.max;

export function isValidProfileTileLayout(value) {
  return exact(value, KEYS)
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
      'data-logo': layout.logo,
      'data-align-y': layout.alignY,
      'data-align-x': layout.alignX,
      'data-hide-role': layout.role ? undefined : '',
      'data-hide-title': layout.title ? undefined : '',
      'data-hide-aliases': layout.aliases ? undefined : '',
    },
  };
}
