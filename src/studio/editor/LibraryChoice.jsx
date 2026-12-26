import { useEffect, useRef, useState } from 'react';
import { createLibraryChoice } from './libraryChoice.js';
import { LibraryChoice, useCurrentChoice, useLibraryChoice } from './libraryChoiceContext.js';
import { useSideDock } from './SpaceSideDock.jsx';

// These answer Escape themselves.
const OWN_ESCAPE = 'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="listbox"]';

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

// Says above the Library what a click on a work does now. For a folder the maker
// picks several works, and says here when that is all.
export function LibraryChoiceLine() {
  const store = useLibraryChoice(), choice = useCurrentChoice(store);
  if (!choice) return null;
  const cancel = <button type="button" onClick={store.cancel}>Cancel</button>;
  if (!choice.picked) return <header className="library-choice" role="status"><span>{choice.label}</span>{cancel}</header>;
  const count = choice.picked.length;
  return <header className="library-choice library-choice-several">
    <p role="status">{choice.label}<small>{choice.notice || choice.hint}</small></p>
    <button type="button" data-primary disabled={!count || choice.finishing} onClick={choice.finish}>{choice.finishing ? 'Reading the works…' : choice.action(count)}</button>
    {cancel}
  </header>;
}
