import { doorWork } from '../../profile/doors.js';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import { withoutMenu } from './folderPage.js';
import { addFolderWorks, folderWorks, holdsWork, moveFolderWork, newFolder, removeFolderWork } from './folderWorks.js';
import { setCompositionCellScape, setCompositionCellScapeWork } from './scapeTiles.js';

// What the maker does with the folders on the Profile page while that page stays
// open. Each change is one step of the page, so Undo there takes it back.
// `root` holds every scape, `ready` throws when the page cannot be changed now,
// `bringHere` puts a folder that is only published on this device, and `changed`
// tells the tiles to paint again.
export function createFolderActions({ root, profile, ready, bringHere, changed }) {
  const tile = (page, cellId) => {
    const cell = page.cells.find(item => item.id === cellId), id = cell && cellScape(page, cell)?.source.compositionId;
    if (!id || !cell.scapeWork) throw new Error('This folder is no longer on the page.');
    return { cell, id };
  };
  const saved = done => {
    if (!done) throw new Error('The change could not be saved. Your saved work is unchanged.');
    changed();
  };
  // Changes the works in a folder. When the work on its tile is gone, the next one takes its place.
  const change = (cellId, label, edit) => {
    const { cell, id } = tile(ready(), cellId);
    bringHere(id);
    let shown;
    saved(root.updateSpaceFromOpen(id, draft => {
      const next = edit(withoutMenu(draft));
      shown = doorWork(next, cell.scapeWork)?.id === cell.scapeWork ? cell.scapeWork : folderWorks(next)[0]?.id || cell.scapeWork;
      return next;
    }, label, page => shown === cell.scapeWork ? page : setCompositionCellScapeWork(page, cellId, shown)));
  };
  return Object.freeze({
    // Returns the id of the new folder, which has a name until the maker types one.
    create(cellId, artworks) {
      const { radius } = ready().cells.find(cell => cell.id === cellId);
      let first;
      const id = root.createPlacedScape(nextFolderName(root.listCompositions().map(item => item.name)), { label: 'Add a folder',
        fill: draft => {
          const folder = newFolder(draft, artworks, radius);
          first = folderWorks(folder)[0].id;
          return folder;
        },
        place: (page, made) => setCompositionCellScapeWork(
          setCompositionCellScape(page, cellId, { profileAddress: profile, compositionId: made }), cellId, first) });
      saved(id);
      return id;
    },
    add: (cellId, artworks) => change(cellId, artworks.length === 1 ? 'Add a work to the folder' : 'Add works to the folder', draft => {
      const fresh = artworks.filter(artwork => !holdsWork(draft, artwork));
      if (!fresh.length) throw new Error('This work is already in the folder.');
      return addFolderWorks(draft, fresh);
    }),
    remove: (cellId, work) => change(cellId, 'Take a work out of the folder', draft => removeFolderWork(draft, work)),
    move: (cellId, work, to) => change(cellId, 'Change the order in the folder', draft => moveFolderWork(draft, work, to)),
    rename(cellId, name) {
      const { id } = tile(ready(), cellId);
      bringHere(id);
      if (name !== root.readComposition(id).name) saved(root.renameSpaceFromOpen(id, name, 'Rename the folder'));
    },
  });
}

export function nextFolderName(names) {
  let number = 1;
  while (names.includes(`Folder ${number}`)) number++;
  return `Folder ${number}`;
}
