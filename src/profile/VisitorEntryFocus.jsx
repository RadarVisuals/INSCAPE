import { useEffect } from 'react';
import {
  useSpaceActions,
  useSpaceView,
} from '../studio/editor/SpaceViewContext.js';

// Wait for the destination's lazy module and its logical frame to register.
// Scope is the mounted visitor session; changing profile/target cancels this work.
export default function VisitorEntryFocus({ target }) {
  const { focusModules } = useSpaceActions();
  const { subscribe, entries, frames } = useSpaceView();
  const moduleId = target?.moduleId;
  useEffect(() => {
    if (!moduleId || !subscribe) return;
    let frame = 0,
      complete = false;
    const schedule = () => {
      if (complete) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (entries.has(moduleId) && frames.get(moduleId)?.current && focusModules?.([moduleId])) {
          complete = true;
          unsubscribe();
        }
      });
    };
    const unsubscribe = subscribe(schedule);
    schedule();
    return () => {
      complete = true;
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, [moduleId, subscribe, entries, frames, focusModules]);
  return null;
}
