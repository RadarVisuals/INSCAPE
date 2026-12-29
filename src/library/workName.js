import { librarySourceLabel } from './librarySourceLabel.js';

const clean = value => typeof value === 'string' ? value.trim() : '';

// What a visitor reads as the title of a work: the caption its maker gave it,
// else its own name. Many collections give every token the name of the
// collection; such a work goes by its “Name” attribute, or by its number.
export function workName(asset, caption) {
  const name = clean(asset?.name);
  if (clean(caption)) return clean(caption);
  if (name && name !== clean(asset.collectionName)) return name;
  const attribute = asset?.attributes?.find(item => clean(item?.key).toLowerCase() === 'name');
  return clean(attribute?.value) || asset && librarySourceLabel(asset) || 'Artwork';
}
