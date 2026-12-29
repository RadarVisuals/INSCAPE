import { artworkPreview, rememberArtworkPreview } from '../../library/data/libraryImagePreview.js';
import { useFittingPicture } from './fittingPicture.js';
import { cloneElement, memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNearView } from '../../artwork/useNearView.js';
import { projectStudioTransform, projectStudioImageRenderRectangle } from '../saving/studioTransform.js';
import { projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
import { fitNativeMediaRectangle, alignContainedMediaRectangle, mediaWithDecodedShape } from '../../artwork/mediaRectangle.js';
import { isLivePictureUrl } from '../../publication/domain/livePicture.js';
import { assetPictureUrl, livePictures, useLivePicture } from '../../artwork/livePictures.js';
import { isPictureSource, useArtworkMediaType } from '../../artwork/useSvgArtwork.js';
import ProjectedSvgArtwork from '../../artwork/ProjectedSvgArtwork.jsx';

// Sources decoded once in this page, with their real pixel size. A copy of an
// artwork (a tile flying to the viewer) then paints at once instead of starting empty.
// Kept small: the latest sources only, and never a long inline picture.
const decodedSources = new Map();
const DECODED_LIMIT = 200, DECODED_SOURCE_LENGTH = 2048;
function rememberDecoded(src, size) {
  if (src.length > DECODED_SOURCE_LENGTH) return;
  decodedSources.delete(src);
  decodedSources.set(src, size);
  if (decodedSources.size > DECODED_LIMIT) decodedSources.delete(decodedSources.keys().next().value);
}

// Loads a picture ahead, so that its artwork paints at once when it is opened.
// A living SVG runs its own document and is left alone.
export async function prepareArtworkPicture(asset) {
  const address = assetPictureUrl(asset);
  const src = isLivePictureUrl(address) ? livePictures.snapshot(address).src : address;
  if (!src || decodedSources.has(src) || !await isPictureSource(src)) return;
  const image = new Image();
  image.decoding = 'async';
  image.src = src;
  await image.decode();
  rememberDecoded(src, { width: image.naturalWidth, height: image.naturalHeight });
}

// Stops loading a picture that is no longer needed. Without a source its
// decode() would never end and would keep the page it was on in memory; with
// another source it ends at once.
const NO_PICTURE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const dropPicture = image => { image.src = NO_PICTURE; };

// A picture on the blockchain says its size with it, any other once decoded: the
// file itself, or the copy of it that a tile shows.
const pictureShape = address => isLivePictureUrl(address) ? livePictures.snapshot(address)
  : decodedSources.get(address) || decodedSources.get(artworkPreview(address)?.url);

// The size an artwork is painted from: the decoded file's shape once known.
export const paintedArtworkMedia = artwork => mediaWithDecodedShape(artwork.asset.media,
  pictureShape(assetPictureUrl(artwork.asset)));

// Where the whole artwork, turned as placed, lies around the frame that crops it.
export function placedArtwork(artwork, media, frame, crop = artwork.crop, alignment) {
  const projection = projectStudioTransform(artwork.transform, media, crop);
  const fitted = crop ? alignContainedMediaRectangle(frame, projectCroppedMediaRectangle(frame, projection.dimensions, projection.crop), alignment)
    : fitNativeMediaRectangle(frame, projection.dimensions, alignment);
  return { projection, fitted };
}

// Where the whole artwork lies, in shares of the box it is drawn in: read by the
// slide between two pages that both show it (cardSlide.js).
const mediaShare = (fitted, { left, top, width, height }) =>
  [(fitted.left - left) / width, (fitted.top - top) / height, fitted.width / width, fitted.height / height].map(share => +share.toFixed(5)).join(' ');

// One SVG viewport owns projection and clipping, in canvas coordinates.
export default memo(function ImageArtwork(props) {
  const address = assetPictureUrl(props.artwork.asset);
  // A picture on the blockchain is large and slow to draw: one far down the
  // page is only read once the visitor comes near it.
  const place = useRef(null);
  const near = useNearView(place, isLivePictureUrl(address) && !livePictures.snapshot(address).src);
  const { src, failed, live, retry } = useLivePicture(near ? address : null);
  const [attempt, setAttempt] = useState(0);
  // Retry only this artwork's media. Remounting its attempt also cancels type
  // detection and disposable WebP preparation, without replacing the artwork plane.
  return <ImageArtworkAttempt key={`${src}:${attempt}`} {...props} place={place} near={near} address={address} src={src} unread={failed}
    onRetry={() => {
      if (live) retry();
      setAttempt(current => current === attempt ? current + 1 : current);
    }} />;
});

function ImageArtworkAttempt({ artwork, place: placeRef, near, address, src, unread, rectangle, visible = rectangle, alignment, crop = artwork.crop, recoveryHost, recoveryMode, onRetry, onRecoverFocus, htmlSvgViewport = false, inspecting = false }) {
  const preview = artworkPreview(src);
  const { svg, pending } = useArtworkMediaType(src);
  const native = mediaWithDecodedShape(artwork.asset.media, pictureShape(address));
  // A living SVG that follows its viewport takes the shape of its frame, so
  // neither Fit nor Fill leaves bars or cuts it off. Where the canvas cuts the
  // frame off, the visible part is its viewport.
  const [followsFrame, setFollowsFrame] = useState(false);
  const turned = artwork.transform.quarterTurns % 2 === 1;
  const media = !followsFrame ? native : turned
    ? { width: visible.height, height: visible.width }
    : { width: visible.width, height: visible.height };
  const place = followsFrame ? visible : rectangle;
  // Only a picture that had to wait for its source, with no preview shown
  // meanwhile, fades in; one already decoded in this page shows at once.
  const [waited] = useState(() => !decodedSources.has(src) && !artworkPreview(src));
  const { quarterTurns, mirrorX, mirrorY } = artwork.transform;
  const { projection, fitted } = placedArtwork(artwork, media, place, crop, alignment);
  const image = projectStudioImageRenderRectangle(fitted, projection);
  const share = mediaShare(fitted, rectangle);
  // The attempt owns one source for its entire lifetime. A tile on a phone shows
  // a copy of it at the size it is seen.
  const { shown, giveUp } = useFittingPicture(src, { node: placeRef, width: image.width, ownWidth: native?.width });
  const [loadState, setLoadState] = useState(null);
  const { status, show: showStatus } = loadState?.source === shown ? loadState
    : { status: decodedSources.has(shown) ? 'ready' : 'loading', show: false };
  useEffect(() => {
    if (!near || pending || svg || src && !shown || decodedSources.has(shown)) return undefined;
    if (!src) {
      // A picture on the blockchain that is still being read, or cannot be.
      setLoadState({ source: shown, status: unread ? 'failed' : 'loading', show: unread });
      const slow = setTimeout(() => setLoadState(current => ({ ...current, show: true })), 180);
      return () => clearTimeout(slow);
    }
    let active = true;
    setLoadState({ source: shown, status: 'loading', show: false });
    const image = new Image(); image.decoding = 'async'; image.src = shown;
    // Loading an SVG <image> is not proof that its bitmap has been decoded.
    // Each mounted source owns a bounded decoder and its recovery state.
    const loading = setTimeout(() => { if (active) setLoadState({ source: shown, status: 'loading', show: true }); }, 180);
    const finish = status => {
      if (!active) return;
      active = false; clearTimeout(loading); clearTimeout(timeout);
      if (status === 'failed') dropPicture(image);
      // Without its copy a tile shows the original.
      if (status === 'failed' && shown !== src) giveUp();
      else setLoadState({ source: shown, status, show: true });
    };
    const timeout = setTimeout(() => finish('failed'), 15000);
    image.decode().then(() => {
      if (!active) return;
      const size = { width: image.naturalWidth, height: image.naturalHeight };
      rememberDecoded(shown, size);
      // The opened work shows the largest copy until its original is there.
      if (shown !== src && !(artworkPreview(src)?.width >= size.width)) rememberArtworkPreview(src, shown, size.width, size.height);
      finish('ready');
    }).catch(() => finish('failed'));
    return () => { active = false; clearTimeout(loading); clearTimeout(timeout); dropPicture(image); };
  }, [src, shown, giveUp, near, pending, svg, unread]);
  // Status belongs beside the canvas button, outside transformed artwork and
  // its interaction tree. SVG retains its existing loader and retry lifecycle.
  const renderStatus = (node, state) => recoveryHost ? createPortal(recoveryMode === 'inspect'
    ? <span className="image-module__inspection-status" role="status" data-artwork-loading={state === 'loading' || undefined}>{state === 'loading' ? 'Loading artwork…' : 'Artwork unavailable. Return to Image to retry.'}</span>
    : cloneElement(node, {
    className: 'image-module__status image-module__recovery-status',
    'data-artwork-loading': state === 'loading' || undefined,
    onPointerDown: event => event.stopPropagation(),
    onClick: event => {
      event.stopPropagation();
      // Return focus only when Retry removes the currently focused button.
      // A later load result must never steal newer focus.
      const button = event.target.closest('button');
      if (button && document.activeElement === button) {
        onRecoverFocus?.();
      }
    },
    onDoubleClick: event => event.stopPropagation(),
    onKeyDown: event => event.stopPropagation(),
  }), recoveryHost) : null;
  if (svg) return <ProjectedSvgArtwork src={src} title={artwork.asset.name || 'Untitled artwork'} width={rectangle.width} height={rectangle.height}
    dimensions={native} mediaShare={share} onFollowsViewport={setFollowsFrame} mediaStyle={{ ...image, transform: projection.css }} renderStatus={renderStatus} htmlViewport={htmlSvgViewport} inspecting={inspecting} />;
  // The source is only given to the SVG once it is decoded. Safari does not
  // repaint an SVG <image> that finishes loading inside a composited layer,
  // so a cold load left the artwork empty until something else repainted.
  return <><svg ref={placeRef} className="image-module__artwork" data-media-state={near ? status : 'far'} data-media-share={share}
    data-media-arrived={waited && (!preview || preview.url === shown) && status === 'ready' || undefined}
    viewBox={`0 0 ${rectangle.width} ${rectangle.height}`} preserveAspectRatio="none" aria-hidden="true">
    <image decoding="sync" href={status === 'ready' ? shown : preview?.url} x={image.left} y={image.top} width={image.width} height={image.height}
      preserveAspectRatio="none" transform={`translate(${fitted.left + fitted.width / 2} ${fitted.top + fitted.height / 2}) scale(${mirrorX ? -1 : 1} ${mirrorY ? -1 : 1}) rotate(${quarterTurns * 90}) translate(${-image.left - image.width / 2} ${-image.top - image.height / 2})`} />
  </svg>
    {status !== 'ready' && showStatus && (!preview || status === 'failed')
      && renderStatus(<span role="status">
        {status === 'failed' ? <>Artwork unavailable.<button type="button" className="workflow-tactile-control"
          data-space-recovery-control onClick={onRetry}>Retry artwork</button></> : 'Loading artwork…'}
      </span>, status)}
  </>;
}
