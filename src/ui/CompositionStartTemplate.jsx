import { startersFor } from '../studio/composition/compositionStarters.js';
import StarterSketch, { StarterMark } from '../studio/composition/StarterSketch.jsx';
import './compositionStartTemplate.css';

const cell = (column, row, columns, rows) => [column, row, columns, rows, 'empty'];
const PLAIN = { width: 1920, height: 1080, gap: 48, padding: 16 };
const STARTS = [
  { ...PLAIN, id: 'empty', label: 'Empty canvas', description: 'No cells: place works anywhere.',
    cells: [[0, 0, 12, 8, 'open']] },
  { ...PLAIN, id: 'grid', label: 'Grid', description: 'Plain cells to divide yourself.',
    cells: [cell(0, 0, 5, 3), cell(5, 0, 7, 3), cell(0, 3, 3, 5), cell(3, 3, 4, 5), cell(7, 3, 5, 5)] },
  ...startersFor(false),
];

// What a new scape starts as: empty, a plain grid, or a ready-made template.
// The template sets the format; it can be changed later in the scape settings.
export default function CompositionStartTemplate({ value, onChange }) {
  const chosen = STARTS.find(start => start.id === value);
  return <fieldset className="composition-starts">
    <legend>Start from</legend>
    <div>{STARTS.map(start => <label key={start.id}>
      <input type="radio" name="composition-start" value={start.id} checked={start.id === value}
        onChange={() => onChange(start.id)} />
      <StarterSketch starter={start} /><span>{start.label}</span><StarterMark starter={start} />
    </label>)}</div>
    <p>{chosen.description}</p>
  </fieldset>;
}
