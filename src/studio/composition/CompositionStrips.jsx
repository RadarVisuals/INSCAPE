import { useState } from 'react';
import LibraryArtworkImage from '../../artwork/LibraryArtworkImage.jsx';
import { libraryPreviewUrl } from '../../library/data/libraryImagePreview.js';
import './compositionStrips.css';

// The light copy a strip paints: a sized preview from the image service, or
// for on-chain SVG (Burnt Pix holds thousands of squares) a bitmap made once
// from the vector, so opening and closing strips never redraws the vector.
const PREVIEW_WIDTH = 640;
const stripSource = asset => libraryPreviewUrl(asset.media.url, PREVIEW_WIDTH, asset.media.fileType || asset.media.mimeType);

// An open strip grows towards a square as tall as the cell, but never past
// this share of its width, so the closed strips stay readable as strips.
const OPEN_SHARE = 0.7;
export function stripGrowth(count, width, height) {
  if (count < 2 || !(width > 0) || !(height > 0)) return 1;
  const open = Math.min(height, width * OPEN_SHARE), closed = (width - open) / (count - 1);
  return Math.max(1, open / Math.max(closed, 1));
}

// A cell's works as thin strips side by side. Pointing at one opens it to a
// larger view; clicking picks it, and a details cell that follows this cell
// shows the picked work. The picked strip stays open once the pointer leaves.
// Without onPick (the editor) the strips only show.
export default function CompositionStrips({ works, width, height, picked = null, onPick = null }) {
  const [pointed, setPointed] = useState(null);
  const interactive = Boolean(onPick);
  const open = interactive ? pointed ?? picked : null;
  const grow = stripGrowth(works.length, width, height);
  const Strip = interactive ? 'button' : 'div';
  return <div className="composition-strips" data-interactive={interactive || undefined}
    onPointerLeave={() => setPointed(null)}>
    {works.map(item => {
      const asset = item.artwork.asset, name = asset.name || item.name || 'Artwork';
      return <Strip key={item.id} className="composition-strip" data-open={open === item.id || undefined}
        data-picked={interactive && picked === item.id || undefined} style={{ flexGrow: open === item.id ? grow : 1 }}
        {...(interactive && { type: 'button', 'aria-label': name, 'aria-pressed': picked === item.id,
          onPointerEnter: event => { if (event.pointerType !== 'touch') setPointed(item.id); },
          onFocus: () => setPointed(item.id), onBlur: () => setPointed(null),
          onClick: event => { event.stopPropagation(); onPick(item.id); } })}>
        <LibraryArtworkImage src={stripSource(asset)} fileType={asset.media.fileType || asset.media.mimeType}
          alt="" draggable="false" deferUntilVisible />
      </Strip>;
    })}
  </div>;
}
