import { createCameraPoints, screenCameraPoints, validCameraPoints } from './domain/cameraPoints.js';

export function editCameraPoints(store, profile, expected, next, label = 'Edit Index') {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft();
  if (JSON.stringify(draft.cameraPoints) !== JSON.stringify(expected)) throw new Error('The Index changed. Try again.');
  if (!validCameraPoints(next, draft)) throw new Error('Check the camera point names, positions and window settings.');
  if (!store.commitCompletedOperation({ ...draft, cameraPoints: screenCameraPoints(next) }, {
    expectedGeneration: store.getGeneration(), historyLabel: label,
  })) throw new Error('The Index could not be saved. Your saved work is unchanged.');
}

export function openCameraPoints(store, profile) {
  const current = store.getDraft().cameraPoints;
  editCameraPoints(store, profile, current, { ...(current || createCameraPoints()), open: true }, 'Open Index');
}
