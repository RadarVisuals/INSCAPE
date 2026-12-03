import { validCameraPoints } from './domain/cameraPoints.js';

export function editCameraPoints(store, profile, expected, next, label = 'Edit camera points') {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft();
  if (JSON.stringify(draft.cameraPoints) !== JSON.stringify(expected)) throw new Error('The camera points changed. Try again.');
  if (!validCameraPoints(next, draft)) throw new Error('Check the camera point names and positions.');
  if (!store.commitCompletedOperation({ ...draft, cameraPoints: next }, {
    expectedGeneration: store.getGeneration(), historyLabel: label,
  })) throw new Error('The camera points could not be saved. Your saved work is unchanged.');
}
