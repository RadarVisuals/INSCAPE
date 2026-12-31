import { useCallback, useEffect, useRef, useState } from 'react';
import { readingTime } from './cameraNotes.js';
import { DEFAULT_CAMERA_TOUR } from '../studio/saving/domain/cameraPoints.js';

// The buttons that move the camera themselves: the other points and the zoom.
const CAMERA_BUTTONS = '.composition-camera-points, .work-zoom';

// Plays the camera points one after the other and starts over after the last:
// `travel` seconds to move, or longer for a large
// difference in zoom, `pause` seconds at each point, or longer to read its note. Any touch, drag,
// scroll or key of the visitor's own stops it.
export default function useCameraTour({ host, navigation, destinations, tour }) {
  const [playing, setPlaying] = useState(false);
  const latest = useRef(null); latest.current = { navigation, destinations, tour: tour || DEFAULT_CAMERA_TOUR };
  const available = destinations.length > 1;
  const { onGrab } = navigation;
  useEffect(() => {
    if (!playing || !available) return undefined;
    const node = host.current;
    let timer, index = latest.current.destinations.findIndex(item => item.id === latest.current.navigation.cameraPointId);
    const next = () => {
      const { navigation, destinations, tour } = latest.current;
      index = (index + 1) % destinations.length;
      const travel = navigation.choose(destinations[index].id, tour.travel * 1000);
      timer = setTimeout(next, travel + (Math.max(tour.pause, readingTime(destinations[index].note))) * 1000);
    };
    next();
    const stop = event => { if (!event.target.closest?.('.composition-camera-tour')) setPlaying(false); };
    // Enter and Space on the tour's own button already stop it there.
    const stopAtKey = event => { if (!['Enter', ' '].includes(event.key)) setPlaying(false); else stop(event); };
    const stopAtCamera = event => {
      if (node?.contains(event.target) || event.target.closest?.(CAMERA_BUTTONS)) stop(event);
    };
    // A mouse press on the work goes to the camera alone, which passes it on.
    onGrab.current = () => setPlaying(false);
    window.addEventListener('pointerdown', stopAtCamera, true);
    node?.addEventListener('wheel', stop, { capture: true, passive: true });
    window.addEventListener('keydown', stopAtKey, true);
    return () => {
      clearTimeout(timer);
      onGrab.current = null;
      window.removeEventListener('pointerdown', stopAtCamera, true);
      node?.removeEventListener('wheel', stop, { capture: true });
      window.removeEventListener('keydown', stopAtKey, true);
    };
  }, [playing, available, host, onGrab]);
  const stop = useCallback(() => setPlaying(false), []);
  return { available, stop, playing: playing && available, toggle: () => setPlaying(value => !value) };
}
