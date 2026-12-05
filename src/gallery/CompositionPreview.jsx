import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import CompositionSources from './CompositionSources.jsx';
import CompositionOverview from './CompositionOverview.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import { hungDraft } from './hungDraft.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';
import './compositionPreview.css';

// The preview is the published Gallery itself, with this scape in it, so what
// you see here is what visitors will see: the wall, the floor, camera points
// and the information on glass.
export default function CompositionPreview({ entry: opened, snapshot, artist, onHang, onClose }) {
  const dialog = useRef(null);
  const [toolbarHost, setToolbarHost] = useState(null);
  const [view, setView] = useState({ layout: 'work' });
  const [cameraMemory] = useState(() => ({ cameras: new Map() }));
  // While hanging, the preview shows each move at once; the Studio keeps it.
  const [entry, setEntry] = useState(opened), [hanging, setHanging] = useState(false);
  const preview = useMemo(() => ({ ...entry, model: compositionOverviewModel(entry.draft) }), [entry]);
  const hang = (id, frame) => {
    if (!onHang(id, frame)) return;
    setEntry(current => ({ ...current, draft: hungDraft(current.draft, id, frame) }));
  };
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
            <ArrowLeft size={16} aria-hidden="true" />Back to editing
          </button>
        </div>
        <div className="visitor-toolbar-slot" ref={setToolbarHost} />
        {onHang && view.layout === 'work' && <div className="visitor-tools">
          <button type="button" className="studio-composition-preview-hang" aria-pressed={hanging} onClick={() => setHanging(value => !value)}>
            {hanging ? 'Done' : 'Hang works'}
          </button>
        </div>}
      </header>
      <CompositionSources snapshot={snapshot}>
        <CompositionOverview toolbarHost={toolbarHost} visitorHeader items={[preview]} previews={[preview]} selected={preview}
          model={preview.model} profile={artist ? { name: artist } : undefined} view={view} onViewChange={setView} cameraMemory={cameraMemory}
          onHang={hanging ? hang : undefined} />
      </CompositionSources>
    </div>
  </dialog>;
}

