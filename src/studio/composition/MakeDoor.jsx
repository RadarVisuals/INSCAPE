import { useState } from 'react';
import { doorReason } from './doorNeeds.js';

// For a scape on the Profile page: one press makes it a folder.
export default function MakeDoor({ scape, disabled, onMake }) {
  const [error, setError] = useState('');
  if (!scape) return null;
  const reason = doorReason(scape);
  const make = () => {
    try { onMake(); setError(''); } catch (failure) { setError(failure.message); }
  };
  return <div className="tile-shows">
    <button type="button" disabled={disabled || Boolean(reason)} onClick={make}>Make it a folder</button>
    <p className="space-inspector-muted">{error || reason
      || 'Visitors open this scape as one work. As a folder, its tile shows one of its works, and visitors go into it. A menu above its works leads back to your page.'}</p>
  </div>;
}
