import { librarySourceLabel } from '../../library/librarySourceLabel.js';
import { resolveImageLibraryArtwork } from '../image/imageLibraryArtwork.js';
import { folderWorks, holdsWork, MAX_FOLDER_WORKS } from './folderWorks.js';

const FULL = `A folder holds ${MAX_FOLDER_WORKS} works at most.`;
// One work can have several images; each of them can be picked.
const keyOf = asset => `${asset.stableAssetId || asset.id}|${asset.selectedMedia?.url || ''}`;

// What the Library shows while a work is dragged over a folder, and does when it
// is dropped there.
export const folderDropTarget = (node, label, isCurrent, placeAsset) => ({ acceptsModuleSurface: true, isCurrent, placeAsset,
  previewAt() {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { kind: 'stack', label, destination: {}, rectangle: { left, top, width, height } };
  } });

// Choosing several works in the Library, for a new folder or for one that holds
// works already, whose draft `folder` gives (see libraryChoice.js). Works keep the order
// they were picked in; picking one again takes it out of the choice. `onDone`
// gets the artworks. A work dragged onto a folder goes in at once, with `onDrop`.
export function createFolderChoice({ choices, cellId, label, hint, action, folder = () => null, onDone, onDrop }) {
  let latest = null;
  const change = next => {
    if (choices.getSnapshot() !== latest) return;
    latest = { ...latest, ...next };
    choices.advance(latest);
  };
  const drop = (key, notice = '') => change({ picked: latest.picked.filter(item => item.key !== key), notice });
  const read = async (key, asset, readDimensions) => {
    const name = librarySourceLabel(asset) || 'This work';
    try {
      const dimensions = await readDimensions();
      if (!dimensions) throw new Error('No image');
      const artwork = await resolveImageLibraryArtwork(asset, dimensions);
      if (folder() && holdsWork(folder(), artwork)) { drop(key, `“${name}” is already in this folder.`); return; }
      change({ picked: latest.picked.map(item => item.key === key ? { ...item, artwork } : item) });
    } catch { drop(key, `The image of “${name}” could not be read, so it was left out.`); }
  };
  const pick = (asset, readDimensions, keep) => {
    const key = keyOf(asset);
    if (latest.finishing) return false;
    if (latest.picked.some(item => item.key === key)) { drop(key); return false; }
    if ((folder() ? folderWorks(folder()).length : 0) + latest.picked.length >= MAX_FOLDER_WORKS) { change({ notice: FULL }); return false; }
    const reading = Promise.resolve().then(() => read(key, asset, readDimensions));
    change({ picked: [...latest.picked, { key, reading, keep, artwork: null }], notice: '' });
    return true;
  };
  const finish = async () => {
    if (latest.finishing || !latest.picked.length) return;
    const { length } = latest.picked;
    change({ finishing: true });
    await Promise.all(latest.picked.map(item => item.reading));
    if (choices.getSnapshot() !== latest) return;
    const { picked } = latest;
    // One that fell away is told first; the maker then goes on without it.
    if (picked.length < length) { change({ finishing: false }); return; }
    choices.end();
    if (onDone(picked.map(item => item.artwork))) picked.forEach(item => item.keep());
  };
  latest = { label, hint, action, cellId, picked: [], notice: '', finishing: false, pick, finish,
    // For a new folder a work dragged onto the tile is picked like one that is clicked.
    targetAt({ x, y }) {
      const node = document.elementFromPoint(x, y)?.closest(`[data-editor-cell-surface="${cellId}"], [data-folder-cell="${cellId}"]`);
      return node ? folderDropTarget(node, onDrop ? 'Release to add this work' : 'Release to pick this work', () => choices.getSnapshot() === latest,
        onDrop ? async (asset, dimensions) => onDrop(await resolveImageLibraryArtwork(asset, dimensions))
          : (asset, dimensions) => pick(asset, async () => dimensions, () => {})) : null;
    },
    numberOf: asset => latest.picked.findIndex(item => item.key === keyOf(asset)) + 1 };
  return latest;
}
