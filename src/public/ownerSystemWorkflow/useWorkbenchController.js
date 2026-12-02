import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWorkbenchSession } from '../../systemWorkflow/workbenchSession.js';
import { bindWorkbenchTextRecovery } from '../../text/textEditRecovery.js';

export default function useWorkbenchController(store) {
  const session = useMemo(() => {
    bindWorkbenchTextRecovery(store);
    return createWorkbenchSession({ store });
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
    saveWorkbench: workbench => run(session => session.saveWorkbench(workbench)),
  };
}
