import { createContext, memo, useContext, useMemo } from 'react';
import CompositionOverviewPreview from '../../gallery/CompositionOverviewPreview.jsx';
import { compositionOverviewModel } from '../../gallery/compositionOverviewModel.js';
import { resolvePresentationSource } from '../../gallery/presentationSources.js';
import '../../gallery/compositionOverview.css';
import './compositionDocument.css';
import { canvasColor } from './scapeColors.js';
import { contentRegion, SCAPE_FILL } from './scapeFraming.js';
import { useCompositionPresentation } from './CompositionPresentation.jsx';
import { doorWork, doorWorks, isDoor, usePageDoors, worksLabel } from '../../profile/doors.js';
import { CompositionImage } from './CompositionImage.jsx';

// A scape on a tile can show tiles itself. Two deep is as far as the eye
// reads; stopping there also keeps a page of pages light.
const DEEPEST_TILE = 2;
const TileDepth = createContext(0);

// Everything on a scape, or the region its maker framed. Around it goes on the
// scape itself and, beyond its canvas, the scape's own colour, or the tile's.
// The grain is the tile's, so it is even with the tiles beside it.
export const ScapePicture = memo(function ScapePicture({ entry, view, color }) {
  const { name } = entry;
  const draft = useMemo(() => ({ ...entry.draft, texture: null, ...(color && { backgroundColor: color, bentoColor: null }) }), [entry.draft, color]);
  const model = useMemo(() => compositionOverviewModel(draft), [draft]);
  const whole = useMemo(() => contentRegion(model), [model]);
  const fill = view === SCAPE_FILL;
  return <div className="composition-scape-picture" style={{ background: canvasColor(draft) || undefined }}>
    <CompositionOverviewPreview model={model} name={name} region={fill || !view ? whole : view} thumbnail framed fill={fill} sidePreview />
  </div>;
});

// The scape behind a door as one work that covers the tile, with the scape's
// name under it. Previews without a `label` size show the work alone.
// The size of that name, in pixels at the page's own size.
export const DOOR_NAME = 20;
const MIDDLE = Object.freeze({ x: .5, y: .5, zoom: 1 });
function DoorPicture({ entry, chosen, label }) {
  const { name, draft } = entry;
  const work = useMemo(() => {
    const record = doorWork(draft, chosen);
    if (!record) return null;
    const crop = record.artwork.crop || MIDDLE;
    return { ...record, artwork: { ...record.artwork, crop: { ...crop, zoom: Math.max(1, crop.zoom) } } };
  }, [draft, chosen]);
  return <div className="composition-door" data-door={entry.id} style={{ background: canvasColor(draft) || undefined }}>
    {work && <CompositionImage record={work} decorative />}
    {label > 0 && <p className="composition-door-name" style={{ fontSize: `min(${label}px, 10cqw)` }}>{name}<small>{worksLabel(doorWorks(draft).length)}</small></p>}
  </div>;
}

// Another scape in a cell: as a whole, or as a door when it holds the profile card.
export default function ScapeTile({ link, view, color, work, label }) {
  const presentation = useCompositionPresentation();
  const depth = useContext(TileDepth);
  const { entry } = resolvePresentationSource(presentation?.snapshot, link.source);
  if (depth >= DEEPEST_TILE) return null;
  if (!entry) return presentation?.snapshot?.loading ? null : <p className="composition-scape-missing">This scape is not available.</p>;
  return <TileDepth.Provider value={depth + 1}>
    <div className="composition-scape-tile" data-scape-tile={entry.id}>
      {isDoor(entry.draft) ? <DoorPicture entry={entry} chosen={work} label={label} />
        : <ScapePicture entry={entry} view={view} color={color} />}
    </div>
  </TileDepth.Provider>;
}

// The whole tile is the button that opens its scape, or goes through its door.
export function ScapeTileButton({ link, onOpen, style }) {
  const { entry } = resolvePresentationSource(useCompositionPresentation()?.snapshot, link.source);
  const doors = usePageDoors();
  if (!entry) return null;
  const goes = doors?.open && doors.doors.some(door => door.id === entry.id);
  return <button type="button" className="composition-cell-link composition-scape-open" style={style}
    aria-label={`${goes ? 'Go to' : 'Open'} ${entry.name}`} aria-haspopup={goes ? undefined : 'dialog'}
    onClick={event => goes ? doors.open(entry.id) : onOpen(link.source, event.currentTarget)} />;
}
