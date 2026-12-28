import { useState } from 'react';
import {
  ALPHA_SUPPORT_CODES,
  alphaRecoveryGuidance,
  createAlphaSupportEvidence,
  formatAlphaSupportEvidence,
} from './alphaSupport.js';
import './alphaSupport.css';

export default function AlphaSupportPanel({
  code = ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST,
  phase = 'GENERAL',
  providerCategory,
  profileAddress,
  routeClass,
  transactionHash,
  error,
  developmentDetails,
  guidance,
  compact = false,
  writes = false,
}) {
  const [copyState, setCopyState] = useState('idle'), [message, setMessage] = useState('');
  const evidence = createAlphaSupportEvidence({
    code, phase, providerCategory, profileAddress, routeClass, transactionHash, error,
  });
  const report = (message.trim() ? message.trim() + '\n\n' : '') + formatAlphaSupportEvidence(evidence)
    + (import.meta.env.DEV && developmentDetails ? '\n\nLOCAL DEVELOPMENT ERROR\n' + developmentDetails : '');
  const recovery = guidance || alphaRecoveryGuidance(evidence.code, evidence.transactionHash);
  const showCompactRecovery = compact && evidence.code !== ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return <section className="alpha-support" data-compact={compact || undefined} aria-label="Alpha support">
    <strong>Alpha support{!compact && <small>{evidence.code}</small>}</strong>
    {(!compact || showCompactRecovery) && <p>{recovery}</p>}
    {writes && <textarea aria-label="Your message" placeholder="Your message" rows={4} value={message}
      onChange={event => { setMessage(event.target.value); setCopyState('idle'); }} />}
    {!compact && <p>Send the copied {writes ? 'text' : 'details'} through the private channel where you received your Alpha invitation.</p>}
    <button type="button" onClick={copy}>{writes ? 'Copy message and details' : compact ? 'Copy details' : 'Copy support details'}</button>
    {copyState === 'copied' && <span role="status">Copied</span>}
    {copyState === 'failed' && <span role="alert">Copying failed. Select the details below instead.</span>}
    <details>
      <summary>{compact ? 'Review' : 'Review details'}</summary><pre>{report}</pre>
    </details>
    {!compact && <small>Invite-only experiment. Desktop authoring only. IPFS publication is public and permanent.
      Check screenshots for private information before sharing.</small>}
  </section>;
}
