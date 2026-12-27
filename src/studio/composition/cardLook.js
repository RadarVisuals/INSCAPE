import { isValidProfileTileLayout } from './profileTileLayout.js';

// How the maker's card looks lives on its cell and goes with it. This browser
// keeps the look of a card that left the page, so it comes back the same.
const keyOf = (profile, compositionId) => `inscape.cardLook.${profile}.${compositionId}`;

const browserStorage = () => {
  try { return globalThis.localStorage; } catch { return undefined; }
};
const lookOf = value => value.cells.find(cell => cell.tile === 'profile')?.profileLayout;
const hasCard = value => value.cells.some(cell => cell.tile === 'profile');

// Remembers the look when a change takes the card off the page.
export function keepCardLook(before, after, profile, compositionId, storage = browserStorage()) {
  if (!hasCard(before) || hasCard(after)) return;
  const key = keyOf(profile, compositionId);
  try {
    if (lookOf(before)) storage?.setItem(key, JSON.stringify(lookOf(before)));
    else storage?.removeItem(key);
  } catch { /* full or blocked */ }
}

// The look for a card that is put on the page: that of the card it already
// had, or of the one that left it.
export function cardLookFor(value, profile, compositionId, storage = browserStorage()) {
  if (hasCard(value)) return lookOf(value);
  try {
    const look = JSON.parse(storage?.getItem(keyOf(profile, compositionId)) || 'null');
    return look && isValidProfileTileLayout(look) ? look : undefined;
  } catch { return undefined; }
}
