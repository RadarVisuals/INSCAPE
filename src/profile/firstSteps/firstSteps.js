import { countTiles } from '../../studio/composition/emptyTiles.js';
import { LANDING_ID } from '../../studio/saving/domain/compositionCollection.js';

export const FIRST_STEPS = ['fill', 'look', 'publish'];

function parse(raw) {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Reads the saved scapes of a profile: the tiles of its Profile page, or null
// while there is no such page.
export function profilePageTiles({ compositions = null } = {}) {
  const saved = parse(compositions)?.compositions;
  const landing = Array.isArray(saved) && saved.find(item => item?.id === LANDING_ID);
  return landing ? countTiles(landing.content) : null;
}

// The step to show now. It follows from the page itself; looking at it as a
// visitor is the maker's own move, also with tiles still empty.
export function currentFirstStep({ tiles, looked }) {
  const started = tiles && (tiles.filled > 0 || !tiles.total);
  if (!started) return 'fill';
  if (looked) return 'publish';
  return tiles.empty ? 'fill' : 'look';
}
