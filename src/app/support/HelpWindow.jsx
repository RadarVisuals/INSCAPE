import { useState } from 'react';
import StudioWindow from '../../studio/StudioWindow.jsx';
import { useSmallScreen } from '../../studio/editor/StudioSmallScreen.jsx';
import { askFirstSteps } from '../../profile/firstSteps/firstStepsState.js';
import AlphaSupportPanel from './AlphaSupportPanel.jsx';
import { ALPHA_SUPPORT_CODES } from './alphaSupport.js';
import { searchHelp } from './helpAnswers.js';
import { canPoint, pointAt } from './pointAt.js';
import './helpWindow.css';

// Which code this is, so a maker can tell an old checkout from the current one.
const VERSION = typeof __INSCAPE_VERSION__ !== 'undefined' ? String(__INSCAPE_VERSION__) : 'development';

function Answer({ entry, open, onShow }) {
  return (
    <details className="help-answer" open={open}>
      <summary>{entry.question}</summary>
      <p>{entry.answer}</p>
      {onShow && entry.showAt.length > 0 && (
        <button type="button" className="studio-window-button" onClick={() => onShow(entry.showAt)}>
          Show me
        </button>
      )}
    </details>
  );
}

function Answers({ onShow }) {
  const [query, setQuery] = useState('');
  const found = searchHelp(query);
  const searching = Boolean(query.trim());
  return (
    <section className="studio-window-section">
      <input type="search" autoFocus aria-label="Search help" placeholder="What do you want to do?"
        value={query} onChange={event => setQuery(event.target.value)} />
      {found.length > 0 ? (
        <div className="help-answers">
          {found.map((entry, index) => (
            <Answer key={`${entry.id}:${searching && index === 0}`} entry={entry} open={searching && index === 0} onShow={onShow} />
          ))}
        </div>
      ) : (
        <p role="status">No answer to that yet. Send us your question below.</p>
      )}
    </section>
  );
}

function Feedback({ profileAddress }) {
  return (
    <details className="help-feedback">
      <summary>Send feedback</summary>
      <AlphaSupportPanel code={ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST} phase="HELP"
        profileAddress={profileAddress}
        guidance="A question, an idea or something that does not work? Add the copied details to your message: they tell us which version and browser you use." />
      <p className="studio-window-hint">Version {VERSION}</p>
    </details>
  );
}

// Help & feedback, always in the menu: answers to search, and how to reach us.
export default function HelpWindow({ onClose, phase, profileAddress }) {
  const small = useSmallScreen();
  const closing = phase === 'closing';
  const show = selectors => {
    onClose();
    pointAt(selectors);
  };
  const startAgain = () => {
    onClose();
    askFirstSteps();
  };
  return (
    <StudioWindow
      title="Help & feedback"
      onClose={onClose}
      role="dialog"
      aria-hidden={closing || undefined}
      inert={closing ? '' : undefined}
    >
      <div className="studio-window-body">
        <Answers onShow={canPoint() ? show : undefined} />
        <section className="studio-window-section">
          {profileAddress && !small && (
            <button type="button" className="studio-window-link" onClick={startAgain}>Show the first steps again</button>
          )}
          <Feedback profileAddress={profileAddress} />
        </section>
      </div>
    </StudioWindow>
  );
}
