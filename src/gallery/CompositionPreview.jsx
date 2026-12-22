import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import CompositionSources from './CompositionSources.jsx';
import CompositionOverview from './CompositionOverview.jsx';
import { cameraMemoryKey } from './CompositionIndex.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';
import './compositionPreview.css';

// The preview is the published Gallery itself, with this scape in it, so what
// you see here is what visitors will see: camera points and the information
// on glass. `alone`: opened from a page, without the Gallery's grid around it.
export default function CompositionPreview({
  entry, snapshot, artist, framing, cameraPointId, alone = false, back = 'Back to editing', onClose,
}) {
  const dialog = useRef(null);
  const [toolbarHost, setToolbarHost] = useState(null);
  const [view, setView] = useState({ layout: 'work' });
  const preview = useMemo(() => ({ ...entry, model: compositionOverviewModel(entry.draft) }), [entry]);
  const [cameraMemory] = useState(() => ({ cameras: new Map(cameraPointId
    ? [[cameraMemoryKey(preview, preview.model), { current: { fitTarget: cameraPointId, cameraPointId } }]] : []) }));
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return <dialog ref={dialog} className="studio-composition-preview" aria-label={alone ? entry.name : 'Scape preview'}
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
      <CompositionSources snapshot={snapshot} artist={artist}>
        <CompositionOverview toolbarHost={alone ? null : toolbarHost} items={[preview]} selected={preview}
          model={preview.model} profile={artist ? { name: artist } : undefined}
          view={view} onViewChange={setView} cameraMemory={cameraMemory} framing={framing} />
      </CompositionSources>
    </div>
  </dialog>;
}
