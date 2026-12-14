import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { PROFILE_TILE_SIZE, PICTURE_ZOOM, profileTileLayout, profilePicture } from './profileTileLayout.js';

const LOGO_PLACES = [
  { value: 'above', label: 'Above the name' },
  { value: 'beside', label: 'Beside the name' },
  { value: 'top-left', label: 'Top left corner' },
  { value: 'corner', label: 'Top right corner' },
  { value: 'bottom-left', label: 'Bottom left corner' },
  { value: 'bottom-right', label: 'Bottom right corner' },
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
const FOUNDER_LOOKS = [
  { value: 'ink', label: 'Ink' },
  { value: 'plasma', label: 'Plasma' },
  { value: 'lava', label: 'Lava' },
  { value: 'picture', label: 'Picture' },
];
const FOUNDER_COLOURS = [
  { value: 'picture', label: 'From picture' },
  { value: 'custom', label: 'Own' },
];
const LINES = [
  { key: 'role', label: 'Role' },
  { key: 'title', label: 'Title' },
  { key: 'aliases', label: 'Also known as' },
];

// Where the logo and text sit on the profile tile, how large they are, and
// which small lines show, and for a founder what moves under the card. A
// slider drag is one undo step.
export default function ProfileTileControls({ cell, store, disabled, founder = false, onChange }) {
  const layout = { founderLook: 'ink', founderStrength: 50, founderEdge: 50, founderTempo: 50, founderScale: 50,
    founderTwist: 50, founderColours: 'picture',
    founderAccent: '#7a2cff', founderSecond: '#2a0a4a', ...profileTileLayout(cell) };
  const set = change => onChange(change);
  const select = (label, key, options) => <div className="space-inspector-row"><span>{label}</span>
    <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label={`Profile tile ${label.toLowerCase()}`}
      value={layout[key]} options={options} disabled={disabled} onChange={value => set({ [key]: value })} /></div>;
  const slider = (label, key, min = PROFILE_TILE_SIZE.min, max = PROFILE_TILE_SIZE.max) =>
    <div className="space-inspector-row"><span>{label}</span>
    <input type="range" aria-label={`Profile tile ${label.toLowerCase()}`} disabled={disabled}
      min={min} max={max} step={5} value={layout[key]}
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
    {founder && <>
      {select('Founder background', 'founderLook', FOUNDER_LOOKS)}
      {select('Colours', 'founderColours', FOUNDER_COLOURS)}
      {layout.founderColours === 'custom' && <div className="space-inspector-row"><span>Own colours</span>
        <div className="space-inspector-fields">
          {[['founderAccent', 'Main colour'], ['founderSecond', 'Second colour']].map(([key, label]) =>
            <input key={key} type="color" aria-label={label} title={label} value={layout[key]} disabled={disabled}
              onFocus={() => store.beginHistoryGroup()} onBlur={() => store.endHistoryGroup()}
              onChange={event => set({ [key]: event.target.value })} />)}
        </div></div>}
      {slider('Background strength', 'founderStrength', 0, 100)}
      {slider('Edge light', 'founderEdge', 0, 100)}
      {slider('Tempo', 'founderTempo', 0, 100)}
      {slider('Scale', 'founderScale', 0, 100)}
      {slider('Turbulence', 'founderTwist', 0, 100)}
    </>}
  </div>;
}

const SHAPES = [
  { value: 'square', label: 'Fill the cell' },
  { value: 'round', label: 'Round' },
];

// The profile picture's crop: its shape, how far it is zoomed in, and which
// part stays in view. A slider drag is one undo step.
export function ProfilePictureControls({ cell, store, disabled, onChange }) {
  const picture = profilePicture(cell);
  const slider = (label, key, min, max) => <div className="space-inspector-row"><span>{label}</span>
    <input type="range" aria-label={`Profile picture ${label.toLowerCase()}`} disabled={disabled}
      min={min} max={max} step={1} value={picture[key]}
      onPointerDown={() => store.beginHistoryGroup()}
      onPointerUp={() => store.endHistoryGroup()}
      onBlur={() => store.endHistoryGroup()}
      onChange={event => onChange({ [key]: Number(event.target.value) })} /></div>;
  return <div className="profile-tile-controls">
    <div className="space-inspector-row"><span>Shape</span>
      <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Profile picture shape"
        value={picture.shape} options={SHAPES} disabled={disabled} onChange={shape => onChange({ shape })} /></div>
    {slider('Zoom', 'zoom', PICTURE_ZOOM.min, PICTURE_ZOOM.max)}
    {slider('Left – right', 'x', 0, 100)}
    {slider('Up – down', 'y', 0, 100)}
  </div>;
}
