import { Grid3X3 } from 'lucide-react';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { useState } from 'react';
import { useEditorCells } from './EditorCellsContext.jsx';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionMemberAnchor } from './editorCellGeometry.js';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { paintedArtworkMedia, placedArtwork } from '../image/ImageArtwork.jsx';
import CellNumber from './CellNumber.jsx';

export function CellPositionButton({ cellId, memberIds, disabled }) {
  return <EditorToolbarPopover label={memberIds ? 'Position text in cell' : 'Position contents in cell'} disabled={disabled}
    trigger={<Grid3X3 aria-hidden="true" />}>
    <EditorCellPositionControls cellId={cellId} memberIds={memberIds} disabled={disabled} />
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
  if (ids[0].startsWith('text:')) return 'This text box fills the cell. Make it smaller to align it.';
  return composition.imageModules.find(item => item.id === ids[0])?.artwork?.crop
    ? 'This work fills the cell. Choose Fit to show all of it and align it.' : 'This work is as large as the cell.';
}

export default function EditorCellPositionControls({ cellId, memberIds, disabled, showPadding = true }) {
  const context = useEditorCells(), view = useSpaceView(), [error, setError] = useState('');
  const cell = context?.cells.find(item => item.id === cellId);
  if (!cell) return null;
  const ids = memberIds || cell.members, anchor = compositionMemberAnchor(cell, ids);
  const shared = anchor && anchor.members.length > ids.length;
  const blocked = disabled || !ids.length || !context.store.isCurrent() || !context.store.hasWriteAccess() || Object.keys(view.transforms).length > 0
    || ids.some(id => view.presentationTransforms?.[id])
    || ids.some(id => cell.lockedMembers?.includes(id));
  const fills = fillsCell(context.store.getComposition(), cell.id, ids);
  // Without the view's own layout: a second quick press comes before that is redrawn.
  const align = patch => {
    try {
      context.store.editBento('anchorMembers', [cell.id, ids, patch === null ? null : {
        alignX: anchor?.alignX || 'center', alignY: anchor?.alignY || 'center',
        paddingX: anchor?.paddingX || 0, paddingY: anchor?.paddingY || 0, ...patch,
      }], context.store.getGeneration());
      setError('');
    } catch (failure) { setError(failure.message); }
  };
  return <div className="space-inspector-placement" data-cell-position={cell.id}>
    <div className="space-inspector-placement-row">
      <div className="space-inspector-position-grid" role="group" aria-label="Position in cell">
        {['top', 'center', 'bottom'].flatMap(alignY => ['left', 'center', 'right'].map(alignX =>
          <button key={`${alignY}-${alignX}`} type="button" aria-label={`Position ${alignY === 'center' ? 'middle' : alignY} ${alignX}`}
            title={`Align ${alignY === 'center' ? 'middle' : alignY} ${alignX}; click again for free placement`} disabled={blocked || Boolean(fills)}
            aria-pressed={Boolean(anchor && !shared && anchor.alignX === alignX && anchor.alignY === alignY)}
            onClick={() => align(!shared && anchor?.alignX === alignX && anchor?.alignY === alignY ? null : { alignX, alignY })}><span /></button>))}
      </div>
      <div className="space-inspector-muted">{fills || 'Alignment'}</div>
    </div>
    {showPadding && <div className="space-inspector-row"><span>Padding</span><div className="space-inspector-fields">
      <CellNumber label="Cell horizontal padding" prefix="H" value={anchor?.paddingX || 0} disabled={blocked || !anchor || shared}
        title={!anchor ? 'Choose a position first' : shared ? 'Select the cell Contents tab to adjust group padding' : undefined} onChange={paddingX => align({ paddingX })} />
      <CellNumber label="Cell vertical padding" prefix="V" value={anchor?.paddingY || 0} disabled={blocked || !anchor || shared}
        title={!anchor ? 'Choose a position first' : shared ? 'Select the cell Contents tab to adjust group padding' : undefined} onChange={paddingY => align({ paddingY })} />
    </div></div>}
    {memberIds?.length === 1 && memberIds[0].startsWith('text:') && <label className="space-inspector-row">
      <span>Fit box to text</span><input type="checkbox" checked={Boolean(cell.fitText?.includes(memberIds[0]))} disabled={blocked}
        onChange={event => {
          try {
            context.store.editBento('fitText', [cell.id, memberIds[0], event.target.checked], context.store.getGeneration());
            setError('');
          } catch (failure) { setError(failure.message); }
        }} />
    </label>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
