import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import { ArtworkPreparation } from '../artwork/ArtworkPreparation.jsx';

// Without a chosen thumbnail crop a card shows the whole scape at its own
// proportions; a wide scape is never cut to a square.
function cardStyle(item) {
  const { width, height } = item.model.area;
  if (item.thumbnailCrop || !(width > 0 && height > 0)) return undefined;
  return { '--card-aspect': width / height };
}

// A Gallery card only shows its scape and its name: a click anywhere opens it.
// The scape's own page tells what it is about.
export default function CompositionOverviewCard({ item, selected, visible, onOpen }) {
  const host = useRef(null);
  const [recoveryHost, setRecoveryHost] = useState(null);
  const preparationStatus = useCallback((node, status, retry, title) => recoveryHost && createPortal(
    <span className="composition-overview-artwork-status" role="status" data-artwork-loading={status === 'loading' || undefined}
      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      {status === 'loading' ? 'Loading artwork…' : <>{title} unavailable.<button type="button" aria-label={`Retry ${title}`} onClick={event => {
        // Retry removes its control. Keep keyboard focus on this same card.
        if (document.activeElement === event.currentTarget) host.current?.querySelector('.composition-overview-card-open')?.focus({ preventScroll: true });
        retry();
      }}>Retry artwork</button></>}
    </span>, recoveryHost), [recoveryHost]);
  return <article className="composition-overview-card" ref={host} data-card-id={item.id}
    style={cardStyle(item)}>
    {visible && <ArtworkPreparation.Provider value={preparationStatus}>
      <CompositionOverviewPreview model={item.model} name={item.name} thumbnail crop={item.thumbnailCrop} />
    </ArtworkPreparation.Provider>}
    <button type="button" className="composition-overview-card-open" data-space-id={item.id} data-previewed={selected}
      onClick={event => onOpen(item.id, event.currentTarget)} aria-label={`Open ${item.name}`} />
    <div className="composition-overview-artwork-recovery" ref={setRecoveryHost} />
    <p className="composition-overview-card-caption" aria-hidden="true">{item.name}</p>
  </article>;
}
