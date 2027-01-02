import { lazy, Suspense, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronRight, Link2 } from 'lucide-react';
import { useSpaceView } from './SpaceViewContext.js';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { artworkRecords } from '../saving/domain/artworkLayers.js';
import { commitSpaceSelectionResize } from '../saving/resizeSpaceSelection.js';
import { MetadataDockContent, useSharedDisplayTools } from './SharedDisplayTools.jsx';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { useSharedTextTools, SharedTextToolsInspectorContent } from '../text/SharedTextTools.jsx';
import { isProfilePage } from '../composition/profilePage.js';
import { namedRecords } from '../composition/cellNames.js';
import InspectorColourPreferences from '../colour/InspectorColourPreferences.jsx';
import './spaceSharedTools.css';

const EditorCellPositionControls = lazy(() => import('../composition/EditorCellPositionControls.jsx'));
const TextAlignControls = lazy(() => import('../composition/EditorCellPositionControls.jsx').then(module => ({ default: module.TextAlignControls })));

function TransformControls({ id, blocked, linkable, aspect, onLinkChange }) {
  const view = useSpaceView(), { editingBounds } = useCanvasArea();
  const [error, setError] = useState('');
  const target = view.resizeTargets.get(id)?.current;
  const base = view.frames.get(id)?.current, transform = view.transforms[id];
  const frame = base && (transform?.frame || { left: base.left * (transform?.scale || 1) + (transform?.x || 0), top: base.top * (transform?.scale || 1) + (transform?.y || 0), width: base.width * (transform?.scale || 1), height: base.height * (transform?.scale || 1) });
  if (!frame || !target) return <p className="space-tools-empty">Open this artwork to edit its dimensions.</p>;
  const disabled = Boolean(blocked || !target.enabled || view.presentationTransforms[id]);
  const fields = [
    ['left', 'X', editingBounds.left, editingBounds.right - frame.width],
    ['top', 'Y', editingBounds.top, editingBounds.bottom - frame.height],
    ['width', 'Width', target.minimumWidth || target.minimumSize || 1, Math.min(target.maximumWidth || 7992, editingBounds.right - frame.left)],
    ['height', 'Height', target.minimumHeight || target.minimumSize || 1, Math.min(target.maximumHeight || 7992, editingBounds.bottom - frame.top)],
  ];
  const change = (name, input) => {
    if (disabled) return;
    if (input.value === input.defaultValue) { setError(''); return; }
    if (input.value === '' || !input.validity.valid) { input.reportValidity(); return; }
    const value = input.valueAsNumber;
    if (value === frame[name]) { setError(''); return; }
    let next = { ...frame, [name]: value };
    if (linkable && aspect && (name === 'width' || name === 'height')) {
      const other = name === 'width' ? 'height' : 'width';
      next[other] = Math.round(name === 'width' ? value / aspect : value * aspect);
      if (fields.some(([key, , min, max]) => next[key] < min || next[key] > max)) {
        setError('This linked size exceeds the available space. Use a smaller size or unlink the proportions.');
        return;
      }
    }
    if (name === 'width' || name === 'height') next = target.constrainFrame?.(next, { bounds: editingBounds }) || next;
    if (commitSpaceSelectionResize([{ ...target, id, ...next, getPresentation: view.getPresentation, reportError: message => { setError(message); target.reportError?.(message); } }])) {
      view.setTransforms(current => { const updated = { ...current }; delete updated[id]; return updated; });
      target.applyFrame(next); setError('');
    }
  };
  const field = ([name, label, min, max], prefix) => <label key={name}><span>{prefix}</span><input key={`${id}:${frame[name]}`} aria-label={`Transform ${label}`} type="number" step={target.layoutKey === 'imageModules' && ['width', 'height'].includes(name) ? 1 : 'any'} min={min} max={max}
      disabled={disabled} defaultValue={Math.round(frame[name] * 1000) / 1000} onBlur={event => change(name, event.currentTarget)}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } if (event.key === 'Escape') { event.currentTarget.value = frame[name]; event.currentTarget.blur(); } }} /></label>;
  return <>
    <div className="space-inspector-row"><span>Position</span><div className="space-inspector-fields">{field(fields[0], 'X')}{field(fields[1], 'Y')}</div></div>
    <div className="space-inspector-row"><span>Size</span><div className="space-inspector-fields">
      {field(fields[2], 'W')}
      {linkable && <button type="button" className="workflow-tactile-control" aria-label="Keep proportions" title={aspect ? 'Unlink width and height' : 'Link width and height'} aria-pressed={Boolean(aspect)} disabled={disabled}
        onClick={() => { onLinkChange(aspect ? null : frame.width / frame.height); setError(''); }}><Link2 /></button>}
      {field(fields[3], 'H')}
    </div></div>
    {(error || blocked) && <p role="alert">{error || blocked}</p>}
  </>;
}

export function SpaceInspectorTitle() {
  const view = useSpaceView();
  const cells = useEditorCells(), textTools = useSharedTextTools();
  useSyncExternalStore(view.subscribe, view.snapshot);
  const ids = [...new Set(view.selection.map(id => id))];
  const record = ids.length === 1 && namedRecords(view.content, cells?.scapeSnapshot.entries).find(item => item.id === ids[0]);
  const cell = record && cells?.cells.find(item => item.id === record.id);
  if (cell?.tile === 'profile') return 'Your card';
  return record ? `${cell ? 'Cell' : record.key === 'imageModules' ? 'Image' : record.key === 'texts' ? 'Text' : record.key === 'shapes' ? 'Shape' : 'Artwork'} · ${record.name || 'Untitled'}`
    : textTools?.open && textTools.source?.targetId === textTools.activeModuleId ? `Text · ${textTools.source.label || 'Article'}`
      : view.selection.length ? 'Inspector' : isProfilePage(cells?.store.getCompositionId()) ? 'Profile page' : cells?.inFolder ? 'Folder' : 'Scape';
}

// Sections move together with their host; module controls retain their own state.
function InspectorSection({ name, title = name, requestedSection, request, open = false, onExpand, children }) {
  const element = useRef(null);
  const previousRequest = useRef(-1);
  const [localOpen, setExpanded] = useState(open || requestedSection === name);
  const controlled = Boolean(onExpand);
  const expanded = controlled ? requestedSection === name : localOpen;
  useLayoutEffect(() => {
    if (requestedSection !== name) return;
    if (!controlled) setExpanded(true);
    if (!request || previousRequest.current === request) return;
    // Let the metadata portal populate before scrolling to its heading.
    const frame = requestAnimationFrame(() => {
      element.current?.scrollIntoView({ block: controlled ? 'start' : 'nearest' });
      previousRequest.current = request;
    });
    return () => cancelAnimationFrame(frame);
  }, [name, requestedSection, request, controlled]);
  return <details ref={element} className="space-inspector-section" open={expanded} data-inspector-section={name}
    onToggle={onExpand ? undefined : event => setExpanded(event.currentTarget.open)}>
    <summary onClick={onExpand ? event => { event.preventDefault(); onExpand(!expanded); } : undefined}>{title}<ChevronRight aria-hidden="true" /></summary>{(!onExpand || expanded) && children}
  </details>;
}

export default function SpaceSharedTools({ visible, historyBlocked, requestedSection, request, colourPreference }) {
  const view = useSpaceView();
  const displayTools = useSharedDisplayTools();
  const cellContext = useEditorCells(), textTools = useSharedTextTools();
  const element = useRef(null);
  // Local inspector preferences survive moving/closing the host and crop mode.
  // Capture the linked ratio once, so rounded pixel edits do not accumulate drift.
  // It never becomes authored Image data or a second geometry store.
  const [links, setLinks] = useState(() => new Map());
  useSyncExternalStore(view.subscribe, view.snapshot);
  useSyncExternalStore(view.subscribeTools, view.toolsSnapshot);
  const selected = view.selection, id = selected.length === 1 ? selected[0] : null;
  const moduleIds = [...new Set(selected.map(id => id))];
  const moduleId = moduleIds.length === 1 ? moduleIds[0] : null;
  const record = artworkRecords(view.content).find(item => item.id === moduleId);
  // Display owns its placement selection and is not an artworkRecords entry.
  const displayInformation = !record && displayTools.getTool('metadata');
  const articleTarget = !record && textTools?.open && textTools.source?.targetId === textTools.activeModuleId ? textTools.activeModuleId : null;
  const source = view.toolSources.get(moduleId)?.current;
  const linkKey = `${view.profileAddress}:${id}`;
  useLayoutEffect(() => {
    if (visible && ['Image', 'Text', 'Shape', 'Cell', 'Contents'].includes(requestedSection)) element.current.scrollTop = 0;
  }, [visible, requestedSection, request, moduleId, record?.key]);
  if (!visible) return null;
  const section = (name, children, title = name, open = false) => <InspectorSection key={`${moduleId || displayTools.target}:${name}`} {...{ name, title, requestedSection, request, open }}
    onExpand={name === 'Info' ? expanded => displayTools.command('metadata', expanded) : undefined}>{children}</InspectorSection>;
  const transform = id && section('Transform', <TransformControls key={id} id={id} blocked={historyBlocked} linkable={['imageModules', 'texts', 'shapes'].includes(record?.key) && record?.record?.kind !== 'grid'} aspect={links.get(linkKey)}
    onLinkChange={ratio => setLinks(current => { const next = new Map(current); if (ratio) next.set(linkKey, ratio); else next.delete(linkKey); return next; })} />, 'Transform', record?.key !== 'shapes');
  const information = section('Info', <MetadataDockContent />, 'Artwork info');
  const owner = cellContext?.cells.find(cell => cell.members.includes(moduleId));
  const position = owner && section('Position', <Suspense fallback={null}><EditorCellPositionControls key={moduleId} cellId={owner.id} memberIds={[moduleId]} disabled={Boolean(historyBlocked)} /></Suspense>, 'Position in cell', true);
  const cellsWithText = moduleIds.length > 1 && moduleIds.every(id => cellContext?.cells.some(cell => cell.id === id))
    && cellContext.cells.some(cell => moduleIds.includes(cell.id) && cell.members.some(id => id.startsWith('text:')));
  const color = source?.color && section('Color', source.color, 'Color', true);
  return <InspectorColourPreferences preference={colourPreference}><div ref={element} className="space-inspector" data-space-inspector key={moduleId || 'selection'}>
    {articleTarget ? <><SharedTextToolsInspectorContent targetId={articleTarget} />{information}</>
      : displayInformation ? information
      : !selected.length ? view.toolSources.get('scape')?.current?.scape?.() || <p className="space-tools-empty">Select something to see its settings.</p>
      : cellsWithText && !record ? section('Align text', <Suspense fallback={null}><TextAlignControls cellIds={moduleIds} disabled={Boolean(historyBlocked)} /></Suspense>, 'Align text', true)
      : !record ? <p className="space-tools-empty">Select one artwork to edit its settings.</p>
      : source?.cell ? source.cell({ section, requestedSection, request, historyBlocked })
      : record.key === 'texts' && source?.text ? source.text({ transform, color, position, information })
      : record.key === 'imageModules' && source?.image ? source.image({ transform, position, information })
      : record.key === 'shapes' && source?.shape ? source.shape({ section, transform, position, information })
      : <>{color}{transform}{information}</>}
    {id && record && !view.frames.has(id) && <button className="workflow-tactile-control" type="button" onClick={() => view.openArtwork(moduleId)}>Open artwork</button>}
  </div></InspectorColourPreferences>;
}
