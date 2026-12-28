import { useCallback, useEffect, useRef } from 'react';
import { newText, removeEmptyText } from './emptyText.js';

// A new text that is left empty goes once the maker selects something else.
// Returns remember, which tells which text was just added, and leave, for a step
// that is about to select something else.
export default function useEmptyTextCleanup({ store, profileAddress, targetId, canvas, onError }) {
  const created = useRef(null);
  // The selection of the new text arrives a render after the text itself.
  const seen = useRef(false);
  const pressed = useRef(false);
  const latest = useRef(null);
  latest.current = { store, profileAddress, targetId, canvas, onError };

  const leave = useCallback(() => {
    const { store, profileAddress, canvas, onError } = latest.current;
    const text = created.current;
    if (!text) return;
    created.current = null;
    try {
      removeEmptyText(store, profileAddress, text, canvas);
    } catch (error) {
      onError(error.message);
    }
  }, []);
  const cleanUp = useCallback(() => {
    // A press may start a drag, which must not find the canvas changed.
    if (!seen.current || pressed.current || latest.current.targetId === created.current?.id) return;
    leave();
  }, [leave]);

  useEffect(() => {
    const press = () => { pressed.current = true; };
    const release = () => {
      pressed.current = false;
      setTimeout(cleanUp);
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      window.removeEventListener('blur', release);
    };
  }, [cleanUp]);

  useEffect(() => {
    if (targetId && targetId === created.current?.id) seen.current = true;
    cleanUp();
  }, [targetId, cleanUp]);

  const remember = useCallback(id => {
    seen.current = false;
    created.current = newText(latest.current.store, id);
  }, []);
  return { remember, leave };
}
