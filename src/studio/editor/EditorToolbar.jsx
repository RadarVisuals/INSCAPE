import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Archive, ArrowLeft, CircleHelp, Contrast, Copy, FilePlus2, Focus, Frame, Grid2X2, Grid3X3, Group, Image, Images, Info, Layers, LayoutGrid,
  LogOut, Magnet, Map, Maximize, Palette, PanelRight, PenLine, PencilRuler, Play, Proportions, RectangleHorizontal, Redo2, Scaling, Settings, SlidersHorizontal,
  Sparkles, SquarePlus, SquareStack, Trash2, Type, Undo2, Upload, UserRound, ZoomIn, ZoomOut } from 'lucide-react';
import SpaceToolbar, { POINTERS } from './SpaceToolbar.jsx';
import { editorActions } from './editorActions.js';
import './spaceCreation.css';
import { useSpaceView } from './SpaceViewContext.js';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { useSharedDisplayTools } from './SharedDisplayTools.jsx';
import { sameCreationCamera, spaceCreationPlacement } from './spaceCreationGeometry.js';
import { isSpaceBackground } from '../../canvas/useSpacePan.js';
import { artworkLocked, artworkRecords } from '../saving/domain/artworkLayers.js';
import { isShapeCommand, SHAPE_COMMAND_KINDS } from '../shape/shapes.js';
import { compositionLayoutCountRange } from '../composition/compositionLayoutGenerator.js';
import { cellAt, useEditorCells } from '../composition/EditorCellsContext.jsx';
import { assertCellTakesWorks } from '../composition/scapeTiles.js';

const ICONS = { cell: SquarePlus, text: Type, image: Image, shape: RectangleHorizontal, 'shape-grid': Grid2X2 };
// Icons of the Inscape menu's commands in the command search.
const MENU_ICONS = {
  'destination:Profile': UserRound, 'destination:Gallery': Images, 'destination:Writing': PenLine, 'destination:Studio:library': Images, 'destination:Studio:writing': PenLine,
  'Canvas:new': FilePlus2, 'Canvas:delete': Trash2, 'Canvas:settings': SlidersHorizontal, 'Canvas:preview': Play, 'Edit:undo': Undo2, 'Edit:redo': Redo2,
  'View:zoom-in': ZoomIn, 'View:zoom-out': ZoomOut, 'View:fit-canvas': Maximize, 'View:actual-size': Proportions, 'View:focus': Focus, 'View:back': ArrowLeft,
  'View:snap': Magnet, 'View:grid': Grid3X3, 'View:outside': Frame, 'Tools:library': Images, 'Tools:groups': Group, 'Tools:drawing': PencilRuler,
  'Tools:Layers': Layers, 'Tools:Inspector': PanelRight, 'Tools:navigator': Map,
  manage: LayoutGrid, activity: Activity, settings: Settings, backup: Archive, help: CircleHelp, disconnect: LogOut, publish: Upload, theme: Contrast,
};
// Sections of the Inspector per kind of work, as the command search names them.
const SECTIONS = {
  cell: [['Cell', 'Cell settings', LayoutGrid], ['Contents', 'Contents of this cell', SquareStack], ['Color', 'Color', Palette], ['FX', 'Effects', Sparkles]],
  texts: [['Text', 'Text settings', Type], ['Transform', 'Position and size', Scaling], ['Color', 'Color', Palette]],
  imageModules: [['Image', 'Image settings', Image], ['Transform', 'Position and size', Scaling]],
  shapes: [['Shape', 'Shape settings', RectangleHorizontal], ['Transform', 'Position and size', Scaling], ['Color', 'Color', Palette], ['FX', 'Effects', Sparkles]],
};
const SHORTCUTS = { cell: 'C', text: 'T', shape: 'R' };
const LABELS = { cell: 'Cell', text: 'Text', image: 'Image', shape: 'Rectangle',
  'shape-grid': 'Lines' };
const isCreationTool = tool => tool === 'cell' || tool === 'text' || isShapeCommand(tool);
const EDITING = 'input,textarea,select,[contenteditable=true],[role=textbox],[role=slider],[role=dialog],[role=menu],iframe,[data-immersive]';
const OVERLAYS = '[data-space-toolbar],[data-studio-overlay],[data-studio-panel],[data-shared-display-tools],[data-shared-text-tools],.space-view-controls,[data-canvas-group-tools],[data-space-selection-tools]';
// A new text or shape can start on a work, but not on its toolbar, its handles or a window over the canvas.
const CREATION_CONTROLS = `${OVERLAYS},.space-window-controls,[role=separator],[role=dialog],[role=menu],[data-immersive]`;

// Where a drawing can start: the empty canvas, or any work or cell on it.
function startsOnCanvas(target, host, content) {
  if (target.closest(CREATION_CONTROLS)) return false;
  if (isSpaceBackground(target, host)) return true;
  const id = target.closest('[data-space-view-id]')?.dataset.spaceViewId;
  return artworkRecords(content).some(item => item.id === id);
}
// A text that can be typed in now takes a click of the text tool itself.
// A selected text takes it on its whole box, any other text on its words.
function opensText(target, cells, selection) {
  const textId = target.closest('[data-text-id]')?.dataset.textId;
  const cellId = cellAt(target, cells);
  if (!textId) return false;
  if (!cellId && selection.includes(textId)) return true;
  if (!target.closest('[contenteditable=true], textarea')) return false;
  return !cellId || cellId === cells.editingCellId;
}
// The text tool on a cell: an existing text opens under the pointer, any other
// place in the cell gets a new text, ready to type in.
function writeInCell(cells, cellId, hit, point) {
  const textId = hit.closest('[data-text-id]')?.dataset.textId;
  if (textId) cells.enterCellAt(cellId, point);
  else cells.addText(cellId);
}

// Adapts Studio commands to the toolbar. It does not own module content,
// camera state, tool windows, or a second command/persistence implementation.
export default function EditorToolbar({ hostRef, shapePreference, commands, onCommand, onToggleLibrary, libraryOpen, commandSource,
  hidden, onRevealCreationTools, exiting = false, historyBlocked, onNotice, onOpenSharedTool, searchRequest, searchEnabled = true }) {
  const { bounds: areaBounds } = useCanvasArea();
  const view = useSpaceView(), camera = useSpaceCamera(), tools = useSharedDisplayTools();
  const cells = useEditorCells();
  const [ghost, setGhost] = useState(null);
  const gesture = useRef(null), space = useRef(false), latest = useRef(null), suppressedPointer = useRef(null);
  latest.current = { view, camera, hidden, onCommand, onNotice, areaBounds, cells, historyBlocked };
  const cancel = useCallback(() => {
    const active = gesture.current;
    gesture.current = null;
    if (active?.host.hasPointerCapture(active.pointerId)) active.host.releasePointerCapture(active.pointerId);
    setGhost(null);
  }, []);
  const cancelCanvasInteraction = view.cancelInteractionRef;
  const openCommandSearch = useCallback(() => {
    cancel();
    cancelCanvasInteraction?.current?.();
  }, [cancel, cancelCanvasInteraction]);
  const chooseTool = tool => { cancel(); if (tool === 'cell') cells?.leaveCell(false); if (isCreationTool(tool)) onRevealCreationTools?.(); view.setInteractionTool(tool); hostRef.current?.focus({ preventScroll: true }); };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || hidden) return;
    host.dataset.creationTool = view.interactionTool;
    return () => { delete host.dataset.creationTool; };
  }, [hostRef, hidden, view.interactionTool]);
  useEffect(() => { cancel(); }, [hidden, view.interactionTool, cancel]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || hidden) return;
    const key = event => {
      if (!host.contains(event.target) || event.target.closest(EDITING) || event.isComposing) return;
      // The camera's window capture listener may already prevent Space's
      // scrolling default. It still takes precedence over pending creation.
      if (event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey) { space.current = true; cancel(); return; }
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return;
      const tool = { v: 'select', h: 'hand', t: 'text', r: 'shape', ...(latest.current.cells ? { c: 'cell' } : {}) }[event.key.toLowerCase()];
      if (tool || event.key === 'Escape' && latest.current.view.interactionTool !== 'select') {
        event.preventDefault(); event.stopPropagation(); cancel();
        if (tool === 'cell') latest.current.cells?.leaveCell(false);
        latest.current.view.setInteractionTool(tool || 'select');
      }
    };
    const up = event => { if (event.code === 'Space') space.current = false; };
    const blur = () => { space.current = false; cancel(); };
    const visibility = () => { if (document.hidden) blur(); };
    const down = event => {
      const current = latest.current, tool = current.view.interactionTool;
      if (tool === 'cell' || gesture.current || !isCreationTool(tool) || current.hidden || current.camera.locked || space.current
        || host.hasAttribute('data-space-pan-ready') || event.button !== 0 || event.isPrimary === false
        || event.ctrlKey || event.metaKey || event.altKey || !startsOnCanvas(event.target, host, current.view.content)) return;
      if (tool === 'text' && opensText(event.target, current.cells, current.view.selection)) { current.view.setInteractionTool('select'); return; }
      const point = { x: event.clientX, y: event.clientY };
      event.preventDefault(); event.stopPropagation();
      gesture.current = { tool, start: point, on: event.target, pointerId: event.pointerId, host,
        camera: current.camera.getCamera(), cellId: current.cells?.editingCellId };
      suppressedPointer.current = event.pointerId;
      host.setPointerCapture(event.pointerId);
      host.focus({ preventScroll: true });
    };
    const move = event => {
      const active = gesture.current;
      if (!active || active.pointerId !== event.pointerId) return;
      if (!(event.buttons & 1) || !sameCreationCamera(active.camera, latest.current.camera.getCamera())) { cancel(); return; }
      event.preventDefault(); event.stopPropagation();
      if (active.tool === 'text' && cellAt(active.on, latest.current.cells)) return;
      setGhost({ left: Math.min(active.start.x, event.clientX), top: Math.min(active.start.y, event.clientY),
        width: Math.abs(event.clientX - active.start.x), height: Math.abs(event.clientY - active.start.y) });
    };
    const finish = event => {
      const active = gesture.current;
      if (!active || active.pointerId !== event.pointerId) return;
      event.preventDefault(); event.stopPropagation(); cancel();
      const current = latest.current;
      if (current.hidden || current.camera.locked || active.tool !== current.view.interactionTool || active.cellId !== current.cells?.editingCellId || !sameCreationCamera(active.camera, current.camera.getCamera())) return;
      const point = { x: event.clientX, y: event.clientY }, { cells } = current;
      // Where the drawing starts says what it belongs to: that cell, or the page itself.
      const cellId = cellAt(active.on, cells);
      // A text that already lies on the card can still be opened.
      const opens = active.tool === 'text' && cellId !== active.cellId && active.on.closest('[data-text-id]');
      if (cellId && !opens) {
        try { assertCellTakesWorks(cells.store.getComposition(), cellId); }
        catch (error) { current.onNotice(error.message); return; }
      }
      if (cellId && cellId !== active.cellId) {
        if (active.tool === 'text') {
          writeInCell(cells, cellId, active.on, active.start);
          current.view.setInteractionTool('select');
          return;
        }
        cells.enterCell(cellId);
      } else if (!cellId && active.cellId) cells.leaveCell(false);
      const placed = spaceCreationPlacement(active.start, point, active.camera, isShapeCommand(active.tool), current.areaBounds);
      current.onCommand(active.tool, { ...placed, canvas: current.view.getPresentation() });
      current.view.setInteractionTool('select');
    };
    const pointerCancel = event => { if (gesture.current?.pointerId === event.pointerId) cancel(); };
    const clearClick = () => { suppressedPointer.current = null; };
    const click = event => {
      if (event.pointerId !== suppressedPointer.current) return;
      suppressedPointer.current = null;
      event.preventDefault(); event.stopImmediatePropagation();
    };
    window.addEventListener('pointerdown', clearClick, true);
    host.addEventListener('pointerdown', down, true);
    host.addEventListener('lostpointercapture', pointerCancel);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', pointerCancel, true);
    window.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      host.removeEventListener('pointerdown', down, true);
      host.removeEventListener('lostpointercapture', pointerCancel);
      window.removeEventListener('pointerdown', clearClick, true);
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', pointerCancel, true); document.removeEventListener('keydown', key, true);
      window.removeEventListener('click', click, true); suppressedPointer.current = null;
      window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility); space.current = false; cancel();
    };
  }, [hostRef, hidden, cancel]);

  // A command's own reason says best why it is unavailable.
  const disabledReason = command => command.reason || 'There is no room for more on this page.';
  const adapt = command => ({ ...command, label: LABELS[command.id] || command.label, icon: ICONS[command.id], shortcut: SHORTCUTS[command.id],
    reason: command.disabled ? disabledReason(command) : undefined, onSelect: () => {
      if (isCreationTool(command.id)) chooseTool(command.id);
      else { chooseTool('select'); onCommand(command.id); }
    } });
  const addCommands = [...(cells ? [{ id: 'cell', label: 'Cell',
    // A grid grows by splitting cells; drawing only starts the first one.
    disabled: cells.cells.length > 0 || cells.cells.length >= compositionLayoutCountRange(cells.store.getComposition()).max
      || Boolean(historyBlocked), reason: cells.cells.length > 0 ? 'Split a cell to add one' : undefined }] : []), ...commands].map(adapt);
  const shapeCommands = addCommands.filter(command => isShapeCommand(command.id));
  const selectedId = view.selection.length === 1 ? view.selection[0] : null;
  const selectedKind = selectedId && (cells?.cells.some(cell => cell.id === selectedId) ? 'cell'
    : artworkRecords(view.content).find(item => item.id === selectedId)?.key);
  // Asked for when the popup opens, so the canvas does not pay for it.
  const getActions = () => {
    const artwork = view.toolSources?.get(selectedId)?.current.actions;
    const locked = view.selection.some(id => artworkLocked(view.content, id, cells?.cells));
    const blocked = historyBlocked || (!view.selection.length ? 'Select something first.' : locked ? 'This layer is locked.' : undefined);
    const duplicate = blocked || (!selectedId ? 'Select one layer to duplicate it.'
      : !artwork || artwork.disabled ? 'This layer cannot be duplicated now.' : artwork.duplicate.disabled ? artwork.duplicate.reason : undefined);
    const info = tools.isAvailable('metadata');
    const selection = [
      ...(SECTIONS[selectedKind] || []).map(([section, label, icon]) => ({ id: `inspector-${section}`, label, icon, keywords: section, run: () => onOpenSharedTool(section) })),
      { id: 'metadata', label: 'Artwork info', icon: Info, disabled: !info, reason: info ? undefined : 'Select an artwork to see its information.',
        run: source => tools.command('metadata', true, source) },
      { id: 'duplicate', label: 'Duplicate', icon: Copy, disabled: Boolean(duplicate), reason: duplicate, run: () => {
        try { artwork.duplicate.run(); } catch (error) { onNotice(error.message); }
      } },
      { id: 'delete', label: 'Delete', icon: Trash2, shortcut: 'Del', disabled: Boolean(blocked), reason: blocked, run: () => view.deleteSelectionRef.current?.() },
    ];
    const menu = (commandSource.current?.() || []).map(command => ({ ...command, label: command.label.replace(/^\+ /, ''),
      icon: MENU_ICONS[command.id] || (command.group === 'Scapes' ? LayoutGrid : undefined) }));
    return editorActions({ menu, selection, tools: [...POINTERS.map(item => ({ ...item, onSelect: () => chooseTool(item.id) })), ...addCommands] });
  };
  const creating = isCreationTool(view.interactionTool);
  return <>
    <SpaceToolbar shapePreference={shapePreference} activeTool={view.interactionTool} onToolChange={chooseTool} onOpenCommandSearch={openCommandSearch} getActions={getActions} addCommands={addCommands}
      shapeCommands={shapeCommands} searchScopeRef={hostRef} searchEnabled={searchEnabled && !camera.locked}
      onToggleLibrary={trigger => { chooseTool('select'); onToggleLibrary(trigger); }} libraryOpen={libraryOpen} hidden={hidden && !exiting} searchRequest={searchRequest} />
    {!hidden && creating && <p className="space-creation-hint" role="status" data-studio-overlay>
      {view.interactionTool === 'cell' ? 'Drag to draw a cell. Hold Alt to skip snapping.' : view.interactionTool === 'text' ? cells?.cells.length ? 'Click a cell or the page to type.' : 'Click to type, or drag a box for your text.' : `Click or drag to draw a ${SHAPE_COMMAND_KINDS[view.interactionTool]}.`} <kbd>Esc</kbd> to cancel
    </p>}
    {!hidden && ghost && <div className="space-creation-ghost" style={ghost} aria-hidden="true" />}
  </>;
}
