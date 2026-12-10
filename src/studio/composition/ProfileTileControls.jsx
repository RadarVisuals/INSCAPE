import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { PROFILE_TILE_SIZE, profileTileLayout } from './profileTileLayout.js';

const LOGO_PLACES = [
  { value: 'above', label: 'Above the name' },
  { value: 'beside', label: 'Beside the name' },
  { value: 'corner', label: 'Tile corner' },
  { value: 'hidden', label: 'Hidden' },
];
const VERTICAL = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Middle' },
  { value: 'bottom', label: 'Bottom' },
];
const HORIZONTAL = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centred' },
];
const LINES = [
  { key: 'role', label: 'Role' },
  { key: 'title', label: 'Title' },
  { key: 'aliases', label: 'Also known as' },
];

// Where the logo and text sit on the profile tile, how large they are, and
// which small lines show. A slider drag is one undo step.
export default function ProfileTileControls({ cell, store, disabled, onChange }) {
  const layout = profileTileLayout(cell);
  const set = change => onChange(change);
  const select = (label, key, options) => <div className="space-inspector-row"><span>{label}</span>
    <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label={`Profile tile ${label.toLowerCase()}`}
      value={layout[key]} options={options} disabled={disabled} onChange={value => set({ [key]: value })} /></div>;
  const slider = (label, key) => <div className="space-inspector-row"><span>{label}</span>
    <input type="range" aria-label={`Profile tile ${label.toLowerCase()}`} disabled={disabled}
      min={PROFILE_TILE_SIZE.min} max={PROFILE_TILE_SIZE.max} step={5} value={layout[key]}
      onPointerDown={() => store.beginHistoryGroup()}
      onPointerUp={() => store.endHistoryGroup()}
      onBlur={() => store.endHistoryGroup()}
      onChange={event => set({ [key]: Number(event.target.value) })} /></div>;
  return <div className="profile-tile-controls">
    {select('Logo', 'logo', LOGO_PLACES)}
    {layout.logo !== 'hidden' && slider('Logo size', 'logoSize')}
    {slider('Name size', 'nameSize')}
    {slider('Text size', 'textSize')}
    {LINES.map(line => <label key={line.key} className="space-inspector-check">
      <input type="checkbox" checked={layout[line.key]} disabled={disabled}
        onChange={event => set({ [line.key]: event.target.checked })} />Show {line.label.toLowerCase()}</label>)}
    {select('Text', 'alignY', VERTICAL)}
    {select('Align', 'alignX', HORIZONTAL)}
  </div>;
}
