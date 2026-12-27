import { ArrowLeft } from 'lucide-react';
import './studioBreadcrumb.css';

const names = { profile: 'Profile page', scapes: 'Scapes', writing: 'Writing', library: 'Library' };

// Where you are in Studio and the way back to Start, above each of its rooms.
// Start itself has none: its cards are the way in. It stands still, so the wheel
// over it moves the room below.
export default function StudioBreadcrumb({ current, onStart }) {
  if (!names[current]) return null;
  return (
    <nav className="studio-breadcrumb" aria-label="Breadcrumb" onWheel={event => event.currentTarget.nextElementSibling?.scrollBy(0, event.deltaY)}>
      <button type="button" disabled={!onStart} onClick={onStart}><ArrowLeft size={18} aria-hidden="true" />Studio</button>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{names[current]}</span>
    </nav>
  );
}
