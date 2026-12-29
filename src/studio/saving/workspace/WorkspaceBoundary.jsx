import './workspaceStatus.css';
import { Fragment, useEffect, useSyncExternalStore } from 'react';
import { StartupDestinationFailure } from '../../../signIn/StartupDestinationContext.jsx';
import { confirmWorkspaceSaved, hydrateWorkspace, subscribeWorkspace, workspaceSession } from './profileWorkspace.js';
import WorkspaceRecoveryButton from './WorkspaceRecoveryButton.jsx';

export function useWorkspaceStatus(profile) {
  return useSyncExternalStore(subscribeWorkspace, () => workspaceSession(profile)?.state);
}

export function useWorkspaceSaveLabel(profile, acceptedLabel) {
  const state = useWorkspaceStatus(profile);
  if (!state || state.status === 'ready') return acceptedLabel;
  if (state.status === 'saving') return 'Saving workspace…';
  return state.status === 'loading' ? 'Opening workspace…' : 'Changes need attention';
}

export default function WorkspaceBoundary({ profile, children }) {
  const state = useWorkspaceStatus(profile);
  useEffect(() => { void hydrateWorkspace(profile); }, [profile]);
  if (!state || state.status === 'loading') return <p role="status">Opening your saved workspace…</p>;
  if (state.status === 'blocked') return <StartupDestinationFailure title="Your saved work could not be opened">
    <p>{state.message}</p>
    <WorkspaceRecoveryButton key={profile} profile={profile} asSaved className="published-profile-retry" />
  </StartupDestinationFailure>;
  return <><Fragment key={state.restoreRevision}>{children}</Fragment>{state.message && <aside role="alert" className="workspace-save-warning">{state.message}
    {state.status === 'unsaved' && <button onClick={() => void confirmWorkspaceSaved(profile)}>Retry save</button>}
    {['unsaved', 'memory'].includes(state.status) && <WorkspaceRecoveryButton key={profile} profile={profile} />}
  </aside>}</>;
}
