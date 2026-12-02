import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';
import WorkbenchOverviewPreview from './WorkbenchOverviewPreview.jsx';
import { ArtworkPreparation } from '../artwork/ArtworkPreparation.jsx';

export default function WorkbenchOverviewCard({ selection, item, duplicate, selected, visible, onOpen, onEdit, onRemove, onDeleteDraft, onManage, revealed, onReveal, arranging, index, count, onMove, onDrag, dropTarget, moving }) {
  const host = useRef(null);
  const [information, setInformation] = useState(false);
  // Studio cards manage a scape; Gallery cards only show it.
  const studio = Boolean(onManage || onDeleteDraft || onRemove);
  const status = onRemove ? 'Published' : onDeleteDraft ? 'Draft' : null;
  const [recoveryHost, setRecoveryHost] = useState(null);
  const preparationStatus = useCallback((node, status, retry, title) => recoveryHost && createPortal(
    <span className="workbench-overview-artwork-status" role="status" data-artwork-loading={status === 'loading' || undefined}
      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      {status === 'loading' ? 'Loading artwork…' : <>{title} unavailable.<button type="button" tabIndex={duplicate ? -1 : 0} aria-label={`Retry ${title}`} onClick={event => {
        // Retry removes its control. Keep keyboard focus on this same card.
        if (document.activeElement === event.currentTarget) host.current?.querySelector('.workbench-overview-card-open')?.focus({ preventScroll: true });
        retry();
      }}>Retry artwork</button></>}
    </span>, recoveryHost), [recoveryHost, duplicate]);
  return <article className="workbench-overview-card" ref={host} data-revealed={revealed || undefined} data-card-id={item.id} data-drop-target={dropTarget || undefined}
    data-canvas-journey-target={moving || undefined}
    onPointerLeave={event => { if (event.pointerType === 'mouse' && !host.current.matches(':has(:focus-visible)')) setInformation(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInformation(false); }}>
    {selection && !duplicate && <label className="manager-card-selection"><input type="checkbox" aria-label={`Select ${item.name}`}
      checked={selection.ids.includes(item.id)} onChange={() => selection.toggle(item.id)} />{item.name}</label>}
    {visible && <ArtworkPreparation.Provider value={preparationStatus}>
      <WorkbenchOverviewPreview model={item.model} name={item.name} thumbnail crop={item.thumbnailCrop} />
    </ArtworkPreparation.Provider>}
    <button type="button" className="workbench-overview-card-open" disabled={arranging} tabIndex={duplicate ? -1 : 0}
      data-workbench-id={item.id} data-previewed={!duplicate && selected} onClick={event => {
        if (event.nativeEvent.pointerType === 'touch' && !revealed) { onReveal(); return; }
        if (studio && onEdit) onEdit(item.id, host.current);
        else onOpen(item.id, event.currentTarget);
      }} aria-label={studio && onEdit ? `Edit ${item.name}` : `Open ${item.name}`} />
    <div className="workbench-overview-card-reveal" inert={arranging ? '' : undefined}>
      <span className="workbench-overview-card-title">{item.name}</span>
      {status && <span className="workbench-overview-card-status">{status}</span>}
      {studio ? <div className="workbench-overview-card-actions">
        {onEdit && <button type="button" className="workbench-overview-card-primary" tabIndex={duplicate ? -1 : 0}
          onClick={() => onEdit(item.id, host.current)} aria-label={`Edit ${item.name}`}>Edit</button>}
        {onManage && <button type="button" tabIndex={duplicate ? -1 : 0} onClick={event => onManage(item.id, 'details', event.currentTarget)}
          aria-label={`Rename or describe ${item.name}`}>Details</button>}
        {onManage && <button type="button" tabIndex={duplicate ? -1 : 0} onClick={event => onManage(item.id, 'crop', event.currentTarget)}
          aria-label={`Choose the thumbnail of ${item.name}`}>Thumbnail</button>}
        {onDeleteDraft && <button type="button" className="workbench-overview-card-danger" tabIndex={duplicate ? -1 : 0}
          onClick={() => onDeleteDraft(item)} aria-label={`Delete draft ${item.name}`}>Delete</button>}
        {onRemove && <button type="button" className="workbench-overview-card-danger" tabIndex={duplicate ? -1 : 0}
          onClick={() => onRemove(host.current.querySelector('.workbench-overview-card-open'))}>Remove from Gallery</button>}
      </div> : <div className="workbench-overview-card-actions">
        <button type="button" className="workbench-overview-card-view" tabIndex={duplicate ? -1 : 0}
          onClick={event => onOpen(item.id, event.currentTarget)}>View</button>
        {item.introduction && <button type="button" tabIndex={duplicate ? -1 : 0} aria-expanded={information} onClick={() => setInformation(!information)}
          aria-label={`About ${item.name}`}>About</button>}
      </div>}
      {information && item.introduction && <div className="workbench-overview-card-information"><p>{item.introduction}</p></div>}
    </div>
    <div className="workbench-overview-artwork-recovery" ref={setRecoveryHost} inert={arranging ? '' : undefined} />
    {arranging && <div className="workbench-overview-card-arrange">
      <span>{item.name}</span>
      <div><button type="button" aria-label={`Move ${item.name} earlier`} disabled={index === 0} onClick={() => onMove(item.id, -1)}><ArrowLeft size={16} /></button>
        <button type="button" className="workbench-overview-drag" aria-label={`Drag ${item.name} to reorder`} onPointerDown={event => onDrag(event, item.id)}
          onKeyDown={event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); onMove(item.id, event.key === 'ArrowLeft' ? -1 : 1); } }}><GripVertical size={18} /></button>
        <button type="button" aria-label={`Move ${item.name} later`} disabled={index === count - 1} onClick={() => onMove(item.id, 1)}><ArrowRight size={16} /></button></div>
    </div>}
  </article>;
}
