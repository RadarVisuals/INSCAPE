import { assetPictureUrl, useLivePicture } from '../../artwork/livePictures.js';
import LibraryArtworkImage from '../../artwork/LibraryArtworkImage.jsx';
import { useState } from 'react';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';
import { Image, Info, UserRound } from 'lucide-react';
import { libraryPreviewUrl } from '../../library/data/libraryImagePreview.js';
import { ArtworkPaused } from '../../artwork/ArtworkPaused.js';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import { useProfileIdentity } from '../../profile/identity/index.js';
import ProfileAvatar from '../../profile/ProfileAvatar.jsx';
import CompositionPresentation from '../composition/CompositionPresentation.jsx';
import ScapeTile from '../composition/ScapeTile.jsx';
import { slideIndex, slideOf } from '../composition/cellSlides.js';

export function ImageSample({ url, size }) {
  const { src } = useLivePicture(url);
  return <PictureSample key={src} url={src} size={size} />;
}

function PictureSample({ url, size = 64 }) {
  const original = resolvePublishedAssetUrl(url);
  const [src, setSrc] = useState(() => libraryPreviewUrl(url, size));
  return <span className="space-layer-image">
    {src ? <LibraryArtworkImage src={src} alt="" loading="lazy" decoding="async" draggable={false}
      onError={() => setSrc(src === original ? null : original)} /> : <Image />}
  </span>;
}

function LayerSample({ item }) {
  const record = item?.record;
  if (item?.key === 'imageModules') {
    const url = assetPictureUrl(record.artwork?.asset);
    return <ImageSample key={url} url={url} />;
  }
  if (item?.key === 'texts') {
    const article = record.article;
    const text = article.content?.content?.flatMap(block => block.content || []).find(node => node.text?.trim())?.text;
    return <span style={{ backgroundColor: article.appearance?.background }}>{(text?.trim() || article.title || 'Aa').slice(0, 2)}</span>;
  }
  return <span data-grid={record?.kind === 'grid' || undefined} style={{ color: record?.color, backgroundColor: record?.kind === 'grid' ? undefined : record?.color, opacity: record?.opacity }} />;
}

function ProfileSample({ address }) {
  const identity = useProfileIdentity(address);
  return <span className="space-layer-image"><ProfileAvatar candidates={identity?.profileImageCandidates} url={identity?.avatarUrl} alt="" fallback={<UserRound />} /></span>;
}

// A cell is known by what it shows now, a layer by itself.
export function CellThumbnail({ cell, context, byId, profileAddress }) {
  const scape = cellScape(context.store.getComposition(), cell);
  if (scape) return <span className="space-layer-thumb" aria-hidden="true"><span>
    <ArtworkPaused.Provider value><CompositionPresentation snapshot={context.scapeSnapshot}>
      <ScapeTile link={scape} view={cell.scapeView} color={cell.scapeColor} work={cell.scapeWork} />
    </CompositionPresentation></ArtworkPaused.Provider></span></span>;
  if (cell.tile) return <span className="space-layer-thumb" aria-hidden="true"><ProfileSample address={profileAddress} /></span>;
  if (cell.details) return <span className="space-layer-thumb" aria-hidden="true"><span><Info /></span></span>;
  const shown = cell.members.filter(id => slideOf(cell, id) === slideIndex(cell, context.slidePositions) && byId.has(id));
  return <LayerThumbnail items={(shown.length ? shown : [cell.id]).slice(0, 4).map(id => byId.get(id))} />;
}

export default function LayerThumbnail({ items }) {
  return <span className="space-layer-thumb" aria-hidden="true" data-multiple={items.length > 1 || undefined}>
    {items.map((item, index) => <LayerSample key={item?.id || index} item={item} />)}
  </span>;
}
