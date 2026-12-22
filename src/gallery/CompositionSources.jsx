import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import CompositionPresentation from '../studio/composition/CompositionPresentation.jsx';
import { resolvePresentationDestination } from './presentationSources.js';
import useDeferredFocusReturn from '../ui/useDeferredFocusReturn.js';

const CompositionPreview = lazy(() => import('./CompositionPreview.jsx'));

// Opens a scape full screen from a tile or link on a page, and comes back to it.
export default function CompositionSources({ snapshot, artist, children }) {
  const [link, setLink] = useState(null);
  const trigger = useRef(null);
  const { restoreFocus } = useDeferredFocusReturn();
  const result = link && resolvePresentationDestination(snapshot, link);
  const target = result?.status === 'ready' ? result.entry : null;
  const openSource = useCallback((ref, button) => { trigger.current = button; setLink(ref); }, []);
  const close = () => { setLink(null); restoreFocus(trigger.current); };
  return <CompositionPresentation snapshot={snapshot} onOpenSource={openSource}>
    {children}
    {target && <Suspense fallback={null}><CompositionPreview key={target.id} entry={target} snapshot={snapshot}
      artist={artist} cameraPointId={link.cameraPointId} alone back="Back" onClose={close} /></Suspense>}
    {link && !target && <p role="alert" className="visitor-notice"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }}>
      This linked work is unavailable. <button autoFocus type="button" onClick={close}>Close</button>
    </p>}
  </CompositionPresentation>;
}
