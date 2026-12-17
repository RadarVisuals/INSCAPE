import { firstLivePreview, libraryPreviewCandidates } from '../data/libraryImagePreview.js';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { defaultBrowserPreferences, libraryOpeningPreferences } from './browserPreferences.js';
import {
  BROWSER_ASSET_SIZE,
  BROWSER_VIEW_KINDS,
  browserAssetId,
  browserViewAssets,
  filterAndSortBrowserAssets,
  reconcileBrowserSelection,
  updateBrowserSelection,
} from './browserWorkspaceModel.js';
import { browserAssetHasPreviewCandidate, browserAssetPreviewUnavailable, browserAssetSupportsPreview,
  browserPreviewCandidates } from './browserRenderableAssets.js';
import { afterScrollPause } from './scrollIdle.js';
import { readHiddenWorks, saveHiddenWorks } from './hiddenLibraryWorks.js';
import useFloatingWindow from '../../ui/windows/useFloatingWindow.js';
import { assetForPlacement } from '../../studio/saving/domain/placementMedia.js';

const clampSidebarWidth = (value) => Math.min(320, Math.max(48, Number(value) || 174));

const noSubscription = () => () => {};
const EMPTY_ITEMS = Object.freeze([]);
export default function useBrowserWorkspace(data, sharedPreviewRecords = null, initialPreferences = null, preferenceStore = null, open = true) {
  const [localPreferences, setLocalPreferences] = useState(() => ({ ...defaultBrowserPreferences(), ...initialPreferences }));
  const savedPreferences = useSyncExternalStore(preferenceStore?.subscribe || noSubscription, preferenceStore?.getSnapshot || (() => localPreferences));
  const openingProfile = useRef(null);
  const opening = open && data.workspaceReady !== false && openingProfile.current !== data.ownerContext;
  const preferences = opening ? libraryOpeningPreferences(savedPreferences, data.categories || []) : savedPreferences;
  const { view, query, collection, sort: savedSort, assetSize, sidebarWidth, hideLabels, libraryWidth } = preferences;
  const [pickerSort, setPickerSort] = useState('curated');
  const sort = data.curatedPicker ? pickerSort : savedSort;
  const updatePreferences = preferenceStore?.update || setLocalPreferences;
  useEffect(() => {
    if (!open) openingProfile.current = null;
    else if (opening) {
      openingProfile.current = data.ownerContext;
      if (preferences !== savedPreferences) updatePreferences(preferences);
    }
  }, [open, opening, data.ownerContext, preferences, savedPreferences, updatePreferences]);
  const change = key => value => updatePreferences(current => ({ ...current, [key]: typeof value === 'function' ? value(current[key]) : value }));
  const setView = useCallback(view => updatePreferences(current => ({ ...current, view })), [updatePreferences]);
  const setQuery = change('query'), setCollection = change('collection'), setSort = data.curatedPicker ? setPickerSort : change('sort');
  const setAssetSize = change('assetSize'), setSidebarWidth = change('sidebarWidth'), setHideLabels = change('hideLabels');
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const [selectionAnchorId, setSelectionAnchorId] = useState(null);
  const [lastCategoryId, setLastCategoryId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const floatingWindow = useFloatingWindow();
  const sidebarResizeGestureRef = useRef(null);
  const [previewSnapshot, setPreviewSnapshot] = useState(() => ({ records: sharedPreviewRecords || new Map() }));

  const categories = Array.isArray(data?.categories) ? data.categories : EMPTY_ITEMS;
  const selectedCategory = view.kind === BROWSER_VIEW_KINDS.CATEGORY
    ? categories.find((category) => category.id === view.id) || null : null;
  const sourceAssets = useMemo(() => (Array.isArray(data?.assets) ? data.assets : EMPTY_ITEMS).map(asset => {
    const image = selectedCategory?.imageSelections?.find(entry => entry.assetId === browserAssetId(asset));
    const savedGroup = image && asset.imageGroups?.find(group => group.originalImageUrl === image.url
      || group.imageUrl === image.url || group.variants?.some(variant => variant.url === image.url));
    const source = image ? assetForPlacement(asset, { selectedMedia: {
      url: image.url, width: savedGroup?.width || null, height: savedGroup?.height || null,
    } }) : asset;
    const record = source.assetRecord || source;
    const group = image ? { ...savedGroup, originalImageUrl: image.url }
      : { ...source.imageGroups?.[0], thumbnailUrl: record.thumbnailUrl, imageUrl: record.imageUrl,
        originalImageUrl: record.originalImageUrl || source.src, fileType: record.mediaFileType };
    const candidates = group ? libraryPreviewCandidates(group, assetSize, globalThis.devicePixelRatio || 1) : source.previewCandidates;
    return candidates?.length ? { ...source, previewSrc: candidates[0], previewCandidates: candidates } : source;
  }), [data?.assets, selectedCategory?.imageSelections, assetSize]);
  useEffect(() => {
    const liveIds = new Set(sourceAssets.map(browserAssetId));
    if (!sharedPreviewRecords) for (const id of previewSnapshot.records.keys()) {
      if (!liveIds.has(id)) previewSnapshot.records.delete(id);
    }
  }, [sharedPreviewRecords, sourceAssets, previewSnapshot]);
  // The snapshot identity changes when this workspace records a decoded preview.
  // Every Library view hides works whose images are known to be gone, so dead
  // NFTs do not open as a wall of empty tiles. The decision is made once per
  // work, so tiles never vanish while scrolling.
  const offlineDecisions = useRef(new Map());
  const [showOffline, setShowOffline] = useState(false);
  const owner = data.ownerContext;
  const [hidden, setHidden] = useState(() => ({ owner, ids: readHiddenWorks(globalThis.localStorage, owner) }));
  const hiddenIds = hidden.owner === owner ? hidden.ids : readHiddenWorks(globalThis.localStorage, owner);
  const setWorksHidden = useCallback((ids, hide) => {
    const next = new Set(hiddenIds);
    ids.forEach(id => hide ? next.add(id) : next.delete(id));
    saveHiddenWorks(globalThis.localStorage, owner, next);
    setHidden({ owner, ids: next });
  }, [hiddenIds, owner]);
  const offlineIds = useMemo(() => {
    const ids = new Set();
    for (const asset of sourceAssets) if (hiddenIds.has(browserAssetId(asset))) ids.add(browserAssetId(asset));
    for (const asset of sourceAssets) {
      const id = browserAssetId(asset);
      if (!offlineDecisions.current.has(id)) {
        const candidates = browserPreviewCandidates(asset);
        offlineDecisions.current.set(id, candidates.length > 0 && firstLivePreview(candidates) >= candidates.length);
      }
      if (offlineDecisions.current.get(id)) ids.add(id);
    }
    return ids;
  }, [sourceAssets, hiddenIds]);
  // A tile whose image fails during the visit stays in place as an offline
  // tile: removing it would shift the whole grid every time an image gives up.
  const assets = useMemo(() => sourceAssets.filter((asset) => (data.curatedPicker
    || data?.curationRole === 'destination' || browserAssetHasPreviewCandidate(asset))
    && (showOffline || !offlineIds.has(browserAssetId(asset)))).map((asset) => {
    const cachedPreview = previewSnapshot.records.get(browserAssetId(asset));
    const preview = cachedPreview?.signature === browserPreviewCandidates(asset).join('\n') ? cachedPreview : null;
    const fallback = browserPreviewCandidates(asset)[0] || null;
    return preview?.status === 'ready' ? {
      ...asset,
      decodedImageHeight: preview.height,
      decodedImageSource: preview.source,
      decodedImageWidth: preview.width,
      previewSrc: preview.source,
    } : { ...asset, previewSrc: preview?.status === 'unavailable' ? null : fallback };
  }), [sourceAssets, previewSnapshot, data?.curationRole, data.curatedPicker, showOffline, offlineIds]);
  const unavailableCount = sourceAssets.filter((asset) => !browserAssetHasPreviewCandidate(asset)
    || browserAssetPreviewUnavailable(previewSnapshot.records.get(browserAssetId(asset)), asset)).length;
  // Images finish loading one by one while the person scrolls. Each tile
  // already shows its own image, so the grid records them together, and only
  // once scrolling has paused: re-rendering every tile mid-scroll stutters.
  const previewFlush = useRef(null);
  const publishPreviews = useCallback(() => {
    if (previewFlush.current) return;
    previewFlush.current = afterScrollPause(() => {
      previewFlush.current = null;
      setPreviewSnapshot(value => ({ records: value.records }));
    });
  }, []);
  useEffect(() => () => previewFlush.current?.(), []);
  const markAssetReady = useCallback((id, source, width, height) => {
    const asset = sourceAssets.find((candidate) => browserAssetId(candidate) === id);
    if (!asset || !source || !Number(width) || !Number(height) || !browserPreviewCandidates(asset).includes(source)) return;
    const current = previewSnapshot.records.get(id);
    if (current?.status === 'ready' && current.signature === browserPreviewCandidates(asset).join('\n') && current.source === source && current.width === width && current.height === height) return;
    previewSnapshot.records.set(id, { assetRef: asset, signature: browserPreviewCandidates(asset).join('\n'),
      source, width, height, status: 'ready' });
    publishPreviews();
  }, [sourceAssets, previewSnapshot, publishPreviews]);
  const markAssetUnavailable = useCallback((id) => {
    const asset = sourceAssets.find((candidate) => browserAssetId(candidate) === id);
    if (!asset) return;
    previewSnapshot.records.set(id, { assetRef: asset,
      signature: browserPreviewCandidates(asset).join('\n'), status: 'unavailable' });
    publishPreviews();
  }, [sourceAssets, previewSnapshot, publishPreviews]);
  const renderableIds = useMemo(() => new Set(assets.filter((asset) => (data.curatedPicker && asset.placeable && asset.width && asset.height) || asset.previewSrc
    && browserAssetSupportsPreview(asset)).map(browserAssetId)), [assets, data.curatedPicker]);
  const isAssetRenderable = useCallback((id) => renderableIds.has(id), [renderableIds]);
  const areAssetsRenderable = useCallback((ids) => Array.isArray(ids)
    && ids.length > 0 && ids.every((id) => renderableIds.has(id)), [renderableIds]);
  const scopedAssets = useMemo(() => {
    const items = browserViewAssets(assets, categories, view, data?.usedAssetIds);
    const relationship = preferences.relationshipView;
    return data.curationRole === 'source' && !data.collectionContext && ['owned','created'].includes(relationship)
      ? items.filter(asset => asset[relationship]) : items;
  }, [assets, categories, data?.usedAssetIds, view, data.curationRole, data.collectionContext, preferences.relationshipView]);
  const filteredAssets = useMemo(() => filterAndSortBrowserAssets(scopedAssets,
    { collection: data.remoteSearch ? 'all' : collection, query: data.remoteSearch ? '' : query, sort }),
    [collection, query, scopedAssets, sort, data.remoteSearch]);
  const collections = useMemo(() => [...new Set([...(data.collectionOptions || []), ...assets.map((asset) => String(asset?.collection || '').trim()).filter(Boolean)])].sort(), [assets, data.collectionOptions]);
  const selectedAssets = selectedAssetIds.map((id) => assets.find((asset) => browserAssetId(asset) === id)).filter(Boolean);
  const selectedAsset = selectedAssets.length === 1 ? selectedAssets[0] : null;

  useEffect(() => {
    if (view.kind !== BROWSER_VIEW_KINDS.CATEGORY || data?.status !== 'ready') return;
    if (categories.some(({ id }) => id === view.id)) { setLastCategoryId(view.id); return; }
    setView({ kind: BROWSER_VIEW_KINDS.ALL, id: null });
  }, [categories, view, data?.status, setView]);

  useEffect(() => {
    setSelectedAssetIds((current) => {
      const next = reconcileBrowserSelection(current, filteredAssets);
      return next.length === current.length && next.every((id, index) => id === current[index]) ? current : next;
    });
  }, [filteredAssets]);

  const beginSidebarResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    sidebarResizeGestureRef.current = { pointerId: event.pointerId, startWidth: event.currentTarget.parentElement?.querySelector('.library-browser-sidebar')?.getBoundingClientRect().width || sidebarWidth, startX: event.clientX, maximum: Math.max(160, (event.currentTarget.parentElement?.getBoundingClientRect().width || 520) - 120) };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const updateSidebarResize = (event) => {
    const gesture = sidebarResizeGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const next = clampSidebarWidth(Math.min(gesture.maximum, gesture.startWidth + event.clientX - gesture.startX));
    setSidebarWidth(next);
  };
  const finishSidebarResize = (event) => {
    const gesture = sidebarResizeGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    sidebarResizeGestureRef.current = null;
  };

  const selectAsset = (id, event = {}) => {
    const next = updateBrowserSelection(selectedAssetIds, filteredAssets, id, {
      additive: Boolean(event.ctrlKey || event.metaKey), anchorId: selectionAnchorId, range: Boolean(event.shiftKey),
    });
    setSelectedAssetIds(next.selectedIds); setSelectionAnchorId(next.anchorId);
  };
  const selectForContext = (id) => {
    if (selectedAssetIds.includes(id)) return selectedAssetIds;
    setSelectedAssetIds([id]); setSelectionAnchorId(id); return [id];
  };
  const clearSelection = () => { setSelectedAssetIds([]); setSelectionAnchorId(null); };
  const selectAllVisible = () => {
    const ids = filteredAssets.map(browserAssetId).filter(Boolean);
    setSelectedAssetIds(ids); setSelectionAnchorId(ids.at(-1) || null);
  };
  const selectView = (nextView) => {
    setView(nextView);
    if (nextView.kind === BROWSER_VIEW_KINDS.CATEGORY) setLastCategoryId(nextView.id);
  };
  const selectCategoriesDestination = () => {
    const id = categories.some(({ id }) => id === lastCategoryId) ? lastCategoryId : null;
    if (id) selectView({ kind: BROWSER_VIEW_KINDS.CATEGORY, id });
    return id || null;
  };
  const hasActiveFilters = Boolean(query.trim() || collection !== 'all');
  const clearFilters = () => { setQuery(''); setCollection('all'); };

  return {
    startCategoryId: preferences.startCategoryId, setStartCategory: change('startCategoryId'),
    libraryWidth, setLibraryWidth: change('libraryWidth'),
    relationshipView: preferences.relationshipView, setRelationshipView: change('relationshipView'),
    collapsedSections: preferences.collapsedSections, setCollapsedSections: change('collapsedSections'),
    collection, collections, setCollection, assetSize,
    assetSizeBounds: BROWSER_ASSET_SIZE, setAssetSize,
    sidebarWidth, navigationMode: preferences.navigationMode || 'names', setNavigationMode: change('navigationMode'),
    sidebarResize: { begin: beginSidebarResize, finish: finishSidebarResize, update: updateSidebarResize },
    hideLabels, setHideLabels, query, setQuery,
    sort, setSort, view, selectView, selectCategoriesDestination, lastCategoryId,
    selectedAsset, selectedAssets, selectedAssetIds, selectAsset, selectForContext, clearSelection, selectAllVisible,
    selectedCategory, dialog, setDialog, filteredAssets, viewAssetCount: scopedAssets.length,
    hasActiveFilters, clearFilters, unavailableCount, markAssetReady,
    offlineCount: offlineIds.size, showOffline, setShowOffline, markAssetUnavailable,
    isHidden: id => hiddenIds.has(id), setWorksHidden,
    isAssetRenderable, areAssetsRenderable,
    renderableAssets: assets,
    renderableAssetIds: [...renderableIds],
    move: floatingWindow.move,
    rackWidthResize: floatingWindow.rackWidthResize,
    resize: floatingWindow.resize,
    windowPosition: floatingWindow.windowPosition,
    windowSize: floatingWindow.windowSize,
  };
}
