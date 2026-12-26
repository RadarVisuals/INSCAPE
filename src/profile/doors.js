import { createContext, useContext } from 'react';
import { cellScape } from '../publication/domain/compositionLinks.js';
import { slideOf } from '../studio/composition/cellSlides.js';
import { compositionModuleWindow } from '../studio/composition/compositionEditorDocument.js';
import { compositionReadingOrder } from '../studio/composition/compositionResponsiveImages.js';

// A folder of the Profile page is a scape that holds the profile card. Its tile
// is a door to it once the maker puts one work on that tile (the
// cell's `scapeWork`). Otherwise the tile shows the scape, and opens it as a work.
export const canHaveDoor = draft => Boolean(draft?.cells?.some(cell => cell.tile === 'profile'));

export const doorWorks = draft => (draft.imageModules || []).filter(image => image.artwork?.asset);

const size = (draft, id) => {
  const frame = compositionModuleWindow(draft, id);
  return frame ? frame.width * frame.height : 0;
};
const onFirstSlide = (draft, id) => draft.cells.every(cell => slideOf(cell, id) === 0);

// The work a scape is known by: the largest in view.
export function leadingWork(draft) {
  const works = doorWorks(draft), inView = works.filter(work => onFirstSlide(draft, work.id));
  return (inView.length ? inView : works)
    .reduce((best, work) => !best || size(draft, work.id) > size(draft, best.id) ? work : best, null);
}

// The work on the door, or null where there is no door. When the chosen work is
// gone from the scape, its leading work takes its place.
export function doorWork(draft, chosen) {
  if (!chosen || !canHaveDoor(draft)) return null;
  return doorWorks(draft).find(work => work.id === chosen) || leadingWork(draft);
}

// Where a cell of the Profile page leads: a folder, which is a scape with one of
// its works on the tile. Also while it is empty or not ready to be a door.
export const folderIn = (page, cell) => cell.scapeWork ? cellScape(page, cell)?.source.compositionId || null : null;
export const folderIds = page => (page?.cells || []).map(cell => folderIn(page, cell)).filter(Boolean);

export const worksLabel = count => `${count} ${count === 1 ? 'work' : 'works'}`;

// The doors on a page, each scape once, in the order the page reads. An empty
// folder has a door too, without a `work`.
export function pageDoors(page, entries) {
  const doors = new Map();
  for (const cell of compositionReadingOrder(page, page.cells)) {
    const id = cellScape(page, cell)?.source.compositionId;
    const entry = id && !doors.has(id) && entries.find(item => item.id === id);
    if (!entry || !cell.scapeWork || !canHaveDoor(entry.draft)) continue;
    doors.set(id, { id, name: entry.name, count: doorWorks(entry.draft).length, work: doorWork(entry.draft, cell.scapeWork) });
  }
  return [...doors.values()];
}

// The look of the profile card on a page, which it keeps in the folders.
export const cardLayoutOf = page => page.cells.find(cell => cell.tile === 'profile')?.profileLayout;

// { doors, cardLayout, current, open }: the doors of the Profile page, the look of
// its card, the door a visitor went through, and how to go to another or, with
// null, back to the page.
export const PageDoors = createContext(null);
export const usePageDoors = () => useContext(PageDoors);
