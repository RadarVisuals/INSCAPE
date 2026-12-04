import { CANVAS_START_SIZES } from '../studio/saving/domain/canvasArea.js';

const PRESETS = [
  ['landscape', 'Landscape'], ['portrait', 'Portrait'], ['square', 'Square'],
];

// The canvas size a new scape starts with. A preset fills in width and height;
// changing either number switches to a custom size.
export default function CompositionStartSize({ value, onChange }) {
  const preset = PRESETS.find(([id]) => CANVAS_START_SIZES[id].width === value.width && CANVAS_START_SIZES[id].height === value.height)?.[0] || 'custom';
  const number = key => event => onChange({ ...value, [key]: event.target.valueAsNumber });
  return <>
    <label>Canvas size<select value={preset} onChange={event => {
      if (event.target.value !== 'custom') onChange({ ...CANVAS_START_SIZES[event.target.value] });
    }}>
      {PRESETS.map(([id, label]) => <option key={id} value={id}>{label} · {CANVAS_START_SIZES[id].width} × {CANVAS_START_SIZES[id].height}</option>)}
      <option value="custom">Custom size</option>
    </select></label>
    <div className="composition-start-size">
      <label>Width<input type="number" min="1" max="16384" step="1" required value={Number.isFinite(value.width) ? value.width : ''} onChange={number('width')} /></label>
      <label>Height<input type="number" min="1" max="16384" step="1" required value={Number.isFinite(value.height) ? value.height : ''} onChange={number('height')} /></label>
    </div>
  </>;
}
