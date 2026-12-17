// A cell's own Library and the editor's docked Library show the same works.
// When the cell's opens, the docked one steps aside, so only one is on screen.
const listeners = new Set();
export const onLibraryPickerOpened = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const libraryPickerOpened = () => listeners.forEach(listener => listener());
