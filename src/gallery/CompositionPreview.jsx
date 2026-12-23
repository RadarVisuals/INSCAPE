import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import CompositionSources from './CompositionSources.jsx';
import WorkViewer, { cameraMemoryKey } from './WorkViewer.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import { profileTileInk } from '../studio/composition/profileTileInk.js';
import '../profile/visitorProfile.css';

// The viewer in a window of its own. Opened from a page (`over`) that page
// stays visible behind it, in its own colour; from Studio the work stands on
// Inscape's own background, as in the Gallery.
export default function CompositionPreview({
  entry, snapshot, artist, framing, cameraPointId, over = false, origin, page, back = 'Back to editing', onClose,
}) {
  const dialog = useRef(null);
  const work = useMemo(() => entry.model ? entry : { ...entry, model: compositionOverviewModel(entry.draft) }, [entry]);
  const [cameras] = useState(() => new Map(cameraPointId
    ? [[cameraMemoryKey(work), { current: { fitTarget: cameraPointId, cameraPointId } }]] : []));
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const ink = over && page && profileTileInk(null, page);
  const colours = ink ? { '--work-page': page, '--spread-heading': ink, '--spread-body': ink,
    '--spread-muted': `color-mix(in srgb, ${ink} 78%, ${page})` } : undefined;
  return <dialog ref={dialog} className="work-window" aria-label={over ? entry.name : 'Scape preview'}
    onClose={() => { if (!dialog.current?.open) onClose(); }}>
    <div className="visitor-publication" data-over={over || undefined} style={colours}>
      {!over && <VisitorLightField />}
      <CompositionSources snapshot={snapshot} artist={artist} page={page}>
        <WorkViewer entry={work} artist={artist} cameras={cameras} framing={framing} origin={origin} over={over} back={back} onClose={onClose} />
      </CompositionSources>
    </div>
  </dialog>;
}
