import { useSyncExternalStore } from 'react';
import { useWorkbenchView } from './WorkbenchViewContext.js';

// These are independent save owners. Each recovery action retries the owner
// that reported the error; none of them is a composition content mutation.
export default function WorkbenchSaveRecovery({
  layoutPersistence,
  editorPreferences,
  workbenchPreferences,
  preparingPreview,
  onCancelPreview,
}) {
  const editorError = useSyncExternalStore(editorPreferences.subscribe, editorPreferences.getError);
  const workbenchError = useSyncExternalStore(workbenchPreferences.subscribe, workbenchPreferences.getError);
  const recoveries = [
    [layoutPersistence.error, layoutPersistence.retry, 'Save current layout'],
    [editorError, editorPreferences.retry, 'Save current editor preferences'],
    [workbenchError, workbenchPreferences.retry, 'Save current Workbench preferences'],
  ].filter(([message]) => message);
  const { toolViewportBottom } = useWorkbenchView();
  // Use the host's measured free viewport, without changing artwork geometry.
  const style = Number.isFinite(toolViewportBottom)
    ? { '--workbench-recovery-bottom': `max(8px, calc(100dvh - ${toolViewportBottom}px + 8px))` }
    : undefined;
  return (
    <div className="system-workflow__recovery-stack" style={style}>
      {preparingPreview && (
        <p className="system-workflow__layout-notice" role="status">
          Preparing preview…{' '}
          <button type="button" onClick={onCancelPreview}>
            Cancel preview
          </button>
        </p>
      )}
      {recoveries.length > 0 && (
        <div className="system-workflow__layout-notice" role="alert">
          {recoveries.map(([message, retry, label]) => (
            <div key={label}>
              {message}{' '}
              <button type="button" onClick={retry}>
                {label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
