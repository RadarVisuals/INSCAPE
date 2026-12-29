import { useEffect, useState } from 'react';
import { readPublication } from './readPublication.js';

// Tells whether a scape has a newer version online. The editor only shows it,
// so the comparison loads after the publication was read.
export function useNewerOnline(store, resolution, revision) {
  const document = readPublication(resolution, store.getProfileAddress());
  const [held, setHeld] = useState({});
  useEffect(() => {
    let current = true;
    if (!document) setHeld({});
    else import('../storage/scapesOnline.js').then(({ compareScapes, rememberComparison }) => {
      if (!current) return;
      const comparison = compareScapes(store, document);
      rememberComparison(store.getProfileAddress(), comparison);
      setHeld(comparison.held);
    }).catch(() => {});
    return () => { current = false; };
  }, [store, document, revision]);
  return id => held[id] === 'newer';
}
