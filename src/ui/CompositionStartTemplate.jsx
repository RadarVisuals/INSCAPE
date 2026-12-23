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

const PLACES = [
  { id: 'profile', label: 'Your Profile page', description: 'The grid visitors see first.' },
  { id: 'scape', label: 'A separate scape', description: 'A work of its own, for your Gallery.' },
];
const asksPlace = start => start === 'grid';
export const isForProfilePage = (start, place) => asksPlace(start) && place === 'profile';

// What a new scape starts as: empty, a plain grid, or a ready-made template.
// The template sets the format; it can be changed later in the scape settings.
// A plain grid looks just like a Profile page, so with `onPlace` it asks which
// of the two the maker means.
export default function CompositionStartTemplate({ value, onChange, place, onPlace, hasProfilePage }) {
  const chosen = STARTS.find(start => start.id === value);
  return <fieldset className="composition-starts">
    <legend>Start from</legend>
    <div>{STARTS.map(start => <label key={start.id}>
      <input type="radio" name="composition-start" value={start.id} checked={start.id === value}
        onChange={() => onChange(start.id)} />
      <StarterSketch starter={start} /><span>{start.label}</span><StarterMark starter={start} />
    </label>)}</div>
    <p>{chosen.description}</p>
    {asksPlace(value) && onPlace && <fieldset className="composition-place">
      <legend>What is this grid for?</legend>
      {PLACES.map(item => <label key={item.id}>
        <input type="radio" name="composition-place" value={item.id} required checked={item.id === place}
          onChange={() => onPlace(item.id)} />
        <span><strong>{item.label}</strong>{item.id === 'profile' && hasProfilePage ? 'Opens the one you have.' : item.description}</span>
      </label>)}
    </fieldset>}
  </fieldset>;
}
