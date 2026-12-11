import { placeCompositionLayout } from './compositionLayoutGenerator.js';
import { editCellSlides } from './cellSlides.js';

// Ready-made starts for a maker's page. Each cell sits on a 12 × 8 grid as
// [column, row, columns wide, rows high, role, name, colour]. Roles:
// card (the profile card), image (a place for a work), empty (deliberate
// space), swipe (pages that turn together), tile (a colour block for a link).
const COLUMNS = 12, ROWS = 8;
export const COMPOSITION_STARTERS = Object.freeze([
  {
    id: 'photographer', label: 'Photographer', description: 'One large work, a quiet card and open space.',
    width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    page: { backgroundColor: '#f2efe9', font: 'cormorant' },
    cells: [
      [0, 0, 8, 8, 'image', 'Main work', '#d9d4cb'],
      [8, 0, 4, 3, 'card', 'Profile card'],
      [8, 3, 4, 3, 'empty', 'Space'],
      [8, 6, 2, 2, 'image', 'Detail', '#d9d4cb'],
      [10, 6, 2, 2, 'empty', 'Space'],
    ],
  },
  {
    id: 'editorial', label: 'Editorial', description: 'One big image edge to edge, no cards, open space around the text.',
    width: 1600, height: 1000, gap: 0, padding: 0, radius: 0,
    page: { backgroundColor: '#ecebe6', font: 'cormorant' },
    cells: [
      [0, 0, 12, 5, 'image', 'Main work', '#d6d2c9'],
      [0, 5, 5, 3, 'card', 'Profile card'],
      [5, 5, 3, 3, 'empty', 'Space'],
      [8, 5, 4, 3, 'image', 'Second work', '#d6d2c9'],
    ],
  },
  {
    id: 'musician', label: 'Musician', description: 'Releases that swipe together, in a dark room.',
    width: 1600, height: 1000, gap: 12, padding: 12, radius: 18,
    page: { backgroundColor: '#101014', font: 'plex' },
    cells: [
      [0, 0, 5, 4, 'card', 'Profile card'],
      [5, 0, 7, 5, 'swipe', 'Release cover', '#1d1d26'],
      [0, 4, 5, 4, 'swipe', 'Release notes', '#2a1f3d'],
      [5, 5, 4, 3, 'tile', 'Listen link', '#c8553d'],
      [9, 5, 3, 3, 'tile', 'Tour link', '#1d1d26'],
    ],
  },
  {
    id: 'shop', label: 'Shop', description: 'Works in a row, with tiles that lead to the shop.',
    width: 1600, height: 1000, gap: 10, padding: 10, radius: 8,
    page: { backgroundColor: '#f6f1ea', font: 'sora' },
    cells: [
      [0, 0, 6, 3, 'card', 'Profile card'],
      [6, 0, 6, 3, 'image', 'Banner', '#e3d5c3'],
      [0, 3, 4, 3, 'image', 'Work 1', '#ffffff'],
      [4, 3, 4, 3, 'image', 'Work 2', '#ffffff'],
      [8, 3, 4, 3, 'image', 'Work 3', '#ffffff'],
      [0, 6, 6, 2, 'tile', 'Shop link', '#1f1f1f'],
      [6, 6, 6, 2, 'tile', 'Contact link', '#c8553d'],
    ],
  },
]);
const SWIPE_PAGES = 3;

// Grid lines are shared, so neighbouring cells always meet exactly at the gap.
export function starterLayout(starter) {
  const { width, height, gap, padding, radius } = starter;
  const line = (count, size) => index => Math.round(padding + index * (size - 2 * padding + gap) / count);
  const x = line(COLUMNS, width), y = line(ROWS, height);
  const rectangles = starter.cells.map(([column, row, columns, rows]) => ({
    left: x(column), top: y(row),
    width: x(column + columns) - gap - x(column), height: y(row + rows) - gap - y(row),
  }));
  return { width, height, radius, rectangles };
}

export function applyCompositionStarter(value, id) {
  const starter = COMPOSITION_STARTERS.find(item => item.id === id);
  if (!starter) throw new Error('Choose an available start.');
  let next = placeCompositionLayout(value, starterLayout(starter), starter);
  const roles = new Map(next.cells.map((cell, index) => [cell.id, starter.cells[index]]));
  next = { ...next, ...starter.page, surfaceOpacity: 0, showFrame: false,
    cells: next.cells.map(cell => {
      const { profileCard: _card, ...rest } = cell;
      return { ...rest, radius: starter.radius, ...(roles.get(cell.id)[4] === 'card' && { profileCard: true }) };
    }),
    shapes: next.shapes.map(shape => {
      const role = roles.get(shape.id);
      if (!role) return shape;
      const [, , , , kind, name, color] = role;
      const painted = kind === 'card' || kind === 'empty' ? { opacity: 0, grain: 0 } : { color, opacity: 1 };
      return { ...shape, name, ...painted };
    }) };
  const [first, ...others] = next.cells.filter(cell => roles.get(cell.id)[4] === 'swipe');
  if (first && !first.slides) next = { ...next, cells: next.cells.map(cell => cell === first
    ? { ...cell, slides: Array.from({ length: SWIPE_PAGES - 1 }, () => []) } : cell) };
  for (const other of others) next = editCellSlides(next, other.id, 'link', first.id);
  return next;
}
