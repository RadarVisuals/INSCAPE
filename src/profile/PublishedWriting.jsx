import '../studio/studioWindow.css';
import './publishedCompositions.css';

// The owner gets a way into Studio Writing; visitors see the plain line.
export default function PublishedWriting({ onCreate }) {
  return <main className="published-work-list published-writing" data-published-focus-fallback tabIndex={-1}>
    <h1>Writing</h1>
    <p>No published writing yet.</p>
    {onCreate && <button type="button" className="studio-window-primary" onClick={onCreate}>
      Write in Studio</button>}
  </main>;
}