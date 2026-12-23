import { useProfileIdentity } from '../identity/state/useProfileIdentity.js';
import { shortProfileAddress } from '../identity/domain/profileIdentity.js';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';
import { usePublishedProfile } from '../../publication/state/usePublishedProfile.js';

// A linked profile's name and picture as its own card shows them: what its
// maker chose in Inscape, else the Universal Profile's. This also reads its
// published page ahead, so its tiles are there when they slide in.
export function usePersona(address) {
  const identity = useProfileIdentity(address);
  const [publication] = usePublishedProfile(address);
  const presentation = publication?.document?.identityPresentation;
  const chosen = presentation?.avatar?.mode === 'inscape' ? resolvePublishedAssetUrl(presentation.avatar.asset?.media?.url) : null;
  return {
    name: presentation?.brand?.displayName || identity?.name || shortProfileAddress(address),
    avatarUrl: chosen || identity?.avatarUrl || null,
    avatarCandidates: chosen ? undefined : identity?.profileImageCandidates,
  };
}
