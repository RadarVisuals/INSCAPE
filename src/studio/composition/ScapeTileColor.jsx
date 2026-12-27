import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import CommittedColourControls from '../colour/CommittedColourControls.jsx';
import InspectorColourControls from '../colour/InspectorColourControls.jsx';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import { useEditorCells } from './EditorCellsContext.jsx';
import { canvasColor } from './scapeColors.js';

// Without a colour a tile stands on that of the page.
const pageColor = () => getComputedStyle(document.documentElement).getPropertyValue('--interface-environment').trim();

// The colour around the works of a scape or folder on this tile only; until one
// is chosen, its own. `change` saves a colour, or null for the scape's own.
export default function ScapeTileColor({ cell, disabled, change, inspector = false }) {
  const { store, previewTileColor } = useEditorCells();
  useInterfaceTheme();
  const scape = store.readComposition(cellScape(store.getComposition(), cell).source.compositionId)?.draft;
  const color = cell.scapeColor || canvasColor(scape) || pageColor();
  const controls = { color, disabled, scopeKey: `scape-tile:${cell.id}`, getVersion: store.getGeneration,
    onPreview: patch => previewTileColor(cell.id, patch?.color), onChange: patch => { if (patch.color) change(patch.color); } };
  const reset = cell.scapeColor && <button type="button" className="workflow-tactile-control scape-tile-color-reset" disabled={disabled}
    onClick={() => change(null)}>Same as {cell.scapeWork ? 'folder' : 'scape'}</button>;
  if (inspector) return <><InspectorColourControls label="Tile color" {...controls} />{reset}</>;
  return <EditorToolbarPopover label="Tile color" className="shape-fill-button" disabled={disabled}
    trigger={<span style={{ backgroundColor: color }} aria-hidden="true" />}>
    <strong>Tile color</strong><CommittedColourControls {...controls} variant="inspector" />{reset}
  </EditorToolbarPopover>;
}
