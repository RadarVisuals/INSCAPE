import { toolIsVisible } from './spaceToolDockState.js';

// Choosing a work for one cell or image happens in the docked Library. It opens
// for that when needed, and goes back to how it was afterwards.
// A choice has a label, the cellId or imageId it is for, and captureTarget(),
// which gives the receiver of the work (see EditorLibraryWorkspace). A work takes
// a moment to be read: with `waits` it still lands when the maker has moved on by
// then, unless they cancelled the choice. A choice of several works has pick()
// instead, and goes on until the maker says that is all (see folderChoice.js).
export function createLibraryChoice(docks, sideDock) {
  let choice = null, putBack = null;
  const listeners = new Set();
  const publish = next => { choice = next; listeners.forEach(listener => listener()); };
  const waysBack = () => {
    const layout = docks.getSnapshot();
    const change = toolIsVisible(layout, 'Library') ? null
      : layout.hidden.includes('Library') ? { type: 'close', tab: 'Library' } : { type: 'select', tab: 'Layers' };
    const collapsed = Boolean(sideDock?.getSnapshot().layout.collapsed?.left);
    return () => {
      if (change) docks.change(change);
      if (collapsed) sideDock.setCollapsed('left', true);
    };
  };
  const end = (ending = choice) => {
    if (!choice || ending !== choice) return;
    // A maker who closed the Library or went to Layers already decided what shows.
    const restore = docks.libraryVisible() ? putBack : null;
    putBack = null;
    publish(null);
    restore?.();
  };
  return {
    getSnapshot: () => choice,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    begin(next) {
      putBack ||= waysBack();
      docks.change({ type: 'open', tab: 'Library', focus: true });
      publish(next);
    },
    // The same choice, one step further. Focus stays with the maker.
    advance(next) { if (choice) publish(next); },
    end,
    cancel() {
      if (choice) choice.cancelled = true;
      end();
    },
    watch: () => docks.subscribe(() => { if (choice && !docks.libraryVisible()) end(); }),
  };
}
