import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Minimize2, RotateCw } from 'lucide-react';
import ReceptionProfile from '../../src/reception/ReceptionProfile.jsx';
import { createAddressQrImage } from '../../src/public/identity/addressQr.js';
import { getOfficialProfileUrl } from '../../src/profileIdentity/domain/profileIdentity.js';

export function publicationStatus(result) {
  const labels = { RESOLVED: 'Published document verified', LOADING: 'Checking the published document…',
    STALE: 'Previously verified · checking current revision', UNAVAILABLE: 'No published document',
    INVALID: 'Document verification failed', ERROR: 'Publication service unavailable' };
  if (result.status === 'STALE' && !result.busy) return 'Previously verified · current revision unavailable';
  return labels[result.status] || 'Publication unavailable';
}

export default function ProfileCard({ address, persona, result, open, onClose, pill, retry }) {
  const [back, setBack] = useState(false);
  const card = useRef(null), layer = useRef(null), flip = useRef(null);
  const qr = useMemo(() => createAddressQrImage(address), [address]);
  useLayoutEffect(() => {
    const measure = () => {
      const rect = pill.current.getBoundingClientRect();
      layer.current.style.setProperty('--to-x', (rect.left + rect.width / 2 - innerWidth / 2) + 'px');
      layer.current.style.setProperty('--to-y', (rect.top + rect.height / 2 - innerHeight / 2) + 'px');
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pill.current); window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [pill]);
  useLayoutEffect(() => { if (open) flip.current.focus({ preventScroll: true }); }, [open]);
  return <div ref={layer} className="space-card-layer" data-open={open} inert={open ? undefined : ''}
    onClick={event => { if (event.target === layer.current) onClose(); }}>
    <section ref={card} className="space-card" role="dialog" aria-modal="true" aria-label="Profile card">
      <div className="space-card-body" data-back={back}>
        <div className="space-face space-front" inert={back ? '' : undefined}>
          <ReceptionProfile model={persona} />
          {persona.profile.description && <p className="space-bio">{persona.profile.description}</p>}
        </div>
        <div className="space-face space-back" inert={back ? undefined : ''}>
          <img src={qr} alt="Universal Profile address QR code" width="106" height="106" />
          <div><a href={getOfficialProfileUrl(address)} target="_blank" rel="noreferrer">Universal Profile ↗</a>
            <code>{address}</code><p role="status">{publicationStatus(result)}</p>
            {result.errorCode && <small>{result.errorCode}</small>}
            {!result.busy && result.status !== 'RESOLVED' && <button onClick={retry}>Retry</button>}
          </div>
        </div>
      </div>
      <footer><button ref={flip} aria-pressed={back} onClick={() => setBack(!back)}><RotateCw size={15} />{back ? 'Identity' : 'Web3'}</button>
        <button onClick={onClose} aria-label="Minimize profile card" title="Enter space (Esc)"><Minimize2 size={17} /></button></footer>
    </section>
  </div>;
}
