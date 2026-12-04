import { normalizeProfileAddress } from '../library/config.js';
import EditorReconciliationBoundary from './editor/EditorReconciliationBoundary.jsx';

export default function EditorShell({
  ownerAuthoringEnabled = true,
  workspaceProfileAddress,
  viewedProfileAddress = workspaceProfileAddress,
  ...runtimeProps
}) {
  const profileAddress = normalizeProfileAddress(workspaceProfileAddress);
  const viewed = normalizeProfileAddress(viewedProfileAddress);
  if (!ownerAuthoringEnabled || !profileAddress || profileAddress !== viewed) return null;
  return <EditorReconciliationBoundary profileAddress={profileAddress} {...runtimeProps} />;
}
