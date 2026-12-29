import { workName } from '../library/workName.js';
import { projectStudioTransform } from '../studio/saving/studioTransform.js';

// The longest side of a single work in the viewer's own units: large enough
// that a small file can be inspected as closely as a scape.
const LONGEST = 2400;

// A single work as the viewer shows it: like a scape with this one work on it,
// whole, but turned and mirrored as its maker placed it. `media` is its real
// size; `pixelScale` turns the viewer's scale into that of the file. `caption` is
// what its maker wrote under it on the page.
export function artworkEntry(artwork, media, live = false, caption = '') {
  const { width, height } = projectStudioTransform(artwork.transform, media).dimensions;
  const factor = Math.max(1, LONGEST / Math.max(width, height));
  const area = { left: 0, top: 0, width: width * factor, height: height * factor };
  const shown = { ...artwork, crop: null, asset: { ...artwork.asset, media: { ...artwork.asset.media, width: media.width, height: media.height } } };
  return { id: artwork.id, name: workName(artwork.asset, caption), artwork: shown, live, pixelScale: factor, draft: {},
    model: { area, items: [{ id: artwork.id, frame: area, source: { kind: 'image', artwork: shown, crop: null } }] } };
}
