import { publishedCompositions } from '../../publication/domain/publishedCompositions.js';

export const NEWER_ONLINE = 'Newer version online';

// Only a settled read of this profile can establish whether its current work
// is published. A stale snapshot may still be displayed, but cannot authorize
// a Gallery handoff or turn an unknown publication into a local-only draft.
export function spacePublicationState(resolution, profileAddress, compositionId, newerOnline = false) {
  if (resolution?.busy) return { published: false, label: 'Checking publication' };
  const verified =
    resolution?.status === 'RESOLVED' && resolution.document?.profile.address === profileAddress;
  const absent = resolution?.status === 'UNAVAILABLE' && resolution.address === profileAddress;
  if (!verified && !absent) return { published: false, label: 'Publication unverified' };
  const published =
    verified && publishedCompositions(resolution.document).some(entry => entry.id === compositionId);
  return { published, label: !published ? 'Draft on this device'
    : newerOnline ? NEWER_ONLINE : 'Published in Gallery' };
}
