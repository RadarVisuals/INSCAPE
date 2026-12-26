import { createContext, useContext, useSyncExternalStore } from 'react';

export const LibraryChoice = createContext(null);
const none = () => null, unchanging = () => () => {};

// The choice being made now, or null outside the editor's Library.
export const useLibraryChoice = () => useContext(LibraryChoice);
export const useCurrentChoice = store =>
  useSyncExternalStore(store?.subscribe || unchanging, store?.getSnapshot || none);
