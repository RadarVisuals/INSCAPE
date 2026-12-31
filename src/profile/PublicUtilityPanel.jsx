import { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import EditorActivity from '../studio/editor/EditorActivity.jsx';
import EditorSettings from '../studio/editor/EditorSettings.jsx';
import { normalizeProfileAddress } from '../library/config.js';
import useEditorActivity from '../studio/editor/useEditorActivity.js';
import HelpWindow from '../app/support/HelpWindow.jsx';
import './publicUtilityPanel.css';

const ProfileBackup = lazy(() => import('../studio/saving/ProfileBackup.jsx'));

const titles = { activity: 'Activity', settings: 'Settings', backup: 'Backup', help: 'Help & feedback' };

export default function PublicUtilityPanel({ panel, profileAddress: address, onClose }) {
  // The wallet writes an address with capitals; what is saved for it has none.
  const profileAddress = normalizeProfileAddress(address);
  const dialog = useRef(null);
  const activity = useEditorActivity({ active: panel === 'activity', profileAddress });
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} data-studio-panel className="public-utility-panel studio__token-scope"
    data-workflow-material="tactile" data-workflow-finish="flat" aria-label={titles[panel]}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    {panel === 'activity' && <EditorActivity activity={activity} onClose={onClose} />}
    {panel === 'settings' && <EditorSettings onClose={onClose} />}
    {panel === 'backup' && <Suspense fallback={null}><ProfileBackup profileAddress={profileAddress} onClose={onClose} /></Suspense>}
    {panel === 'help' && <HelpWindow onClose={onClose} profileAddress={profileAddress} />}
  </dialog>;
}
