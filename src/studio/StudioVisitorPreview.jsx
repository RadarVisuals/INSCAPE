import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';

// "View as visitor" for the landing: the Profile page as published, or as it
// will look once this device's draft is published.
export default function StudioVisitorPreview({ snapshot, entry, published, onClose }) {
  const back = useRef(null);
  useEffect(() => { back.current?.focus(); }, []);
  return createPortal(<div className="studio-visitor-preview visitor-publication" data-section="profile" role="dialog" aria-modal="true"
    aria-label="Your Profile page as visitors see it"
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
    <VisitorLightField />
    <div className="studio-visitor-bar">
      <button ref={back} type="button" className="studio-quiet-button" onClick={onClose}>
        <ArrowLeft size={14} aria-hidden="true" /> Back to Scapes</button>
      <span>{published ? 'Your Profile page as visitors see it now.' : 'Your Profile page as visitors will see it once you publish.'}</span>
    </div>
    <div className="studio-visitor-scroll"><VisitorLanding snapshot={snapshot} entry={entry} /></div>
  </div>, document.body);
}
