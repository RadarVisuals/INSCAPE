import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DarkSurroundings } from '../studio/composition/CompositionPresentation.jsx';
import CompositionSources from './CompositionSources.jsx';
import WorkViewer, { cameraMemoryKey } from './WorkViewer.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';

// The viewer in a window of its own. Opened from a page (`over`) that page
// stays visible behind it, softened; from Studio the work stands on
// Inscape's own background, as in the Gallery.
export default function CompositionPreview({
  entry, snapshot, artist, grain, framing, cameraPointId, over = false, origin, back = 'Back to editing', onClose,
}) {
  const dialog = useRef(null);
  // A scape opened from a tile wears the grain of that tile, not its own as well.
  const tiled = grain !== undefined;
  const work = useMemo(() => entry.model ? entry
    : { ...entry, model: compositionOverviewModel(tiled ? { ...entry.draft, texture: null } : entry.draft) }, [entry, tiled]);
  const [cameras] = useState(() => new Map(cameraPointId
    ? [[cameraMemoryKey(work), { current: { fitTarget: cameraPointId, cameraPointId } }]] : []));
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="work-window" aria-label={over ? entry.name : 'Scape preview'}
    onClose={() => { if (!dialog.current?.open) onClose(); }}>
    <div className="visitor-publication" data-over={over || undefined}>
      {!over && <VisitorLightField />}
      <CompositionSources snapshot={snapshot} artist={artist}>
        <DarkSurroundings.Provider value={over}>
          <WorkViewer entry={work} artist={artist} grain={grain} cameras={cameras} framing={framing} origin={origin}
            over={over} back={back} onClose={onClose} />
        </DarkSurroundings.Provider>
      </CompositionSources>
    </div>
  </dialog>;
}
