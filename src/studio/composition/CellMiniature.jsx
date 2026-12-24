import { lazy, memo, Suspense } from 'react';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import ScapeTile from './ScapeTile.jsx';
import CompositionStrips from './CompositionStrips.jsx';
import NftDetailsCard from './NftDetailsCard.jsx';
import { describedWork, stripWorks } from './nftDetails.js';
import { canvasColor, themeCanvasColor } from './scapeColors.js';
import { profileTileInk } from './profileTileInk.js';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';

const CompositionProfileCard = lazy(() => import('./CompositionProfileCard.jsx'));

// What a cell shows by itself, a scape, the profile card, strips or the details
// of a work, for the map of the Navigator. The works placed in a cell are
// painted there one by one, as on the canvas.
export default memo(function CellMiniature({ composition, cell, frame, profileAddress, scapeColor, slidePositions, stripPicks }) {
  const { mode } = useInterfaceTheme();
  const scape = cellScape(composition, cell);
  if (!(scape || cell.tile || cell.strips || cell.details)) return null;
  const { width, height } = frame;
  const ink = profileTileInk(composition.shapes.find(item => item.id === cell.id), canvasColor(composition) || themeCanvasColor(mode));
  return <div className="navigator-cell" style={{ ...frame, borderRadius: cell.radius || 0 }}>
    {scape ? <ScapeTile link={scape} view={cell.scapeView} color={scapeColor || cell.scapeColor} work={cell.scapeWork} />
      : cell.tile ? <Suspense fallback={null}><CompositionProfileCard address={profileAddress} interactive={false}
        identityPresentation={composition.identityPresentation} font={composition.font} ink={ink}
        tile={cell.tile} layout={cell.profileLayout} picture={cell.picture} overPicture={cell.members.some(id => id.startsWith('image:'))} /></Suspense>
        : cell.strips ? <CompositionStrips works={stripWorks(composition, cell)} width={width} height={height} picked={stripPicks[cell.id] ?? null} />
          : <NftDetailsCard asset={describedWork(composition, cell, slidePositions, null, stripPicks)} font={composition.font} ink={ink} />}
  </div>;
});
