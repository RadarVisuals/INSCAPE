import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ZoomIn, Shrink, Expand, Ruler, X } from 'lucide-react';
import ImageWindow from './ImageWindow.jsx';
import ImageArtwork, { paintedArtworkMedia } from './ImageArtwork.jsx';
import { FitButtons, FrameButton, FrameControls, FrameSurface } from '../editor/FrameMode.jsx';
import { isImageFill, panImageCrop, zoomImageCrop } from './imageFraming.js';
import { useContextToolTarget } from '../editor/ContextToolbar.jsx';
import ArtworkTransformTools from '../editor/ArtworkTransformTools.jsx';
import { resolveImageLibraryArtwork } from './imageLibraryArtwork.js';
import { transformArtwork } from '../saving/studioTransform.js';
import { createImagePresentation, imageFocusEntry, MAX_IMAGE_MODULES, IMAGE_FILL_CROP, imageSizeLimits, originalImageSize } from './imageModule.js';
import { decodeEditorAssetDimensions } from '../editor/editorAssetDimensions.js';
import { saveImageModule, prepareImageResize, duplicateImageModule } from './imageModuleSession.js';
import { commitSpaceSelectionResize } from '../saving/resizeSpaceSelection.js';
import { moveSpaceSelection } from '../saving/moveSpaceSelection.js';
import { useSpaceActions, useSpaceView, useSpaceInspectionAction, useArtworkOpener, useClosedArtworkLayout, useSpaceToolSource } from '../editor/SpaceViewContext.js';
import { useCurrentChoice, useLibraryChoice } from '../editor/libraryChoiceContext.js';
import { useSpaceMiniature } from '../editor/spaceMiniatures.js';
import { SharedDisplayToolContent } from '../editor/SharedDisplayTools.jsx';
import { ArtworkInfoButton, LayerNameInput } from '../editor/ArtworkToolbarControls.jsx';
import { EditorMetadataContent } from '../../artwork/EditorMetadataModule.jsx';
import { createProfileDocumentAssetDossier } from '../../profile/profileDocumentAssetDossier.js';
import ImageLift from './ImageLift.jsx';
import { projectedSvgArtworkFor } from '../../artwork/ProjectedSvgArtwork.jsx';
import { useLivePicture } from '../../artwork/livePictures.js';
import '../editor/displayInstruments.css';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { compositionMemberAnchor } from '../composition/editorCellGeometry.js';
import './imageModule.css';


const ImageInstance = memo(function ImageInstance({ record, index, store, profileAddress, registerTarget, initialPresentation, onPresentationChange, onActivate, suspended, viewport, reducedMotion, canDuplicate, onDuplicated, focusOnMount = false, initiallyOpenId, savedLayout }) {
  const [presentation, setPresentation] = useState(() => ({ ...(initialPresentation || createImagePresentation(record.id, index)), ...(initiallyOpenId === record.id ? { open: true } : {}) }));
  useArtworkOpener(record.id, () => setPresentation(current => ({ ...current, open: true })));
  useClosedArtworkLayout(presentation, setPresentation, savedLayout?.imageModules?.find(item => item.id === record.id));
  const [frame, setFrame] = useState(null), [inspect, setInspect] = useState(false), [failure, setFailure] = useState(null);
  const error = failure?.message || '';
  const setError = useCallback((message, surface = 'actions') => setFailure(message ? { message, surface } : null), []);
  const choices = useLibraryChoice(), choice = useCurrentChoice(choices);
  const replacement = choice?.imageId === record.id ? choice : null;
  const [recoveryHost, setRecoveryHost] = useState(null);
  const [inspectionRecoveryHost, setInspectionRecoveryHost] = useState(null);
  useLayoutEffect(() => {
    // Space's native focus listener runs before React's portal bubbling.
    // Reaching Retry must not turn keyboard focus into an artwork selection.
    const stop = event => event.stopPropagation();
    recoveryHost?.addEventListener('focusin', stop);
    return () => recoveryHost?.removeEventListener('focusin', stop);
  }, [recoveryHost]);

  const source = useRef(null), latest = useRef(record), live = useRef(true);
  const imageRequest = useRef(0);
  const pointerFocus = useRef(false);
  latest.current = record;
  const activeTarget = useContextToolTarget();
  const { getPresentation, setSelection, focusModules } = useSpaceActions();
  const artwork = record.artwork;
  // Keep recovery live through its ref without invalidating unchanged artwork.
  const recoverArtworkFocus = useCallback(() => {
    const canvas = source.current;
    const stop = event => event.stopPropagation();
    canvas?.addEventListener('focusin', stop);
    try { canvas?.focus({ preventScroll: true }); }
    finally { canvas?.removeEventListener('focusin', stop); }
  }, []);
  const displayedCrop = frame ? frame.crop : artwork?.crop;
  useSpaceMiniature(record.id, useMemo(() => ({ kind: 'image', record, artwork, crop: displayedCrop }), [record, artwork, displayedCrop]));
  const spaceView = useSpaceView();
  const cells = useEditorCells();
  const ownerCell = cells?.cells.find(cell => cell.members.includes(record.id));
  const cellAnchor = useMemo(() => compositionMemberAnchor(ownerCell, [record.id]), [ownerCell, record.id]);
  const sizeLimits = imageSizeLimits(Boolean(ownerCell));
  const presented = Boolean(spaceView.presentationTransforms?.[record.id]);
  const dossier = useMemo(() => createProfileDocumentAssetDossier(artwork?.asset), [artwork?.asset]);
  const editable = Boolean(store) && !suspended && !presented && !ownerCell?.lockedMembers?.includes(record.id);
  // The entry holds the picture as it is painted, also of a work on the blockchain.
  const focusEntry = useMemo(() => artwork ? imageFocusEntry(artwork) : null, [artwork]);
  const { src: paintedSrc } = useLivePicture(focusEntry?.media.src);
  const liftEntry = useMemo(() => focusEntry && { ...focusEntry, media: { src: paintedSrc } }, [focusEntry, paintedSrc]);
  const inactive = suspended || !presentation.open;
  const framing = cells?.framedImageId === record.id && Boolean(artwork) && editable && !inactive;
  const prepareInspection = () => {
    if (liftEntry && !inactive && !framing && !inspect && !reducedMotion)
      projectedSvgArtworkFor(source.current, liftEntry.media.src)?.prepareImages();
  };
  const inspectArtwork = () => {
    if (!liftEntry || inactive || framing || inspect) return false;
    prepareInspection(); setInspect(true); return true;
  };
  useSpaceInspectionAction(record.id, inspectArtwork);
  const releaseInspection = () => {
    if (liftEntry && !inspect) projectedSvgArtworkFor(source.current, liftEntry.media.src)?.releaseImages();
  };
  useEffect(() => {
    const artwork = liftEntry && projectedSvgArtworkFor(source.current, liftEntry.media.src);
    if (inactive || framing) artwork?.releaseImages();
    return () => artwork?.releaseImages();
  }, [liftEntry, inactive, framing]);
  useEffect(() => { live.current = true; return () => { live.current = false; imageRequest.current += 1; }; }, []);
  useEffect(() => { if (focusOnMount) source.current?.focus({ preventScroll: true }); }, [focusOnMount]);
  useEffect(() => {
    imageRequest.current += 1;
    setInspect(false);
  }, [record]);
  useEffect(() => { if (inactive) setInspect(false); }, [inactive]);
  useEffect(() => { imageRequest.current += 1; }, [inactive, artwork?.id, editable]);
  const replacementActive = Boolean(replacement && replacement.expected === record && replacement.artworkId === artwork?.id
    && editable && !inactive && !framing && !inspect && activeTarget === record.id);
  // Another selection or any change to this image ends the choice, so the next
  // work never lands somewhere else.
  useEffect(() => { if (replacement && !replacementActive) choices.end(replacement); }, [choices, replacement, replacementActive]);
  const ownChoice = useRef(null);
  ownChoice.current = replacement;
  useEffect(() => () => { if (ownChoice.current) choices.end(ownChoice.current); }, [choices]);
  useEffect(() => { onPresentationChange?.(record.id, presentation); }, [record.id, presentation, onPresentationChange]);
  useEffect(() => () => onPresentationChange?.(record.id, null), [record.id, onPresentationChange]);
  const layout = useCallback(({ left, top }) => setPresentation(current => current.position.left === left && current.position.top === top ? current : { ...current, position: { left, top } }), []);
  const beginMove = () => {
    if (!store) return layout;
    const generation = store.getGeneration();
    return position => {
      try {
        moveSpaceSelection(store, profileAddress, [{ id: record.id, from: presentation.position, ...position }], getPresentation?.(), generation);
        layout(position);
        setError('');
      } catch (error) { setError(error.message); }
    };
  };
  const save = useCallback((next, expected = latest.current, errorSurface = 'actions', canvasLayout) => {
    if (!store) return false;
    try {
      if (!saveImageModule(store, profileAddress, expected, next, canvasLayout)) throw new Error('Image was not saved. Your saved work is unchanged; try the edit again.');
      latest.current = next; setError(''); return true;
    } catch (e) { setError(e.message, errorSurface); return false; }
  }, [store, profileAddress, setError]);
  const changeArtwork = (change, expected = record) => save({ ...expected, artwork: { ...expected.artwork, ...change } }, expected);
  // Fit in Grid targets the owning cell, including an independently moved or
  // resized Image. Frame and fitting mode save together through native history.
  const cellFrame = () => {
    const canvasLayout = getPresentation?.() || store.getDraft().canvas;
    const ownerFrame = ownerCell && canvasLayout.shapes?.find(item => item.id === ownerCell.id)?.frame;
    const anchor = cellAnchor;
    const frame = ownerFrame && anchor ? { left: ownerFrame.left + anchor.paddingX, top: ownerFrame.top + anchor.paddingY,
      width: ownerFrame.width - 2 * anchor.paddingX, height: ownerFrame.height - 2 * anchor.paddingY } : ownerFrame;
    if (frame && (frame.width < sizeLimits.minimumWidth || frame.height < sizeLimits.minimumHeight)) {
      setError('Use less cell padding or enlarge the cell to fit this image.'); return null;
    }
    return frame && { left: frame.left, top: frame.top, width: Math.round(frame.width), height: Math.round(frame.height) };
  };
  const saveCrop = (crop, frame) => {
    const canvasLayout = getPresentation?.() || store.getDraft().canvas;
    const next = { ...record, ...(frame ? { width: frame.width, height: frame.height } : {}),
      artwork: { ...artwork, crop } };
    const position = frame && { left: frame.left, top: frame.top };
    const placement = frame ? { ...canvasLayout, imageModules: canvasLayout.imageModules.map(item => item.id === record.id ? { ...item, position } : item) } : undefined;
    if (save(next, record, 'actions', placement) && position) {
      const committed = store.getSnapshot().canvas.imageModules.find(item => item.id === record.id)?.position;
      layout(committed || position);
    }
  };
  const fitImage = crop => {
    const place = artwork && editable ? cellFrame() : null;
    if (place !== null) saveCrop(crop, place);
  };
  // Framing shows its result here and saves it once, however it ends.
  const pendingFrame = useRef(null);
  const changeFrame = next => { pendingFrame.current = next; setFrame(next); };
  const finishFraming = () => {
    const pending = pendingFrame.current;
    changeFrame(null); cells.frameImage(null);
    if (!pending) return;
    // A press elsewhere ends framing; whatever that press does is its own undo step.
    store.endHistoryGroup();
    saveCrop(pending.crop, pending.place);
  };
  const latestFinish = useRef(finishFraming);
  latestFinish.current = finishFraming;
  useEffect(() => framing ? () => latestFinish.current() : undefined, [framing]);
  useEffect(() => store?.guardSpaceTransition?.(() => pendingFrame.current
    ? 'Press Done to keep how the image is framed first.' : null), [store]);
  const placeFrame = crop => {
    const place = cellFrame();
    if (place !== null) changeFrame({ crop, place });
  };
  const framed = framing && { media: paintedArtworkMedia(artwork), transform: artwork.transform,
    size: frame?.place || record, alignment: cellAnchor?.members.length === 1 ? cellAnchor : undefined };
  const imageFrame = framing && {
    label: 'image', value: displayedCrop,
    pan: (crop, move) => panImageCrop(framed, crop, move),
    zoom: (crop, factor, point) => zoomImageCrop(framed, crop, factor, point),
    fitted: displayedCrop === null, onFit: () => placeFrame(null),
    filled: isImageFill(displayedCrop), onFill: () => placeFrame({ ...IMAGE_FILL_CROP }),
    onChange: crop => { if (crop !== displayedCrop) changeFrame({ crop, place: frame?.place }); },
    onFinish: finishFraming,
  };
  // The file itself decides its size: NFT metadata can declare another one. A
  // living SVG has no pixels of its own and keeps its declared size.
  const showOriginalSize = async () => {
    if (!artwork || !editable) return;
    const { src } = liftEntry.media;
    const svg = projectedSvgArtworkFor(source.current, src);
    const decoded = svg ? null : await decodeEditorAssetDimensions({ src });
    if (!live.current || latest.current !== record) return;
    const size = originalImageSize(decoded || artwork.asset.media, artwork.transform.quarterTurns);
    // The frame has the file's shape, so Fill shows all of it. Fit would leave a
    // hairline where the frame rounds to screen pixels, a seam between two halves.
    save({ ...record, ...size, artwork: { ...artwork, crop: { ...IMAGE_FILL_CROP } } }, record);
  };
  const duplicate = () => {
    if (!editable || !live.current || !canDuplicate) return;
    const id = duplicateImageModule(store, profileAddress, record, { canvas: getPresentation?.(), position: presentation.position });
    setError(''); onDuplicated(id); onActivate?.(id); setSelection?.([id]);
  };
  const acceptImage = useCallback(async (input, dimensions, isCurrent = () => true) => {
    if (!editable || !presentation.open || !live.current || !isCurrent()) return false;
    const current = latest.current;
    const request = ++imageRequest.current;
    try {
      const newArtwork = await resolveImageLibraryArtwork(input, dimensions, Boolean(ownerCell));
      if (!live.current || imageRequest.current !== request || latest.current !== current || !isCurrent()) return false;
      const next = { ...current, artwork: newArtwork };
      if (!save(next, current)) return false;
      onActivate?.(record.id); return true;
    } catch (e) { if (live.current && imageRequest.current === request) setError(e.message); return false; }
  }, [editable, presentation.open, save, onActivate, record.id, setError, ownerCell]);
  useEffect(() => {
    // Only an empty Image takes a dropped work. A filled one is never replaced by
    // a drop: the work becomes a new layer. Replacing has its own button.
    if (artwork || !editable || !presentation.open || !registerTarget || inspect) return;
    registerTarget(record.id, { get node() { return source.current; }, label: 'Use image', placeAsset: acceptImage });
    return () => registerTarget(record.id, null);
  }, [editable, presentation.open, registerTarget, record.id, acceptImage, inspect, artwork]);
  const openReplacement = () => {
    if (!editable || inactive || inspect) return;
    const request = { label: artwork ? 'Choose a work to replace this image' : 'Choose a work for this image',
      imageId: record.id, expected: record, artworkId: artwork?.id,
      captureTarget: () => ({
        waits: true,
        async placeAsset(input, dimensions) {
          const newArtwork = await resolveImageLibraryArtwork(input, dimensions, Boolean(ownerCell));
          if (request.cancelled || !live.current || latest.current !== request.expected || !store.hasWriteAccess()) return false;
          const here = choices.getSnapshot() === request;
          if (!save({ ...request.expected, artwork: newArtwork }, request.expected)) return false;
          if (here) {
            onActivate?.(record.id);
            requestAnimationFrame(() => source.current?.focus({ preventScroll: true }));
          }
          return true;
        },
      }) };
    choices.begin(request);
  };
  const replacementButton = (compact = false) => choices && <button type="button"
    className={compact ? 'editor-object-toolbar-button' : 'workflow-tactile-control'}
    disabled={!editable || inspect} onClick={openReplacement}>{artwork ? 'Replace image' : 'Choose image'}</button>;
  const frameButton = className => <FrameButton className={className} disabled={!artwork}
    title={ownerCell ? 'Choose which part of the image this cell shows' : 'Choose which part of the image shows'}
    onClick={() => cells.frameImage(record.id)} />;
  const fitControls = <>
    <button className="workflow-tactile-control" type="button" disabled={!artwork} aria-pressed={displayedCrop === null}
      aria-label={ownerCell ? 'Fit cell' : 'Fit inside'}
      title={ownerCell ? 'Show the whole image; keep its chosen alignment.' : 'Show the complete image inside its frame.'}
      onClick={() => fitImage(null)}><Shrink size={16} />Fit</button>
    <button className="workflow-tactile-control" type="button" disabled={!artwork} aria-pressed={isImageFill(displayedCrop)}
      aria-label={ownerCell ? 'Fill cell' : 'Fill canvas'}
      title={ownerCell ? 'Fill this cell with a centred crop. Edges may be cropped.' : 'Fill the image frame with a centred crop. Edges may be cropped.'}
      onClick={() => fitImage({ ...IMAGE_FILL_CROP })}><Expand size={16} />Fill</button>
  </>;
  const fitButtons = ownerCell && artwork && <FitButtons label="image" disabled={!editable || inspect}
    fitted={displayedCrop === null} filled={isImageFill(displayedCrop)}
    onFit={() => fitImage(null)} onFill={() => fitImage({ ...IMAGE_FILL_CROP })} />;
  // A cell decides the size of its works; only a free Image has one of its own.
  const originalSizeButton = (compact = false) => !ownerCell && <button type="button"
    className={compact ? 'editor-object-toolbar-button' : 'workflow-tactile-control'} disabled={!artwork}
    title="Show the whole image at the size of its file, without stretching or cropping."
    onClick={showOriginalSize}><Ruler size={16} />Original size</button>;
  const resize = (newSize, position) => {
    const saved = commitSpaceSelectionResize([{ ...resizeTarget, id: record.id, ...position, ...newSize, getPresentation }]);
    if (saved) layout(position);
    return saved;
  };
  const resizeTarget = useMemo(() => ({ enabled: editable && !framing && !inspect,
    reflow: editable,
    expected: record, store, profileAddress, layoutKey: 'imageModules', commit: commitSpaceSelectionResize, prepare: prepareImageResize, applyFrame: layout, reportError: setError,
    ...sizeLimits,
  }), [editable, framing, inspect, record, store, profileAddress, layout, setError, sizeLimits]);
  // Only the tool's presentation moves to the shared dock. Validation, saving and undo remain with this Image.
  useSpaceToolSource(record.id, { fit: fitButtons, actions: { disabled: !editable || inspect,
    duplicate: { disabled: !canDuplicate, reason: !canDuplicate ? 'At most sixteen Image elements are supported.' : undefined, run: duplicate } },
    image: ({ transform, position, information }) => <section key={record.id} className="space-image-inspector" data-space-inspection-target={record.id} aria-label={`${record.name} Image settings`}>
    {!presentation.open ? <p>Open this Image to edit its settings.</p>
      : !editable || inspect ? <p>Image settings are unavailable while viewing this artwork.</p>
      : <>
          <div className="space-inspector-actions" role="group" aria-label="Image fit">{fitControls}</div>
          {!ownerCell && <div className="space-inspector-actions">{originalSizeButton()}</div>}
          <div className="space-inspector-actions">{frameButton('workflow-tactile-control')}{replacementButton()}</div>
          {position}{transform}
          <div className="image-inspector-transforms" role="group" aria-label="Image transforms">
            <ArtworkTransformTools disabled={!artwork} onTransform={operation => changeArtwork({ transform: transformArtwork(artwork.transform, operation) })} />
            <button className="workflow-tactile-control" type="button" aria-label="Inspect Image" aria-keyshortcuts="I" title="Inspect Image (I)" disabled={!artwork} onClick={inspectArtwork}
              onPointerEnter={prepareInspection} onFocus={prepareInspection} onPointerLeave={releaseInspection} onBlur={releaseInspection}><ZoomIn /></button>
          </div>
        {failure?.surface === 'actions' && <p role="alert" className="image-module__error">{error}</p>}
        {information}
        <label className="image-module__publication"><input type="checkbox" checked={record.visibility === 'PUBLIC'} onChange={event => save({ ...record, visibility: event.target.checked ? 'PUBLIC' : 'PRIVATE' }, record, 'settings')} />Include Image in publication</label>
        {ownerCell && <div className="space-inspector-actions"><button className="workflow-tactile-control" type="button" onClick={() => cells.leaveCell(true, ownerCell.id)}><ChevronLeft />Back to cell</button></div>}
      </>}
    {failure?.surface === 'settings' && <p role="alert" className="image-module__error">{error}</p>}
  </section> });
  // A strips cell paints its works as strips; their own windows show only
  // while the cell's contents are being edited.
  const stripped = Boolean(ownerCell?.strips && cells.editingCellId !== ownerCell.id);
  return <div className="image-module" data-space-module="image" data-image-module={record.id}
    style={stripped ? { visibility: 'hidden' } : undefined}
    onPointerDownCapture={event => {
      if (framing) return;
      // Finish native focus before activation mounts the companion tools.
      // Otherwise the nested focus event flushes their pending React layout
      // while the pointer gesture is still starting.
      // Shift belongs to Space selection; nested focus would select first,
      // causing the host's subsequent toggle to remove the same Image.
      if (event.button === 0 && !event.shiftKey && !suspended && !presented && !inspect
        && source.current && event.target.closest('.image-module__canvas') === source.current) {
        pointerFocus.current = true;
        try { source.current.closest('.image-module__window')?.focus({ preventScroll: true }); }
        finally { pointerFocus.current = false; }
      }
      if (!event.shiftKey) onActivate?.(record.id);
    }} onFocusCapture={() => { if (!framing && !pointerFocus.current) onActivate?.(record.id); }}>
    <SharedDisplayToolContent id="metadata" targetId={record.id} label={dossier?.title || record.name}
      available={Boolean(dossier) && !inactive && !inspect && (!store || spaceView.selection?.length === 1 && spaceView.selection[0] === record.id)}>
      <EditorMetadataContent dossier={dossier} />
    </SharedDisplayToolContent>
    {presentation.open && <ImageWindow id={record.id} title={record.name} position={frame?.place || presentation.position}
      size={frame?.place || record} viewport={viewport} editable={editable && !framing && !inspect} suspended={suspended || inspect}
      movable={(!store || editable) && !framing}
      active={activeTarget === record.id}
      placementModule={Boolean(store)} applyPosition={layout} onBeginMove={beginMove} onResize={resize}
      resizeTarget={resizeTarget}
      frameSurface={framing && <FrameSurface {...imageFrame} />}
      quickTools={editable && !inspect && (framing || !ownerCell || cells.editingCellId === ownerCell.id) ? <>
        {framing ? <FrameControls {...imageFrame} /> : <>
          <LayerNameInput compact label="Image layer name" name={record.name} onRename={name => save({ ...record, name }, record)} />
          {fitButtons}{frameButton()}{originalSizeButton(true)}{replacementButton(true)}<ArtworkInfoButton targetId={record.id} /></>}
        {failure?.surface === 'actions' && <span role="alert" className="image-module__error">{error}</span>}
      </> : null}>
      {(renderRectangle, visiblePart) => <>
      <button type="button" ref={source} className="workflow-tactile-control image-module__canvas" aria-label={artwork ? `${focusModules ? 'Focus' : 'Inspect'} ${artwork.asset.name || 'Image'}` : store ? 'Drop Library artwork into Image' : 'Image is empty'}
        data-artwork-context-id={!inactive && !inspect && artwork ? `${record.id}:${artwork.id}:${artwork.asset.stableAssetId}` : undefined}
        data-artwork-context-title={artwork?.asset.name || 'Untitled artwork'}
        data-artwork-context-src={liftEntry?.media.src}
          data-artwork-context-asset={artwork?.asset.stableAssetId}
          data-artwork-context-standard={artwork?.asset.tokenStandard}
        data-space-selectable={!framing && !suspended && !inspect || undefined}
        data-image-artwork-id={artwork?.id} disabled={Boolean(suspended)}
        onPointerEnter={event => { if (!focusModules && !event.buttons) prepareInspection(); }}
        onPointerLeave={() => { if (!source.current?.matches(':focus-visible')) releaseInspection(); }}
        onFocus={event => { if (!focusModules && event.currentTarget.matches(':focus-visible')) prepareInspection(); }} onBlur={releaseInspection}
        onClick={event => {
          if (!artwork) return;
          // Pointer activation already selects this Image and its tools. Only
          // the second click of a double-click requests camera Focus; ordinary
          // repeat clicks keep the current view. Keyboard activation stays direct.
          // Using click detail keeps ImageWindow's drag/cancel suppression in charge.
          if (focusModules) {
            if (event.detail === 0 || event.detail === 2) focusModules([record.id]);
          } else inspectArtwork();
        }}
        onPointerDown={event => { if (!focusModules && event.button === 0) prepareInspection(); }}>
        {!artwork ? <span className="image-module__empty">{store ? 'Drop artwork from Library' : 'No artwork'}</span>
          : <ImageArtwork artwork={artwork} rectangle={renderRectangle} visible={ownerCell ? undefined : visiblePart} alignment={cellAnchor?.members.length === 1 ? cellAnchor : undefined}
            recoveryHost={!inactive ? inspect ? inspectionRecoveryHost : recoveryHost : null} recoveryMode={inspect ? 'inspect' : undefined}
            onRecoverFocus={recoverArtworkFocus}
            crop={displayedCrop} />}
      </button>
      <span ref={setRecoveryHost} className="image-module__recovery" data-space-selection-tools />
      {!store && !presented && <button type="button" className="workflow-tactile-control image-module__close"
        aria-label="Close Image" disabled={inspect || suspended} onClick={event => {
          event.currentTarget.closest('main')?.focus({ preventScroll: true });
          setPresentation(current => ({ ...current, open: false }));
        }}><X size={14} /></button>}
      {!framing && <button type="button" data-space-recovery-control className="workflow-tactile-control image-module__inspect" aria-label="Inspect Image" aria-keyshortcuts="I"
        title="Inspect Image (I)" disabled={!artwork || Boolean(inspect || suspended)} onClick={inspectArtwork}
        onPointerEnter={prepareInspection} onFocus={prepareInspection} onPointerLeave={releaseInspection} onBlur={releaseInspection}><ZoomIn size={14} /></button>}
      </>}
    </ImageWindow>}
    {error && activeTarget !== record.id && <button type="button" className="workflow-tactile-control studio__notice" role="alert" onClick={() => onActivate?.(record.id)}>{error}</button>}
    {inspect && artwork && !inactive && <ImageLift source={source.current} entry={liftEntry} reducedMotion={reducedMotion} onClose={() => setInspect(false)}
      status={<span ref={setInspectionRecoveryHost} />} />}
  </div>;
});

export default function ImageWindows({ records, presentations, ...props }) {
  const [duplicated, setDuplicated] = useState(null);
  const onDuplicated = useCallback(id => setDuplicated({ id, profileAddress: props.profileAddress }), [props.profileAddress]);
  const duplicateTarget = duplicated?.profileAddress === props.profileAddress ? duplicated : null;
  const [viewport, setViewport] = useState(() => ({ width: innerWidth, height: innerHeight }));
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const resize = () => setViewport({ width: innerWidth, height: innerHeight }), motion = () => setReducedMotion(media.matches);
    addEventListener('resize', resize); media.addEventListener('change', motion);
    return () => { removeEventListener('resize', resize); media.removeEventListener('change', motion); };
  }, []);
  // Geometry-only history changes must still reach the window's existing
  // saved-frame reconciliation, even when this Image record is unchanged.
  return records.map((record, index) => <ImageInstance key={`${props.profileAddress}:${record.id}`} {...props} record={record} index={index} viewport={viewport} reducedMotion={reducedMotion}
    savedLayout={props.store?.getSnapshot().canvas}
    canDuplicate={records.length < MAX_IMAGE_MODULES} onDuplicated={onDuplicated}
    focusOnMount={duplicateTarget?.id === record.id}
    initialPresentation={presentations?.find(item => item.id === record.id)} />);
}
