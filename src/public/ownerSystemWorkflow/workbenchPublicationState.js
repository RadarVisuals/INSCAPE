import { publishedCanvasEntries } from '../../profileDocument/domain/publishedCanvases.js';

// Only a settled read of this profile can establish whether its current work
// is published. A stale snapshot may still be displayed, but cannot authorize
// a Gallery handoff or turn an unknown publication into a local-only draft.
export function workbenchPublicationState(resolution, profileAddress, compositionId) {
  if (resolution?.busy) return { published: false, label: 'Checking publication' };
  const verified =
    resolution?.status === 'RESOLVED' && resolution.document?.profile.address === profileAddress;
  const absent = resolution?.status === 'UNAVAILABLE' && resolution.address === profileAddress;
  if (!verified && !absent) return { published: false, label: 'Publication unverified' };
  const published =
    verified && publishedCanvasEntries(resolution.document).some(entry => entry.id === compositionId);
  return { published, label: published ? 'Published in Gallery' : 'Draft on this device' };
}
