import { canvasArea } from '../saving/domain/canvasArea.js';
import { compositionModuleWindow, isEmptySpace, reconcileCompositionCells, withCompositionModuleWindow } from './compositionEditorDocument.js';

// The menu of a folder stands above its works (FolderMenu.jsx). Folders made
// before that hold it as a cell of their own, the profile card. This gives such a
// folder as it shows now: without that cell, and with its place closed. `check`:
// whether the result must be a valid draft; what is published has another form.
export function withoutMenu(value, { check = true } = {}) {
  const card = value?.cells.find(cell => cell.tile === 'profile');
  if (!card) return value;
  // What lies on the card stays in its cell.
  if (card.members.length) return { ...value, cells: value.cells.map(cell => cell === card ? withoutTile(card) : cell) };
  return withoutEdge(value, card, check) || withGrownTexts(value, withoutCells(value, [card.id], { fill: true, check }));
}

function withoutTile({ tile, profileLayout, ...cell }) {
  return cell;
}

// Takes cells away. With `fill` their neighbours grow into the place.
function withoutCells(value, ids, { fill, check }) {
  const keep = item => !ids.includes(item.id);
  const next = { ...value, cells: value.cells.filter(keep), shapes: value.shapes.filter(keep),
    canvas: { ...value.canvas, shapes: value.canvas.shapes.filter(keep) } };
  return reconcileCompositionCells(fill ? value : { ...value, bento: undefined }, next, { resizeContents: true, moveContents: true, check });
}

// A text alone in a cell that grew shows more of its words. The growth of a cell
// by itself leaves the height of a text as it was.
function withGrownTexts(before, after) {
  return after.cells.reduce((value, { id, members: [text, ...others], memberAnchors }) => {
    const grown = compositionModuleWindow(after, id).height - compositionModuleWindow(before, id).height;
    if (grown <= 0 || !text?.startsWith('text:') || others.length || memberAnchors?.length) return value;
    const frame = compositionModuleWindow(value, text);
    if (frame.height !== compositionModuleWindow(before, text).height) return value;
    return withCompositionModuleWindow(value, text, { ...frame, height: frame.height + grown });
  }, after);
}

const overlaps = (a, b, [start, size]) => a[start] < b[start] + b[size] && b[start] < a[start] + a[size];

// A card at the edge of the page with nothing but open space above or beside it:
// that whole column or row goes, and every work keeps its size. Null when
// anything else stands there.
function withoutEdge(value, card, check) {
  const area = canvasArea(value.canvas), { gap = 0, padding = 0 } = value.bento || {};
  // What is in a cell counts as that cell, also where its cell cuts it off.
  const contained = new Set(value.cells.flatMap(cell => cell.members));
  const frames = new Map([...value.shapes, ...value.imageModules, ...value.texts].filter(({ id }) => !contained.has(id))
    .map(({ id }) => [id, compositionModuleWindow(value, id)]).filter(([, frame]) => frame));
  const at = frames.get(card.id);
  if (!at) return null;
  for (const axis of [['left', 'width'], ['top', 'height']]) {
    const [start, size] = axis;
    const leading = at[start] <= area[start] + padding + 1;
    if (!leading && at[start] + at[size] < area[start] + area[size] - padding - 1) continue;
    const there = [...frames.keys()].filter(id => overlaps(frames.get(id), at, axis));
    const gone = value.cells.filter(cell => there.includes(cell.id));
    if (there.length !== gone.length || gone.length === value.cells.length
      || gone.some(cell => cell !== card && !isEmptySpace(value, cell))) continue;
    const freed = Math.round(at[size] + gap);
    const next = withoutCells(value, gone.map(cell => cell.id), { fill: false, check });
    return { ...next, canvas: { ...next.canvas, area: { ...area, [start]: area[start] + (leading ? freed : 0), [size]: area[size] - freed } } };
  }
  return null;
}
