import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { supportsTypedSnapshots } from '../app/navigation/typedSnapshots.js';
import { startCardSlide } from '../profile/cardSlide.js';
import { publishedProfileResolutionStore } from '../publication/state/publishedProfileResolutionStore.js';

// Where Preview is: on which of the maker's linked profiles, and behind which
// door of its Profile page, if any. Going on slides as it does for visitors,
// but stays inside Preview.
export function usePreviewedProfile(ownAddress, startId = null) {
  const [place, setPlace] = useState({ address: ownAddress, scapeId: startId });
  const running = useRef(null);
  const latest = useRef(0);
  const cancel = () => {
    running.current?.();
    running.current = null;
  };
  useEffect(() => () => {
    latest.current += 1;
    cancel();
  }, []);
  const go = useCallback(next => {
    latest.current += 1;
    cancel();
    const slide = supportsTypedSnapshots() ? startCardSlide() : null;
    if (!slide) {
      setPlace(next);
      return;
    }
    const transition = document.startViewTransition({ types: ['card-slide'], update: () => {
      flushSync(() => setPlace(next));
      return slide.arrived();
    } });
    running.current = () => {
      slide.end();
      transition.skipTransition();
    };
    // The next change may skip this one before it is ready.
    transition.ready.catch(() => {});
    transition.finished.finally(() => slide.end()).catch(() => {});
  }, []);
  const visit = async address => {
    const visitNumber = latest.current += 1;
    if (address !== ownAddress && publishedProfileResolutionStore.get(address)?.status !== 'RESOLVED') {
      await publishedProfileResolutionStore.resolve(address).catch(() => {});
      // Closed, or gone elsewhere, while the other page was read.
      if (visitNumber !== latest.current) return;
    }
    go({ address, scapeId: null });
  };
  const openDoor = useCallback(scapeId => go({ address: place.address, scapeId }), [go, place.address]);
  return { ...place, visit, openDoor };
}
