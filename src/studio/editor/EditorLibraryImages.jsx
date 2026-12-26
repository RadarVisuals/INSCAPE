import { librarySourceLabel } from '../../library/librarySourceLabel.js';
import { Check, Minus } from 'lucide-react';
import { imageResourceIdentity } from '../../library/data/resolveContentUrl.js';
import { useState } from 'react';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';
import { assetForPlacement } from '../saving/domain/placementMedia.js';
import LibraryArtworkImage from '../../artwork/LibraryArtworkImage.jsx';
import {
  firstLivePreview,
  libraryFileFormat,
  libraryFilename,
  libraryPreviewCandidates,
  libraryPreviewTimeout,
  rememberArtworkPreview,
  previewLoaded,
  rememberFailedPreview,
  rememberLoadedPreview,
} from '../../library/data/libraryImagePreview.js';

export function libraryImageChoices(asset) {
  const seen = new Set();
  return (asset.imageGroups || asset.assetRecord?.imageGroups || []).flatMap((group) => {
    const sources = [...new Set([group.originalImageUrl, group.imageUrl, ...(group.variants || []).map(({ url }) => url)]
      .map(resolvePublishedAssetUrl).filter(Boolean))];
    if (!sources.length || seen.has(sources[0])) return [];
    seen.add(sources[0]); return [{ ...group, sources, index: group.index, fileType: group.fileType }];
  });
}

export function libraryCategoryImage(asset) {
  if (asset.isCollection) return null;
  return asset.selectedMedia?.url || resolvePublishedAssetUrl(asset.src || asset.originalImageUrl || asset.previewSrc)
    || libraryImageChoices(asset)[0]?.sources[0] || null;
}

export function CurationMark({ entries, url }) {
  if (!entries || (url && entries.length && !entries.some(entry => imageResourceIdentity(entry.url) === imageResourceIdentity(url)))) return null;
  const partial = !url && entries.length > 0;
  const Icon = partial ? Minus : Check;
  const label = partial ? `${entries.length} selected in your library` : 'In your library';
  return <span className="curation-included" aria-label={label} title={label}><Icon size={12} strokeWidth={2.5} aria-hidden="true" /></span>;
}

export function ImageChoice(props) {
  const { choice, workspace } = props;
  const candidates = libraryPreviewCandidates({ ...choice, originalImageUrl: choice.sources[0] }, workspace?.assetSize, globalThis.devicePixelRatio || 1);
  return <ImageChoicePreview key={candidates.join("|")} {...props} candidates={candidates} />;
}

function ImageChoicePreview({ asset, choice, number, onActivate, onPointerDown, workspace, onContext, candidates }) {
  const [candidate, setCandidate] = useState(() => firstLivePreview(candidates));
  const [dimensions, setDimensions] = useState(null);
  const originalSource = choice.sources[0];
  const src = candidates[candidate];
  const original = !workspace?.curatedPicker && candidate > 0 && candidates.slice(0, candidate).includes(originalSource) && choice.sources.includes(src) ? src : originalSource;
  const format = libraryFileFormat(original, choice.fileType);
  const filename = libraryFilename(original);
  const id = asset.stableAssetId || asset.id;
  const selected = workspace?.selectedAssetIds.includes(id) && workspace.selectedImage?.assetId === id && workspace.selectedImage.media.url === original;
  const selectedAsset = (dimensions || (workspace?.curatedPicker && choice.width && choice.height)) && { ...assetForPlacement(asset, { selectedMedia: {
    url: original, width: choice.width || (src === original ? dimensions.width : null),
    height: choice.height || (src === original ? dimensions.height : null) } }),
    previewSrc: src, thumbnailUrl: src, previewCandidates: candidates };
  const picked = selectedAsset && workspace?.pickNumber?.(selectedAsset) || 0;
  const click = event => {
    if (!selectedAsset) return;
    if (workspace?.pick) workspace.pick(event, selectedAsset);
    else workspace?.selectAsset(id, event, selectedAsset.selectedMedia);
  };
  return <button className="library-browser-asset" type="button" aria-label={`Image ${number} of ${asset.title || asset.name}`}
    title={filename + " · " + format} data-selected={selected || undefined} data-picked={picked || undefined}
    aria-pressed={workspace ? workspace.pickNumber ? picked > 0 : selected : undefined} onClick={click}
    onContextMenu={(event) => { if (onContext && selectedAsset) { event.preventDefault(); event.stopPropagation(); onContext(event, selectedAsset); } }}
    aria-disabled={!selectedAsset} onDoubleClick={(event) => selectedAsset && !workspace?.pick && onActivate(event, selectedAsset)}
    onKeyDown={(event) => {
      if (onContext && (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10')) {
        event.preventDefault(); event.stopPropagation(); if (selectedAsset) onContext(event, selectedAsset); return;
      }
      if (event.key === 'Enter' && selectedAsset) { event.preventDefault(); onActivate(event, selectedAsset); } }}
    onPointerDown={(event) => selectedAsset && onPointerDown?.(event, selectedAsset, { isAssetRenderable: () => true })}>
    <span className="library-browser-asset__media">
      {picked > 0 && <span className="library-browser-asset__picked">{picked}</span>}
      {src ? <LibraryArtworkImage key={src} fileType={choice.fileType} alt="" draggable="false" src={src} onLoad={(event) => {
        const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
        setDimensions({ width, height });
        rememberLoadedPreview(src);
        rememberArtworkPreview(original, src, width, height);
      }} deferUntilVisible={!previewLoaded(src)} loadTimeoutMs={libraryPreviewTimeout(src)} onError={(reason) => {
        if (!reason?.timedOut) rememberFailedPreview(src);
        setDimensions(null);
        setCandidate((value) => firstLivePreview(candidates, value + 1));
      }} /> : <span>{workspace?.curationRole === 'destination' || workspace?.curatedPicker ? [asset.title || id, filename].filter(Boolean).join(' / ') : 'Image unavailable'}</span>}
      {workspace?.curationRole === 'source' && <CurationMark entries={workspace.curatedImages?.get(id)} url={original} />}
      <small className="library-file-format">{format}</small>
    </span>
    {!workspace?.hideLabels && <span className="library-browser-asset__record"><strong title={filename}>{filename}</strong>
      {workspace && <small>{librarySourceLabel(asset)}</small>}
      {dimensions && <small>{dimensions.width} × {dimensions.height}</small>}</span>}
  </button>;
}
