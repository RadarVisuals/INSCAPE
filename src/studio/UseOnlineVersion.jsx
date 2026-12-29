import { useState } from 'react';

// Takes the online version. It asks first when that changes work made here:
// `warning` then says what happens to it.
export default function UseOnlineVersion({ label = 'Use the online version', warning, disabled, onUse }) {
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const use = async () => {
    setWorking(true);
    setError('');
    try { await onUse(); }
    catch (cause) { setError(cause.message); }
    setWorking(false);
    setConfirming(false);
  };
  return <span className="use-online">
    {confirming && <span>{warning}</span>}
    <button type="button" disabled={disabled || working}
      onClick={warning && !confirming ? () => setConfirming(true) : use}>{working ? 'Loading…' : label}</button>
    {confirming && <button type="button" disabled={working} onClick={() => setConfirming(false)}>Cancel</button>}
    {error && <span role="alert">{error}</span>}
  </span>;
}
