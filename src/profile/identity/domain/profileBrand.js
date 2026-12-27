import { hasAllowedKeys, hasExactKeys as exact } from '../../../app/recordValidation.js';
import { isValidPlacementMedia } from '../../../studio/saving/domain/placementMedia.js';
import { DEFAULT_PALETTE, isPageColours } from '../../../app/theme/pageColours.js';
import { isValidFounderLook } from '../../../studio/composition/profileTileLayout.js';
import { safeArticleLink } from '../../../studio/text/domain/article.js';

// The maker's own name and marks, kept by Inscape beside the Universal Profile:
// a display name, role and title line, logo and wordmark, other names they go
// by, their other places (apps, works, collections) and the colours of their page.
// Empty means "use the UP".
export const BRAND_LIMITS = Object.freeze({ name: 80, role: 80, title: 160, label: 60, items: 12 });
// What moves behind the card's words, for every maker: slow contour lines in
// one colour, that of their picture or one they chose. Left out, the lines in
// the picture's colour.
export const CARD_LOOKS = ['contours', 'still'];
export const PICTURE_COLOUR = 'picture';
export const DEFAULT_CARD = Object.freeze({ look: 'contours', colour: PICTURE_COLOUR });
const isValidCard = value => exact(value, ['look', 'colour']) && CARD_LOOKS.includes(value.look)
  && (value.colour === PICTURE_COLOUR || typeof value.colour === 'string' && /^#[0-9a-f]{6}$/iu.test(value.colour));

// What lies behind the index in the folders, once it has its own: the same
// choices as the card, a founder's among them. Left out, it follows the card.
const isValidIndex = ({ card, ...founder }) => isValidFounderLook(founder) && (card === undefined || isValidCard(card));

export const emptyBrand = () => ({ displayName: '', role: '', title: '', logo: null, wordmark: null, aliases: [], elsewhere: [] });

const line = (value, max) => typeof value === 'string' && value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value);
const media = value => value === null || isValidPlacementMedia(value);
const link = value => value === '' || safeArticleLink(value);

export function isValidBrand(value) {
  return hasAllowedKeys(value, ['displayName', 'role', 'title', 'logo', 'wordmark', 'aliases', 'elsewhere'], ['card', 'index', 'colours'])
    && (!Object.hasOwn(value, 'card') || isValidCard(value.card))
    && (!Object.hasOwn(value, 'index') || Boolean(value.index) && isValidIndex(value.index))
    && (!Object.hasOwn(value, 'colours') || isPageColours(value.colours))
    && line(value.displayName, BRAND_LIMITS.name) && line(value.role, BRAND_LIMITS.role) && line(value.title, BRAND_LIMITS.title)
    && media(value.logo) && media(value.wordmark)
    && Array.isArray(value.aliases) && value.aliases.length <= BRAND_LIMITS.items
    && value.aliases.every(item => exact(item, ['name', 'url']) && line(item.name, BRAND_LIMITS.label) && item.name.trim() && link(item.url))
    && Array.isArray(value.elsewhere) && value.elsewhere.length <= BRAND_LIMITS.items
    && value.elsewhere.every(item => exact(item, ['name', 'url', 'image']) && line(item.name, BRAND_LIMITS.label) && item.name.trim()
      && safeArticleLink(item.url) && media(item.image));
}

// Form input to a saved brand: trimmed, empty rows dropped, links checked.
export function cleanBrand(input) {
  const text = value => String(value ?? '').replace(/\s+/gu, ' ').trim();
  // "radarvisuals.com" means the https site.
  const address = value => {
    const typed = text(value);
    return typed && !/^[a-z][a-z0-9+.-]*:/iu.test(typed) ? `https://${typed}` : typed;
  };
  const brand = {
    displayName: text(input.displayName), role: text(input.role), title: text(input.title),
    logo: input.logo ?? null, wordmark: input.wordmark ?? null,
    aliases: (input.aliases || []).map(item => ({ name: text(item.name), url: address(item.url) })).filter(item => item.name || item.url),
    elsewhere: (input.elsewhere || []).map(item => ({ name: text(item.name), url: address(item.url), image: item.image ?? null }))
      .filter(item => item.name || item.url || item.image),
    ...(input.card && { card: { look: input.card.look, colour: input.card.colour } }),
    ...(input.index && { index: input.index }),
    // The default is no choice, so a maker can take their colours off again.
    ...(Object.hasOwn(input, 'colours') && input.colours !== DEFAULT_PALETTE && { colours: input.colours }),
  };
  if (brand.displayName.length > BRAND_LIMITS.name) throw new Error('Keep the display name to 80 characters.');
  if (brand.role.length > BRAND_LIMITS.role) throw new Error('Keep the role to 80 characters.');
  if (brand.title.length > BRAND_LIMITS.title) throw new Error('Keep the title to 160 characters.');
  if (brand.aliases.length > BRAND_LIMITS.items || brand.elsewhere.length > BRAND_LIMITS.items) throw new Error('Keep each list to 12 entries.');
  for (const item of [...brand.aliases, ...brand.elsewhere]) {
    if (!item.name) throw new Error('Give every entry a name.');
    if (item.name.length > BRAND_LIMITS.label) throw new Error('Keep each name to 60 characters.');
  }
  for (const item of brand.aliases) if (item.url && !safeArticleLink(item.url)) throw new Error(`Use an https:// link for ${item.name}.`);
  for (const item of brand.elsewhere) if (!safeArticleLink(item.url)) throw new Error(`Add an https:// link for ${item.name}.`);
  if (!isValidBrand(brand)) throw new Error('Check the profile details.');
  return brand;
}
