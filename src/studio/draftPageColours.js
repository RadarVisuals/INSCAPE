import { DEFAULT_PALETTE } from '../app/theme/pageColours.js';
import { LANDING_ID } from './saving/domain/compositionCollection.js';

// The page colours in this device's drafts, kept for the other tabs by ownPageColours.js.
// Null when this device has no draft of the Profile page: then what is published counts.
export function draftPageColours(store) {
  if (!store.listCompositions().some(item => item.id === LANDING_ID)) return null;
  return store.getSnapshot()?.identityPresentation.brand?.colours ?? DEFAULT_PALETTE;
}
