import { createContext, useContext, useMemo } from 'react';
import CompositionOverviewPreview from '../../gallery/CompositionOverviewPreview.jsx';
import { compositionOverviewModel } from '../../gallery/compositionOverviewModel.js';
import { resolvePresentationSource } from '../../gallery/presentationSources.js';
import '../../gallery/compositionOverview.css';
import { useCompositionPresentation } from './CompositionPresentation.jsx';

// A scape on a tile can show tiles itself. Two deep is as far as the eye
// reads; stopping there also keeps a page of pages light.
const DEEPEST_TILE = 2;
const TileDepth = createContext(0);

// Another scape filling a cell, cut to the cell's shape around the thumbnail
// crop its maker set.
export default function ScapeTile({ link }) {
  const presentation = useCompositionPresentation();
  const depth = useContext(TileDepth);
  const { entry } = resolvePresentationSource(presentation?.snapshot, link.source);
  const draft = entry?.draft;
  const model = useMemo(() => draft && compositionOverviewModel(draft), [draft]);
  if (depth >= DEEPEST_TILE) return null;
  if (!model) return <p className="composition-scape-missing">This scape is not available.</p>;
  return <TileDepth.Provider value={depth + 1}>
    <div className="composition-scape-tile" data-scape-tile={entry.id}>
      <CompositionOverviewPreview model={model} name={entry.name} thumbnail crop={entry.thumbnailCrop} sidePreview />
    </div>
  </TileDepth.Provider>;
}

// The whole tile is the button that opens its scape.
export function ScapeTileButton({ link, onOpen, style }) {
  const { entry } = resolvePresentationSource(useCompositionPresentation()?.snapshot, link.source);
  if (!entry) return null;
  return <button type="button" className="composition-cell-link composition-scape-open" style={style}
    aria-label={`Open ${entry.name}`} aria-haspopup="dialog"
    onClick={event => onOpen(link.source, event.currentTarget)} />;
}
