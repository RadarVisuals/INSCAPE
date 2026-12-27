import { createContext, memo, useContext, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import CompositionOverviewPreview from '../../gallery/CompositionOverviewPreview.jsx';
import { compositionOverviewModel } from '../../gallery/compositionOverviewModel.js';
import { resolvePresentationSource } from '../../gallery/presentationSources.js';
import '../../gallery/compositionOverview.css';
import './compositionDocument.css';
import { canvasColor } from './scapeColors.js';
import { DOOR_PEEK, doorCrop, doorEdges } from './doorFraming.js';
import { inkOn } from '../../ui/colorContrast.js';
import { contentRegion, SCAPE_FILL } from './scapeFraming.js';
import { useCompositionPresentation } from './CompositionPresentation.jsx';
import { canHaveDoor, doorWork, doorWorks, usePageDoors, worksLabel } from '../../profile/doors.js';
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

// A folder as one of its works, with its name under it and, when it holds more,
// the edges of a stack behind it. The name lies on the colour of the tile, so it
// reads on any colour and over any work.
// Previews without a `label` size show the work alone; an empty folder has none.
// The size of that name, in pixels at the page's own size.
export const DOOR_NAME = 20;
export const doorSize = label => `min(${label}px, 10cqw)`;
function DoorPicture({ entry, work, view, color, label }) {
  const { name, draft } = entry;
  const framed = useMemo(() => work && { ...work, artwork: { ...work.artwork, crop: doorCrop(work, view) } }, [work, view]);
  const ground = color || canvasColor(draft), count = doorWorks(draft).length, edges = label > 0 ? doorEdges(count) : 0;
  return <div className="composition-door" data-door={entry.id}
    style={{ '--door-size': doorSize(label), '--door-peek': `${DOOR_PEEK}em`, '--door-edges': edges,
      ...(ground && { '--door-ground': ground, '--door-ink': inkOn(ground), '--door-veil': '100%' }) }}>
    {Array.from({ length: edges }, (_, index) => <span key={index} className="composition-door-edge" style={{ '--edge': index }} />)}
    <div className="composition-door-front">
      <span className="composition-door-ground" data-door-ground />
      {framed && <CompositionImage record={framed} decorative />}
      {label > 0 && <p className="composition-door-name">{name}{'\u00a0'}<ArrowRight aria-hidden="true" /><small>{worksLabel(count)}</small></p>}
    </div>
  </div>;
}

// Another scape in a cell: as a whole or, with a work chosen for the tile, as a door.
export default function ScapeTile({ link, view, color, work: chosen, label }) {
  const presentation = useCompositionPresentation();
  const depth = useContext(TileDepth);
  const { entry } = resolvePresentationSource(presentation?.snapshot, link.source);
  if (depth >= DEEPEST_TILE) return null;
  const work = entry && doorWork(entry.draft, chosen);
  if (!entry) return presentation?.snapshot?.loading ? null : <p className="composition-scape-missing">This scape is not available.</p>;
  return <TileDepth.Provider value={depth + 1}>
    <div className="composition-scape-tile" data-scape-tile={entry.id}>
      {work || chosen && canHaveDoor(entry.draft) ? <DoorPicture entry={entry} work={work} view={view} color={color} label={label} />
        : <ScapePicture entry={entry} view={chosen ? null : view} color={color} />}
    </div>
  </TileDepth.Provider>;
}

// The whole tile is the button that opens its scape, or goes through its door.
export function ScapeTileButton({ link, onOpen, style }) {
  const { entry } = resolvePresentationSource(useCompositionPresentation()?.snapshot, link.source);
  const doors = usePageDoors();
  if (!entry) return null;
  const goes = doors?.open && doors.doors.some(door => door.id === entry.id);
  return <button type="button" className="composition-cell-link composition-scape-open" style={style} data-goes-to={goes ? entry.id : undefined}
    aria-label={`${goes ? 'Go to' : 'Open'} ${entry.name}`} aria-haspopup={goes ? undefined : 'dialog'}
    onClick={event => goes ? doors.open(entry.id) : onOpen(link.source, event.currentTarget)} />;
}
