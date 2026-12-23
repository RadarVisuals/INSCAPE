import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import StudioWindow from '../../studio/StudioWindow.jsx';
import StudioOnComputer from '../../studio/StudioOnComputer.jsx';
import { useSmallScreen } from '../../studio/editor/StudioSmallScreen.jsx';
import { hydrateWorkspace, subscribeWorkspace, workspaceSession } from '../../studio/saving/workspace/profileWorkspace.js';
import { firstStepsProgress } from './firstSteps.js';
import './firstSteps.css';

// Follows this device's saved Library and Profile page of the profile.
function useFirstStepsProgress(profileAddress) {
  const [progress, setProgress] = useState(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      const rows = workspaceSession(profileAddress)?.rows;
      if (live && rows) setProgress(firstStepsProgress(rows));
    };
    const unsubscribe = subscribeWorkspace(read);
    try {
      hydrateWorkspace(profileAddress).then(read, () => {});
    } catch {
      // Without a readable workspace the steps stay open.
    }
    return () => {
      live = false;
      unsubscribe();
    };
  }, [profileAddress]);
  return progress || { library: false, profilePage: false };
}

function Step({ number, title, hint, done, next, action, onAction }) {
  return (
    <li className="first-step" data-done={done || undefined}>
      <span className="first-step-mark" aria-hidden="true">
        {done ? <Check /> : number}
      </span>
      <span className="first-step-text">
        <strong>{title}</strong>
        <small>{done ? 'Done' : hint}</small>
      </span>
      <button
        type="button"
        className={next ? 'studio-window-primary' : 'studio-window-button'}
        disabled={!onAction}
        onClick={onAction}
      >
        {action}
      </button>
    </li>
  );
}

// The owner's own Profile, before anything is published: what to do first.
// A small screen cannot make a page, so there it points to a computer instead.
export default function FirstSteps({ profileAddress, onLibrary, onProfilePage, onPublish }) {
  const [hidden, setHidden] = useState(false);
  const small = useSmallScreen();
  const progress = useFirstStepsProgress(profileAddress);
  if (hidden) return null;
  if (small) return (
    <StudioWindow
      as="section"
      title="Make your page on a computer"
      closeLabel="Hide this message"
      className="first-steps"
      data-corner
      onClose={() => setHidden(true)}
    >
      <div className="studio-window-body">
        <StudioOnComputer>On your phone you can view your page once it is published.</StudioOnComputer>
      </div>
    </StudioWindow>
  );
  const next = !progress.library ? 'library' : !progress.profilePage ? 'profilePage' : 'publish';
  return (
    <StudioWindow
      as="section"
      title="First steps"
      closeLabel="Hide first steps"
      className="first-steps"
      data-corner
      onClose={() => setHidden(true)}
    >
      <div className="studio-window-body">
        <p className="studio-window-lead">Three steps to your first page on Inscape.</p>
        <ol className="first-steps-list">
          <Step
            number={1}
            title="Pick works for your Library"
            hint="Only works in your Library can be used in Studio."
            done={progress.library}
            next={next === 'library'}
            action="Open Library"
            onAction={onLibrary}
          />
          <Step
            number={2}
            title="Fill your Profile page"
            hint="Place works in the grid visitors see first."
            done={progress.profilePage}
            next={next === 'profilePage'}
            action="Open Profile page"
            onAction={onProfilePage}
          />
          <Step
            number={3}
            title="Publish"
            hint="Put your Profile page online."
            next={next === 'publish'}
            action="Publish"
            onAction={progress.profilePage ? onPublish : undefined}
          />
        </ol>
      </div>
    </StudioWindow>
  );
}
