import { Grid3X3 } from 'lucide-react';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { useState } from 'react';
import { useEditorCells } from './EditorCellsContext.jsx';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionMemberAnchor } from './editorCellGeometry.js';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { paintedArtworkMedia, placedArtwork } from '../image/ImageArtwork.jsx';
import CellNumber from './CellNumber.jsx';
import { textsPerSlide } from './compositionTextFit.js';

// Text on the very edge of its cell is hard to read, so it starts this far from it.
const TEXT_PADDING = 24;
const ownAnchor = (cell, ids) => {
  const anchor = compositionMemberAnchor(cell, ids);
  return anchor?.members.length === ids.length ? anchor : null;
};
const samePlace = (one, other) => ['alignX', 'alignY', 'paddingX', 'paddingY'].every(key => one[key] === other[key]);

export function CellPositionButton({ cellId, memberIds, disabled }) {
  return <EditorToolbarPopover label={memberIds ? 'Position text in cell' : 'Position contents in cell'} disabled={disabled}
    trigger={<Grid3X3 aria-hidden="true" />}>
    <EditorCellPositionControls cellId={cellId} memberIds={memberIds} disabled={disabled} />
  </EditorToolbarPopover>;
}

export function TextAlignButton({ cellIds, disabled }) {
  return <EditorToolbarPopover label="Align the text in these cells" disabled={disabled} trigger={<><Grid3X3 aria-hidden="true" />Align text</>}>
    <TextAlignControls cellIds={cellIds} disabled={disabled} />
  </EditorToolbarPopover>;
}

// A single picture is aligned inside its frame, so what is painted counts there.
function shownFrame(composition, id, alone) {
  const frame = compositionModuleWindow(composition, id);
  const artwork = frame && alone && composition.imageModules.find(item => item.id === id)?.artwork;
  return artwork ? placedArtwork(artwork, paintedArtworkMedia(artwork), frame).fitted : frame;
}

// Works as large as their cell have nowhere to move to. Returns why, or nothing.
function fillsCell(composition, cellId, ids) {
  const room = compositionModuleWindow(composition, cellId);
  const frames = ids.map(id => shownFrame(composition, id, ids.length === 1)).filter(Boolean);
  if (!room || !frames.length) return null;
  const left = Math.min(...frames.map(frame => frame.left)), top = Math.min(...frames.map(frame => frame.top));
  const right = Math.max(...frames.map(frame => frame.left + frame.width)), bottom = Math.max(...frames.map(frame => frame.top + frame.height));
  if (right - left < room.width - 1 || bottom - top < room.height - 1) return null;
  if (ids.length > 1) return 'These works fill the cell. Select one to fit or align it.';
  return composition.imageModules.find(item => item.id === ids[0])?.artwork?.crop
    ? 'This work fills the cell. Choose Fit to show all of it and align it.' : 'This work is as large as the cell.';
}

// The nine places in a cell, and the room kept from its edges. `placement` is null
// while the contents stand free, or stand in different places.
function AlignmentBox({ placement, padding = 0, disabled, note, paddingNote, onAlign }) {
  const paddingX = placement?.paddingX ?? padding, paddingY = placement?.paddingY ?? padding;
  const change = patch => onAlign({ alignX: placement?.alignX || 'center', alignY: placement?.alignY || 'center', paddingX, paddingY, ...patch });
  const fixed = disabled || !placement, title = placement ? undefined : paddingNote || 'Choose a position first';
  return <>
    <div className="space-inspector-placement-row">
      <div className="space-inspector-position-grid" role="group" aria-label="Position in cell">
        {['top', 'center', 'bottom'].flatMap(alignY => ['left', 'center', 'right'].map(alignX => {
          const name = `${alignY === 'center' ? 'middle' : alignY} ${alignX}`;
          const chosen = placement?.alignX === alignX && placement?.alignY === alignY;
          return <button key={name} type="button" aria-label={`Position ${name}`} title={`Align ${name}; click again for free placement`}
            disabled={disabled} aria-pressed={chosen} onClick={() => chosen ? onAlign(null) : change({ alignX, alignY })}><span /></button>;
        }))}
      </div>
      <div className="space-inspector-muted">{note || 'Alignment'}</div>
    </div>
    <div className="space-inspector-row"><span>Padding</span><div className="space-inspector-fields">
      <CellNumber label="Cell horizontal padding" prefix="H" value={paddingX} disabled={fixed} title={title}
        onChange={value => change({ paddingX: value })} />
      <CellNumber label="Cell vertical padding" prefix="V" value={paddingY} disabled={fixed} title={title}
        onChange={value => change({ paddingY: value })} />
    </div></div>
  </>;
}

function usePlacementEdit() {
  const context = useEditorCells(), [error, setError] = useState('');
  // Without the view's own layout: a second quick press comes before that is redrawn.
  const edit = (action, args) => {
    try { context.store.editBento(action, args, context.store.getGeneration()); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  return [edit, error];
}

function placementBlocked({ store }, view, cells, ids) {
  return !ids.length || !store.isCurrent() || !store.hasWriteAccess() || Object.keys(view.transforms).length > 0
    || ids.some(id => view.presentationTransforms?.[id] || cells.some(cell => cell.lockedMembers?.includes(id)));
}

// One place for the texts of one cell or of several, so they line up with each other.
export function TextAlignControls({ cellIds, memberIds, disabled }) {
  const context = useEditorCells(), view = useSpaceView(), [edit, error] = usePlacementEdit();
  const cells = context.cells.filter(cell => cellIds.includes(cell.id));
  const texts = cells.flatMap(cell => textsPerSlide(cell, memberIds).map(ids => ({ ids, anchor: ownAnchor(cell, ids) })));
  const [first] = texts, ids = texts.flatMap(text => text.ids);
  const placement = first?.anchor && texts.every(({ anchor }) => anchor && samePlace(anchor, first.anchor)) ? first.anchor : null;
  const blocked = disabled || placementBlocked(context, view, cells, ids);
  const withText = cells.filter(cell => textsPerSlide(cell, memberIds).length);
  const only = memberIds?.length === 1 && cells[0];
  return <div className="space-inspector-placement" data-cell-position={cellIds.join(' ')}>
    <AlignmentBox placement={placement} padding={TEXT_PADDING} disabled={blocked}
      note={withText.length > 1 ? `Text in ${withText.length} cells` : undefined}
      onAlign={next => edit('alignTexts', [withText.map(cell => cell.id), next, ids])} />
    {only && <label className="space-inspector-row">
      <span>Fit box to text</span><input type="checkbox" checked={Boolean(only.fitText?.includes(memberIds[0]))} disabled={blocked}
        onChange={event => edit('fitText', [only.id, memberIds[0], event.target.checked])} />
    </label>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function ContentsAlignControls({ cell, ids, disabled }) {
  const context = useEditorCells(), view = useSpaceView(), [edit, error] = usePlacementEdit();
  const shared = compositionMemberAnchor(cell, ids) && !ownAnchor(cell, ids);
  const fills = fillsCell(context.store.getComposition(), cell.id, ids);
  return <div className="space-inspector-placement" data-cell-position={cell.id}>
    <AlignmentBox placement={ownAnchor(cell, ids)} disabled={disabled || Boolean(fills) || placementBlocked(context, view, [cell], ids)}
      note={fills} paddingNote={shared ? 'Select the cell Contents tab to adjust group padding' : undefined}
      onAlign={next => edit('anchorMembers', [cell.id, ids, next])} />
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function EditorCellPositionControls({ cellId, memberIds, disabled }) {
  const cell = useEditorCells()?.cells.find(item => item.id === cellId);
  if (!cell) return null;
  const ids = memberIds || cell.members;
  return ids.length && ids.every(id => id.startsWith('text:'))
    ? <TextAlignControls cellIds={[cellId]} memberIds={ids} disabled={disabled} />
    : <ContentsAlignControls cell={cell} ids={ids} disabled={disabled} />;
}
