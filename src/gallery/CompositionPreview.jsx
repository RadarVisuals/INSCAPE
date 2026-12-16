import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import CompositionSources from './CompositionSources.jsx';
import CompositionOverview from './CompositionOverview.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import ScapeRoom from '../profile/ScapeRoom.jsx';
import '../profile/visitorProfile.css';
import './compositionPreview.css';

// The preview is the published Gallery itself, with this scape in it, so what
// you see here is what visitors will see: camera points and the information
// on glass.
export default function CompositionPreview({ entry, snapshot, artist, framing, back = 'Back to editing', onClose }) {
  const dialog = useRef(null);
  const [toolbarHost, setToolbarHost] = useState(null);
  const [view, setView] = useState({ layout: 'work' });
  const [cameraMemory] = useState(() => ({ cameras: new Map() }));
  const preview = useMemo(() => ({ ...entry, model: compositionOverviewModel(entry.draft) }), [entry]);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return <dialog ref={dialog} className="studio-composition-preview" aria-label="Scape preview"
    onCancel={event => {
      event.preventDefault();
      if (event.target === event.currentTarget) onClose();
    }}>
    <div className="visitor-publication" data-section="works">
      <VisitorLightField />
      <header className="workspace-header visitor-header">
        <div className="visitor-navigation">
          <button type="button" className="studio-composition-preview-back" onClick={() => onClose()} autoFocus>
            <ArrowLeft size={16} aria-hidden="true" />{back}
          </button>
        </div>
        <div className="visitor-toolbar-slot" ref={setToolbarHost} />
      </header>
      <CompositionSources snapshot={snapshot}>
        {/* A bento scape opens as the room a visitor walks through, page by page. */}
        {entry.draft.cells?.length ? <main className="visitor-landing" data-room aria-label={entry.name}><ScapeRoom composition={entry.draft} /></main> : <CompositionOverview toolbarHost={toolbarHost} items={[preview]} selected={preview}
          model={preview.model} profile={artist ? { name: artist } : undefined} view={view} onViewChange={setView} cameraMemory={cameraMemory} framing={framing} />}
      </CompositionSources>
    </div>
  </dialog>;
}
