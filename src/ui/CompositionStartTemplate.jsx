import { COMPOSITION_STARTERS } from '../studio/composition/compositionStarters.js';

// What a new scape starts as: empty, a plain grid, or a ready-made template.
// The template sets the format; it can be changed later in the scape settings.
export default function CompositionStartTemplate({ value, onChange }) {
  return <label>Start from<select value={value} onChange={event => onChange(event.target.value)}>
    <option value="empty">Empty canvas</option>
    <option value="grid">Grid</option>
    {COMPOSITION_STARTERS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
  </select></label>;
}
