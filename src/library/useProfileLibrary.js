import { useCallback, useMemo, useState } from 'react';
import { useLibraryStore } from './state/useLibraryStore.js';
import {
  curatedAssetIds,
  curatedDisplayAssets,
  curatedImages,
  snapshotHasImage,
  withLivePreview,
} from './curationStore.js';
import useLibraryBrowser from './useLibraryBrowser.js';
import useEditorDevelopmentAuthorities from '../studio/editor/useEditorDevelopmentAuthorities.js';
import {
  decodeEditorAssetDimensions,
  editorDecodedAsset,
} from '../studio/editor/editorAssetDimensions.js';

function assetMap(assets, records) {
  const map = new Map();
  for (const asset of [...assets, ...records]) {
    const id = asset?.stableAssetId || asset?.id;
    if (id) map.set(id, { ...(map.get(id) || {}), ...asset });
  }
  return map;
}

// Profile-level browsing and media resolution. Hosts supply references and a
// destination separately; this hook knows no canvas coordinates or editor.
const EMPTY_REFERENCES = Object.freeze([]);
export default function useProfileLibrary({
  profileAddress,
  libraryOpen,
  curatedPicker = false,
  referencedAssetIds = EMPTY_REFERENCES,
  usedAssetIds = EMPTY_REFERENCES,
  reviewAssets,
  reviewCategories,
}) {
  const fixtureAssets = import.meta.env.DEV ? reviewAssets : null;
  const [decodedDimensions, setDecodedDimensions] = useState(() => new Map());
  const browserEnabled = !fixtureAssets;
  const reviewAuthorities = useEditorDevelopmentAuthorities({
    categories: reviewCategories,
    enabled: Boolean(fixtureAssets),
  });
  const useCurated = curatedPicker && !fixtureAssets;
  const workspace = useLibraryStore(state => useCurated && state.workspace?.profileAddress === profileAddress?.toLowerCase()
    ? state.workspace : null);
  const curated = useMemo(() => {
    if (!workspace) return null;
    const ids = curatedAssetIds(workspace);
    return {
      assets: curatedDisplayAssets(workspace, ids).map(asset => asset.isCollection ? {...asset, collectionRole:'cover'} : asset),
      images: new Map(ids.map(id => [id, curatedImages(workspace, id)])),
    };
  }, [workspace]);
  // Curated works without a stored image (on-chain SVG such as Burnt Pix) are read live.
  const references = useMemo(() => {
    if (!useCurated) return referencedAssetIds;
    if (!workspace) return EMPTY_REFERENCES;
    const withoutImage = id => !snapshotHasImage(workspace.curatedSnapshots?.[id]);
    return [...new Set([...referencedAssetIds, ...curatedAssetIds(workspace)])].filter(withoutImage);
  }, [useCurated, referencedAssetIds, workspace]);
  const browser = useLibraryBrowser(profileAddress, !useCurated && libraryOpen && browserEnabled, references, useCurated);
  const liveRecords = useMemo(() => new Map(browser.records.map(record => [record.id, record])), [browser.records]);
  const curatedAssets = useMemo(() => curated?.assets.map(asset => withLivePreview(asset, liveRecords)),
    [curated, liveRecords]);
  const assets = fixtureAssets || (useCurated ? curatedAssets || EMPTY_REFERENCES : browser.data.assets);
  const records = useMemo(() => {
    if (fixtureAssets) return fixtureAssets;
    if (!useCurated) return browser.records;
    const missing = new Set(references);
    // A live-read curated work is both a reference and an asset record; keep it once.
    const byId = new Map(browser.records.filter(record => missing.has(record.id)).map(record => [record.id, record]));
    for (const record of assets.flatMap(a => a.assetRecord || [])) byId.set(record.id, record);
    return [...byId.values()];
  }, [fixtureAssets, useCurated, browser.records, references, assets]);
  const refineAsset = useCallback(
    asset => editorDecodedAsset(asset, decodedDimensions.get(asset?.stableAssetId || asset?.id)),
    [decodedDimensions]
  );
  const resolvedAssets = useMemo(() => assets.map(refineAsset), [assets, refineAsset]);
  const canonicalRecords = useMemo(() => records.map(refineAsset), [records, refineAsset]);
  const assetsById = useMemo(
    () => assetMap(resolvedAssets, canonicalRecords),
    [canonicalRecords, resolvedAssets]
  );
  const registerAssetDimensions = useCallback((asset, dimensions) => {
    if (asset?.selectedMedia) return dimensions;
    const id = asset?.stableAssetId || asset?.id;
    const canonicalSources = new Set([asset?.src, asset?.originalImageUrl, asset?.imageUrl].filter(Boolean));
    if (dimensions?.source && !canonicalSources.has(dimensions.source)) return dimensions;
    const refined = editorDecodedAsset(asset, dimensions);
    if (!id || refined === asset) return null;
    const decoded = Object.freeze({
      source: refined.decodedImageSource,
      width: refined.decodedImageWidth,
      height: refined.decodedImageHeight,
    });
    setDecodedDimensions(current => {
      const previous = current.get(id);
      if (
        previous?.source === decoded.source &&
        previous.width === decoded.width &&
        previous.height === decoded.height
      )
        return current;
      const next = new Map(current);
      next.set(id, decoded);
      return next;
    });
    return decoded;
  }, []);
  const resolveAssetDimensions = useCallback(
    async asset => {
      const decoded = await decodeEditorAssetDimensions(asset);
      return decoded ? registerAssetDimensions(asset, decoded) || decoded : null;
    },
    [registerAssetDimensions]
  );
  const libraryData = useLibraryData(
    browser.data,
    resolvedAssets,
    import.meta.env.DEV ? { usedAssetIds, profileAddress, fixtureAssets, reviewAuthorities } : null
  );
  return {
    assetsById,
    resolvedAssets,
    canonicalRecords,
    records,
    decodedDimensions,
    registerAssetDimensions,
    resolveAssetDimensions,
    libraryData: useCurated ? {
      curatedPicker:true, assets:resolvedAssets, ownerContext:profileAddress, workspaceReady:Boolean(workspace),
      status:workspace ? 'ready' : 'loading', categories:workspace?.folders || EMPTY_REFERENCES,
      categoryOrganization:workspace?.categoryOrganization, favorites:workspace?.favorites || EMPTY_REFERENCES,
      curatedImages:curated?.images, usedAssetIds, readOnly:true,
    } : libraryData,
    categoryCommands: useCurated ? null : reviewAuthorities?.categoryCommands || browser.commands,
  };
}

function useLiveLibraryData(data, resolvedAssets) {
  return useMemo(() => ({ ...data, assets: resolvedAssets }), [data, resolvedAssets]);
}

function useReviewLibraryData(
  data,
  resolvedAssets,
  { usedAssetIds, profileAddress, fixtureAssets, reviewAuthorities }
) {
  return useMemo(
    () =>
      fixtureAssets
        ? {
            assets: resolvedAssets,
            categories: reviewAuthorities.categories || [],
            categoryOrganization: reviewAuthorities.categoryOrganization,
            favorites: [],
            ownerContext: profileAddress,
            readOnly: true,
            rejectedAssetCount: 0,
            status: 'ready',
            usedAssetIds,
          }
        : { ...data, assets: resolvedAssets },
    [
      data,
      usedAssetIds,
      profileAddress,
      resolvedAssets,
      fixtureAssets,
      reviewAuthorities.categories,
      reviewAuthorities.categoryOrganization,
    ]
  );
}

// Fixed for the entire build; no render-time conditional hook selection.
const useLibraryData = import.meta.env.DEV ? useReviewLibraryData : useLiveLibraryData;
