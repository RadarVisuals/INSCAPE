import { useMemo, useState } from 'react';
import useEnvioSourceSearch from './useEnvioSourceSearch.js';
import useProfileLibrary from './useProfileLibrary.js';
import { useLibraryStore } from './state/useLibraryStore.js';
import { parseCanonicalAssetId } from '../publication/domain/assetReference.js';
import { groupImageSelections } from './browser/ownedCollectionGroups.js';
import { saveMissingSnapshots } from './curatedSnapshots.js';
import { changeCuratedAssets, curatedAssetIds, curatedImages, snapshotHasImage } from './curationStore.js';

const noFolders = { categories: [], categoryOrganization: { rootCategoryIds: [], sections: [] } };

function currentWorkspace(state, profileAddress) {
  return state.workspace?.profileAddress === profileAddress.toLowerCase() ? state.workspace : null;
}

// Every work on the profile, with search, and the one way to change what of it
// is in the Library. The Library room and the picker in Studio both use it.
export default function useProfileSource(profileAddress) {
  const workspace = useLibraryStore(state => currentWorkspace(state, profileAddress));
  const mode = useLibraryStore(state => state.sourceMode);
  const ids = useMemo(() => (workspace ? curatedAssetIds(workspace) : []), [workspace]);
  const images = useMemo(() => new Map(ids.map(id => [id, curatedImages(workspace, id)])), [workspace, ids]);
  // Snapshots never store on-chain SVG data (Burnt Pix), so those are read live too.
  const missing = useMemo(
    () => ids.filter(id => parseCanonicalAssetId(id) && !snapshotHasImage(workspace.curatedSnapshots?.[id])),
    [ids, workspace]
  );
  const library = useProfileLibrary({ profileAddress, libraryOpen: true, referencedAssetIds: missing });
  const [criteria, setCriteria] = useState({});
  const searchable = !library.libraryData.collectionContext && (criteria.relationship === 'created' || mode !== 'RPC');
  const search = useEnvioSourceSearch(profileAddress, criteria, searchable);
  const records = useMemo(
    () => new Map([...library.canonicalRecords, ...(search?.records || [])].map(record => [record.id, record])),
    [library.canonicalRecords, search?.records]
  );
  const collectionOptions = useMemo(
    () => [...new Set(library.resolvedAssets.map(asset => asset.collection).filter(Boolean))],
    [library.resolvedAssets]
  );

  const change = (action, items, target, url, urls) => {
    const state = useLibraryStore.getState();
    const current = currentWorkspace(state, profileAddress);
    if (!current) return false;
    const next = changeCuratedAssets(current, action, items, target, url, urls);
    if (action !== 'add' || next === current) return state.replaceWorkspace(next);
    const captured = saveMissingSnapshots(next, items, records);
    if (!items.every(id => Object.hasOwn(captured.curatedSnapshots || {}, id))) return false;
    return state.replaceWorkspace(captured);
  };

  const data = {
    collectionOptions,
    ...library.libraryData,
    ...noFolders,
    onSourceCriteria: setCriteria,
    remoteSearch: Boolean(search),
    sourceMode: mode,
    ...(search && {
      assets: search.assets || [],
      status: search.loading ? 'loading' : 'ready',
      loadingMore: search.loading,
      hasMore: search.more,
      onLoadMore: search.loadMore,
    }),
    curationRole: 'source',
  };
  // A tile that stands for a whole collection shows how much of it is added.
  data.curatedImages = groupImageSelections(data.assets, images);
  return { data, records, change, workspace, ids, images, missing };
}
