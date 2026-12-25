import { useLayoutEffect, useRef, useState } from 'react';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import { paintOf } from '../app/theme/pageColours.js';
import { compositionModuleWindow } from './composition/compositionEditorDocument.js';
import CompositionProfileCard from './composition/CompositionProfileCard.jsx';
import { cellGround, profileTileInk } from './composition/profileTileInk.js';
import { useProfilePageScale } from './composition/profilePageScale.js';
import { profileTileLayout } from './composition/profileTileLayout.js';
import { themeCanvasColor } from './composition/scapeColors.js';

const NO_TILE = { width: 320, height: 420 };
const MAX_HEIGHT = 460;

export const profileTileOf = page => page.cells.find(cell => cell.tile === 'profile') || null;

// The profile card as it stands on the maker's page, in the colours of that page
// and in its own shape and size there, with what the maker is typing now. It shrinks as a whole where
// the tile is larger than the room for it.
export default function StudioCardPreview({ page, profileAddress, identityPresentation, colours }) {
  const { mode } = useInterfaceTheme();
  const host = useRef(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setRoom(host.current.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const cell = profileTileOf(page);
  const shape = cell && page.shapes.find(item => item.id === cell.id);
  const pageScale = useProfilePageScale(page);
  const tile = cell && compositionModuleWindow(page, cell.id) || NO_TILE;
  const width = tile.width * pageScale;
  const height = tile.height * pageScale;
  const scale = Math.min(1, room / width, MAX_HEIGHT / height);
  const ground = themeCanvasColor(mode);
  const { palette, style } = paintOf(colours, mode);
  return <figure className="studio-card-preview">
    <div className="studio-card-preview-page" data-palette={palette} style={style}><div ref={host}>{room > 0 && <div className="studio-card-preview-frame" style={{ width: width * scale, height: height * scale,
      background: `rgb(${cellGround(shape, ground).join(' ')})`, borderRadius: (cell?.radius || 0) * pageScale * scale }}>
      <div style={{ position: 'relative', width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <CompositionProfileCard address={profileAddress} identityPresentation={identityPresentation} font={page.font}
          ink={profileTileInk(shape, ground)} interactive={false} layout={cell ? profileTileLayout(cell) : undefined}
          overPicture={Boolean(cell?.members.some(id => page.imageModules.some(image => image.id === id)))} />
      </div>
    </div>}</div></div>
    <figcaption className="studio-brand-note">
      {cell ? 'The card on your page.' : 'Your page has no profile tile yet. Add one in the editor.'}
    </figcaption>
  </figure>;
}
