import { useState } from 'react';
import DoorColumnQuestion from './DoorColumnQuestion.jsx';
import { doorNeeds } from './doorNeeds.js';

// For a scape on the Profile page that has no profile card yet: one press makes
// its tile a door, and gives the card a place on the scape.
export default function MakeDoor({ scape, disabled, onMake }) {
  const [asking, setAsking] = useState(false), [error, setError] = useState('');
  if (!scape) return null;
  const needs = doorNeeds(scape);
  const make = options => {
    setAsking(false);
    try { onMake(options); setError(''); } catch (failure) { setError(failure.message); }
  };
  return <div className="tile-shows">
    <button type="button" disabled={disabled || Boolean(needs.reason)}
      onClick={() => needs.card === 'column' ? setAsking(true) : make()}>Make it a page</button>
    {asking && <DoorColumnQuestion className="tile-shows-question" name={scape.name} loses={needs.loses} onAdd={() => make({ addColumn: true })} onCancel={() => setAsking(false)} />}
    <p className="space-inspector-muted">{error || needs.reason
      || 'Visitors open this scape as one work. As a page, they go to it from this tile, with your profile card as the way back.'}</p>
  </div>;
}
