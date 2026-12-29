import { useMemo, useSyncExternalStore } from 'react';
import useHeldDialog from '../ui/useHeldDialog.js';
import EditorPublicationRack from './editor/EditorPublicationRack.jsx';
import usePublicationProfile from './editor/usePublicationProfile.js';
import CompositionOverviewPreview from '../gallery/CompositionOverviewPreview.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import '../profile/publicUtilityPanel.css';

// Publish from the Studio overview. The maker can come with a choice of scapes;
// otherwise the panel ticks what is online and changed since, and the scape
// whose editor the maker came from.
export default function StudioPublishDialog({ store, profileAddress, resolution, getWalletPublicationContext,
  onPublicationConfirmed, onClose, initialSelectedIds, cameFrom, scapes, snapshot }) {
  const dialog = useHeldDialog();
  const generation = useSyncExternalStore(store.subscribe, store.getGeneration);
  const { studioDraft } = useMemo(() => ({ generation, studioDraft: store.getDraft() }), [store, generation]);
  const profile = usePublicationProfile(profileAddress);
  const renderPicture = id => {
    const scape = scapes.find(item => item.id === id);
    return scape?.model.items.length
      ? <CompositionOverviewPreview model={scape.model} name={scape.name} thumbnail framed /> : null;
  };
  return <dialog ref={dialog} className="public-utility-panel studio__token-scope" data-workflow-material="tactile"
    data-workflow-finish="flat" aria-label="Publish">
    <CompositionSources snapshot={snapshot}><EditorPublicationRack
      renderPicture={renderPicture}
      store={store}
      assetRecords={[]}
      profile={profile}
      profileAddress={profileAddress}
      publishedResolution={resolution}
      studioDraft={studioDraft}
      initialSelectedIds={initialSelectedIds}
      cameFrom={cameFrom}
      getWalletPublicationContext={getWalletPublicationContext}
      onClose={onClose}
      onPublished={(result, context) => { onClose(); onPublicationConfirmed?.(result, context); }}
    /></CompositionSources>
  </dialog>;
}
