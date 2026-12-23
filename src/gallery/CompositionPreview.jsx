import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import CompositionSources from './CompositionSources.jsx';
import WorkViewer, { cameraMemoryKey } from './WorkViewer.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
import '../profile/visitorProfile.css';

// The viewer in a window of its own. Opened from a page (`over`) that page
// stays visible behind it, softened; from Studio the work stands on
// Inscape's own background, as in the Gallery.
export default function CompositionPreview({
  entry, snapshot, artist, texture, framing, cameraPointId, over = false, origin, back = 'Back to editing', onClose,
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
  // The window lies above the grain of the page, so it carries that grain
  // itself, starting where it starts on the page (see workViewer.css).
  useLayoutEffect(() => {
    const page = over && document.querySelector('.visitor-landing > .page-texture');
    if (!page) return undefined;
    const align = () => {
      const { left, top } = page.getBoundingClientRect();
      dialog.current.style.setProperty('--page-texture-origin', `${left}px ${top}px`);
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(page);
    return () => observer.disconnect();
  }, [over]);
  return <dialog ref={dialog} className="work-window" aria-label={over ? entry.name : 'Scape preview'}
    onClose={() => { if (!dialog.current?.open) onClose(); }}>
    <div className="visitor-publication" data-over={over || undefined}>
      {!over && <VisitorLightField />}
      <CompositionSources snapshot={snapshot} artist={artist} texture={texture}>
        <WorkViewer entry={work} artist={artist} cameras={cameras} framing={framing} origin={origin} over={over} back={back} onClose={onClose} />
      </CompositionSources>
    </div>
    {over && <PageTexture texture={texture} />}
  </dialog>;
}
