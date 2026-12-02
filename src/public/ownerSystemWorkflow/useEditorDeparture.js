import { useLayoutEffect } from 'react';
import { createNamedWorkbenchActions } from './namedWorkbenchActions.js';

export default function useEditorDeparture({ store, projection, flushLayout, busy, saveBeforeRoute, departureGuard, setNotice }) {
  function saveBeforeDeparture() {
    createNamedWorkbenchActions({ store, projection, flushLayout, busy }).browse();
  }

  function prepareRouteChange() {
    try {
      saveBeforeDeparture();
      return true;
    } catch (error) {
      setNotice(error.message);
      return false;
    }
  }

  async function confirmDeparture() {
    if (!prepareRouteChange()) return false;
    const generation = store.getGeneration();
    try {
      if (!(await store.whenCommitted())) throw new Error('The workspace could not be saved. Retry before leaving.');
      return store.isCurrent() && store.getGeneration() === generation;
    } catch (error) {
      setNotice(error.message);
      return false;
    }
  }

  // History and document switches must see the last rendered layout and busy state.
  useLayoutEffect(() => {
    saveBeforeRoute.current = prepareRouteChange;
    if (departureGuard) departureGuard.current = confirmDeparture;
    return () => {
      saveBeforeRoute.current = null;
      if (departureGuard) departureGuard.current = null;
    };
  });

  function afterSave(open) {
    if (!open) return undefined;
    return async () => { if (await confirmDeparture()) open(); };
  }

  return { saveBeforeDeparture, afterSave };
}
