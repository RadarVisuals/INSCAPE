import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';

export default function AccountAvatar({ account, model, children }) {
  const identity = useProfileIdentity(account?.address);
  const ownProfile = account?.address && account.address.toLowerCase() === model?.address?.toLowerCase();
  const url = account?.avatarUrl || identity?.avatarUrl || (ownProfile && model.officialProfile?.avatarUrl) || null;
  return <ProfileAvatar candidates={identity?.profileImageCandidates} url={url} fallback={children} />;
}
