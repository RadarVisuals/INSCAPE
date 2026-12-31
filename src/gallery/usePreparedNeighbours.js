import { useEffect } from 'react';
import { prepareArtworkPicture } from '../studio/image/ImageArtwork.jsx';

const pictures = item => item.model.items
  .filter(({ source }) => source.kind === 'image' && source.artwork?.asset)
  .map(({ source }) => source.artwork.asset);

// The scape in view, then the one after it, then the one before it.
export function preparationOrder(items, id) {
  const at = items.findIndex(item => item.id === id), count = items.length;
  if (at < 0 || count < 2) return [];
  return [...new Set([items[at], items[(at + 1) % count], items[(at - 1 + count) % count]])];
}

// Loads the pictures of the neighbouring scapes, so that a step to one of them
// does not wait. The scape in view comes first: nothing competes with it.
export default function usePreparedNeighbours(items, id) {
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    let left = false;
    const prepare = async () => {
      for (const item of preparationOrder(items, id)) {
        if (left) return;
        await Promise.allSettled(pictures(item).map(prepareArtworkPicture));
      }
    };
    prepare();
    return () => { left = true; };
  }, [items, id]);
}
