import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import EditorActivity from '../studio/editor/EditorActivity.jsx';
import EditorSettings from '../studio/editor/EditorSettings.jsx';
import useEditorActivity from '../studio/editor/useEditorActivity.js';
import { createWorkbenchPreferencesStore } from '../studio/editor/workbenchPreferences.js';
import './publicUtilityPanel.css';

const titles = { activity: 'Activity', settings: 'Settings' };

function PublicSettings({ profileAddress, onClose }) {
  const [store] = useState(() => createWorkbenchPreferencesStore({
    profile: profileAddress, storage: globalThis.localStorage, fresh: true,
  }));
  const preferences = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const error = useSyncExternalStore(store.subscribe, store.getError);
  return <>
    <EditorSettings profileAddress={profileAddress} onClose={onClose}
      canvasPreferences={preferences} onCanvasColorChange={canvasColor => store.update(current => ({ ...current, canvasColor }))} />
    {error && <p role="alert">{error}</p>}
  </>;
}

export default function PublicUtilityPanel({ panel, profileAddress, onClose }) {
  const dialog = useRef(null);
  const activity = useEditorActivity({ active: panel === 'activity', profileAddress });
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} data-system-workflow-panel className="public-utility-panel system-workflow__token-scope"
    data-workflow-material="tactile" data-workflow-finish="flat" aria-label={titles[panel]}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    {panel === 'activity' && <EditorActivity activity={activity} onClose={onClose} />}
    {panel === 'settings' && <PublicSettings key={profileAddress} profileAddress={profileAddress} onClose={onClose} />}
  </dialog>;
}
