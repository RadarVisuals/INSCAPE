import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createTextEditSession } from './textEditSession.js';

export default function useTextEditSession({ store, scope, record, valueOf, saveRecord }) {
  const { profile, id, moduleId, gridId } = scope;
  const identity = useMemo(() => ({ profile, id, moduleId, gridId }), [profile, id, moduleId, gridId]);
  const currentRecord = useRef(record);
  currentRecord.current = record;
  // Incoming records update the existing buffer below; only a new editor
  // identity or save contract creates a session and reads its initial record.
  const session = useMemo(
    () =>
      createTextEditSession({ store, scope: identity, record: currentRecord.current, valueOf, saveRecord }),
    [store, identity, valueOf, saveRecord]
  );
  useLayoutEffect(() => {
    session.activate();
    return () => session.dispose();
  }, [session]);
  useLayoutEffect(() => {
    session.receive(record);
  }, [session, record]);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  return { ...state, session };
}
