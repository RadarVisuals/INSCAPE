import { Fragment, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Image, Type, Columns2, Rows2, Columns4, ChevronLeft, ChevronRight, Equal, ExternalLink, Captions, Frame, GalleryVertical, Shrink, Trash2, Plus, Link2, X }
  from 'lucide-react';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import ScapeTile, { DOOR_NAME } from './ScapeTile.jsx';
import { doorWork, folderIds, worksLabel } from '../../profile/doors.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import EditorFolderMenu from './EditorFolderMenu.jsx';
import ScapeTileColor from './ScapeTileColor.jsx';
import { FrameButton, FrameControls, FrameSurface } from '../editor/FrameMode.jsx';
import { resolveCameraPoint } from '../saving/domain/cameraPoints.js';
import { contentRegion, fillRegion, panRegion, SCAPE_FILL, zoomRegion } from './scapeFraming.js';
import { DOOR_FIT, doorCrop } from './doorFraming.js';
import { panImageCrop, zoomImageCrop } from '../image/imageFraming.js';
import { paintedArtworkMedia } from '../image/ImageArtwork.jsx';
import { compositionOverviewModel } from '../../gallery/compositionOverviewModel.js';
import CompositionPresentation from './CompositionPresentation.jsx';
import { useSpaceView, useSpaceToolSource } from '../editor/SpaceViewContext.js';
import { useSpaceCamera } from '../editor/SpaceCamera.jsx';
import { useSideDock } from '../editor/SpaceSideDock.jsx';
import { useCanvasArea } from '../editor/CanvasAreaContext.jsx';
import { fillCellWithWork } from '../image/imageModuleSession.js';
import { resolveImageLibraryArtwork } from '../image/imageLibraryArtwork.js';
import { addTextModule } from '../text/textSession.js';
import { interfaceTheme, useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { canvasColor, themeCanvasColor } from './scapeColors.js';
import { isProfilePage, profilePageLines } from './profilePage.js';
import { compositionTextDefaults } from './compositionTextDefaults.js';
import { createSpaceGestures } from '../editor/spaceGestures.js';
import { useEditorCells } from './EditorCellsContext.jsx';
import { CellPositionButton, TextAlignButton } from './EditorCellPositionControls.jsx';
import { compositionModuleWindow, compositionModuleSizeReason, isEmptySpace, CAPTION_LIMIT } from './compositionEditorDocument.js';
import { compositionBentoDividers, compositionBentoSettings, setCompositionBentoSettings } from './compositionBento.js';
import { bentoFormatsFor, fitBentoFormat } from './bentoFormats.js';
import { resizeCompositionBentoFrame, compositionCellAt, compositionCellStrip, fittedCanvasArea, scapeWorkFrames } from './compositionBentoGrid.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { moduleEdgeMatch } from '../editor/spaceEdgeSnap.js';
import { compositionCellDivider, compositionCellResizableSides } from './compositionCellSizing.js';
import { createCompositionCellGesture } from './compositionCellGesture.js';
import { compositionCellColumn } from './compositionCellMove.js';
import CellDropMark from './CellDropMark.jsx';
import { BENTO_EDGES } from './compositionBentoEdge.js';
import { furthestFitting, succeeds } from './furthestFitting.js';
import { createCompositionCellDrawGesture } from './compositionCellDrawing.js';
import { createCompositionNeighbourMotion } from './compositionNeighbourMotion.js';
import { isSpaceHandSurface } from '../../canvas/useSpacePan.js';
import { SpaceSnapGuideOverlay } from '../editor/SpaceSnapGuides.jsx';
import { compositionLayoutCountRange } from './compositionLayoutGenerator.js';
import { slideCount, slideIndex, slideOf, showingPageHolds } from './cellSlides.js';
import { textsPerSlide } from './compositionTextFit.js';
import { spaceSelectionBounds } from '../../canvas/spaceViewScale.js';
import { wrapSlide } from './useCellSwipe.js';
import ScapeSettings from './ScapeSettings.jsx';
import { librarySourceLabel } from '../../library/librarySourceLabel.js';
import { OpenFolder } from './openFolderContext.js';
import { createFolderChoice } from './folderChoice.js';
import { folderWorks } from './folderWorks.js';
import { FolderActions, FolderName, FolderPreview, FolderStrip } from './FolderTile.jsx';
import { starterCellRole } from './compositionStarters.js';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import CompositionInnerLines from './CompositionInnerLines.jsx';
import CompositionCellGrain from './CompositionCellGrain.jsx';
import PageTexture from './PageTexture.jsx';
import { DARK_INK, LIGHT_INK, profileTileInk } from './profileTileInk.js';
import { useProfilePageScale } from './profilePageScale.js';
import { cardInk } from './cardGround.js';
import { cardTurnPlace } from './profileTileLayout.js';
import { inscapeDesignation } from '../../profile/identity/ownBranding.js';
import { useCurrentChoice, useLibraryChoice } from '../editor/libraryChoiceContext.js';
import NftDetailsCard from './NftDetailsCard.jsx';
import useCardEditing from './useCardEditing.js';
import { cardPictureChoice } from './cardPictures.js';
import { describedWork, stripWorks } from './nftDetails.js';
import CompositionStrips, { stripAt } from './CompositionStrips.jsx';
import CellCaption from './CellCaption.jsx';
import './compositionBento.css';

const CELL_HINT = 'Drag to the edge of another cell to put it there, or onto its middle to swap places. Beside the Grid it becomes a whole column or row. Alt+Arrow swaps with the neighbouring cell. Shift+click selects several, to drag them together.';
const scaledFrame = (frame, scale) => ({ left: frame.left * scale, top: frame.top * scale, width: frame.width * scale, height: frame.height * scale });
const CompositionProfileCard = lazy(() => import('./CompositionProfileCard.jsx'));
// Grid and cell controls sit on the scape, not on the editor panels, so they
// take their ink from the colour under them: dark on light and the reverse.
const pageInk = page => {
  const ink = profileTileInk(null, page);
  return { '--page-ink': ink, '--page-ground': ink === DARK_INK ? LIGHT_INK : DARK_INK };
};
// Framing the work on the tile of a folder, like an image in any other cell.
function folderFrame(work, view, size, change, onFinish) {
  const value = doorCrop(work, view), covering = doorCrop(work, null);
  const image = { media: paintedArtworkMedia(work.artwork), transform: work.artwork.transform, size };
  return { label: 'work', value, onFinish,
    pan: (crop, move) => panImageCrop(image, crop, move),
    zoom: (crop, factor, point) => zoomImageCrop(image, crop, factor, point),
    fitted: value === null, onFit: () => change(DOOR_FIT),
    filled: Object.keys(covering).every(key => value?.[key] === covering[key]), onFill: () => change(null),
    onChange: crop => { if (crop !== value) change(crop); } };
}
const BENTO_RESIZE_OUTSET = 12; // Screen pixels; never part of saved Grid geometry.
const BENTO_ADD_OUTSET = 16; // Close enough to stay clear of the side panels.
const BENTO_ADD_LABELS = { left: 'Add a column on the left', right: 'Add a column on the right',
  top: 'Add a row at the top', bottom: 'Add a row at the bottom' };
// A cell with slides steps through them; adding and linking slides lives in the Inspector.
function CellSlideNavigation({ cell, disabled, positions, showSlide, onRemove }) {
  if (!cell.slides) return null;
  const count = slideCount(cell), index = slideIndex(cell, positions);
  const button = (label, Icon, onClick) => <button className="editor-object-toolbar-button" type="button"
    data-icon-only="true" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <Icon aria-hidden="true" /></button>;
  return <>
    {button('Previous slide', ChevronLeft, () => showSlide(wrapSlide(index - 1, count)))}
    <span className="composition-bento-slide-count" aria-live="polite">{index + 1}/{count}</span>
    {button('Next slide', ChevronRight, () => showSlide(wrapSlide(index + 1, count)))}
    {button(showingPageHolds(cell, positions) ? 'Remove this slide and its works' : 'Remove this slide', Trash2, () => onRemove(index))}
  </>;
}
// A box on whole screen pixels that holds this one with a pixel to spare
// all round: the cell under it is painted on its own and may round its
// edges to other pixels, at some zoom levels a whole pixel away.
function coverPixels(left, top, width, height) {
  const density = globalThis.devicePixelRatio || 1;
  const start = [left, top].map(value => (Math.floor(value * density) - 1) / density);
  const end = [left + width, top + height].map(value => (Math.ceil(value * density) + 1) / density);
  return { left: start[0], top: start[1], width: end[0] - start[0], height: end[1] - start[1] };
}

// One short line per tile: its link, or the caption under the current slide.
// Clicking away keeps what was typed; Escape leaves the line as it was.
function CellTextAction({ label, title, value, placeholder, icon: Icon, disabled, inputMode, maxLength, onSave, opened = false, onOpened }) {
  const typed = useRef(null), trigger = useRef(null);
  // The hint in an empty link tile opens this line from the cell itself.
  const reportOpened = useRef(onOpened);
  reportOpened.current = onOpened;
  useEffect(() => {
    if (!opened) return;
    reportOpened.current();
    trigger.current?.click();
  }, [opened]);
  const save = (event, text) => {
    typed.current = null;
    if (onSave(text)) event.currentTarget.closest('[popover]')?.hidePopover();
  };
  const keepTyped = () => {
    const text = typed.current;
    typed.current = null;
    if (text !== null && text !== (value || '')) onSave(text);
  };
  // Selecting another cell removes the popover without closing it first.
  const latest = useRef(keepTyped);
  latest.current = keepTyped;
  useEffect(() => () => latest.current(), []);
  return <EditorToolbarPopover label={label} disabled={disabled} className={value ? 'is-active' : ''}
    trigger={<Icon aria-hidden="true" />} triggerRef={trigger} onClose={keepTyped}>
    <form className="composition-bento-link-form"
      onKeyDown={event => { if (event.key === 'Escape') typed.current = null; }}
      onSubmit={event => {
        event.preventDefault();
        save(event, new FormData(event.currentTarget).get('text'));
      }}>
      <strong>{title}</strong>
      <input aria-label={title} name="text" type="text" inputMode={inputMode} maxLength={maxLength}
        defaultValue={value || ''} placeholder={placeholder} autoFocus
        onChange={event => { typed.current = event.currentTarget.value; }} />
      <div className="composition-bento-link-actions">
        {value && <button type="button" className="workflow-tactile-control" onClick={event => save(event, '')}>Remove</button>}
        <button type="submit" className="workflow-tactile-control">Save</button>
      </div>
    </form>
  </EditorToolbarPopover>;
}
const EMPTY_SPACE = 'Open space, visitors see nothing here';
// An empty cell, or an empty slide of one, says what belongs in it. The button
// starts just that: a work, words, a link or a scape. A template names its cells.
// An empty cell of the Profile page (`folders`) can also become a folder.
function CellHint({ composition, cell, positions, onAdd, folders }) {
  if (isEmptySpace(composition, cell)) {
    return <span className="composition-bento-page-hint"><span>{EMPTY_SPACE}</span></span>;
  }
  if (cell.tile || cell.details || cell.content) return null;
  if (cell.slides ? showingPageHolds(cell, positions) : cell.members.length) return null;
  const slide = cell.slides ? `Slide ${slideIndex(cell, positions) + 1} · ` : '';
  const name = composition.shapes.find(shape => shape.id === cell.id)?.name;
  const role = cell.href ? 'words' : starterCellRole(name) || 'image';
  const label = cell.href ? 'Add words' : starterCellRole(name) ? name : 'Add a work';
  const frame = compositionModuleWindow(composition, cell.id);
  const kind = { text: 'text:new', words: 'text:new', image: 'image:new', strips: 'image:new' }[role];
  const fits = frame && !(kind && compositionModuleSizeReason(kind, frame));
  if (!onAdd || !fits) return <span className="composition-bento-page-hint" aria-hidden="true">
    <span>{slide}+ {label}</span>
  </span>;
  return <span className="composition-bento-page-hint">
    <button type="button" onClick={() => onAdd(cell.id, role)}
      onPointerDown={event => event.stopPropagation()}>{slide}+ {label}</button>
    {folders && !composition.cells.some(item => item.tile === 'profile') && <button type="button" onClick={() => onAdd(cell.id, 'card')}
      title="Your name, role and links on a card of its own" onPointerDown={event => event.stopPropagation()}>+ Your card</button>}
    {folders && role === 'image' && !cell.slides && <button type="button" onClick={() => onAdd(cell.id, 'folder')}
      title="Several works behind one tile. Visitors click it and go in." onPointerDown={event => event.stopPropagation()}>+ Add a folder</button>}
  </span>;
}
// While the camera glides or is dragged, the space moves without React
// drawing again. Layers placed from the camera follow it in one transform
// until it settles and they are placed afresh. Gives the refs to put on
// the layers that follow.
function useCameraFollow() {
  const { scale, offset, subscribeCameraPaint } = useSpaceCamera();
  const first = useRef(null), second = useRef(null);
  useLayoutEffect(() => {
    const nodes = [first.current, second.current].filter(Boolean);
    nodes.forEach(node => node.style.removeProperty('transform'));
    return subscribeCameraPaint(next => {
      const ratio = next.scale / scale;
      const x = next.offset.x - offset.x * ratio;
      const y = next.offset.y - offset.y * ratio;
      const transform = `translate(${x}px, ${y}px) scale(${ratio})`;
      nodes.forEach(node => { node.style.transform = transform; });
    });
  }, [scale, offset.x, offset.y, subscribeCameraPaint]);
  return [first, second];
}
// The profile card's own turn button, drawn over the card in the editor so
// the maker can see the back too. It sits and scales exactly like the
// card's button on the published page.
function CardTurnButton({ frame, scale, ink, back, onTurn }) {
  const { right, bottom } = cardTurnPlace(frame);
  const style = {
    width: 28 * scale,
    height: 28 * scale,
    right: right * scale,
    bottom: bottom * scale,
    '--turn-icon': `${16 * scale}px`,
    '--turn-ink': ink,
  };
  const label = back ? 'Show the front of the card' : 'Show the back of the card';
  return <button type="button" className="composition-bento-card-turn" style={style}
    aria-pressed={back} aria-label={label} title={label}
    onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
    onClick={onTurn}>
    {back ? <X aria-hidden="true" /> : <Link2 aria-hidden="true" />}
  </button>;
}
// Every line two cells share, where the pointer can take it and drag it
// without selecting a cell first: its place in the gap, its length, and the
// cell whose edge it is.
function sharedLines(composition) {
  return compositionBentoDividers(composition).flatMap(divider => {
    const side = divider.axis === 'x' ? 'e' : 's';
    const owner = divider.before.find(id => compositionCellDivider(composition, id, side)?.id === divider.id);
    const frames = [...divider.before, ...divider.after].map(id => compositionModuleWindow(composition, id)).filter(Boolean);
    if (!owner || !frames.length) return [];
    const [start, size, across, length] = divider.axis === 'x'
      ? ['left', 'width', 'top', 'height'] : ['top', 'height', 'left', 'width'];
    const ends = divider.before.map(id => compositionModuleWindow(composition, id)).filter(Boolean)
      .map(frame => frame[start] + frame[size]);
    const from = Math.min(...frames.map(frame => frame[across]));
    const to = Math.max(...frames.map(frame => frame[across] + frame[length]));
    return [{ id: divider.id, axis: divider.axis, owner, edge: side,
      at: (Math.max(...ends) + divider.position) / 2, from, to }];
  });
}
const SHARED_LINE_REACH = 10; // Screen pixels the pointer can grab a line by.
// A control that a cell or the work in it keeps itself.
function LiveControl({ id, name }) {
  const view = useSpaceView();
  useSyncExternalStore(view.subscribeTools, view.toolsSnapshot);
  return view.toolSources.get(id)?.current[name] ?? null;
}

export default function CompositionBentoEditor(props) {
  const context = useEditorCells();
  return context ? <BentoEditor key={context.store.getProfileAddress()} context={context} {...props} /> : null;
}
// The size of a canvas without cells, typed in place. Enter or leaving the
// field applies it; Escape restores it.
function BentoSizeField({ width, height, disabled, onCommit }) {
  const [draft, setDraft] = useState(null);
  const shown = draft || { width: String(width), height: String(height) };
  const commit = () => {
    if (!draft) return;
    const size = { width: Number(draft.width), height: Number(draft.height) };
    setDraft(null);
    if (size.width !== width || size.height !== height) onCommit(size);
  };
  const keyDown = event => {
    event.stopPropagation();
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') setDraft(null);
  };
  const field = (key, label) => <input className="composition-bento-dimension-input" type="text"
    inputMode="numeric" aria-label={label} size={Math.max(1, shown[key].length)} value={shown[key]} disabled={disabled}
    onChange={event => setDraft({ ...shown, [key]: event.target.value.replace(/\D/g, '') })}
    onKeyDown={keyDown} onBlur={commit} onPointerDown={event => event.stopPropagation()} />;
  return <span className="composition-bento-dimensions" aria-label="Grid dimensions">
    {field('width', 'Grid width (px)')} &times; {field('height', 'Grid height (px)')} px
  </span>;
}

function BentoEditor({ context, hostRef, clusterDrag, snap = true, disabled, navigation, flushLayout, onOpenInspector }) {
  const view = useSpaceView(), camera = useSpaceCamera(), store = context.store;
  const composition = store.getComposition(), gestureHost = useRef(null), live = useRef(null);
  const choices = useLibraryChoice(), choice = useCurrentChoice(choices);
  const { area, setPreview: setAreaPreview } = useCanvasArea();
  const { mode } = useInterfaceTheme();
  const [dragging, setDragging] = useState(null), [drop, setDrop] = useState(null), [error, setError] = useState('');
  const preview = useRef(null);
  const [previewing, setPreviewing] = useState(false), [drawingFrame, setDrawingFrame] = useState(null);
  // Cell whose swiping is being linked: the next cell clicked joins it.
  const snapHost = useRef(null), [snapGuides, setSnapGuides] = useState([]);
  const selectedId = view.selection.length === 1 ? view.selection[0] : null;
  // Like a frame in Figma: the Grid shows its handles and buttons only once
  // its name is clicked. Selecting artwork, clicking elsewhere or Esc lets go.
  const [frameSelected, setFrameSelected] = useState(false);
  // Its settings are the Scape panel: clicking the name opens that panel and
  // lights it up once, so the two read as one.
  const sideDock = useSideDock(), lightScape = useRef(false);
  const selectFrame = () => {
    view.clearSelection();
    setFrameSelected(true);
    lightScape.current = true;
    sideDock?.reveal('tools:inspector');
    onOpenInspector?.();
  };
  const cellPress = useRef(null);
  const hasSelection = view.selection.length > 0;
  useEffect(() => { if (hasSelection) setFrameSelected(false); }, [hasSelection]);
  useEffect(() => {
    if (!frameSelected) return undefined;
    const away = event => { if (!event.target.closest?.('.composition-bento-frame-handles, .composition-bento-frame-name, .composition-bento-add-strips, .space-inspector, .editor-toolbar-popover, .studio__select-popover')) setFrameSelected(false); };
    const escape = event => { if (event.key === 'Escape') setFrameSelected(false); };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', escape); };
  }, [frameSelected]);
  const [cardLayer, lineLayer] = useCameraFollow();
  // Profile cards the maker turned to their back; not saved.
  const [cardBacks, setCardBacks] = useState(() => new Set());
  const turnCard = id => setCardBacks(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const [neighbourMotion] = useState(createCompositionNeighbourMotion);
  useLayoutEffect(() => { neighbourMotion.paint(); }, [neighbourMotion, view.transforms]);
  useEffect(() => () => neighbourMotion.dispose(), [neighbourMotion]);
  live.current = { view, context, disabled, flushLayout };
  const [gestures] = useState(() => createSpaceGestures({
    getHost: () => gestureHost.current,
    restoreTransforms: transforms => live.current.view.setTransforms(transforms),
  }));
  const cancelPreview = useCallback(() => {
    if (!preview.current) return;
    const { previous } = preview.current; preview.current = null;
    live.current.view.setTransforms(previous); setAreaPreview(null); setPreviewing(false);
  }, [setAreaPreview]);
  const previewSettings = useCallback(settings => {
    if (!store.isCurrent() || !store.hasWriteAccess() || live.current.disabled) return;
    if (!preview.current && !live.current.flushLayout()) throw new Error('Save the current edit before previewing the grid.');
    const origin = store.getComposition(), next = setCompositionBentoSettings(origin, settings);
    if (!preview.current) preview.current = { previous: live.current.view.transforms, generation: store.getGeneration() };
    preview.current.next = next;
    setAreaPreview(next.canvas.area);
    live.current.view.setTransforms({ ...preview.current.previous, ...Object.fromEntries(origin.cells.map(cell => [cell.id,
      { scale: 1, x: 0, y: 0, frame: compositionModuleWindow(next, cell.id), cellMoveContents: true, cellRadius: next.cells.find(item => item.id === cell.id).radius }])) });
    setPreviewing(true);
  }, [store, setAreaPreview]);
  const flush = () => { if (!flushLayout()) throw new Error('Save the current edit before changing the grid.'); };
  const run = (action, args) => {
    cancelPreview(); flush(); store.editBento(action, args, store.getGeneration());
    if (action === 'settings' && Object.hasOwn(args[0], 'width') || action === 'fitCanvas') showWhole();
  };
  const showWhole = () => requestAnimationFrame(() => { if (store.isCurrent()) navigation.navigatorHome(); });
  const replaceLayout = apply => {
    cancelPreview(); flush(); apply(); context.leaveCell(false); view.setSelection([]);
    showWhole();
  };
  // A grid from before the fixed formats gets the nearest one when it opens.
  // Undo can still bring the old shape back while the scape stays open.
  const fittedStore = useRef(null);
  useEffect(() => {
    if (disabled || fittedStore.current === store || !store.hasWriteAccess()) return;
    fittedStore.current = store;
    try {
      const value = store.getComposition();
      if (fitBentoFormat(value, store.getCompositionId()) === value) return;
      replaceLayout(() => store.editBento('fitFormat', [], store.getGeneration()));
    } catch { /* Too large to grow: the scape keeps its shape. */ }
  });
  const perform = action => { try { action(); setError(''); } catch (failure) { setError(failure.message); } };
  // Framing the scape or folder on a tile previews here; leaving it is one saved step.
  const [framing, setFraming] = useState(null);
  const finishFraming = () => {
    if (!framing) return;
    setFraming(null);
    if (!framing.changed) return;
    // A press elsewhere ends framing; whatever that press does is its own undo step.
    store.endHistoryGroup();
    perform(() => run('cellScapeView', [framing.id, framing.view]));
  };
  const frameScape = cell => setFraming({ id: cell.id, view: cell.scapeView || null });
  const changeFrame = view => setFraming(current => current && { ...current, view, changed: true });
  const attempt = action => { try { action(); setError(''); return true; } catch (failure) { setError(failure.message); return false; } };
  const cancel = useCallback(() => gestures.cancel(), [gestures]);
  const endCellChoice = useCallback(() => { if (choices.getSnapshot()?.cellId) choices.end(); }, [choices]);
  useEffect(() => {
    const blur = cancelPreview, visibility = () => { if (document.hidden) blur(); };
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    const unsubscribe = store.subscribe(() => {
      if (gestures.isActive()) cancel();
      if (preview.current?.generation !== store.getGeneration()) cancelPreview();
    });
    const unguard = store.guardSpaceTransition(() => { cancelPreview(); return gestures.isActive() ? 'Finish or cancel the grid gesture before leaving Studio.' : null; });
    return () => { cancel(); cancelPreview(); endCellChoice(); unsubscribe(); unguard(); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); };
  }, [store, cancelPreview, gestures, cancel, endCellChoice]);
  useEffect(() => { if (disabled) { cancel(); cancelPreview(); endCellChoice(); } }, [disabled, cancelPreview, cancel, endCellChoice]);
  // The cells that changed place glide from where they were to where they land.
  const slideCells = (origin, next) => {
    const neighbourIds = origin.cells.filter(cell => {
      const before = live.current.view.transforms[cell.id]?.frame || compositionModuleWindow(origin, cell.id);
      const after = compositionModuleWindow(next, cell.id);
      return before.left !== after.left || before.top !== after.top;
    }).flatMap(cell => [cell.id, ...cell.members]);
    const neighbourSet = new Set(neighbourIds);
    const surfaces = snapHost.current?.querySelectorAll('[data-editor-cell-surface]') || [];
    const overlays = [...surfaces].filter(node => neighbourSet.has(node.dataset.editorCellSurface));
    const nodes = [...neighbourIds.map(id => view.entries.get(id)), ...overlays];
    neighbourMotion.capture(nodes, matchMedia('(prefers-reduced-motion: reduce)').matches);
  };
  // `keepSelection`: a shared line taken between two cells resizes them
  // without selecting either.
  const start = (event, cellId, edge, keepSelection = false) => {
    if (event.button !== 0 || disabled || camera.locked || gestures.isActive() || preview.current) return;
    event.preventDefault(); event.stopPropagation();
    perform(() => {
      flush();
      const origin = store.getComposition(), generation = store.getGeneration();
      if (edge !== 'draw' && origin.canvas.lockedLayerIds?.includes(cellId)) return;
      const { scale, offset } = camera.getCamera(), target = event.currentTarget, previous = view.transforms;
      const drawing = edge === 'draw';
      if (drawing) cellId = 'shape:' + crypto.randomUUID();
      const block = view.layers.find(layer => layer.children?.includes(cellId));
      const cluster = !edge && view.selection.includes(cellId) && view.selection.length > 1
        ? [...new Set(view.selection.map(id => id))] : !edge && block && block.id !== view.editingBlockId ? block.children : [];
      const carried = cluster.length > 1 ? cluster : [cellId];
      // Only whole cells move through the Grid, and none that is locked.
      if (cluster.length > 1 && carried.some(id => !origin.cells.some(cell => cell.id === id) || origin.canvas.lockedLayerIds?.includes(id))) return;
      if (drawing && origin.cells.length) throw new Error('Split a cell to add one.');
      const cellGesture = drawing ? createCompositionCellDrawGesture(origin, cellId,
        { x: (event.clientX - offset.x) / scale, y: (event.clientY - offset.y) / scale }, scale, selectedId)
        : cellId && createCompositionCellGesture(origin, cellId, edge, scale, undefined,
          { x: (event.clientX - offset.x) / scale, y: (event.clientY - offset.y) / scale }, carried);
      // The canvas edges line up with the works on it.
      const works = cellId ? [] : scapeWorkFrames(origin).map(r => scaledFrame(r, scale));
      const canvasFrame = scaledFrame(canvasArea(origin.canvas), scale);
      let canvasMatches = {};
      const snapCanvas = delta => {
        canvasMatches = Object.fromEntries([...edge].flatMap(letter => {
          const [axis, side] = { w: ['x', 'left'], e: ['x', 'right'], n: ['y', 'top'], s: ['y', 'bottom'] }[letter];
          const start = { left: canvasFrame.left, right: canvasFrame.left + canvasFrame.width, top: canvasFrame.top, bottom: canvasFrame.top + canvasFrame.height }[side];
          const match = moduleEdgeMatch(canvasFrame, works, axis, side, start + delta[axis], 0, canvasMatches[axis]);
          return match ? [[axis, { ...match, start }]] : [];
        }));
        return { ...delta, ...Object.fromEntries(Object.entries(canvasMatches).map(([axis, match]) => [axis, match.value - match.start])) };
      };
      let moved = false, accepted = false, unlock, proposal;
      if (cellId) { context.leaveCell(false); if (!drawing && !keepSelection) view.selectLayers(cluster.length > 1 ? cluster : [cellId], false, block?.id === view.editingBlockId ? block?.id : null); setDragging({ ids: carried, resizes: Boolean(edge) && !drawing }); }
      target.focus({ preventScroll: true }); gestureHost.current = target;
      const started = gestures.beginResize(event, {
        beforeTransforms: previous,
        valid: () => target.isConnected && store.isCurrent() && store.hasWriteAccess()
          && store.getGeneration() === generation && !live.current.disabled,
        preview: (delta, bypass, push) => {
          try {
            if (cellGesture) proposal = cellGesture(delta, !snap || bypass, push);
            else {
              moved ||= Math.hypot(delta.x, delta.y) > 4;
              if (!moved) return;
              canvasMatches = snap && !bypass ? canvasMatches : {};
              if (snap && !bypass) delta = snapCanvas(delta);
              // The Grid stops growing or shrinking where every cell still fits,
              // to the pixel, so the edge holds still past that point.
              const reach = Math.max(1, Math.ceil(Math.max(Math.abs(delta.x), Math.abs(delta.y)) / scale));
              const argsAt = pixels => [edge, delta.x / scale * pixels / reach, delta.y / scale * pixels / reach];
              const fits = succeeds(pixels => resizeCompositionBentoFrame(origin, ...argsAt(pixels)));
              const args = argsAt(furthestFitting(0, reach, fits));
              const next = resizeCompositionBentoFrame(origin, ...args);
              proposal = { action: 'resizeFrame', args, next,
                guides: Object.values(canvasMatches).map(match => ({ ...match, rect: scaledFrame(next.canvas.area, scale) })) };
            }
            if (!edge) {
              // The cells stay where they are until the drop, so that what the
              // pointer aims at does not move away; a mark shows the place.
              setDrop(proposal && { ...proposal.drop, count: carried.length, x: event.clientX + delta.x, y: event.clientY + delta.y });
              return;
            }
            if (!proposal) { setDrawingFrame(null); setSnapGuides([]); setAreaPreview(null); view.setTransforms(previous); return; }
            const { next, guides } = proposal;
            if (drawing) setDrawingFrame({ frame: compositionModuleWindow(next, cellId), radius: next.cells.find(c => c.id === cellId).radius });
            const screenRect = r => r && ({ ...r, left: r.left + offset.x, top: r.top + offset.y });
            setSnapGuides(guides.map(m => ({ ...m, rect: screenRect(m.rect), target: screenRect(m.target),
              value: m.value + offset[m.axis], targetEdge: m.targetEdge + offset[m.axis] })));
            setAreaPreview(next.canvas.area);
            view.setTransforms({ ...previous, ...Object.fromEntries(origin.cells.map(cell => [cell.id,
              { scale: 1, x: 0, y: 0, frame: compositionModuleWindow(next, cell.id), cellMoveContents: true }])) });
            setError('');
          } catch {
            // A step that does not fit leaves the last one that did on screen;
            // the gesture stays live so the pointer can come back.
          }
        },
        commit: () => {
          // A new object, so that the cells glide to their new place from here.
          view.setTransforms({ ...previous });
          if (!proposal) return true;
          try {
            if (!edge) slideCells(origin, proposal.next);
            store.editBento(proposal.action, proposal.args, generation);
            accepted = true;
            if (drawing) { view.selectArtwork(cellId); view.setInteractionTool('select'); }
            setError(''); return true;
          }
          catch (failure) { setError(failure.message); return false; }
        },
        onFinish: () => { if (!accepted) neighbourMotion.dispose(); unlock?.(); setDragging(null); setDrop(null); setAreaPreview(null); setSnapGuides([]); setDrawingFrame(null); },
      });
      if (started) unlock = camera.lock(); else setDragging(null);
    });
  };
  live.current.start = start;
  useLayoutEffect(() => {
    clusterDrag.current = (event, cellId) => live.current.start(event, cellId);
    return () => { clusterDrag.current = null; };
  }, [clusterDrag]);
  useEffect(() => { cancel(); }, [view.interactionTool, cancel]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const down = event => {
      if (live.current.view.interactionTool !== 'cell' || event.isPrimary === false || event.ctrlKey || event.metaKey
        || host.hasAttribute('data-space-pan-ready') || !isSpaceHandSurface(event.target, host)) return;
      live.current.start(event, null, 'draw');
    };
    host.addEventListener('pointerdown', down, true);
    return () => host.removeEventListener('pointerdown', down, true);
  }, [hostRef]);
  const cellStore = cellId => ({ ...store, commitCompletedOperation: (candidate, options) => store.commitInCell(cellId, candidate, options) });
  const addText = cellId => perform(() => {
    flush(); const r = compositionModuleWindow(store.getComposition(), cellId);
    const id = addTextModule(cellStore(cellId), view.profileAddress, { frame: r, cellId },
      compositionTextDefaults(store.getComposition(), cellId, interfaceTheme.getSnapshot().mode, store.getCompositionId()));
    context.enterCell(cellId); view.selectArtwork(id);
  });
  // A new empty column or row grows the Grid; the other cells keep their size.
  const addStrip = edge => perform(() => {
    const id = 'shape:' + crypto.randomUUID();
    run('addStrip', [edge, id]);
    setFrameSelected(false);
    view.selectArtwork(id);
  });
  // The work for this cell is chosen in the docked Library.
  const openImage = (cellId, { scapes = false } = {}) => perform(() => {
    flush();
    view.setSelection([cellId]);
    const request = { label: `Choose a ${scapes ? 'scape' : 'work'} for this cell`, cellId, scapes, captureTarget: () => {
      const open = () => !request.cancelled && store.isCurrent() && store.hasWriteAccess()
        && store.getComposition().cells.some(cell => cell.id === cellId && !cell.content);
      return {
        waits: true,
        async placeAsset(input, dimensions) {
          const artwork = await resolveImageLibraryArtwork(input, dimensions, true);
          if (!open()) return false;
          fillCellWithWork(store, view.profileAddress, cellId, artwork);
          // A maker who went on to something else keeps that selected.
          if (choices.getSnapshot() !== request) return true;
          choices.end(request);
          // The cell stays selected: ready for its next step, and so is the next cell.
          live.current.view.selectArtwork(cellId);
          hostRef.current?.focus({ preventScroll: true });
          return true;
        },
      };
    } };
    choices.begin(request);
  });
  const openFolder = useContext(OpenFolder);
  // The folder whose name is being typed on its tile, and what the last step did.
  const [naming, setNaming] = useState(null), [notice, setNotice] = useState(null);
  // The step to take back is the last one, or after an Undo that one.
  const tell = text => setNotice({ text, generation: store.getGeneration(), undone: Boolean(store.getHistory().redo) });
  // However a folder leaves the page, by its button, Delete or Undo, the maker reads where it went.
  const foldersHere = useRef(null);
  useEffect(() => {
    const now = isProfilePage(store.getCompositionId()) ? folderIds(composition) : [];
    const gone = (foldersHere.current || []).filter(id => !now.includes(id)).map(id => store.readComposition(id)?.name).filter(Boolean);
    foldersHere.current = now;
    if (gone.length) tell(gone.length === 1 ? `“${gone[0]}” is off your page. You find it under Scapes; its works stay in your Library.`
      : `${gone.length} folders are off your page. You find them under Scapes; their works stay in your Library.`);
  });
  const newFolder = cellId => perform(() => {
    flush();
    view.setSelection([cellId]);
    choices.begin(createFolderChoice({ choices, cellId, label: 'Pick the works for this folder',
      hint: 'Click as many as you like. The first one is the picture on the folder.', action: count => count ? `Make folder with ${worksLabel(count)}` : 'Make folder',
      onDone: artworks => store.isCurrent() && attempt(() => {
        flush(); store.folders.create(cellId, artworks);
        live.current.view.setSelection([cellId]);
        setNaming(cellId);
      }) }));
  });
  const addToFolder = folder => perform(() => {
    const add = artworks => store.isCurrent() && attempt(() => { flush(); store.folders.add(folder.cellId, artworks); });
    flush();
    choices.begin(createFolderChoice({ choices, cellId: folder.cellId, folder: () => context.folderAt(folder.cellId)?.draft, label: `Pick works for “${folder.name}”`,
      hint: 'Click as many as you like, or drag them into the strip.', action: count => count ? `Add ${worksLabel(count)}` : 'Add works',
      onDone: add, onDrop: artwork => add([artwork]) }));
  });
  const removeFolder = folder => perform(() => run('cellTile', [folder.cellId, null]));
  const takeOutOfFolder = (folder, work) => perform(() => {
    flush(); store.folders.remove(folder.cellId, work.id);
    tell(`“${librarySourceLabel(work.artwork.asset) || 'This work'}” is out of the folder. It stays in your Library.`);
  });
  const renameFolder = (cellId, name) => perform(() => store.folders.rename(cellId, name));
  const pickCardPicture = kind => perform(() => {
    flush();
    choices.begin(cardPictureChoice(kind, { store, choices, onError: setError }));
  });
  const [linking, setLinking] = useState(null);
  const addToCell = (cellId, role) => {
    // Words being written in another cell are done now: this cell gets its own bar.
    if (context.editingCellId) perform(() => { flush(); context.leaveCell(false); });
    if (role === 'folder') return newFolder(cellId);
    if (role === 'card') return perform(() => { run('cellTile', [cellId, 'profile']); view.setSelection([cellId]); });
    if (role !== 'text' && role !== 'words' && role !== 'link') return openImage(cellId, { scapes: role === 'scape' });
    view.setSelection([cellId]);
    return role === 'link' ? setLinking(cellId) : addText(cellId);
  };
  const typeOnCard = useRef(null);
  useEffect(() => context.registerContentActions({
    addText, addImage: cellId => openImage(cellId), pickCardPicture, tell, goInto: folder => goInto(folder), typeOnCard: id => typeOnCard.current(id),
    focusCanvas: () => hostRef.current?.focus({ preventScroll: true }),
  }));
  const { canvas: canvas, cells, imageModules, bento } = composition, transforms = view.transforms;
  // Read-only geometry projection. Authored frames stay in the Composition document;
  // Native geometry and previews use the same frames. Empty shape presentation is
  // optional in saved text-only compositions and must not be written just to render.
  const painted = useMemo(() => ({ cells, imageModules, bento, canvas: { ...canvas,
    shapes: (canvas.shapes || []).map(item => transforms[item.id]?.frame ? { ...item, frame: transforms[item.id].frame } : item) } }),
  [canvas, cells, imageModules, bento, transforms]);
  const { scapeSnapshot, stripPicks, setStripPicks } = context;
  // Another selection, or a scape picked for the cell, ends its choice. Only a folder takes more works.
  const choosingCell = choice?.cellId && cells.find(cell => cell.id === choice.cellId);
  const open = Boolean(choosingCell && (!choosingCell.content || choice.pick && choosingCell.scapeWork)), aimed = open && view.selection.join() === choosingCell.id;
  const aimedChoice = useRef(null);
  useEffect(() => {
    if (!choice?.cellId) return;
    if (aimed) aimedChoice.current = choice;
    else if (!open || aimedChoice.current === choice) choices.end(choice);
  }, [choices, choice, open, aimed]);
  // The Library opens over the page: while a cell waits for a work, the page moves aside.
  const { refitHome } = navigation, choosesForCell = Boolean(choice?.cellId);
  const refit = useRef(refitHome);
  useLayoutEffect(() => { refit.current = refitHome; });
  useEffect(() => {
    if (!choosesForCell) return undefined;
    const afterPaint = () => requestAnimationFrame(() => refit.current());
    afterPaint();
    return afterPaint;
  }, [choosesForCell]);
  const settings = compositionBentoSettings(composition);
  // A grid has a fixed format; only a canvas without cells takes any size.
  const resizable = !cells.length && bentoFormatsFor(store.getCompositionId()).length > 1;
  const canFit = useMemo(() => {
    // Works that reach past the largest canvas have nothing to fit to.
    try { return resizable && Boolean(fittedCanvasArea(composition)); } catch { return false; }
  }, [composition, resizable]);
  const lines = useMemo(() => sharedLines(composition), [composition]);
  const lineFrames = useMemo(() => cells.filter(cell => canvas.shapes?.find(item => item.id === cell.id)?.open)
    .map(cell => compositionModuleWindow(painted, cell.id)), [cells, canvas, painted]);
  const project = (r, outset = 0) => ({ left: r.left * view.scale + camera.offset.x - outset, top: r.top * view.scale + camera.offset.y - outset,
    width: r.width * view.scale + outset * 2, height: r.height * view.scale + outset * 2 });
  const above = frame => frame ? {
    left: frame.left, '--toolbar-screen-x': `${frame.left}px`,
    top: Math.max(view.navigationTop + 8, Math.min(frame.top >= view.navigationTop + 52 ? frame.top - 44 : frame.top + frame.height + 8, innerHeight - 48)),
  } : undefined;
  const selected = context.cells.find(cell => view.selection.length === 1 && view.selection[0] === cell.id);
  const column = selected && compositionCellColumn(composition, selected.id);
  const cellNamed = id => composition.shapes.find(shape => shape.id === id)?.name || 'another cell';
  const selectedScape = selected && cellScape(composition, selected);
  const folderCell = selected?.id, generation = store.getGeneration();
  const selectedFolder = useMemo(() => {
    const folder = folderCell && context.folderAt(folderCell);
    return folder && { ...folder, works: folderWorks(folder.draft), generation };
  }, [context, folderCell, generation]);
  const goInto = folder => perform(() => { flush(); openFolder?.(folder.id); });
  const framedEntry = framing && selected?.id === framing.id && selectedScape
    && scapeSnapshot.entries.find(item => item.id === selectedScape.source.compositionId);
  const framedWork = framedEntry && doorWork(framedEntry.draft, selected.scapeWork);
  const framedModel = useMemo(() => framedEntry && !framedWork && compositionOverviewModel(framedEntry.draft), [framedEntry, framedWork]);
  const slide = selected ? slideIndex(selected, context.slidePositions) : 0;
  const blocked = disabled || camera.locked;
  const cardEditing = useCardEditing({ context, selected, host: cardLayer, onError: setError,
    disabled: blocked || previewing || Boolean(dragging || context.editingCellId) });
  typeOnCard.current = blocked ? () => {} : cardEditing.openFirst;
  // One stable source; the Inspector re-renders with the scape and reads the latest settings.
  const scapeProps = useRef(null);
  scapeProps.current = { light: lightScape, composition, run, previewSettings, cancelPreview, blocked,
    inFolder: context.inFolder, arrangeFolder: () => replaceLayout(() => store.arrangeFolder(store.getGeneration())),
    applyStarter: id => replaceLayout(() => store.applyStarter(id, store.getGeneration())) };
  const [scapeSource] = useState(() => ({ scape: () => <ScapeSettings {...scapeProps.current} /> }));
  useSpaceToolSource('scape', scapeSource);
  const selectedFrame = selected && compositionModuleWindow(painted, selected.id);
  const screen = selectedFrame && project(selectedFrame);
  // Several cells at once: their texts can take the same place.
  const chosenCells = view.selection.length > 1 ? context.cells.filter(cell => view.selection.includes(cell.id)) : [];
  const several = chosenCells.length > 1 && chosenCells.length === view.selection.length;
  const alignsTexts = several && chosenCells.some(cell => textsPerSlide(cell).length);
  const strip = several && compositionCellStrip(composition, chosenCells.map(cell => cell.id));
  const actionPosition = above(screen || (several ? project(spaceSelectionBounds(chosenCells.map(cell => compositionModuleWindow(painted, cell.id)))) : null));
  const framedWhole = useMemo(() => framedModel && contentRegion(framedModel), [framedModel]);
  const scapeFrame = framedModel && screen && {
    label: 'scape', value: framing.view === SCAPE_FILL ? fillRegion(framedWhole, screen) : framing.view || framedWhole,
    pan: (region, move) => panRegion(region, screen, move, framedModel.area),
    zoom: (region, factor, point) => zoomRegion(region, screen, factor, framedModel.area, point),
    fitted: !framing.view, onFit: () => changeFrame(null), filled: framing.view === SCAPE_FILL, onFill: () => changeFrame(SCAPE_FILL),
    onChange: changeFrame, onFinish: finishFraming };
  const doorFrame = framedWork && screen && folderFrame(framedWork, framing.view, screen, changeFrame, finishFraming);
  const tileFrame = scapeFrame || doorFrame;
  const framedDraft = scapeFrame && store.readComposition(framedEntry.id).draft;
  // The only image a cell shows can be framed without going into the cell.
  const shownImages = selected && !selected.strips ? imageModules.filter(item => selected.members.includes(item.id)
    && slideOf(selected, item.id) === slide) : [];
  const onlyImage = shownImages.length === 1 && shownImages[0].artwork && canvas.imageModules?.find(item => item.id === shownImages[0].id)?.open
    && !selected.lockedMembers?.includes(shownImages[0].id) ? shownImages[0] : null;
  const textReason = selectedFrame && compositionModuleSizeReason('text:new', selectedFrame);
  const imageReason = selectedFrame && compositionModuleSizeReason('image:new', selectedFrame);
  // Cells sit on the canvas; its name and resize handles on what lies around it.
  const colors = { ...composition, ...context.paintedAppearance };
  const profilePage = isProfilePage(store.getCompositionId());
  const cardScale = useProfilePageScale(profilePage ? composition : null);
  const bentoGround = !context.onProfile && canvasColor(colors) || themeCanvasColor(mode);
  const surroundInk = pageInk(themeCanvasColor(mode));
  return <>
    {!context.onProfile && <PageTexture texture={context.paintedAppearance?.texture !== undefined ? context.paintedAppearance.texture : composition.texture}
      className="page-texture-editor" />}
    <div className="composition-cell-grain-layer" style={{ clipPath: `inset(${view.navigationTop}px 0 0 0)` }}>
      <CompositionPresentation snapshot={scapeSnapshot}><div ref={cardLayer} className="composition-camera-follow">
        {context.cells.filter(cell => !view.editorHiddenIds.includes(cell.id) && composition.canvas.shapes?.find(item => item.id === cell.id)?.open).map(cell => {
          const transform = view.presentationTransforms?.[cell.id] || view.transforms[cell.id];
          const r = transform?.frame || compositionModuleWindow(composition, cell.id);
          const frame = project(r), factor = transform?.scale ?? 1;
          const shape = composition.shapes.find(item => item.id === cell.id);
          const grain = context.paintedCellGrain?.id === cell.id ? context.paintedCellGrain.grain : shape?.grain;
          const left = frame.left + (transform?.x || 0) * view.scale, top = frame.top + (transform?.y || 0) * view.scale;
          // A card over the cell covers every screen pixel the cell touches, so
          // no sliver of the cell's own fill shows beside it. Its content stays
          // exactly on the cell.
          const cover = coverPixels(left, top, frame.width * factor, frame.height * factor);
          const inset = { left: left - cover.left, top: top - cover.top };
          const scape = cellScape(composition, cell);
          return <Fragment key={cell.id}>
            {cell.tile && <div className="composition-bento-profile-card" data-cell-id={cell.id}
              data-card-typing={selected?.id === cell.id && cardEditing.active || undefined}
              data-space-selection-tools={selected?.id === cell.id && cardEditing.active ? '' : undefined}
              style={{ ...cover, borderRadius: (cell.radius || 0) * view.scale * factor }}
              onPointerDown={event => {
                // Only while typing the card takes the pointer itself.
                event.stopPropagation();
                if (event.target.matches('textarea')) return;
                event.preventDefault();
                if (!cardEditing.openAt(cell.id, event)) cardEditing.close(cardEditing.active);
              }}>
              {/* Laid out at its size on the page and scaled to the zoom, so zooming
                  never changes what the tile shows. */}
              <div className="composition-bento-profile-scale" style={{ ...inset, width: r.width * cardScale, height: r.height * cardScale,
                transform: `scale(${view.scale * factor / cardScale})` }} data-veil-radius={(cell.radius || 0) * view.scale * factor}>
                <Suspense fallback={null}><CompositionProfileCard address={view.profileAddress}
                  identityPresentation={composition.identityPresentation} font={composition.font}
                  ink={profileTileInk(shape, bentoGround)} interactive={false}
                  tile={cell.tile} layout={cell.profileLayout} picture={cell.picture}
                  overPicture={cell.members.some(id => id.startsWith('image:'))}
                  showBack={cell.tile === 'profile' ? cardBacks.has(cell.id) : undefined}
                  edit={selected?.id === cell.id ? cardEditing.edit : undefined} /></Suspense>
              </div>
            </div>}
            {scape && <div className="composition-bento-profile-card" style={{ ...cover, borderRadius: (cell.radius || 0) * view.scale * factor }}>
              <div className="composition-bento-scape" style={{ ...inset, width: frame.width * factor, height: frame.height * factor }}>
                <ScapeTile link={scape} view={framing?.id === cell.id ? framing.view : cell.scapeView}
                  color={context.paintedTileColor?.id === cell.id ? context.paintedTileColor.color : cell.scapeColor}
                  work={cell.scapeWork} label={DOOR_NAME * view.scale * factor} />
              </div>
            </div>}
            {choice?.picked?.length > 0 && choice.cellId === cell.id && !scape && <div className="composition-bento-profile-card" style={{ ...cover, borderRadius: (cell.radius || 0) * view.scale * factor }}>
              <FolderPreview picked={choice.picked} label={DOOR_NAME * view.scale * factor} />
            </div>}
            {cell.strips && context.editingCellId !== cell.id && <div className="composition-bento-profile-card" style={{ ...cover, borderRadius: (cell.radius || 0) * view.scale * factor }}>
              <div className="composition-bento-profile-scale" style={{ ...inset, width: r.width, height: r.height,
                transform: `scale(${view.scale * factor})` }}>
                <CompositionStrips works={stripWorks(composition, cell)} width={r.width} height={r.height}
                  picked={stripPicks[cell.id] ?? null} />
              </div>
            </div>}
            {cell.details && <div className="composition-bento-profile-card" style={{ ...cover, borderRadius: (cell.radius || 0) * view.scale * factor }}>
              <div className="composition-bento-profile-scale" style={{ ...inset, width: r.width, height: r.height,
                transform: `scale(${view.scale * factor})` }}>
                <NftDetailsCard asset={describedWork(composition, cell, context.slidePositions, null, stripPicks)} font={composition.font}
                  ink={profileTileInk(shape, bentoGround)}
                  empty={`Shows the details of the work in “${cellNamed(cell.details)}”.`} />
              </div>
            </div>}
            <CompositionCellGrain cell={cell} grain={grain} radius={(cell.radius || 0) * view.scale * factor}
              style={{ left, top, width: frame.width * factor, height: frame.height * factor }} />
            <CellCaption text={cell.captions?.[slideIndex(cell, context.slidePositions)]}
              shape={shape} page={bentoGround}
              font={composition.font} size={Math.max(11, 14 * view.scale * factor)}
              style={{ left, top, width: frame.width * factor, height: frame.height * factor,
                borderRadius: (cell.radius || 0) * view.scale * factor }} />
          </Fragment>;
        })}
      </div></CompositionPresentation>
    </div>
    <div className="composition-bento-line-layer" style={{ clipPath: `inset(${view.navigationTop}px 0 0 0)` }}>
      <div ref={lineLayer} className="composition-camera-follow">
        <CompositionInnerLines frames={lineFrames} gap={preview.current?.next.bento?.gap ?? settings.gap}
          appearance={profilePage ? profilePageLines(context.paintedInnerLines, mode) : context.paintedInnerLines} bounds={area} style={project(area)} />
      </div>
    </div>
    {context.doors && <div className="composition-bento-menu-layer" style={{ clipPath: `inset(${view.navigationTop}px 0 0 0)`, color: surroundInk['--page-ink'] }}>
      <EditorFolderMenu doors={context.doors} place={project(area)} address={view.profileAddress}
        identityPresentation={composition.identityPresentation} onOpen={id => goInto({ id: id || LANDING_ID })} disabled={blocked} />
    </div>}
    {!disabled && !Object.keys(view.presentationTransforms).length && ['select', 'cell'].includes(view.interactionTool) && !navigation.moving && <div ref={snapHost} className="composition-bento-overlay" data-previewing={previewing || undefined} data-space-selection-tools
      style={{ clipPath: `inset(${view.navigationTop}px 0 0 0)`, ...pageInk(bentoGround) }}>
      {view.interactionTool === 'select' && context.cells.filter(cell => cell.id !== context.editingCellId && !view.editorHiddenIds.includes(cell.id) && composition.canvas.shapes?.find(item => item.id === cell.id)?.open).map(cell => {
        const r = view.transforms[cell.id]?.frame || compositionModuleWindow(composition, cell.id), active = selected?.id === cell.id;
        const before = compositionModuleWindow(composition, cell.id);
        const carried = dragging?.ids.includes(cell.id);
        const resized = carried || r.width !== before.width || r.height !== before.height;
        const linked = selected && selected.id !== cell.id && selected.swipeLink && selected.swipeLink === cell.swipeLink;
        return <div key={cell.id} className="composition-bento-cell" data-selected={view.selection.includes(cell.id) || undefined} data-dragging={carried || undefined} data-carried={carried && !dragging.resizes || undefined}
          data-empty-space={isEmptySpace(composition, cell) || undefined}
          data-unfilled={!cell.members.length && !cell.content && !cell.tile && !cell.details || undefined}
          data-swipe-linked={linked || undefined}
          data-card-typing={active && cardEditing.active || undefined}
          hidden={view.hiddenModuleIds.includes(cell.id)} data-editor-cell-surface={cell.id} style={{ ...project(r), borderRadius: (cell.radius || 0) * view.scale }} tabIndex={0}
          title={CELL_HINT}
          role="group" aria-label={`${composition.shapes.find(item => item.id === cell.id)?.name || 'Cell'} grid cell`}
          onPointerDown={event => {
            if (event.target !== event.currentTarget) return;
            if (event.shiftKey && event.button === 0) {
              event.preventDefault(); event.stopPropagation();
              view.setSelection(ids => ids.includes(cell.id) ? ids.filter(id => id !== cell.id) : [...ids, cell.id]);
              return;
            }
            cellPress.current = { id: cell.id, x: event.clientX, y: event.clientY, again: active };
            start(event, cell.id);
          }}
          onClick={event => {
            const press = cellPress.current; cellPress.current = null;
            if (press?.id !== cell.id || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4) return;
            // A second click on the card opens the text or picture under it.
            if (press.again && cell.tile === 'profile') cardEditing.openAt(cell.id, event);
            // A click (not a drag) on a strips cell picks the strip under it.
            if (!cell.strips) return;
            const id = stripAt(event.clientX, event.clientY);
            if (id) setStripPicks(current => ({ ...current, [cell.id]: id }));
          }}

          onDoubleClick={event => { if (event.target !== event.currentTarget || previewing || cardEditing.active) return;
            const group = view.layers.find(layer => layer.children?.includes(cell.id));
            if (group && group.id !== view.editingBlockId) view.selectLayers([cell.id], false, group.id);
            else if (cell.scapeWork) goInto(context.folderAt(cell.id));
            else if (cellScape(composition, cell)) frameScape(cell);
            else { context.enterCellAt(cell.id, { x: event.clientX, y: event.clientY }); hostRef.current?.focus({ preventScroll: true }); } }}
          onKeyDown={event => {
            if (event.target !== event.currentTarget || previewing) return;
            if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); context.enterCell(cell.id); hostRef.current?.focus({ preventScroll: true }); }
            if (event.altKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
              event.preventDefault(); event.stopPropagation();
              const r = compositionModuleWindow(composition, cell.id), reach = settings.gap + 1;
              const point = { ArrowLeft: { x: r.left - reach, y: r.top + r.height / 2 }, ArrowRight: { x: r.left + r.width + reach, y: r.top + r.height / 2 },
                ArrowUp: { x: r.left + r.width / 2, y: r.top - reach }, ArrowDown: { x: r.left + r.width / 2, y: r.top + r.height + reach } }[event.key];
              const other = compositionCellAt(composition, point);
              if (other) perform(() => run('swapCells', [[cell.id], other]));
            }
          }}>
          {choice?.pick && choice.cellId === cell.id && !cell.scapeWork
            ? !choice.picked.length && <span className="composition-bento-page-hint"><span>Pick the works in the Library</span></span>
            : <CellHint composition={composition} cell={cell} positions={context.slidePositions}
              onAdd={blocked || previewing ? undefined : addToCell} folders={profilePage} />}
          {naming === cell.id && !blocked && <FolderName name={context.folderAt(cell.id)?.name || ''} fontSize={DOOR_NAME * view.scale}
            onSave={name => renameFolder(cell.id, name)} onClose={() => { setNaming(null); hostRef.current?.focus({ preventScroll: true }); }} />}
          {cell.tile === 'profile' && !previewing && <CardTurnButton frame={{ width: r.width * cardScale, height: r.height * cardScale }} scale={view.scale / cardScale}
            ink={cardInk({ card: composition.identityPresentation?.brand?.card, layout: cell.profileLayout,
              founder: inscapeDesignation(view.profileAddress), overPicture: cell.members.some(id => id.startsWith('image:')),
              cellInk: profileTileInk(composition.shapes.find(item => item.id === cell.id), bentoGround) })}
            back={cardBacks.has(cell.id)} onTurn={() => turnCard(cell.id)} />}
          {(dragging?.resizes ? resized : several && view.selection.includes(cell.id)) && <span className="composition-bento-cell-size" aria-hidden="true">
            {Math.round(r.width)} &times; {Math.round(r.height)}</span>}
          {active && !previewing && (sides => ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
            .filter(edge => [...edge].every(side => sides.includes(side))))(compositionCellResizableSides(composition, cell.id)).map(edge => <button key={edge} type="button"
            className="composition-bento-cell-handle" data-edge={edge}
            aria-label={'Resize cell ' + { n: 'top', ne: 'top right', e: 'right', se: 'bottom right', s: 'bottom', sw: 'bottom left', w: 'left', nw: 'top left' }[edge]}
            title="Drag the shared edge; the neighbouring cell gives or takes the space. Hold Alt to skip snapping" onPointerDown={event => start(event, cell.id, edge)}
            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || blocked) return;
              event.preventDefault(); event.stopPropagation();
              const step = event.shiftKey ? 10 : 1;
              perform(() => run('resizeCell', [cell.id, edge, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
                event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0]));
            }} />)}
        </div>;
      })}
      {/* Stays mounted while its own drag runs: the drag needs the line. */}
      {view.interactionTool === 'select' && !context.editingCellId && !previewing
        && lines.map(line => {
          const along = line.axis === 'x';
          const centre = line.at * view.scale + (along ? camera.offset.x : camera.offset.y);
          const thickness = Math.max(SHARED_LINE_REACH, settings.gap * view.scale);
          const from = line.from * view.scale + (along ? camera.offset.y : camera.offset.x);
          const length = (line.to - line.from) * view.scale;
          const style = along
            ? { left: centre - thickness / 2, top: from, width: thickness, height: length }
            : { left: from, top: centre - thickness / 2, width: length, height: thickness };
          return <div key={line.id} className="composition-bento-shared-line" data-axis={line.axis} style={style}
            data-quiet={dragging || blocked || undefined}
            role="separator" aria-orientation={along ? 'vertical' : 'horizontal'}
            title="Drag to resize the cells on both sides. Hold Alt to skip snapping"
            onPointerDown={event => start(event, line.owner, line.edge, true)} />;
        })}
      {view.interactionTool === 'select' && !context.editingCellId && !dragging && !previewing && <div className="composition-bento-frame-name" data-below={Boolean(context.doors) || undefined}
        style={{ left: project(area).left, top: context.doors ? project(area).top + project(area).height + BENTO_RESIZE_OUTSET : project(area).top - BENTO_RESIZE_OUTSET, ...surroundInk }}>
        <button type="button" className="composition-bento-frame-button"
          data-selected={frameSelected || undefined} aria-pressed={frameSelected} title={cells.length ? 'Select the canvas: add a column or row, and open its settings' : 'Select the canvas: resize it, and open its settings'}
          onPointerDown={event => event.stopPropagation()} onClick={selectFrame}><Frame aria-hidden="true" />Canvas</button>
        {canFit && <button type="button" className="composition-bento-frame-button" disabled={blocked} title="Make the canvas exactly as large as the works on it"
          onPointerDown={event => event.stopPropagation()} onClick={() => perform(() => run('fitCanvas', []))}><Shrink aria-hidden="true" />Fit to works</button>}
      </div>}
      {frameSelected && resizable && view.interactionTool === 'select' && !context.editingCellId && !dragging && !previewing && <div className="composition-bento-frame-handles" style={{ ...project(area, BENTO_RESIZE_OUTSET), ...surroundInk }}>
        <BentoSizeField width={Math.round(area.width)} height={Math.round(area.height)} disabled={blocked}
          onCommit={size => attempt(() => run('settings', [size]))} />
        {['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].map(edge => <button key={edge} type="button" className="composition-bento-frame-handle" data-edge={edge}
          aria-label={'Resize canvas ' + { n: 'top', ne: 'top right', e: 'right', se: 'bottom right', s: 'bottom', sw: 'bottom left', w: 'left', nw: 'top left' }[edge]}
          title="Drag to resize the canvas. Hold Alt to skip snapping" onPointerDown={event => start(event, null, edge)}
          onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || blocked) return;
            event.preventDefault(); event.stopPropagation();
            const step = event.shiftKey ? 10 : 1;
            perform(() => run('resizeFrame', [edge, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0, event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0]));
          }} />)}
      </div>}
      {frameSelected && cells.length > 0 && view.interactionTool === 'select' && !context.editingCellId && !dragging && !previewing
        && <div className="composition-bento-add-strips" style={project(area, BENTO_ADD_OUTSET)}>
          {BENTO_EDGES.map(edge => <button key={edge} type="button" className="composition-bento-add-strip"
            data-edge={edge} aria-label={BENTO_ADD_LABELS[edge]} title={BENTO_ADD_LABELS[edge]}
            disabled={blocked || composition.cells.length >= compositionLayoutCountRange(composition).max}
            onPointerDown={event => event.stopPropagation()}
            onClick={() => addStrip(edge)}><Plus aria-hidden="true" /></button>)}
        </div>}
      {drawingFrame && <div className="composition-bento-insertion" aria-hidden="true" data-bento-draw-preview
        style={{ ...project(drawingFrame.frame), borderRadius: drawingFrame.radius * view.scale }} />}
      {drop && <CellDropMark drop={drop} project={project} />}
      <SpaceSnapGuideOverlay node={snapHost.current} guides={snapGuides} />
          {tileFrame && <>
            <FrameSurface {...tileFrame} style={{ ...screen, borderRadius: (selected.radius || 0) * view.scale }} />
            <div className="composition-bento-cell-actions editor-object-toolbar" data-frame-mode data-workflow-material="tactile"
              data-workflow-finish="flat" data-workflow-palette="editor" role="toolbar" aria-label={`Frame the ${tileFrame.label}`}
              style={actionPosition} onPointerDown={event => event.stopPropagation()}>
              <FrameControls {...tileFrame}>
                {framedDraft?.cameraPoints?.points.length > 0 && <select className="editor-object-toolbar-button" aria-label="Frame a camera point" value=""
                  onChange={event => changeFrame({ ...resolveCameraPoint(framedDraft.cameraPoints.points.find(point => point.id === event.target.value), framedDraft) })}>
                  <option value="" disabled>Camera point</option>
                  {framedDraft.cameraPoints.points.map(point => <option key={point.id} value={point.id}>{point.name}</option>)}
                </select>}
              </FrameControls>
            </div>
          </>}
          {!tileFrame && !context.framedImageId && view.interactionTool === 'select' && selected && !choice?.pick && !context.editingCellId && !dragging && <div className="composition-bento-cell-actions editor-object-toolbar" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor" role="toolbar" aria-label="Selected cell actions" style={actionPosition} onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}>
            <span className="editor-object-toolbar-label">{selectedFolder ? 'Folder' : 'Cell'}</span>
            {!blocked && !previewing && (selectedScape
              ? <ScapeTileColor key={selected.id} cell={selected} change={color => attempt(() => run('cellScapeColor', [selected.id, color]))} />
              : <LiveControl key={selected.id} id={selected.id} name="cellFill" />)}
            {selectedFolder ? <>
              {selectedFolder.works.length > 0 && <FrameButton disabled={blocked || previewing}
                title="Choose which part of the work this tile shows" onClick={() => frameScape(selected)} />}
              <FolderActions disabled={blocked || previewing} onOpen={() => goInto(selectedFolder)}
                onRename={() => setNaming(selected.id)} onRemove={() => removeFolder(selectedFolder)} />
            </> : <>
            {selected.members.length > 0 && <CellPositionButton key={selected.id + '-position'} cellId={selected.id} disabled={blocked || previewing} />}
            {column && <button className="editor-object-toolbar-button" type="button" data-icon-only="true" aria-label="Select the whole column"
              title={`Select the whole column of ${column.length} cells, to drag it in one go`} disabled={blocked || previewing}
              onClick={() => view.setSelection(column)}><GalleryVertical aria-hidden="true" /></button>}
            {[['x', 'Split into columns', Columns2], ['y', 'Split into rows', Rows2]].map(([axis, label, Icon]) =>
              <button key={axis} className="editor-object-toolbar-button" type="button" data-icon-only="true" aria-label={label} title={label}
                disabled={blocked || previewing || composition.cells.length >= compositionLayoutCountRange(composition).max}
                onClick={() => perform(() => {
                  const id = 'shape:' + crypto.randomUUID();
                  run('splitCell', [selected.id, axis, id]); view.selectArtwork(id);
                })}><Icon aria-hidden="true" /></button>)}
            {/* Strips: the cell's works side by side, opened on hover (see the Inspector's Shows menu). */}
            {selectedScape && <FrameButton disabled={blocked || previewing} title="Choose which part of the scape this tile shows"
              onClick={() => frameScape(selected)} />}
            {onlyImage && !blocked && !previewing && <LiveControl key={onlyImage.id} id={onlyImage.id} name="fit" />}
            {onlyImage && <FrameButton disabled={blocked || previewing} title="Choose which part of the image this cell shows"
              onClick={() => context.frameImage(onlyImage.id)} />}
            {selectedScape && <button className="editor-object-toolbar-button" type="button" disabled={blocked || previewing}
              title="Take this scape off the page; the scape itself stays in Studio"
              onClick={() => attempt(() => run('cellTile', [selected.id, null]))}><Trash2 aria-hidden="true" />Remove scape</button>}
            {!selectedScape && !selected.tile && <button className="editor-object-toolbar-button" type="button" aria-pressed={Boolean(selected.strips)}
              disabled={blocked || previewing || Boolean(selected.slides)}
              title={selected.slides ? 'A cell with slides cannot show strips' : selected.strips ? 'Show the works as placed again' : 'Show this cell\'s works as thin strips; visitors open one by pointing at it, and its info mark shows its details'}
              onClick={() => attempt(() => run(selected.strips ? 'cellTile' : 'cellStrips', selected.strips ? [selected.id, null] : [selected.id, true]))}>
              <Columns4 aria-hidden="true" />Strips</button>}
            <CellSlideNavigation cell={selected} disabled={blocked || previewing} positions={context.slidePositions}
              showSlide={index => store.showSlide(selected.id, index)}
              onRemove={index => perform(() => context.removePage(selected.id, index))} />
            <CellTextAction key={`${selected.id}-caption-${slide}`} icon={Captions} disabled={blocked || previewing}
              label={selected.captions?.[slide] ? `Caption: ${selected.captions[slide]}` : 'Add a caption'}
              title={selected.slides ? `Caption for slide ${slide + 1}` : 'Caption'} value={selected.captions?.[slide]}
              placeholder="Location, year…" maxLength={CAPTION_LIMIT} onSave={text => attempt(() => run('cellCaption', [selected.id, slide, text]))} />
            {!selectedScape && <>
            <CellTextAction key={selected.id + '-link'} icon={ExternalLink} disabled={blocked || previewing}
              label={selected.href ? `Tile opens ${selected.href}` : 'Make this tile a link'} title="Tile link"
              value={selected.href} opened={linking === selected.id} onOpened={() => setLinking(null)}
              inputMode="url" placeholder="your-site.com or you@mail.com"
              onSave={href => attempt(() => run('cellHref', [selected.id, href]))} />
            {/* A part of the profile fills its cell; a work or text there would lie behind it. */}
            {!selected.tile && <><button className="editor-object-toolbar-button" type="button" data-icon-only="true" aria-label="+ Text" disabled={blocked || previewing || Boolean(textReason)} title={textReason || 'Add text to this cell'} onClick={() => addText(selected.id)}><Type aria-hidden="true" /></button>
            <button className="editor-object-toolbar-button" type="button" data-icon-only="true" aria-label="+ Image" disabled={blocked || previewing || Boolean(imageReason)} title={imageReason || 'Add an image to this cell'} onClick={() => { openImage(selected.id); }}><Image aria-hidden="true" /></button></>}
            </>}
            </>}
          </div>}
          {several && view.interactionTool === 'select' && !context.editingCellId && !dragging && !previewing
            && <div className="composition-bento-cell-actions editor-object-toolbar" data-workflow-material="tactile" data-workflow-finish="flat"
              data-workflow-palette="editor" role="toolbar" aria-label="Selected cells actions" style={actionPosition} onPointerDown={event => event.stopPropagation()}>
              <span className="editor-object-toolbar-label">{chosenCells.length} cells</span>
              <button type="button" className="editor-object-toolbar-button" disabled={blocked || !strip}
                title={strip ? `Share the ${strip.size} out equally; the cells around these stay where they are` : 'Choose cells next to each other in one column or one row'}
                onClick={() => perform(() => run('equalCells', [chosenCells.map(cell => cell.id)]))}>
                <Equal aria-hidden="true" />{strip ? `Same ${strip.size}` : 'Same size'}</button>
              {alignsTexts && <TextAlignButton cellIds={chosenCells.map(cell => cell.id)} disabled={blocked} />}
            </div>}
          {selectedFolder && view.interactionTool === 'select' && !dragging && !previewing && <FolderStrip {...selectedFolder} disabled={blocked}
            onFront={work => perform(() => run('cellScapeWork', [selected.id, work]))} onAdd={() => addToFolder(selectedFolder)}
            onMove={(work, to) => perform(() => { flush(); store.folders.move(selected.id, work, to); })} onRemove={work => takeOutOfFolder(selectedFolder, work)} />}
          {notice?.generation === generation && <p className="folder-notice" role="status" data-space-selection-tools>{notice.text}
            <button type="button" onClick={() => perform(() => { if (!(notice.undone ? store.redo() : store.undo())) throw new Error('This can no longer be undone.'); })}>{notice.undone ? 'Put it back' : 'Undo'}</button></p>}
    </div>}
    {error && <p className="composition-bento-error" role="alert" data-space-selection-tools>{error}<button type="button" onClick={() => setError('')}>Dismiss</button></p>}
  </>;
}
