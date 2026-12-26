import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { PICTURE_ZOOM, profilePicture } from './profileTileLayout.js';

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
