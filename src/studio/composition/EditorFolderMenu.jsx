import { useMemo } from 'react';
import FolderMenu from '../../profile/FolderMenu.jsx';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { createProductionIdentityDossierViewModel } from '../../profile/identity/productionIdentityDossierViewModel.js';

// The menu of the folder that is open in the editor, above the page as visitors
// get it. It keeps its size while the maker zooms. `place`: the page on the screen.
export default function EditorFolderMenu({ doors, place, address, identityPresentation, onOpen, disabled }) {
  const identity = useProfileIdentity(address);
  const model = useMemo(() => createProductionIdentityDossierViewModel({
    identity, identityPresentation, contractFacts: { address: { value: address } },
  }), [identity, identityPresentation, address]);
  return <div className="composition-bento-menu" style={{ left: place.left, top: place.top, width: place.width }}>
    <FolderMenu {...doors} address={address} model={model} onOpen={onOpen} disabled={disabled} />
  </div>;
}
