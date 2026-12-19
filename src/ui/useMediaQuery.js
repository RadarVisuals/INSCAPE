import { useCallback, useSyncExternalStore } from 'react';

// Whether a media query matches now; follows the window as it changes.
export default function useMediaQuery(query) {
  const subscribe = useCallback(listener => {
    const media = matchMedia(query);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
}
