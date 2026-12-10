import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';
import { inscapeAvatarUrl } from '../profile/ProfileCardContent.jsx';

export default function AccountAvatar({ account, model, children }) {
  const identity = useProfileIdentity(account?.address);
  const ownProfile = account?.address && account.address.toLowerCase() === model?.address?.toLowerCase();
  const chosen = ownProfile ? inscapeAvatarUrl(model) : null;
  if (chosen) return <ProfileAvatar url={chosen} fallback={children} />;
  const url = account?.avatarUrl || identity?.avatarUrl || (ownProfile && model.officialProfile?.avatarUrl) || null;
  return <ProfileAvatar candidates={identity?.profileImageCandidates} url={url} fallback={children} />;
}
