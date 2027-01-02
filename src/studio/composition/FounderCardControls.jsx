import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { FOUNDER_PAIR } from './cardGround.js';
import { showsFounderCard, showsFounderMark, shownFounderLook } from './profileTileLayout.js';

const FOUNDER_LOOKS = [
  { value: 'ink', label: 'Ink' },
  { value: 'plasma', label: 'Plasma' },
  { value: 'lava', label: 'Lava' },
  { value: 'picture', label: 'Picture' },
  { value: 'gradient', label: 'Gradient' },
];
const FOUNDER_COLOURS = [
  { value: 'picture', label: 'From picture' },
  { value: 'custom', label: 'Own' },
];
// A founder's emblem, and what moves under their card. A slider drag is one
// undo step. It begins once more on focus: a colour field left for the slider
// ends its own step just after the press.
export default function FounderCardControls({ layout: chosen, store, disabled, emblem, onChange }) {
  const layout = { founderLook: 'ink', founderStrength: 50, founderTempo: 50, founderColours: 'picture',
    ...FOUNDER_PAIR, ...chosen, founderLook: shownFounderLook(chosen?.founderLook) };
  const set = change => onChange(change);
  // The gradient is only its two colours.
  const gradient = layout.founderLook === 'gradient';
  const ownColours = [['founderAccent', 'Main colour'], ['founderSecond', 'Second colour']];
  const select = (label, key, options) => <div className="space-inspector-row"><span>{label}</span>
    <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label={`Profile tile ${label.toLowerCase()}`}
      value={layout[key]} options={options} disabled={disabled} onChange={value => set({ [key]: value })} /></div>;
  const slider = (label, key) =>
    <div className="space-inspector-row"><span>{label}</span>
    <input type="range" aria-label={`Profile tile ${label.toLowerCase()}`} disabled={disabled}
      min={0} max={100} step={5} value={layout[key]}
      onPointerDown={() => store.beginHistoryGroup()}
      onFocus={() => store.beginHistoryGroup()}
      onPointerUp={() => store.endHistoryGroup()}
      onBlur={() => store.endHistoryGroup()}
      onChange={event => set({ [key]: Number(event.target.value) })} /></div>;
  return <>
    {emblem && <label className="space-inspector-check">
      <input type="checkbox" checked={showsFounderMark(layout)} disabled={disabled}
        onChange={event => set({ founderMark: event.target.checked })} />Founder emblem</label>}
    <label className="space-inspector-check">
      <input type="checkbox" checked={showsFounderCard(layout)} disabled={disabled}
        onChange={event => set({ founderCard: event.target.checked })} />Founder background</label>
    {showsFounderCard(layout) && <>
      {select('Background', 'founderLook', FOUNDER_LOOKS)}
      {select('Colours', 'founderColours', FOUNDER_COLOURS)}
      {layout.founderColours === 'custom' && <div className="space-inspector-row"><span>Own colours</span>
        <div className="space-inspector-fields">
          {ownColours.map(([key, label]) =>
            <input key={key} type="color" aria-label={label} title={label} value={layout[key]} disabled={disabled}
              onFocus={() => store.beginHistoryGroup()} onBlur={() => store.endHistoryGroup()}
              onChange={event => set({ [key]: event.target.value })} />)}
        </div></div>}
      {!gradient && slider('Background strength', 'founderStrength')}
      {!gradient && slider('Tempo', 'founderTempo')}
    </>}
  </>;
}
