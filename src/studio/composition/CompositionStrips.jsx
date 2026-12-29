import { assetPictureUrl } from '../../artwork/livePictures.js';
import { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import NftDetailsCard from './NftDetailsCard.jsx';
import LibraryArtworkImage from '../../artwork/LibraryArtworkImage.jsx';
import { libraryPreviewUrl } from '../../library/data/libraryImagePreview.js';
import { workName } from '../../library/workName.js';
import './compositionStrips.css';

// The light copy a strip paints: a sized preview from the image service, or
// for on-chain SVG (Burnt Pix holds thousands of squares) a bitmap made once
// from the vector, so opening and closing strips never redraws the vector.
const PREVIEW_WIDTH = 640;
const stripSource = asset => libraryPreviewUrl(assetPictureUrl(asset), PREVIEW_WIDTH, asset.media.fileType || asset.media.mimeType);

// An open strip grows towards a square as tall as the cell, but never past
// this share of its width, and the closed strips keep at least MIN_CLOSED
// pixels each, so they stay readable as works and not as thin lines.
const OPEN_SHARE = 0.5;
const MIN_CLOSED = 40;
// The space between strips, as in compositionStrips.css.
const GAP = 3;
export function stripGrowth(count, width, height) {
  if (count < 2 || !(width > 0) || !(height > 0)) return 1;
  const open = Math.min(height, width * OPEN_SHARE, width - (count - 1) * MIN_CLOSED);
  const closed = (width - open) / (count - 1);
  return Math.max(1, open / Math.max(closed, 1));
}

// The work of the strip painted under a screen point, if any.
export function stripAt(x, y) {
  // The editor paints strips under a layer that takes no pointer, so look by box.
  const inside = element => { const box = element.getBoundingClientRect();
    return x >= box.left && x < box.right && y >= box.top && y < box.bottom; };
  return [...document.querySelectorAll('.composition-strip[data-work]')].find(inside)?.dataset.work || null;
}

// A strip opens once the pointer rests on it, so sweeping across the strips
// does not open and close every one on the way.
const REST_MS = 140;
function usePointedStrip() {
  const [pointed, setPointed] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const point = (id, delay = REST_MS) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPointed(id), delay);
  };
  return [pointed, point, id => { clearTimeout(timer.current); setPointed(id); }];
}

// A cell's works as thin strips side by side. Pointing at one opens it to a
// larger view; clicking picks it, and the picked strip stays open once the
// pointer leaves. The open strip carries a small info mark: it lays the work's
// details over the strips, which stay visible behind, dimmed.
// Without onPick (the editor) the strips only show, the picked one open.
export default function CompositionStrips({ works, width, height, picked = null, onPick = null }) {
  const [pointed, point, setPointed] = usePointedStrip(), [info, setInfo] = useState(null);
  const interactive = Boolean(onPick);
  const described = works.find(item => item.id === info) || null;
  // While the details show, their work stays open.
  const open = described ? described.id : interactive ? pointed ?? picked : picked;
  const grow = stripGrowth(works.length, width, height);
  useEffect(() => {
    if (!described) return undefined;
    const close = event => { if (event.key === 'Escape') setInfo(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [described]);
  // Each image keeps the size it has in an open strip and stays centred, so
  // while strips open and close only their edges move, never the picture.
  const gaps = GAP * Math.max(0, works.length - 1);
  const openWidth = works.length < 2 ? width : (width - gaps) * grow / (grow + works.length - 1);
  return <div className="composition-strips" data-interactive={interactive || undefined}
    data-described={described ? true : undefined}
    style={{ '--strip-open-width': `${Math.max(1, openWidth)}px` }}
    onPointerLeave={() => point(null)}>
    {works.map(item => {
      const asset = item.artwork.asset, name = workName(asset);
      const pick = () => { setInfo(null); onPick(item.id); };
      return <div key={item.id} className="composition-strip" data-work={item.id} data-open={open === item.id || undefined}
        data-picked={picked === item.id || undefined} style={{ flexGrow: open === item.id ? grow : 1 }}
        {...(interactive && { role: 'button', tabIndex: 0, 'aria-label': name, 'aria-pressed': picked === item.id,
          onPointerEnter: event => { if (event.pointerType !== 'touch') point(item.id); },
          onFocus: event => { if (event.target === event.currentTarget) setPointed(item.id); },
          onClick: event => { event.stopPropagation(); pick(); },
          onKeyDown: event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); pick(); } } })}>
        <LibraryArtworkImage src={stripSource(asset)} fileType={asset.media.fileType || asset.media.mimeType}
          alt="" draggable="false" deferUntilVisible />
        {interactive && <button type="button" className="composition-strip-info" aria-label={`About ${name}`}
          tabIndex={open === item.id ? 0 : -1}
          onClick={event => { event.stopPropagation(); setInfo(item.id); }}><Info aria-hidden="true" /></button>}
      </div>;
    })}
    {described && <div className="composition-strips-details" onClick={event => event.stopPropagation()}>
      <NftDetailsCard asset={described.artwork.asset} ink="#f4f2ec" />
      <button type="button" className="composition-strip-info" data-close aria-label="Close the details" autoFocus
        onClick={event => { event.stopPropagation(); setInfo(null); }}><X aria-hidden="true" /></button>
    </div>}
  </div>;
}
