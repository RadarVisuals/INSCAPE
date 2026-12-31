import { useEffect, useState } from 'react';
import StudioWindow from '../StudioWindow.jsx';
import StudioBackupControls from './StudioBackupControls.jsx';
import { acquireProfileEditor, editsProfile } from './profileEditorLease.js';
import { createStudioDraftStore } from './studioDraftStore.js';
import WorkspaceRecoveryButton from './workspace/WorkspaceRecoveryButton.jsx';
import { useWorkspaceStatus } from './workspace/WorkspaceBoundary.jsx';
import { hydrateWorkspace } from './workspace/profileWorkspace.js';

// Restoring changes the drafts, so it needs the same access as editing. The
// Studio overview already has it; on other pages this window asks for it.
function useEditingAccess(profileAddress) {
  const [access, setAccess] = useState(() => (editsProfile(profileAddress) ? 'editing' : 'loading'));
  useEffect(() => {
    if (editsProfile(profileAddress)) return undefined;
    let active = true;
    const lease = acquireProfileEditor(profileAddress);
    lease.ready.then(next => { if (active) setAccess(next); });
    return () => {
      active = false;
      lease.stop();
    };
  }, [profileAddress]);
  return access;
}

function BackupControls({ profileAddress, access }) {
  const [store] = useState(() => createStudioDraftStore({
    profileAddress,
    storage: globalThis.localStorage,
    requireEditor: true,
    startEmpty: true,
  }));
  const restoreBlocked = access === 'editing' ? ''
    : 'Your work is open in another tab. Close Studio there to restore a backup here.';
  return <StudioBackupControls store={store} storage={globalThis.localStorage} restoreBlocked={restoreBlocked} />;
}

// Backup from the Inscape menu, on every page outside the editor.
export default function ProfileBackup({ profileAddress, onClose }) {
  const workspace = useWorkspaceStatus(profileAddress);
  const access = useEditingAccess(profileAddress);
  useEffect(() => { void hydrateWorkspace(profileAddress); }, [profileAddress]);
  const loading = !workspace || workspace.status === 'loading' || access === 'loading';
  return <StudioWindow title="Backup" onClose={onClose}>
    <div className="studio-window-body">
      {loading ? <p role="status">Opening your saved workspace…</p>
        : workspace.status === 'blocked' ? <>
          <p role="alert">{workspace.message}</p>
          <WorkspaceRecoveryButton profile={profileAddress} asSaved className="studio-window-primary" />
        </>
          : <BackupControls profileAddress={profileAddress} access={access} />}
    </div>
  </StudioWindow>;
}
