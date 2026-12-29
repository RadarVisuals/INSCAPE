import { useWorkspaceSaveLabel } from '../saving/workspace/WorkspaceBoundary.jsx';
import { useSpaceMiniature } from '../editor/spaceMiniatures.js';
import { useCanvasArea } from '../editor/CanvasAreaContext.jsx';
import { TextContentPage } from './TextContentPage.jsx';
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ellipsis, GripVertical } from 'lucide-react';
import TextPaddingHandles from './TextPaddingHandles.jsx';
import { SpaceWindow } from '../editor/DisplayInstrumentWindow.jsx';
import { useSpaceHostView, spaceModuleTransform, useArtworkOpener, useClosedArtworkLayout, useSpaceToolSource } from '../editor/SpaceViewContext.js';
import { useEditorCellLayout } from '../composition/EditorCellsContext.jsx';
import { CellPositionButton } from '../composition/EditorCellPositionControls.jsx';
import { transformedCellWindow } from '../composition/editorCellGeometry.js';
import { createTextPresentation, TEXT_WINDOW_LIMITS, CELL_TEXT_WINDOW_LIMITS } from '../../publication/domain/canvasLayout.js';
import { createProfileDocumentAssetResolver } from '../../publication/domain/profileDocumentAsset.js';
import { readKeptMedia } from '../../library/resolveLibraryImageAsset.js';
import { textAppearance, textWindowStyle, MAX_TEXT_MODULES } from './domain/article.js';
import { isProfilePage, pageTextInk, withTextInk } from '../composition/profilePage.js';
import { canvasColor } from '../composition/scapeColors.js';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { saveTextModuleResult, prepareTextResize, duplicateTextModule } from './textSession.js';
import { commitSpaceSelectionResize } from '../saving/resizeSpaceSelection.js';
import { TextToolsContent } from './TextTools.jsx';
import { SharedTextToolsProvider, SharedTextToolsContent, SharedTextToolsInspectorContent, useSharedTextTools } from './SharedTextTools.jsx';
import { restoreTextToolsView } from './sharedTextToolsState.js';
import { textRecoveryScope } from './textEditRecovery.js';
import useTextEditSession from './useTextEditSession.js';
import '../editor/displayInstruments.css';
import './text.css';
const TextColourTools = lazy(() => import('./TextColourTools.jsx'));
const ArticleEditor = lazy(() => import('./ArticleEditor.jsx'));
// On a smaller box, in screen pixels, the padding handles would lie on the words.
const PADDING_HANDLE_ROOM = 48;
const textValue = record => record;
const saveText = (store, scope, expected, next, options) => saveTextModuleResult(store, scope.profile, expected, next, options);

const TextInstance = memo(function TextInstance({ record, ink, index, store, profileAddress, registerTarget, initialPresentation, onPresentationChange, suspended, active, activateModule, toolsOpen, setToolsOpen, savedLayout, onViewChange, initiallyOpenId, canDuplicate }) {
  const onActivate = useCallback(() => activateModule(record.id), [activateModule, record.id]);
  const { canvasHost } = useCanvasArea();
  const spaceView = useSpaceHostView();
  const cells = useEditorCellLayout();
  const cell = cells?.cells.find(cell => cell.members.includes(record.id));
  const limits = cell ? CELL_TEXT_WINDOW_LIMITS : TEXT_WINDOW_LIMITS;
  const editingCell = cell?.id === cells?.editingCellId ? cell : null;
  const view = spaceModuleTransform(spaceView, record.id);
  const scope = textRecoveryScope(profileAddress, record.id);
  const saveLabel = useWorkspaceSaveLabel(scope.profile, 'Saved in this browser');
  const { value: working, failed, error, reason, session: edit } = useTextEditSession({ store, scope, record, valueOf: textValue, saveRecord: saveText });
  const { save: change, setError } = edit;
  const [presentation, setPresentation] = useState(() => ({ ...(initialPresentation || createTextPresentation(record.id, index)), ...(initiallyOpenId === record.id ? { open: true } : {}) }));
  useArtworkOpener(record.id, () => setPresentation(current => ({ ...current, open: true })));
  useClosedArtworkLayout(presentation, setPresentation, savedLayout?.texts?.find(item => item.id === record.id));
  const mode = store && !view.presented && (!cell || editingCell) ? 'write' : 'read';
  const [paddingPreview, setPaddingPreview] = useState(null);
  const settings = Boolean(store && toolsOpen && active);
  const setSettings = open => { onActivate(); setToolsOpen?.(open); };
  const [controlsHost, setControlsHost] = useState(null);
  const [quickToolsHost, setQuickToolsHost] = useState(null);
  const [fontPreviewFrame, setFontPreviewFrame] = useState(null);
  const cellId = editingCell?.id;
  const fitFontPreview = useCallback(article => {
    setFontPreviewFrame(article ? store.previewFittedTextFrame(cellId, record.id, article) : null);
  }, [store, cellId, record.id]);
  const toolsTrigger = useRef(null);
  useEffect(() => { onViewChange?.(record.id, { mode }); }, [record.id, mode, onViewChange]);
  useEffect(() => () => onViewChange?.(record.id, null), [record.id, onViewChange]);
  const surface = useRef(null), editor = useRef(null);
  const [colourEditor, setColourEditor] = useState(null), [colourTarget, setColourTarget] = useState('default');
  const [colourPreview, setColourPreview] = useState(null);
  const baseArticle = useMemo(() => colourPreview?.source === working ? colourPreview.article : withTextInk(working.article, ink), [colourPreview, working, ink]);
  const article = useMemo(() => active && paddingPreview?.source === baseArticle
    ? { ...baseArticle, appearance: { ...textAppearance(baseArticle), padding: paddingPreview.padding } } : baseArticle,
  [active, paddingPreview, baseArticle]);
  const appearance = textAppearance(article);
  useSpaceMiniature(record.id, useMemo(() => ({ kind: 'text', article }), [article]));
  const paintScale = view.scale * (globalThis.devicePixelRatio || 1);
  const parentFrame = cell && transformedCellWindow(savedLayout?.shapes?.find(item => item.id === cell.id)?.frame, spaceView.transforms[cell.id]);
  const textFrame = transformedCellWindow(presentation.frame, spaceView.transforms[record.id]);
  const roomForPadding = Math.min(textFrame.width, textFrame.height) * spaceView.scale >= PADDING_HANDLE_ROOM;
  const excerpt = cell ? {
    singleLine: cell.singleLine,
    clipBounds: parentFrame && cell.clipContent !== false ? { left: parentFrame.left - textFrame.left, top: parentFrame.top - textFrame.top,
      right: parentFrame.left + parentFrame.width - textFrame.left, bottom: parentFrame.top + parentFrame.height - textFrame.top } : undefined,
  } : undefined;
  const editBlocked = view.presented || suspended;
  const changeArticle = value => {
    if (!editBlocked) change({ ...edit.getSnapshot().value, article: value });
  };
  const canFocusEmptyText = active && (!cell || Boolean(cellId));
  const setEditor = useCallback(value => {
    editor.current = value; setColourEditor(value);
    if (canFocusEmptyText && !article.title && value?.isEmpty && value.isEditable) value.commands.focus();
  }, [canFocusEmptyText, article.title]);
  // A double-click on a text in a cell puts the caret where it pointed.
  useEffect(() => {
    const point = cells?.caretPoint.current;
    if (mode !== 'write' || point?.id !== record.id || !colourEditor || colourEditor.isDestroyed) return;
    cells.caretPoint.current = null;
    const place = colourEditor.view.posAtCoords(point);
    if (place) colourEditor.commands.focus(place.pos, { scrollIntoView: false });
  }, [cells, mode, record.id, colourEditor]);
  useEffect(() => {
    if (!colourEditor || colourEditor.isDestroyed) return;
    const selectBody = () => setColourTarget('body');
    colourEditor.on('focus', selectBody); colourEditor.on('selectionUpdate', selectBody);
    return () => { colourEditor.off('focus', selectBody); colourEditor.off('selectionUpdate', selectBody); };
  }, [colourEditor]);
  const sharedColour = Boolean(spaceView.store && spaceView.toolSources);
  const acceptImage = useCallback(async (asset, point) => {
    if (!edit.isCurrent() || !editor.current || editBlocked || !presentation.open || mode !== 'write') return false;
    const id = asset.stableAssetId || asset.id;
    try {
      const chosen = createProfileDocumentAssetResolver([{ ...(asset.assetRecord || asset), id }])(id, asset.selectedMedia);
      if (chosen.media.type !== 'image') throw new Error('Choose a Library image.');
      const resolved = { ...chosen, media: await readKeptMedia(chosen) };
      if (!edit.isCurrent() || !editor.current) return false;
      return editor.current.chain().insertArticleArtwork({ asset: resolved, alt: resolved.name || '', caption: '' }, point).focus().run();
    } catch (e) { setError(e.message); return false; }
  }, [edit, editBlocked, presentation.open, mode, setError]);
  useEffect(() => {
    if (!store || !registerTarget || suspended || !presentation.open || mode !== 'write') return;
    registerTarget(record.id, { get node() { return surface.current; }, label: 'Insert artwork into article', placeAsset: acceptImage });
    return () => registerTarget(record.id, null);
  // A passage change retires the Library receiver even when the editor stays mounted.
  }, [record.id, store, registerTarget, suspended, presentation.open, mode, acceptImage]);
  useEffect(() => { onPresentationChange?.(record.id, presentation); }, [record.id, presentation, onPresentationChange]);
  useEffect(() => () => onPresentationChange?.(record.id, null), [record.id, onPresentationChange]);
  const layout = useCallback(window => setPresentation(current => JSON.stringify(current.frame) === JSON.stringify(window) ? current : { ...current, frame: window }), []);
  const [committedFrame, setCommittedFrame] = useState(null);
  const applyGroupFrame = useCallback(frame => { setCommittedFrame(frame); layout(frame); }, [layout]);
  const resizeTarget = useMemo(() => {
    // Geometry commits clone the draft without changing this article. Keep the
    // resize handle mounted (and focused) across those equivalent snapshots.
    return { enabled: Boolean(store) && !editBlocked && !failed && (working === record || JSON.stringify(working) === JSON.stringify(record)),
      reflow: true, continuousGeometry: true,
      expected: record, store, profileAddress, layoutKey: 'texts', commit: commitSpaceSelectionResize, prepare: prepareTextResize,
      applyFrame: applyGroupFrame, reportError: setError, minimumWidth: limits.minimumWidth, minimumHeight: limits.minimumHeight,
      maximumWidth: 7992, maximumHeight: 7992,
    };
  }, [store, profileAddress, editBlocked, failed, working, record, applyGroupFrame, setError, limits]);
  const name = article.title || 'Untitled article';
  const closeTools = () => { setSettings(false); queueMicrotask(() => toolsTrigger.current?.focus()); };
  const colorTools = (target, compact = false) => <Suspense fallback={<p>Opening Color…</p>}>
    <TextColourTools article={withTextInk(working.article, ink)} editor={colourEditor} target={target} compact={compact} onTarget={setColourTarget}
      store={store} scopeKey={`${profileAddress}:${record.id}`} disabled={editBlocked || failed || !presentation.open} error={error} onRecovery={() => setSettings(true)} onChange={changeArticle}
      onPreview={value => setColourPreview(value ? { source: working, article: value } : null)} />
  </Suspense>;
  const textControls = (hostTools = {}) => <TextToolsContent {...hostTools} sharedColour={sharedColour} frameLayout targetId={record.id} available={presentation.open && !suspended} article={article} onChange={changeArticle}
      onBackToCell={cell ? () => cells.leaveCell(true, cell.id) : undefined}
      onEditText={cell && !editingCell && !view.presented ? () => {
        if (editBlocked || failed || !presentation.open) return;
        if (cell && !editingCell) cells.enterCell(cell.id);
        setSettings(true);
      } : undefined}
      recoveryPending={failed}
      controlsRef={setControlsHost} disabled={editBlocked || !presentation.open}
      footer={error ? <div className="text-status" role="alert">{error}
        {failed && <button type="button" onClick={() => change(edit.getSnapshot().value, { retry: true })}>Retry local save</button>}
        {reason === 'conflict' && <button type="button" onClick={() => change(edit.getSnapshot().value, { retry: true, replace: true })}>Replace saved Text with my edits</button>}
      </div> : <p className="text-save-summary" role="status">{saveLabel}</p>}
      publication={<label className="text-visibility"><input type="checkbox" checked={working.visibility === 'PUBLIC'} onChange={e => change({ ...edit.getSnapshot().value, visibility: e.target.checked ? 'PUBLIC' : 'PRIVATE' })} />Include in publication</label>} />;
  useSpaceToolSource(record.id, { actions: { disabled: !store || editBlocked || failed,
    duplicate: { disabled: !canDuplicate,
      reason: !canDuplicate ? 'At most sixteen Text elements are supported.' : undefined,
      run: () => { const id = duplicateTextModule(store, profileAddress, edit.getSnapshot().value, spaceView.getPresentation()); spaceView.setSelection([id]); } } },
    text: hostTools => textControls(hostTools),
    color: colorTools(colourTarget) });
  return <div className="text-windows" hidden={suspended} data-space-module="text" data-text-id={record.id} data-text-tools-open={settings || undefined} data-in-cell={cell ? '' : undefined}
    style={{ '--text-z': active ? 49 : 46 }} onPointerDownCapture={event => { if (!event.shiftKey || active) onActivate(); }} onFocusCapture={event => { onActivate(); if (event.target.matches('.text-document-title')) setColourTarget('title'); }}
    onKeyDownCapture={event => {
      // Escape first leaves the typing; the text stays selected, and the next Escape lets go of it or goes back to its cell.
      // Captured, because the text editor swallows Escape.
      if (event.key !== 'Escape' || event.nativeEvent.isComposing || !event.target.closest('[contenteditable=true]')) return;
      event.preventDefault(); event.stopPropagation();
      event.target.closest('.studio')?.focus({ preventScroll: true });
    }}>
    {presentation.open && <SpaceWindow label="Text" title={name} titleContent={<span className="editor-object-toolbar-label" title="Drag to move this text box"><GripVertical aria-hidden="true" />{cell && 'Text'}</span>} chrome="bevel" objectToolbar externalControls controlsGap={cell ? 28 : 8} minimumWidth={limits.minimumWidth} minimumHeight={limits.minimumHeight} resizableWidth viewId={record.id} active={active}
      frameControls={store && !cell && active && roomForPadding && !editBlocked && !failed && <TextPaddingHandles article={baseArticle}
        frame={textFrame} preview={article.appearance?.padding} onPreview={setPaddingPreview}
        onCommit={padding => changeArticle({ ...baseArticle, appearance: { ...textAppearance(baseArticle), padding } })} />}
      externalControlsHost={(!cell || editingCell) && active && !suspended && !view.presented ? canvasHost?.parentElement : null} externalControlsClassName="text-windows"
      surfaceStyle={textWindowStyle(article, paintScale)} placementModule={Boolean(store)} className="text-window text-window--read"
      background={<><span aria-hidden="true" className="text-window-bounds" />
        {appearance.frame && <span aria-hidden="true" className="module-surface-outline" style={{ boxShadow: `inset 0 0 0 ${paintScale}px ${article.appearance ? appearance.color : 'var(--workflow-border)'}` }} />}</>}
      width={presentation.frame.width} initialHeight={presentation.frame.height} initialX={presentation.frame.left} initialY={presentation.frame.top} onLayoutChange={layout}
      resizeTarget={resizeTarget} committedFrame={committedFrame} surfacePreviewFrame={fontPreviewFrame}
      moveFromContent={mode === 'read' && !suspended}
      controls={store && !view.presented && <>{(!cell || editingCell) && active && !suspended && mode === 'write' &&
        <span className="bento-text-toolbar" data-space-selection-tools ref={setQuickToolsHost} />}
        {editingCell && active && !suspended && <CellPositionButton cellId={cell.id} memberIds={[record.id]} disabled={editBlocked || failed} />}
        {!cell && <><button ref={toolsTrigger} type="button" className="editor-object-toolbar-button" aria-label="Open text inspector"
          title="Open text inspector" onClick={() => setSettings(true)}><Ellipsis /></button></>}
        {error && <button type="button" className="text-save-error" aria-label="Text not saved — open recovery" onClick={() => setSettings(true)}>!</button>}</>}>
      <div className="text-module-body" ref={surface} onClick={event => {
        if (cell || mode !== 'write' || editBlocked || event.target.closest('[contenteditable],textarea,input,button,a')) return;
        if (event.target.closest('.text-module-scroll') && window.getSelection()?.isCollapsed) editor.current?.commands.focus('end');
      }} data-text-single-line={cell?.singleLine || undefined}>
          <TextContentPage article={article} mode={mode}
            defaultOverflow={cell ? 'clip' : 'scroll'} excerpt={excerpt}>
                  {store && <div hidden={mode !== 'write'}><Suspense fallback={<p role="status">Opening editor…</p>}><ArticleEditor sharedColour={sharedColour} titlePlaceholder={false} article={article}
                    quickToolsHost={!failed && !view.presented ? quickToolsHost : null} quickColor={target => colorTools(target, true)}
                    onFitFontPreview={editingCell?.fitText?.includes(record.id) && store?.previewFittedTextFrame ? fitFontPreview : undefined}
                    onChange={changeArticle} onEditor={setEditor} controlsHost={controlsHost} disabled={editBlocked || mode !== 'write'} /></Suspense></div>}
          </TextContentPage>
      </div>
    </SpaceWindow>}
    {store && !sharedColour && <SharedTextToolsContent targetId={record.id} available={presentation.open && !suspended} label={name} onClose={closeTools}>
      {textControls()}
    </SharedTextToolsContent>}
  </div>;
});
export default function TextWindows(props) {
  const tools = useSharedTextTools();
  if (props.store && !tools) return <IsolatedTextWindows {...props} />;
  return <TextInstances {...props} />;
}
function IsolatedTextWindows(props) {
  const [initial] = useState(() => restoreTextToolsView(props.views, props.records, props.presentations));
  const [active, setActive] = useState(initial.targetId || props.records[0]?.id), [open, setOpen] = useState(initial.open);
  return <SharedTextToolsProvider activeModuleId={active} onActivate={setActive} open={open} onOpenChange={setOpen}>
    {!props.suspended && <aside className="text-isolated-inspector" aria-label="Text inspector"><SharedTextToolsInspectorContent targetId={active} /></aside>}
    <TextInstances {...props} />
  </SharedTextToolsProvider>;
}
function TextInstances({ records, presentations, store, profileAddress, registerTarget, onPresentationChange, suspended = false, onViewChange, initiallyOpenId }) {
  const tools = useSharedTextTools();
  const [active, setActive] = useState(null);
  const draft = store?.getSnapshot(), { mode } = useInterfaceTheme();
  const followsTheme = Array.isArray(draft?.cells)
    && (isProfilePage(store.getCompositionId?.()) || !canvasColor(draft));
  const activeId = tools ? tools.activeModuleId : active;
  return records.map((record, index) => <TextInstance key={`${profileAddress}:${record.id}`} ink={followsTheme ? pageTextInk(draft, record, mode) : undefined} {...{ record, index, store, profileAddress, registerTarget, onPresentationChange, suspended }}
    canDuplicate={records.length < MAX_TEXT_MODULES} savedLayout={draft?.canvas} activateModule={tools ? tools.activate : setActive} toolsOpen={tools?.open} setToolsOpen={tools?.setOpen}
    initiallyOpenId={initiallyOpenId} onViewChange={onViewChange} initialPresentation={presentations?.find(p => p.id === record.id)} active={activeId === record.id} />);
}
