import { useSyncExternalStore } from 'react';
import { pageShape, stageLayout } from '../../gallery/pages/pageStageLayout.js';
import { compositionPageGroups } from './compositionPages.js';
import { canvasArea } from '../saving/domain/canvasArea.js';

// The room around the page: .visitor-landing's padding, twice.
const AROUND = 64;
// The header over it, from 700px wide (visitorProfile.css).
const HEADER = 40;
// Under one page of several (turningPages.css).
const SIGNATURE = 32;
// Narrower than this the page is a reading column (CompositionDocumentCanvas).
const NARROWEST = 640;

// How large the Profile page shows in a window, against its own size: it fits
// whole under the header and never grows (.visitor-landing in visitorProfile.css).
export function profilePageScale(page, window) {
  const { width, height } = canvasArea(page.canvas);
  if (page.pages) {
    const room = { width: window.innerWidth, height: window.innerHeight - HEADER - SIGNATURE };
    return Math.min(1, stageLayout(room, pageShape(page), compositionPageGroups(page)).width / width);
  }
  const scale = Math.min(1, (window.innerWidth - AROUND) / width, (window.innerHeight - HEADER - AROUND) / height);
  return width * scale < NARROWEST ? 1 : scale;
}

const onResize = notify => {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
};

// The profile card picks its text by its size on the visitor's screen. The
// Studio lays it out at that size for the maker's own window, so both show
// the same card.
export const useProfilePageScale = page => useSyncExternalStore(onResize, () => page ? profilePageScale(page, window) : 1);
