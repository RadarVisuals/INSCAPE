import { LANDING_ID } from '../studio/saving/domain/compositionCollection.js';

// The landing is a scape of its own: the Profile page, never a Gallery work.
export const landingEntry = snapshot => snapshot?.entries.find(entry => entry.id === LANDING_ID) || null;
export const galleryEntries = entries => entries.filter(entry => entry.id !== LANDING_ID);
