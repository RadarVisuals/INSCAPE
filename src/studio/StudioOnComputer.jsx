import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import './studioWindow.css';
import './studioOnComputer.css';

// On a small screen Studio cannot be used, so this takes its link to a computer.
// `children` adds a sentence to the explanation.
export default function StudioOnComputer({ children }) {
  const [copied, setCopied] = useState(false);
  const [refused, setRefused] = useState(false);
  const link = useRef(null);
  const { origin, host } = window.location;

  // Where the browser refuses to copy, the link is there to select by hand.
  useEffect(() => {
    if (!refused) return;
    link.current.focus();
    link.current.select();
  }, [refused]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopied(true);
      setRefused(false);
    } catch {
      setCopied(false);
      setRefused(true);
    }
  };

  return (
    <div className="studio-on-computer">
      <p>
        Studio needs a larger screen. Open this link in Chrome or Edge on your computer and connect this profile.
        {children && <> {children}</>}
      </p>
      {refused
        ? <input ref={link} type="text" readOnly aria-label="Link to Inscape" value={origin} />
        : <b>{host}</b>}
      <button type="button" className="studio-window-primary" onClick={copy}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
      </button>
      {refused && <p role="status">Select and copy this link.</p>}
    </div>
  );
}

// The one line above a Studio room that can be looked at, but not worked in.
export function StudioSmallScreenNotice() {
  return (
    <p role="status" className="visitor-notice">
      Studio works on a larger screen. Open it on a computer to make and edit your pages.
    </p>
  );
}
