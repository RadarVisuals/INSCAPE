import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import StudioWindow from '../../studio/StudioWindow.jsx';
import StudioOnComputer from '../../studio/StudioOnComputer.jsx';
import { useSmallScreen } from '../../studio/editor/StudioSmallScreen.jsx';
import { askPreview } from '../../studio/editor/previewSignal.js';
import { hydrateWorkspace, subscribeWorkspace, workspaceSession } from '../../studio/saving/workspace/profileWorkspace.js';
import { currentFirstStep, FIRST_STEPS, profilePageTiles } from './firstSteps.js';
import { useFirstStepsSlot } from './firstStepsSlot.js';
import { hideFirstSteps, lookedAtPage, useFirstStepsState } from './firstStepsState.js';
import './firstSteps.css';

// Follows the tiles of the Profile page as this device saves them.
function useProfilePageTiles(profileAddress) {
  const [tiles, setTiles] = useState(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      const rows = workspaceSession(profileAddress)?.rows;
      if (live && rows) setTiles(profilePageTiles(rows));
    };
    const unsubscribe = subscribeWorkspace(read);
    try {
      hydrateWorkspace(profileAddress).then(read, () => {});
    } catch {
      // Without a readable workspace the steps stay at the start.
    }
    return () => {
      live = false;
      unsubscribe();
    };
  }, [profileAddress]);
  return tiles;
}

function seeMyPage() {
  lookedAtPage();
  askPreview();
}

function Progress({ step }) {
  const current = FIRST_STEPS.indexOf(step);
  return (
    <div className="first-steps-progress" role="img" aria-label={`Step ${current + 1} of ${FIRST_STEPS.length}`}>
      {FIRST_STEPS.map((id, index) => (
        <span key={id} data-reached={index <= current || undefined} />
      ))}
    </div>
  );
}

function Step({ title, count, action, onAction, primary = true, children }) {
  return (
    <>
      <div className="first-steps-text">
        <strong>{title}</strong>
        <p>{children}</p>
        {count && <p role="status" className="first-steps-count">{count}</p>}
      </div>
      {onAction && (
        <button type="button" className={primary ? 'studio-window-primary' : 'studio-window-button'} onClick={onAction}>
          {action}
        </button>
      )}
    </>
  );
}

function FillStep({ tiles, place, onOpenPage }) {
  if (!tiles) return (
    <Step title="Make your Profile page" action="Go to your Profile page" onAction={place === 'studio' ? undefined : onOpenPage}>
      {place === 'studio'
        ? 'Open Profile page above and click “Make your Profile page”. It starts as a grid of tiles.'
        : 'It is the first thing visitors see. You fill it, look at it and put it online.'}
    </Step>
  );
  const count = tiles.total ? `${tiles.filled} of ${tiles.total} filled` : null;
  if (place !== 'page') return (
    <Step title="Fill your tiles" count={count} action="Open your Profile page" onAction={onOpenPage}>
      Your Profile page is waiting for your works.
    </Step>
  );
  return (
    <Step title="Fill your tiles" count={count} action="Next: see it as a visitor" primary={false}
      onAction={tiles.filled ? seeMyPage : undefined}>
      Click a “+” button in a tile and choose what it shows.
    </Step>
  );
}

function LookStep({ place, onOpenPage }) {
  if (place !== 'page') return (
    <Step title="See it as a visitor" action="Open your Profile page" onAction={onOpenPage}>
      Open your page to see how it will look online.
    </Step>
  );
  return (
    <Step title="See it as a visitor" action="See my page" onAction={seeMyPage}>
      This is how your page will look online. The play button at the top does the same.
    </Step>
  );
}

function PublishStep({ onPublish }) {
  return (
    <Step title="Put it online" action="Publish" onAction={onPublish}>
      You get a link to send to anyone. You can keep changing your page and publish again.
    </Step>
  );
}

// The way to a first page. It walks along from the Profile into Studio and
// always shows the one thing to do next. `place` is where the maker is now:
// in the editor on their Profile page ('page') or on a scape ('scape'), in
// one of the rooms of Studio ('studio'), or outside it. The editor has a place
// for the steps in its header; elsewhere they are a card in the corner.
export default function FirstSteps({ profileAddress, place, onOpenPage, onPublish }) {
  const small = useSmallScreen();
  const tiles = useProfilePageTiles(profileAddress);
  const { looked } = useFirstStepsState();
  const slot = useFirstStepsSlot();
  if (small) return (
    <StudioWindow as="section" title="Make your page on a computer" closeLabel="Hide this message"
      className="first-steps" data-corner onClose={hideFirstSteps}>
      <div className="studio-window-body">
        <StudioOnComputer>On your phone you can view your page once it is published.</StudioOnComputer>
      </div>
    </StudioWindow>
  );
  const step = currentFirstStep({ tiles, looked });
  const content = (
    <>
      <Progress step={step} />
      {step === 'fill' && <FillStep tiles={tiles} place={place} onOpenPage={() => onOpenPage(Boolean(tiles))} />}
      {step === 'look' && <LookStep place={place} onOpenPage={() => onOpenPage(true)} />}
      {step === 'publish' && <PublishStep onPublish={onPublish} />}
    </>
  );
  if (slot) return createPortal(
    <section aria-label="Your first page" className="first-steps-bar">
      {content}
      <button type="button" className="first-steps-close" aria-label="Hide first steps" title="Hide first steps"
        onClick={hideFirstSteps}><X aria-hidden="true" /></button>
    </section>,
    slot
  );
  // The editor brings its header, and the place in it, a moment later.
  if (place === 'page' || place === 'scape') return null;
  return (
    <StudioWindow as="section" title="Your first page" closeLabel="Hide first steps"
      className="first-steps" data-corner onClose={hideFirstSteps}>
      <div className="studio-window-body">{content}</div>
    </StudioWindow>
  );
}
