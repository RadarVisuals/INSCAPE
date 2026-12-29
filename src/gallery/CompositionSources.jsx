import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import CompositionPresentation from '../studio/composition/CompositionPresentation.jsx';
import { ArtworkPaused } from '../artwork/ArtworkPaused.js';
import { resolvePresentationDestination } from './presentationSources.js';
import { artworkEntry } from './artworkEntry.js';
import { artworkPlace, captureOverviewCanvas } from './workPlaces.js';
import useDeferredFocusReturn from '../ui/useDeferredFocusReturn.js';

const CompositionPreview = lazy(() => import('./CompositionPreview.jsx'));

const onScreen = node => {
  if (!node?.isConnected) return false;
  const { left, top, right, bottom, width, height } = node.getBoundingClientRect();
  return width > 0 && height > 0 && right > 0 && bottom > 0 && left < innerWidth && top < innerHeight;
};

// A scape tile as the place its scape travels from.
function tileOrigin(button) {
  const node = button.closest('.composition-cell-group')?.querySelector('.composition-scape-picture');
  const capture = model => {
    const place = captureOverviewCanvas(node, model, '');
    return place && { ...place, radius: parseFloat(getComputedStyle(node.closest('.composition-document-cell')).borderTopLeftRadius) || 0 };
  };
  // Only the scape leaves; the tile keeps its own ground.
  return node ? () => onScreen(node) && { node: node.firstElementChild, capture } : undefined;
}

// Opens a work or scape full screen from a page, and comes back to it.
export default function CompositionSources({ snapshot, artist, children }) {
  const [opened, setOpened] = useState(null);
  const trigger = useRef(null);
  const { restoreFocus } = useDeferredFocusReturn();
  const openSource = useCallback((link, button, grain) => {
    trigger.current = button;
    setOpened({ link, grain, origin: tileOrigin(button) });
  }, []);
  // `place` measures the work in its cell: see CompositionImage. `grain` is what
  // its maker laid over it there, and stays over it here.
  const openArtwork = useCallback(({ artwork, caption, media, live, node, place, grain }) => {
    trigger.current = document.activeElement;
    setOpened({ entry: artworkEntry(artwork, media, live, caption), grain,
      origin: () => onScreen(node) && { node, capture: (model, area) => artworkPlace(place(), model, '', area) } });
  }, []);
  const result = opened?.link && resolvePresentationDestination(snapshot, opened.link);
  const entry = opened?.entry || (result?.status === 'ready' ? result.entry : null);
  const close = () => { setOpened(null); restoreFocus(trigger.current); };
  return <CompositionPresentation snapshot={snapshot} onOpenSource={openSource} onOpenArtwork={openArtwork}>
    <ArtworkPaused.Provider value={Boolean(entry)}>{children}</ArtworkPaused.Provider>
    {entry && <Suspense fallback={null}><CompositionPreview key={entry.id} entry={entry} snapshot={snapshot} artist={artist} grain={opened.grain}
      cameraPointId={opened.link?.cameraPointId} over origin={opened.origin} back="Back" onClose={close} /></Suspense>}
    {opened && !entry && <p role="alert" className="visitor-notice"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }}>
      This linked work is unavailable. <button autoFocus type="button" onClick={close}>Close</button>
    </p>}
  </CompositionPresentation>;
}
