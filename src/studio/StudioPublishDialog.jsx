import { useLayoutEffect, useMemo, useRef } from 'react';
import EditorPublicationRack from './editor/EditorPublicationRack.jsx';
import usePublicationProfile from './editor/usePublicationProfile.js';
import '../profile/publicUtilityPanel.css';

// Publish from the Studio overview. Every local scape starts selected; the
// panel itself only offers the ones that changed since the last publication.
export default function StudioPublishDialog({ store, profileAddress, resolution, getWalletPublicationContext,
  onPublicationConfirmed, onClose, initialSelectedIds }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const studioDraft = useMemo(() => store.getDraft(), [store]);
  const profile = usePublicationProfile(profileAddress);
  const selection = useMemo(() => initialSelectedIds || store.listCompositions().map(item => item.id), [initialSelectedIds, store]);
  return <dialog ref={dialog} className="public-utility-panel studio__token-scope" data-workflow-material="tactile"
    data-workflow-finish="flat" aria-label="Publish" onCancel={event => {
      // Escape reaches the panel first, which closes only while nothing is being published.
      event.preventDefault();
    }}>
    <EditorPublicationRack
      store={store}
      assetRecords={[]}
      profile={profile}
      profileAddress={profileAddress}
      publishedResolution={resolution}
      studioDraft={studioDraft}
      initialSelectedIds={selection}
      getWalletPublicationContext={getWalletPublicationContext}
      onClose={onClose}
      onPublished={(result, context) => { onClose(); onPublicationConfirmed?.(result, context); }}
    />
  </dialog>;
}
