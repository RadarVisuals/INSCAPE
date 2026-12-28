import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { COMPOSITION_CELL_LIMIT, visibleCompositionInnerLines } from './compositionEditorDocument.js';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { compositionCellStructureActions } from './compositionCellStructure.js';
import { slideIndex, slideOf } from './cellSlides.js';
import { worksOnSlide } from './compositionCellMembership.js';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { cellWorkAt } from './editorCellGeometry.js';
import { stripAt } from './CompositionStrips.jsx';
import { placedScapes } from '../../publication/domain/compositionLinks.js';
import { asVisitorsSeeIt, placedScapeEntries } from './scapeTiles.js';
import { canHaveDoor, cardLayoutOf, doorWork, folderIds, folderIn, pageDoors } from '../../profile/doors.js';
import { isProfilePage } from './profilePage.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import './editorCells.css';

const EditorCellsContext = createContext(null);
const EditorCellLayoutContext = createContext(null);
const NO_CELLS = Object.freeze([]);
const noSubscription = () => () => {};
const noEditingCell = () => null;
const noSlides = () => EMPTY_POSITIONS;
const EMPTY_POSITIONS = Object.freeze({});
export const useEditorCells = () => useContext(EditorCellsContext);
export const useEditorCellLayout = () => useContext(EditorCellLayoutContext);
export function editorCellStructureActions(store, id, view) {
  const previewing = Object.keys(view.transforms).length > 0;
  const actions = compositionCellStructureActions(store.getComposition(), id);
  return [{
    id: 'cell-merge', label: 'Merge cell',
    children: actions.map(({ direction, reason }) => ({
      id: `cell-merge-${direction}`, label: direction[0].toUpperCase() + direction.slice(1),
      disabled: previewing || Boolean(reason),
      reason: previewing ? 'Finish or cancel the current preview first.' : reason,
      run: () => {
        store.editBento('merge', [id, direction], store.getGeneration(), view.getPresentation());
        view.selectArtwork(id);
      },
    })),
  }];
}
export function isEditorCellSurface(target, context) {
  const cell = context?.cells.find(item => item.id === context.editingCellId);
  const id = target?.closest?.('[data-space-view-id]')?.dataset.spaceViewId;
  return Boolean(cell && (cell.id === id || cell.members.includes(id)));
}
// The cell a point on the page belongs to, also through the work it shows.
export function cellAt(hit, context) {
  const surface = hit?.closest?.('[data-editor-cell-surface], [data-editor-cell], [data-cell-owner], [data-space-view-id]');
  const data = surface?.dataset;
  const id = data?.editorCellSurface || data?.editorCell || data?.cellOwner || data?.spaceViewId;
  return context?.cells.find(cell => cell.id === id || cell.members.includes(id))?.id || null;
}
// In a folder of the Profile page the card is the index, in the editor as on the
// page. Another publication can bring other doors.
function editorDoors({ store, composition }) {
  const current = store?.getCompositionId?.();
  const page = current !== LANDING_ID && canHaveDoor(composition) && store.readComposition?.(LANDING_ID)?.draft;
  const doors = page ? pageDoors(page, placedScapeEntries(page, store.readComposition).map(asVisitorsSeeIt)) : [];
  return doors.some(door => door.id === current) ? { doors, cardLayout: cardLayoutOf(page), current } : null;
}
// The place in the index on the card that lies under a point. The card takes no
// pointer in the editor, so its places are measured.
function indexPlaceAt({ x, y }) {
  const place = [...document.querySelectorAll('.composition-bento-profile-card [data-place]')].find(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return x >= left && x < right && y >= top && y < bottom;
  });
  return place && { id: place.dataset.place || LANDING_ID };
}
// What the index on the card says about the place under a point, for the hint.
function indexHintAt(doors, point) {
  const place = indexPlaceAt(point);
  return place && (doors.doors.find(door => door.id === place.id)?.name || 'Back to the Profile page');
}
export function EditorCellsProvider({ store, selection, children }) {
  const contentActions = useRef(null);
  const registerContentActions = useCallback(actions => {
    contentActions.current = actions;
    return () => { if (contentActions.current === actions) contentActions.current = null; };
  }, []);
  const addText = useCallback(id => contentActions.current?.addText(id), []);
  const addImage = useCallback(id => contentActions.current?.addImage(id), []);
  // Another logo, wordmark or profile picture, chosen in the Library.
  const pickCardPicture = useCallback(kind => contentActions.current?.pickCardPicture(kind), []);
  // The text of a profile card being typed: { cellId, field, point }.
  const [cardField, setCardField] = useState(null);
  const editingCellId = useSyncExternalStore(store?.subscribe || noSubscription, store?.getEditingCell || noEditingCell, noEditingCell);
  const slidePositions = useSyncExternalStore(store?.subscribe || noSubscription, store?.getSlidePositions || noSlides, noSlides);
  // The publication can arrive after the editor opened; what shows its scapes then follows.
  const published = store?.getPublished?.();
  const view = useSpaceView(), nativeCells = store?.getCells?.() || NO_CELLS, transforms = view?.transforms;
  const innerLines = visibleCompositionInnerLines(store?.getComposition?.()?.innerLines);
  const [linePreview, setLinePreview] = useState(null), generation = store?.getGeneration();
  const [cellGrainPreview, setCellGrainPreview] = useState(null);
  const previewCellGrain = useCallback((id, grain) => setCellGrainPreview(current => grain == null
    ? current?.id === id && current.store === store ? null : current
    : { store, generation, id, grain }), [store, generation]);
  const paintedCellGrain = cellGrainPreview?.store === store && cellGrainPreview?.generation === generation ? cellGrainPreview : null;
  const [tileColorPreview, setTileColorPreview] = useState(null);
  const previewTileColor = useCallback((id, color) => setTileColorPreview(color ? { store, generation, id, color } : null), [store, generation]);
  const paintedTileColor = tileColorPreview?.store === store && tileColorPreview?.generation === generation ? tileColorPreview : null;
  const [appearancePreview, setAppearancePreview] = useState(null);
  const previewAppearance = useCallback(patch => setAppearancePreview(patch ? { store, generation, patch } : null), [store, generation]);
  const paintedAppearance = appearancePreview && appearancePreview.store === store && appearancePreview.generation === generation ? appearancePreview.patch : null;
  const previewInnerLines = useCallback(patch => setLinePreview(patch ? { store, generation, patch } : null), [store, generation]);
  const changeInnerLines = useCallback(patch => {
    if (!innerLines) throw new Error('Enable inner lines in Grid settings.');
    store.editBento('settings', [{ innerLines: { ...innerLines, ...patch } }], generation);
  }, [store, generation, innerLines]);
  const paintedInnerLines = useMemo(() => innerLines && linePreview && linePreview.store === store && linePreview.generation === generation
    ? { ...innerLines, ...linePreview.patch } : innerLines, [store, generation, linePreview, innerLines]);
  const cells = useMemo(() => nativeCells.map(cell => transforms?.[cell.id]?.cellRadius === undefined ? cell
    : { ...cell, radius: transforms[cell.id].cellRadius }), [nativeCells, transforms]);
  // The scapes on this page, as they are in Studio now.
  const placedIds = store?.getComposition ? placedScapes(store.getComposition()).join() : '';
  const profileAddress = view?.profileAddress, scapeEdits = store?.getScapeEdits?.();
  const scapeSnapshot = useMemo(() => ({ profileAddress, loading: published?.status === 'loading',
    entries: placedIds ? placedScapeEntries(store.getComposition(), store.readComposition).map(asVisitorsSeeIt) : [], edits: scapeEdits }), [store, published, profileAddress, placedIds, scapeEdits]);
  const composition = store?.getComposition?.();
  const doors = useMemo(() => editorDoors({ store, composition, published }), [store, composition, published]);
  // The folder behind a cell of the Profile page.
  const folderAt = useCallback(id => {
    const page = store.getComposition(), cell = store.getCompositionId() === LANDING_ID && page.cells.find(item => item.id === id);
    const folder = cell && folderIn(page, cell), entry = folder && store.readComposition(folder);
    return entry ? { cellId: id, id: folder, name: entry.name, draft: entry.draft, front: doorWork(entry.draft, cell.scapeWork)?.id || null } : null;
  }, [store]);
  // Whether the open scape is a folder of the Profile page itself.
  const inFolder = Boolean(store?.readComposition) && store.getCompositionId() !== LANDING_ID
    && folderIds(store.readComposition(LANDING_ID)?.draft).includes(store.getCompositionId());
  // Visitors see the Profile page and its folders on Inscape's own background.
  const onProfile = inFolder || isProfilePage(store?.getCompositionId?.());
  // The strip picked in each strips cell, so its details cell follows it here too.
  const [stripPicks, setStripPicks] = useState({});
  // The image being framed; its own window does the framing.
  const [framedImageId, frameImage] = useState(null);
  const { setSelection, selectArtwork, selectLayers } = selection;
  const moveLayers = useCallback((ids, target, generation, presentation, { placement, offsets } = {}) => {
    store.editBento('moveMembers', [ids, target, placement, offsets], generation, presentation);
    store.setEditingCell(target);
    selectLayers(ids);
  }, [store, selectLayers]);
  // The contents of a folder are its own bento.
  // A card without anything on it has no contents to go into: there the maker types.
  const enterCell = useCallback(id => {
    const folder = folderAt(id), cell = store?.getCells?.().find(item => item.id === id);
    if (folder) contentActions.current?.goInto(folder);
    else if (cell?.tile && !cell.members.length) {
      selectArtwork(id);
      if (cell.tile === 'profile') contentActions.current?.typeOnCard(id);
    } else if (store?.setEditingCell?.(id)) setSelection([]);
  }, [store, setSelection, selectArtwork, folderAt]);
  // A double-click goes into the cell and picks the work it points at; on the
  // index it goes to the place it points at. A text
  // reads the point once its editor is there, to put the caret under it.
  const caretPoint = useRef(null);
  const enterCellAt = useCallback((id, point) => {
    const cell = cells.find(item => item.id === id);
    if (!cell) return;
    const place = doors && cell.tile === 'profile' && indexPlaceAt(point);
    if (place) {
      if (place.id !== doors.current) contentActions.current?.goInto(place);
      return;
    }
    const shown = layerIds(view.layers).filter(work => cell.members.includes(work) && !view.editorHiddenIds.includes(work)
      && slideOf(cell, work) === slideIndex(cell, slidePositions));
    const work = cell.strips && stripAt(point.x, point.y)
      || cellWorkAt(shown, work => view.entries.get(work)?.getBoundingClientRect(), point);
    enterCell(id);
    caretPoint.current = work && { id: work, left: point.x, top: point.y };
    if (work) selectArtwork(work);
  }, [cells, view, slidePositions, enterCell, selectArtwork, doors]);
  const cellHintAt = useCallback((cell, point) => doors && cell.tile === 'profile' && indexHintAt(doors, point), [doors]);
  // A work picked straight from the page, not from inside its cell, names
  // the cell to go back to.
  const leaveCell = useCallback((select = true, ownerId = null) => {
    store?.setEditingCell?.(null);
    const cellId = editingCellId || ownerId;
    if (!select || !cellId) return;
    selectArtwork(cellId);
    // The button that was pressed can be gone now; the keys keep working.
    contentActions.current?.focusCanvas();
  }, [store, selectArtwork, editingCellId]);
  // The scape's own settings show in the Inspector when nothing is selected.
  const openSettings = useCallback(() => {
    store?.setEditingCell?.(null);
    setSelection([]);
  }, [store, setSelection]);
  // Removing a page takes the works on it along, in this cell and its linked cells. One Undo brings
  // it all back; the maker reads what went in the cells they were not looking at.
  const removePage = useCallback((id, index) => {
    const { cells: before, shapes } = store.getComposition();
    const elsewhere = [...new Set(worksOnSlide(before, id, index).map(work => work.cellId))].filter(cellId => cellId !== id);
    store.editBento('removeSlide', [id, index], store.getGeneration(), view.getPresentation());
    store.showSlide(id, Math.max(0, index - 1));
    const names = elsewhere.map(cellId => `“${shapes.find(shape => shape.id === cellId)?.name || 'Cell'}”`).join(' and ');
    if (names) contentActions.current?.tell(`Slide ${index + 1} is gone, also what stood on it in ${names}, which turns along.`);
  }, [store, view]);
  useEffect(() => () => store?.setEditingCell?.(null), [store]);
  const value = useMemo(() => store?.getCells ? { cells, slidePositions, editingCellId, enterCell, enterCellAt, cellHintAt, leaveCell, moveLayers, openSettings,
    store, published, scapeSnapshot, doors, folderAt, inFolder, onProfile, stripPicks, setStripPicks, removePage, innerLines, paintedInnerLines, previewInnerLines, changeInnerLines, paintedAppearance, previewAppearance, paintedCellGrain, previewCellGrain, paintedTileColor, previewTileColor, registerContentActions, addText, addImage, pickCardPicture, cardField, setCardField, framedImageId, frameImage } : null,
  [store, published, scapeSnapshot, doors, folderAt, inFolder, onProfile, stripPicks, cells, slidePositions, editingCellId, enterCell, enterCellAt, cellHintAt, leaveCell, moveLayers, openSettings, removePage, innerLines, paintedInnerLines, previewInnerLines, changeInnerLines, paintedAppearance, previewAppearance, paintedCellGrain, previewCellGrain, paintedTileColor, previewTileColor, registerContentActions, addText, addImage, pickCardPicture, cardField, framedImageId]);
  const layout = useMemo(() => store?.getCells ? { cells, editingCellId, enterCell, leaveCell, caretPoint } : null,
    [store, cells, editingCellId, enterCell, leaveCell]);
  return <EditorCellsContext.Provider value={value}><EditorCellLayoutContext.Provider value={layout}>
    {children}
  </EditorCellLayoutContext.Provider></EditorCellsContext.Provider>;
}
export function EditorCellEditingNotice() {
  const context = useEditorCells();
  if (!context?.editingCellId) return null;
  const name = context.store.getComposition().shapes.find(item => item.id === context.editingCellId)?.name || 'Cell';
  return <div className="editor-cell-editing" data-space-selection-tools role="status">
    <span>Editing contents · {name}</span>
    <button type="button" onClick={() => context.leaveCell()}>Back to cells</button>
  </div>;
}
export function EditorCellTools({ record, view, run }) {
  const context = useEditorCells();
  if (!context || record.kind) return null;
  const { store, cells } = context;
  return <button type="button" className="workflow-tactile-control"
    disabled={cells.some(item => item.members.includes(record.id)) || cells.length >= COMPOSITION_CELL_LIMIT}
    onClick={() => run(() => store.turnShapeIntoCell(record.id, view.getPresentation()), 'shape')}>Turn into cell</button>;
}
