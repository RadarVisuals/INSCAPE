import { DEFAULT_PALETTE, isHue } from '../../app/theme/pageColours.js';
import { normalizeProfileAddress } from '../../library/config.js';

// Product designation, independent of editable names, titles, tags and published card content.
const INSCAPE_FOUNDER_PROFILES = new Set([
  '0x001048331cd14cef40dd5da644a738e7324fe691',
  '0x84841412e9f66e360c6da5f9dba11b8e88d87ea8',
  '0xf3c189819fd5b042f692983bfbfd57ab607ee709',
]);
const FOUNDER = Object.freeze({ label: 'Founder', title: 'INSCAPE founder' });

// Inscape's own designation for a profile address, or null. Only Inscape
// sets it: nothing a maker writes or uploads can.
export const inscapeDesignation = address => INSCAPE_FOUNDER_PROFILES.has(normalizeProfileAddress(address)) ? FOUNDER : null;

// Whether a maker's pages carry only their own branding: their logo and
// wordmark, and no Inscape name. Premium comes here once it exists.
export const hasOwnBranding = address => Boolean(inscapeDesignation(address));

// The colours a maker's page stands in. Anyone picks one of Inscape's palettes;
// a free hue needs the same right, and without it stays saved but doesn't show.
export function shownPageColours(address, brand) {
  const colours = brand?.colours ?? DEFAULT_PALETTE;
  return isHue(colours) && !hasOwnBranding(address) ? DEFAULT_PALETTE : colours;
}
