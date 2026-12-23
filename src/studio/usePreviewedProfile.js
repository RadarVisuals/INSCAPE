import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { supportsTypedSnapshots } from '../app/navigation/typedSnapshots.js';
import { startPersonaSlide } from '../profile/linkedProfiles/personaSlide.js';
import { publishedProfileResolutionStore } from '../publication/state/publishedProfileResolutionStore.js';

// Which of the maker's linked profiles Preview shows. Going to another one
// slides as it does for visitors, but stays inside Preview.
export function usePreviewedProfile(ownAddress) {
  const [address, setAddress] = useState(ownAddress);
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
  const visit = async next => {
    const visitNumber = latest.current += 1;
    if (next !== ownAddress && publishedProfileResolutionStore.get(next)?.status !== 'RESOLVED') {
      await publishedProfileResolutionStore.resolve(next).catch(() => {});
      // Closed, or gone elsewhere, while the other page was read.
      if (visitNumber !== latest.current) return;
    }
    cancel();
    const slide = supportsTypedSnapshots() ? startPersonaSlide() : null;
    if (!slide) {
      setAddress(next);
      return;
    }
    const transition = document.startViewTransition({ types: ['persona-slide'], update: () => {
      flushSync(() => setAddress(next));
      return slide.arrived();
    } });
    running.current = () => {
      slide.end();
      transition.skipTransition();
    };
    // The next change may skip this one before it is ready.
    transition.ready.catch(() => {});
    transition.finished.finally(() => slide.end()).catch(() => {});
  };
  return [address, visit];
}
