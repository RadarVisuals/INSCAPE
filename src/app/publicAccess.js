import { normalizeProfileAddress } from '../library/config.js';

export function resolveOwnerAuthoringEnabled({
  ownershipVerified,
  verifiedOwnerProfileAddress,
  workspaceProfileAddress,
  viewedProfileAddress
}) {
  const verified = normalizeProfileAddress(verifiedOwnerProfileAddress);
  const workspace = normalizeProfileAddress(workspaceProfileAddress);
  const viewed = normalizeProfileAddress(viewedProfileAddress);
  return ownershipVerified === true && Boolean(verified && workspace && viewed)
    && verified === workspace && viewed === workspace;
}
