import { markPreviewPainted } from '../app/navigation/initialArtworkPaint.js';
import { memo, useState } from 'react';
import ShapeSurface from '../studio/shape/ShapeSurface.jsx';
import { assetPictureUrl, useLivePicture } from './livePictures.js';
import { projectStudioTransform, projectStudioImageRenderRectangle } from '../studio/saving/studioTransform.js';
import { projectCroppedMediaRectangle } from './focus/focusCrop.js';
import { fitNativeMediaRectangle } from './mediaRectangle.js';
import ArticleView from '../studio/text/ArticleView.jsx';
import { artworkPreview } from '../library/data/libraryImagePreview.js';
import { textWindowStyle } from '../studio/text/domain/article.js';

const sameGeometry = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function ImageMiniature({ source, width, height }) {
  const artwork = source.artwork, media = artwork?.asset?.media;
  const { src } = useLivePicture(assetPictureUrl(artwork?.asset));
  const [failed, setFailed] = useState(null), [painted, setPainted] = useState(null);
  // A tile on a phone showed a copy: it stays until the original is there, also when that never comes.
  const copy = painted === src ? null : artworkPreview(src)?.url;
  if (!media || !src || failed === src && !copy) return <div className="navigator-media-missing"><span>Image</span></div>;
  const projection = projectStudioTransform(artwork.transform, media, source.crop);
  const rectangle = { left: 0, top: 0, width, height };
  const fitted = source.crop ? projectCroppedMediaRectangle(rectangle, projection.dimensions, projection.crop) : fitNativeMediaRectangle(rectangle, projection.dimensions);
  const image = projectStudioImageRenderRectangle(fitted, projection);
  const place = { x: image.left, y: image.top, width: image.width, height: image.height, preserveAspectRatio: 'none',
    transform: `translate(${fitted.left + fitted.width / 2} ${fitted.top + fitted.height / 2}) scale(${artwork.transform.mirrorX ? -1 : 1} ${artwork.transform.mirrorY ? -1 : 1}) rotate(${artwork.transform.quarterTurns * 90}) translate(${-image.left - image.width / 2} ${-image.top - image.height / 2})` };
  return <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
    {copy && <image {...place} href={copy} />}
    {failed !== src && <image key={src} {...place} data-preview-paint="pending" href={src} onError={() => setFailed(src)}
      onLoad={event => { markPreviewPainted(event); setPainted(src); }} />}
  </svg>;
}
export default memo(function SpaceMiniature({ item, paint }) {
  const { source, id, scale = 1 } = item;
  const frame = { ...item.frame, width: item.frame.width / scale, height: item.frame.height / scale };
  let content;
  if (source?.kind === 'image') content = <ImageMiniature source={source} width={frame.width} height={frame.height} />;
  else if (source?.kind === 'shape') content = <ShapeSurface record={source.record} radius={source.radius} />;
  else if (source?.kind === 'text') {
    const { article } = source;
    content = <div className="text-module-body" style={{ ...textWindowStyle(article),
      '--space-content-scale': 1, '--space-content-width': `${frame.width}px`, '--space-paint-width': `${frame.width}px`, '--space-paint-height': `${frame.height}px` }}><ArticleView article={article} /></div>;
  } else content = <span>{source?.name || item.name || 'Content'}</span>;
  return <div data-navigator-object={id} className={`navigator-object${source ? '' : ' navigator-object--missing'}`} style={{ ...item.frame, ...paint, clipPath: item.clip, '--space-content-scale': 1, '--space-density': 1 }}>
    <div className="navigator-object-content" style={{ width: paint?.width ?? frame.width, height: paint?.height ?? frame.height, transform: paint ? undefined : `scale(${scale})` }}>{content}</div></div>;
}, (a, b) => a.item.source === b.item.source && a.item.scale === b.item.scale && sameGeometry(a.item.frame, b.item.frame) && a.item.name === b.item.name && a.item.clip === b.item.clip && sameGeometry(a.paint, b.paint));
