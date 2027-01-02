import { folderIds } from '../publication/domain/compositionLinks.js';
import { LANDING_ID } from '../studio/saving/domain/compositionCollection.js';

// The landing is a scape of its own: the Profile page, never a Gallery work.
export const landingEntry = snapshot => snapshot?.entries.find(entry => entry.id === LANDING_ID) || null;
// Its folders have their place on that page. One that is online without the page
// stands in the Gallery by itself.
export function galleryEntries(entries) {
  const landing = landingEntry({ entries }), folders = folderIds(landing?.draft);
  return entries.filter(entry => entry !== landing && !folders.includes(entry.id));
}
