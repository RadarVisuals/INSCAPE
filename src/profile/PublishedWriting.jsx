import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import '../studio/studioWindow.css';
import './publishedCompositions.css';

// The owner gets a way into Studio Writing; visitors and small screens see the plain line.
export default function PublishedWriting({ onCreate }) {
  const canWrite = !useSmallScreen() && onCreate;
  return <main className="published-work-list published-writing" data-published-focus-fallback tabIndex={-1}>
    <h1>Writing</h1>
    <p>{canWrite ? 'You can write articles in Studio. They can’t be published yet.' : 'No published writing yet.'}</p>
    {canWrite && <button type="button" className="studio-window-primary" onClick={onCreate}>
      Write in Studio</button>}
  </main>;
}