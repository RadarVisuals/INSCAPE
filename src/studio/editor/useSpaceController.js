import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createSpaceSession } from '../saving/spaceSession.js';
import { bindTextWindowRecovery } from '../text/textEditRecovery.js';

export default function useSpaceController(store) {
  const session = useMemo(() => {
    bindTextWindowRecovery(store);
    return createSpaceSession({ store });
  }, [store]);
  const live = useRef(session),
    mounted = useRef(true);
  live.current = session;
  const [, render] = useState(0),
    [failure, setFailure] = useState(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => store.subscribe(() => render(v => v + 1)), [store]);
  const run = useCallback(
    operation => {
      if (!mounted.current || live.current !== session) return false;
      try {
        const result = operation(session);
        setFailure(null);
        return result;
      } catch (error) {
        setFailure({ session, message: error.message });
        return false;
      }
    },
    [session]
  );
  const clearError = useCallback(
    () => setFailure(current => (current === failure ? null : current)),
    [failure]
  );
  const draft = store.getSnapshot();
  return {
    draft,
    run,
    clearError,
    error: failure?.session === session ? failure.message : null,
    saveSpace: canvas => run(session => session.saveSpace(canvas)),
  };
}
