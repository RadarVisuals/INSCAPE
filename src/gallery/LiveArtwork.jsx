import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import ArtworkSvgDocument from '../artwork/ArtworkSvgDocument.jsx';
import { assetPictureUrl, useLivePicture } from '../artwork/livePictures.js';
import { projectStudioTransform } from '../studio/saving/studioTransform.js';
import { homeCamera, stepAside, coveredByInformation } from './viewerCamera.js';

// A living SVG in the viewer is the work itself, not a picture of it: it runs
// in its own sandbox and takes the pointer, the wheel and the keys. One that
// follows its window gets all the room; any other is shown whole. That one steps
// aside for its information (`beside`), without ever changing size.
export default function LiveArtwork({ entry, beside, onReady }) {
  const room = useRef(null);
  const { artwork, model: { area } } = entry;
  const { src } = useLivePicture(assetPictureUrl(artwork.asset));
  const [size, setSize] = useState(null), [follows, setFollows] = useState(false);
  useLayoutEffect(() => {
    const measure = () => setSize({ width: room.current.clientWidth, height: room.current.clientHeight });
    measure();
    // In the same frame, so the room and the work in it never show apart.
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(room.current);
    return () => observer.disconnect();
  }, []);
  const camera = size && homeCamera(area, size);
  const [aside, setAside] = useState(null);
  useLayoutEffect(() => {
    setAside(beside && size && !follows ? stepAside(homeCamera(area, size), area, size, coveredByInformation(room.current)) : null);
  }, [beside, size, follows, area]);
  const place = follows ? { left: 0, top: 0, ...size }
    : camera && { left: camera.offset.x, top: camera.offset.y, width: area.width * camera.scale, height: area.height * camera.scale };
  const { swapped, css } = projectStudioTransform(artwork.transform, artwork.asset.media);
  return <div ref={room} className="composition-overview-preview" data-living data-follows={follows || undefined}>
    {place && <div className="composition-overview-canvas" data-world-width={follows ? size.width : area.width} style={{ ...place, translate: aside ? `${aside.x}px ${aside.y}px` : '0px 0px' }}>
      <div className="living-artwork" style={{ width: swapped ? place.height : place.width, height: swapped ? place.width : place.height,
        transform: `translate(-50%, -50%) ${css}` }}>
        {src && <ArtworkSvgDocument src={src} title={entry.name}
          onViewport={(_size, own) => setFollows(own)} onReady={controls => {
            controls.beginInspection();
            onReady(controls);
          }} />}
      </div>
    </div>}
  </div>;
}
