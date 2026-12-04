import { useMemo } from 'react';
import { useProfileIdentity } from '../../profile/identity/index.js';

// Publication needs only the current profile's resolved name and portrait.
// Composition editing does not mount or configure a separate identity module.
export default function usePublicationProfile(profileAddress, reviewProfile) {
  const fixture = import.meta.env.DEV ? reviewProfile : null;
  const identity = useProfileIdentity(profileAddress, { sourceMode: fixture ? 'FIXTURE' : 'LIVE' });
  return useMemo(
    () => ({
      name: fixture
        ? fixture.name || 'RADAR VISUALS'
        : identity?.status === 'RESOLVED'
          ? identity.name
          : null,
      avatarUrl: fixture
        ? fixture.avatarUrl || null
        : identity?.status === 'RESOLVED'
          ? identity.avatarUrl
          : null,
    }),
    [fixture, identity]
  );
}
