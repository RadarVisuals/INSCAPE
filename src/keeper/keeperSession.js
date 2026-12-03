import { MAX_KEEPER_DOCKS, KEEPER_SIZE, validKeeperDocks } from './keeper.js';

export function addKeeperDock(store, profile) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft(), generation = store.getGeneration(), items = draft.companions || [];
  if (items.length >= MAX_KEEPER_DOCKS) throw new Error('At most four Keeper docks are supported.');
  const record = { id: `companion:${crypto.randomUUID()}`, name: `Keeper ${items.length + 1}`, asset: null, faces: 'right', size: KEEPER_SIZE.default, visibility: 'PRIVATE' };
  if (!store.commitCompletedOperation({ ...draft, companions: [...items, record] },
  { expectedGeneration: generation, historyLabel: 'Add Keeper dock' })) throw new Error('The Keeper dock could not be saved. Try again.');
  return record.id;
}
export function saveKeeperDock(store, profile, expected, changes) {
  if (store.getProfileAddress() !== profile) return false;
  const draft = store.getDraft(), generation = store.getGeneration();
  if (JSON.stringify(draft.companions?.find(item => item.id === expected.id)) !== JSON.stringify(expected)) return false;
  const companions = draft.companions.map(item => item.id === expected.id ? { ...item, ...changes, id: item.id } : item);
  if (!validKeeperDocks(companions)) return false;
  return store.commitCompletedOperation({ ...draft, companions }, { expectedGeneration: generation, historyLabel: 'Edit Keeper dock' });
}
