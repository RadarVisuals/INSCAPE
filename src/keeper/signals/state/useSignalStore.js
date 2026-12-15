import { create } from 'zustand';
import { normalizeProfileAddress } from '../../../library/config.js';
import { useWalletStore } from '../../../wallet/useWalletStore.js';
import { fixtureActivityRepository } from '../data/fixtureActivityRepository.js';
import { luksoActivityRepository } from '../data/luksoActivityRepository.js';
import { mergeSignalSnapshot } from './signalState.js';
import { loadSignalDocument, saveSignalDocument } from '../storage/signalStorage.js';
import { primeProfileIdentities } from '../../../profile/identity/state/profileIdentityService.js';

const profileAddress = normalizeProfileAddress(useWalletStore.getState().hostProfileAddress);
let signalStorage = typeof window === 'undefined' ? null : window.localStorage;
function initialDocument(profile) { return loadSignalDocument(signalStorage, profile); }

export const useSignalStore = create((set, get) => {
  const document = initialDocument(profileAddress);
  // These bounded records are written synchronously: a read marker becomes
  // visible only after storage accepts it. No pending copy can
  // outlive an account change or overwrite a restored document.
  const persist = (next, message = 'Change not saved. Previous values were kept. Try the change again.') => {
    const saved = saveSignalDocument(signalStorage, next);
    set({ persistenceError: saved ? null : message });
    return saved;
  };
  return {
    profileAddress, document, history: document.history,
    status: 'idle', sourceMode: null, error: null, partialError: null, persistenceError: null, syncGeneration: 0,

    setProfileAddress(nextProfileAddress) {
      const profile = normalizeProfileAddress(nextProfileAddress);
      if (!profile) return false;
      if (profile === get().profileAddress) return true;
      const document = loadSignalDocument(signalStorage, profile);
      set({ profileAddress: profile, document, history: document.history,
        status: 'idle', sourceMode: null, error: null, partialError: null, persistenceError: null,
        syncGeneration: get().syncGeneration + 1 });
      return true;
    },

    async synchronize({ mode = 'LIVE', expectedProfile = get().profileAddress } = {}) {
      if (normalizeProfileAddress(expectedProfile) !== get().profileAddress) return;
      if (get().status === 'loading') return;
      const generation = get().syncGeneration + 1;
      set({ syncGeneration: generation, status: 'loading', sourceMode: import.meta.env?.PROD ? 'LIVE' : mode, error: null, partialError: null });
      const repository = !import.meta.env?.PROD && mode === 'FIXTURE' ? fixtureActivityRepository : luksoActivityRepository;
      try {
        const result = await repository.loadRecentActivity(get().profileAddress);
        if (get().syncGeneration !== generation) return;
        const merged = mergeSignalSnapshot(get().document, result.signals);
        if (!persist(merged.document, 'New activity could not be saved on this device. Retry to refresh it.')) {
          set({ status: 'error', error: null });
          return;
        }
        primeProfileIdentities(result.signals, repository.source);
        set({ document: merged.document, history: merged.document.history,
          status: result.partialError ? 'partial' : 'ready', sourceMode: repository.source,
          partialError: result.partialError || null, error: null });
      } catch (error) {
        if (get().syncGeneration === generation) set({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      }
    },
    markSeen(id = null, expectedProfile = get().profileAddress) {
      if (normalizeProfileAddress(expectedProfile) !== get().profileAddress) return false;
      const history = get().history.map((signal) => !id || signal.id === id ? { ...signal, seen: true, read: true } : signal);
      const document = { ...get().document, history };
      if (!persist(document)) return false;
      set({ history, document });
      return true;
    },
    flushDocument() { return persist(get().document, 'Activity could not be saved on this device. Try again.'); },
  };
});

export function resetSignalStoreForTests(nextProfileAddress, nextStorage) {
  signalStorage = nextStorage;
  const document = loadSignalDocument(nextStorage, nextProfileAddress);
  useSignalStore.setState({ profileAddress: nextProfileAddress, document, history: document.history,
    status: 'idle', sourceMode: null, error: null, partialError: null, persistenceError: null,
    syncGeneration: useSignalStore.getState().syncGeneration + 1 });
}

export function flushSignalDocument() {
  return useSignalStore.getState().flushDocument();
}
