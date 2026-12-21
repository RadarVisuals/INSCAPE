import StudioWindow from '../../studio/StudioWindow.jsx';
import AlphaSupportPanel from './AlphaSupportPanel.jsx';
import { ALPHA_SUPPORT_CODES } from './alphaSupport.js';

// Which code this is, so a maker can tell an old checkout from the current one.
const VERSION = typeof __INSCAPE_VERSION__ !== 'undefined' ? String(__INSCAPE_VERSION__) : 'development';

// Help & feedback, always in the menu: how to reach us during the alpha.
export default function HelpWindow({ onClose, phase, profileAddress }) {
  const closing = phase === 'closing';
  return (
    <StudioWindow
      title="Help & feedback"
      onClose={onClose}
      role="dialog"
      aria-hidden={closing || undefined}
      inert={closing ? '' : undefined}
    >
      <div className="studio-window-body">
        <p className="studio-window-lead">A question, an idea or something that does not work? We would like to hear it.</p>
        <AlphaSupportPanel code={ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST} phase="HELP"
          profileAddress={profileAddress}
          guidance="Add the copied details to your message: they tell us which version and browser you use." />
        <p className="studio-window-hint">Version {VERSION}</p>
      </div>
    </StudioWindow>
  );
}
