import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createLibraryChoice } from './libraryChoice.js';
import { useSideDock } from './SpaceSideDock.jsx';
import { NewPageForm } from './NewPage.jsx';

const LibraryChoice = createContext(null);
const none = () => null, unchanging = () => () => {};
// These answer Escape themselves.
const OWN_ESCAPE = 'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="listbox"]';

// The choice being made now, or null outside the editor's Library.
export const useLibraryChoice = () => useContext(LibraryChoice);
export const useCurrentChoice = store =>
  useSyncExternalStore(store?.subscribe || unchanging, store?.getSnapshot || none);

export function LibraryChoiceProvider({ docks, children }) {
  const sideDock = useSideDock(), trigger = useRef(null);
  const [store] = useState(() => {
    const choices = createLibraryChoice(docks, sideDock);
    return { ...choices,
      begin(choice) { trigger.current = document.activeElement; choices.begin(choice); },
      cancel() {
        choices.cancel();
        requestAnimationFrame(() => trigger.current?.isConnected && trigger.current.focus({ preventScroll: true }));
      },
    };
  });
  useEffect(() => store.watch(), [store]);
  const choosing = Boolean(useCurrentChoice(store));
  useEffect(() => {
    if (!choosing) return undefined;
    const escape = event => {
      if (event.key !== 'Escape' || event.target.closest?.(OWN_ESCAPE) || document.querySelector('[data-workflow-dragging]')) return;
      event.preventDefault();
      event.stopPropagation();
      store.cancel();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [choosing, store]);
  return <LibraryChoice.Provider value={store}>{children}</LibraryChoice.Provider>;
}

// The name form pushes the Library down. For a moment nothing but the form takes
// a press: the second one of the double-click that brought it here would land on
// something else, and take the focus along.
const PRESSES = ['pointerdown', 'mousedown', 'click', 'dblclick'], DOUBLE_CLICK = 500;
function useSettledPointer() {
  useEffect(() => {
    const ignore = event => {
      if (event.target.closest?.('.new-page-form')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const stop = () => PRESSES.forEach(kind => window.removeEventListener(kind, ignore, true));
    PRESSES.forEach(kind => window.addEventListener(kind, ignore, true));
    const timer = setTimeout(stop, DOUBLE_CLICK);
    return () => { clearTimeout(timer); stop(); };
  }, []);
}
function WorkPageForm(props) {
  useSettledPointer();
  return <NewPageForm {...props} />;
}

// Says above the Library what a click on a work does now. A work chosen for a
// new page (`artwork`) waits here for the name of that page.
export function LibraryChoiceLine() {
  const store = useLibraryChoice(), choice = useCurrentChoice(store);
  return choice && <div className="library-choice-panel">
    <header className="library-choice" role="status">
      <span>{choice.label}</span><button type="button" onClick={store.cancel}>Cancel</button>
    </header>
    {choice.artwork && <WorkPageForm key={choice.artwork.id} cellId={choice.cellId} artwork={choice.artwork} />}
  </div>;
}
