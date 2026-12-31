import { useEffect, useMemo } from 'react';
import { readPublication } from './readPublication.js';
import { compareScapes, rememberComparison } from '../storage/scapesOnline.js';

const NOTHING = Object.freeze({ items: [], held: {}, edited: [], basis: null });
const NONE = [];

// Which scapes here may be older than what is online. Only a publication that
// was just read can tell. `revision` says when the drafts changed.
export function useScapesOnline(store, resolution, revision, unchangedIds = NONE) {
  const document = readPublication(resolution, store?.getProfileAddress());
  const comparison = useMemo(() => document ? { revision, ...compareScapes(store, document, unchangedIds) } : NOTHING,
    [store, document, revision, unchangedIds]);
  useEffect(() => {
    if (comparison.basis) rememberComparison(store.getProfileAddress(), comparison);
  }, [store, comparison]);
  return comparison;
}
