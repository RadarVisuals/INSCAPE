import { cellScape } from '../../publication/domain/compositionLinks.js';
import ScapeTile, { DOOR_NAME, ScapeTileButton } from './ScapeTile.jsx';
import { useCellSwipe, wrapSlide } from './useCellSwipe.js';
import NftDetailsCard from './NftDetailsCard.jsx';
import { shownWork, stripWorks } from './nftDetails.js';
import CompositionStrips from './CompositionStrips.jsx';
import { positionsShowing, slideCount, slideIndex, slideKey, slideOf, slidesHoldWork, swipeOffset, playedSwipeDirection, workCaption } from './cellSlides.js';
import { compositionFluidText } from './compositionFluidText.js';
import { lazy, memo, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { TextContentPage } from '../text/TextContentPage.jsx';
import { textAppearance, textWindowStyle } from '../text/domain/article.js';
import ShapeSurface from '../shape/ShapeSurface.jsx';
import CompositionCellGrain from './CompositionCellGrain.jsx';
import { visibleFramePart } from '../../artwork/mediaRectangle.js';
import { compositionPaintLayout, projectCompositionLayout, solidShape } from './compositionPaintLayout.js';
import { CompositionImage, OpenArtwork } from './CompositionImage.jsx';
import { compositionModuleWindow, compositionResponsiveLayout, visibleCompositionInnerLines } from './compositionEditorDocument.js';
import { editorCellClip, compositionMemberAnchor } from './editorCellGeometry.js';
import CompositionInnerLines from './CompositionInnerLines.jsx';
import CompositionTextPreview from './CompositionTextPreview.jsx';
import CompositionTextReader from './CompositionTextReader.jsx';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { profileTileInk } from './profileTileInk.js';
import { canvasColor, themeCanvasColor } from './scapeColors.js';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import CellCaption from './CellCaption.jsx';
import SlideDots from './SlideDots.jsx';
import PageTexture from './PageTexture.jsx';
import './compositionDocument.css';

const FIT_MINIMUM_WIDTH = 640;
// A visitor's page may shrink as a whole, but its text never below three
// quarters of its size: 16 px body text stays at least 12 px on screen.
// The floor is in CSS pixels, so it grows when the visitor zooms in.
const TEXT_SCALE_FLOOR = 0.75;
const scaledRect = (rect, factor) => ({ ...rect, left: rect.left * factor, top: rect.top * factor,
  width: rect.width * factor, height: rect.height * factor });

const CompositionLinkedContent = lazy(() => import('./CompositionLinkedContent.jsx'));
const CompositionProfileCard = lazy(() => import('./CompositionProfileCard.jsx'));

// The grain that lies over what a cell shows; an opened work keeps it.
const grainOver = (composition, cell) => cell && cell.grainOverContent !== false
  && composition.shapes.find(shape => shape.id === cell.id)?.grain || 0;

const LayerContent = memo(function LayerContent({ id, item, cell, background, rect, canvasWidth, canvasHeight, composition, reportOverflow, paintScale = 1 }) {
  if (!item) return null;
  if (id.startsWith('shape:')) return <ShapeSurface record={item} paintScale={paintScale} hideGrain={Boolean(background && cell.grainOverContent !== false)} continuousFill={Boolean(background && composition.bento?.gap > 0)} radius={background ? cell.radius : undefined}
    hideOutline={Boolean(background && visibleCompositionInnerLines(composition.innerLines))} />;
  if (id.startsWith('image:')) {
    const anchor = compositionMemberAnchor(cell, [id]);
    const visible = cell ? undefined : visibleFramePart(rect, { left: 0, top: 0, width: canvasWidth, height: canvasHeight });
    return <CompositionImage record={item} visible={visible} alignment={anchor?.members.length === 1 ? anchor : undefined}
      grain={grainOver(composition, cell)} caption={cell && workCaption(cell, id)} />;
  }
  const article = cell ? compositionFluidText(item.article, rect.width, compositionModuleWindow(composition, id).width) : item.article;
  const appearance = textAppearance(article);
  const excerpt = Boolean(cell);
  return <>
    {appearance.frame && <span aria-hidden="true" className="module-surface-outline" style={{ boxShadow: `inset 0 0 0 1px ${appearance.color}` }} />}
    {excerpt ? <CompositionTextPreview article={article} id={id} singleLine={cell.singleLine} onOverflow={reportOverflow}
      clipBounds={cell.clipContent === false ? undefined : { left: cell.frame.left - rect.left, top: cell.frame.top - rect.top,
        right: cell.frame.left + cell.frame.width - rect.left, bottom: cell.frame.top + cell.frame.height - rect.top }} />
    : <div className="text-module-body">
      <TextContentPage article={article} defaultOverflow="scroll" />
    </div>}
  </>;
});

// Read-only paint over the same native module records edited by the Editor.
// Layout is derived at the viewport width; no second saved composition exists.
// `showing` is a work that is in view from the start, on whichever slide it is.
export default function CompositionDocumentCanvas({
  composition, width, onOpenSource, onOpenArtwork = null, layoutWidth, paintScale: requestedPaintScale = 1, profileAddress, interactive = true, fit = false, showing,
}) {
  const host = useRef(null), [measured, setMeasured] = useState(0);
  const { mode } = useInterfaceTheme();
  // What tiles without a colour of their own show, and their words are read on.
  const ground = canvasColor(composition) || themeCanvasColor(mode);
  const canvas = useRef(null), [origin, setOrigin] = useState({ left: 0, top: 0 });
  const measureOrigin = useCallback(() => {
    // A preview puts its canvas on a whole screen pixel itself. Measured while it
    // flies or zooms, the origin would push every shared edge off its pixel.
    if (!canvas.current || layoutWidth != null) return;
    const { left, top } = canvas.current.getBoundingClientRect();
    setOrigin(previous => previous.left === left && previous.top === top ? previous : { left, top });
  }, [layoutWidth]);
  useLayoutEffect(() => {
    const node = host.current;
    const measure = () => {
      setMeasured(node.clientWidth);
      measureOrigin();
    };
    measure(); const observer = new ResizeObserver(measure); observer.observe(node); observer.observe(node.parentElement);
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [measureOrigin]);
  // CSS can constrain a requested preview width to the available window.
  // Project into the actual host rather than the unconstrained slider value.
  // A fitted page (the landing) shows at its real size, as the editor does at
  // 100%, and shrinks as a whole only on a smaller screen; a phone still gets
  // the reading column.
  const authoredWidth = canvasArea(composition.canvas).width;
  const fitted = fit && layoutWidth == null && measured >= FIT_MINIMUM_WIDTH && measured < authoredWidth;
  const viewportWidth = layoutWidth ?? (fitted ? authoredWidth : measured);
  const paintScale = fitted ? measured / authoredWidth : requestedPaintScale;
  const textScale = fitted ? Math.max(paintScale, TEXT_SCALE_FLOOR) : paintScale;
  // Text lays out in a box this much smaller than its authored one, so that
  // painted at textScale it still fills its place on the page.
  const textFit = paintScale / textScale;
  const profileScale = fitted ? 1 : paintScale;
  const start = useMemo(() => positionsShowing(composition.cells, showing), [composition.cells, showing]);
  const { positions, range, warm, turn, events: swipeEvents } = useCellSwipe(composition, canvas, start);
  const [reading, setReading] = useState(null);
  // The work a visitor picked in each strips cell, for its details cell.
  const [picks, setPicks] = useState({});
  const [readouts, setReadouts] = useState({ owner: null, items: {} });
  // Render measurements belong to this document and are refreshed on size/font
  // changes. They affect this preview only, never authored rectangles or text.
  const reportOverflow = useCallback((id, measurement) => setReadouts(previous => {
    const items = previous.owner === composition ? previous.items : {}, old = items[id];
    if (old?.overflow === measurement.overflow) return previous;
    return { owner: composition, items: { ...items, [id]: measurement } };
  }), [composition]);
  const textReadouts = readouts.owner === composition ? readouts.items : {};
  const world = useMemo(() => viewportWidth > 0 ? compositionResponsiveLayout(composition, viewportWidth) : null, [composition, viewportWidth]);
  const worldCells = useMemo(() => new Map(world?.cells.map(cell => [cell.id, cell]) || []), [world]);
  const projected = useMemo(() => projectCompositionLayout(world, paintScale), [world, paintScale]);
  useLayoutEffect(measureOrigin, [projected, measureOrigin]);
  const touchingShapes = useMemo(() => {
    const cells = new Set(composition.cells.map(cell => cell.id));
    return composition.shapes.filter(shape => !cells.has(shape.id) && solidShape(shape)).map(shape => shape.id);
  }, [composition.cells, composition.shapes]);
  const layout = useMemo(() => compositionPaintLayout(projected, globalThis.devicePixelRatio || 1, origin, touchingShapes), [projected, origin, touchingShapes]);
  const innerLines = visibleCompositionInnerLines(composition.innerLines);
  const order = useMemo(() => layerIds(composition.artworkLayers), [composition.artworkLayers]);
  const layerOrder = useMemo(() => new Map(order.map((id, index) => [id, index])), [order]);
  const { membersByCell, freeLayers, slides } = useMemo(() => {
    const membersByCell = new Map(), slides = new Map(), placed = new Set();
    for (const cell of layout?.cells || []) {
      placed.add(cell.id);
      const members = cell.members.filter(id => layout.windows[id] && layerOrder.has(id))
        .sort((a, b) => layerOrder.get(a) - layerOrder.get(b));
      membersByCell.set(cell.id, members);
      for (const id of members) {
        placed.add(id);
        slides.set(id, slideOf(cell, id));
      }
    }
    return { membersByCell, slides, freeLayers: order.filter(id => !placed.has(id)) };
  }, [layout, order, layerOrder]);
  const records = useMemo(() => new Map([...composition.imageModules, ...composition.texts, ...composition.shapes]
    .map(item => [item.id, item])), [composition]);
  const record = id => records.get(id);
  // The work a details cell describes: what its source cell shows now, or
  // is swiping to.
  const describedWork = cell => {
    const source = composition.cells.find(item => item.id === cell.details);
    if (!source) return null;
    if (source.strips) {
      const works = stripWorks(composition, source);
      return (works.find(item => item.id === picks[source.id]) || works[0])?.artwork.asset || null;
    }
    const page = range?.key === slideKey(source) ? wrapSlide(range.nearest, slideCount(source)) : slideIndex(source, positions);
    return shownWork(composition, source, page);
  };
  const paintLayer = (id, cell, slide = null, inactive = false) => {
    const original = layout.windows[id], sourceRect = world.windows[id];
    if (!original) return null;
    const parent = cell?.frame, text = id.startsWith('text:');
    const article = text && record(id)?.article;
    const rect = original;
    const corner = cell?.radius || 0;
    // A fitted layer already owns its media viewport. Do not add a second CSS
    // clip when it lies wholly inside the cell, clear of its rounded corners.
    const inside = parent && rect.left >= parent.left + corner && rect.top >= parent.top + corner
      && rect.left + rect.width <= parent.left + parent.width - corner
      && rect.top + rect.height <= parent.top + parent.height - corner;
    const local = parent ? { ...rect, left: rect.left - parent.left, top: rect.top - parent.top } : rect;
    const localText = text && paintScale !== 1;
    // On a screen with a fractional density, CSS layout rounds an edge just off its
    // pixel. A free image or shape lays out in whole screen pixels instead, as in
    // the Studio, so two that touch show no line between them.
    const density = globalThis.devicePixelRatio || 1;
    const onPixels = !parent && !text && !Number.isInteger(density);
    const contentRect = localText ? scaledRect(sourceRect, textFit) : onPixels ? scaledRect(rect, density) : rect;
    const worldCell = worldCells.get(cell?.id);
    const textCell = worldCell && { ...worldCell, frame: scaledRect(worldCell.frame, textFit) };
    const clip = parent && !inside && (slide != null || cell.clipContent !== false)
      ? localText ? editorCellClip(worldCell.frame, sourceRect, worldCell.radius || 0, textFit) : editorCellClip(parent, rect, corner)
      : undefined;
    const seam = layoutWidth != null && !clip && layout.seams[id];
    // Zoomed out below 100%, a CSS pixel is less than a screen pixel.
    const screenPixel = Math.max(1, 1 / density);
    return <div key={id} className={`composition-document-layer${text ? ' text-window' : ''}`} data-layer-id={id} data-cell-member={cell?.id} inert={inactive ? '' : undefined}
      data-text={text || undefined} data-seam={seam ? '' : undefined}
      style={{ ...(article ? textWindowStyle(article) : {}), ...local, zIndex: layerOrder.get(id),
        ...(localText && { width: contentRect.width, height: contentRect.height, transformOrigin: '0 0', transform: `scale(${textScale})` }),
        ...(onPixels && { left: 0, top: 0, width: contentRect.width, height: contentRect.height, transformOrigin: '0 0',
          transform: `matrix(${1 / density},0,0,${1 / density},${rect.left},${rect.top})`, '--device-pixel': '1px' }),
        ...(seam && { '--seam-scale': `${seam.width ? 1 + screenPixel / rect.width : 1} ${seam.height ? 1 + screenPixel / rect.height : 1}` }),
        ...(slide != null && { '--layer-slide': slide }),
        '--space-content-width': `${contentRect.width}px`, '--space-paint-width': `${contentRect.width}px`, '--space-paint-height': `${contentRect.height}px`, '--space-content-scale': 1,
        clipPath: clip }}><LayerContent paintScale={onPixels ? paintScale * density : paintScale}
          id={id} item={record(id)} cell={localText ? textCell : cell} rect={contentRect}
          canvasWidth={layout.width * (onPixels ? density : 1)} canvasHeight={layout.height * (onPixels ? density : 1)}
          composition={composition} reportOverflow={reportOverflow} /></div>;
  };
  return <OpenArtwork.Provider value={onOpenArtwork}>
  <div className="composition-document-viewport" ref={host} style={width ? { width } : undefined}>
    <section ref={canvas} className="composition-document-canvas" aria-label="Scape layout" data-mobile={layout?.mobile || undefined}
      data-show-frame={composition.showFrame === true || undefined}
      style={{ width: layout?.width, height: layout?.height || 1, borderRadius: (composition.frameRadius || 0) * (layout?.scale || 1),
        background: canvasColor(composition) || undefined, '--composition-frame-outline-width': `${paintScale}px`, '--composition-glow-width': `${4 * paintScale}px`, '--composition-frame-line': composition.frameColor || undefined, '--composition-frame-line-opacity': `${(composition.frameOpacity ?? 1) * 100}%` }}>
      {layout && layout.cells.map(cell => {
        const moving = range?.key === slideKey(cell);
        const active = moving ? wrapSlide(range.nearest, slideCount(cell)) : slideIndex(cell, positions);
        const visible = index => {
          const count = slideCount(cell), ahead = wrapSlide(index - active, count);
          // At rest, a cell the pointer has come over also lays out the slides
          // either side of this one, hidden, so a first swipe finds them ready.
          if (!moving) return index === active || (warm.has(slideKey(cell)) && Math.min(ahead, count - ahead) <= 1);
          return Math.min(ahead, count - ahead) <= 2;
        };
        // A strips cell paints its works as strips, not where they were placed.
        const ids = membersByCell.get(cell.id).filter(id => visible(slides.get(id)) && !(cell.strips && id.startsWith('image:')));
        const overflowing = ids.find(id => textReadouts[id]?.overflow);
        const frame = cell.frame;
        const [slideX, slideY] = swipeOffset(cell);
        // HTML positioning can round an SVG viewport's fractional origin. Keep
        // the fill's layout origin on a physical pixel and project its remaining
        // phase as a transform. The cell group and its independent layers stay
        // untransformed; zero-gap paint retains its existing shared-edge policy.
        const density = globalThis.devicePixelRatio || 1;
        const phase = position => position - Math.floor(position * density) / density;
        const x = layout.gap > 0 ? phase(origin.left + frame.left) : 0;
        const y = layout.gap > 0 ? phase(origin.top + frame.top) : 0;
        const surfaceStyle = x || y ? { left: -x, right: x, top: -y, bottom: y,
          transform: `translate(${x}px, ${y}px)` } : undefined;
        // Positions are already in CSS layout pixels. A camera matrix here
        // would add an unnecessary transformed ancestor to live SVG documents
        // and create a stacking context for otherwise independent cell layers.
        const scape = cellScape(composition, cell);
        const link = !scape && composition.links?.find(item => item.id === cell.content);
        // Neighbouring slides overlap by one pixel: two soft edges side by
        // side would let a thin line of the page through between them.
        const step = (direction, size) => direction * Math.max(0, size - 1) + 'px';
        return <div key={cell.id} className="composition-cell-group" data-cell-group={cell.id} data-swipe-key={cell.slides ? slideKey(cell) : undefined} data-swiping={moving || undefined} data-vertical-swipe={cell.slides && slideY !== 0 || undefined}
            style={{ ...frame, borderRadius: cell.radius || 0,
              ...(moving && { '--slide-x': step(slideX, frame.width), '--slide-y': step(slideY, frame.height), '--slide-count': slideCount(cell) }) }}
            {...(cell.slides && { ...swipeEvents(cell), tabIndex: 0, role: 'group', 'aria-label': record(cell.id)?.name || 'Cell', 'data-slide': active + 1 })}>
            <section className="composition-document-cell" data-cell-id={cell.id}
              style={{ left: 0, top: 0, width: '100%', height: '100%', zIndex: layerOrder.get(cell.id) ?? -1, borderRadius: cell.radius || 0 }}>
              {/* A scape tile covers the cell; its fill underneath would show as a line along the edges. */}
              {!scape && <div className="composition-document-cell-surface" style={surfaceStyle}><LayerContent paintScale={paintScale}
                id={cell.id} item={record(cell.id)} cell={paintScale === 1 ? cell : worldCells.get(cell.id)} rect={frame}
                background composition={composition} /></div>}
              {visible(0) && link && <div inert={active !== 0 ? '' : undefined} className="composition-document-cell-content" style={{
                ...(textScale !== 1 && { width: frame.width / textScale, height: frame.height / textScale,
                  right: 'auto', bottom: 'auto', borderRadius: (worldCells.get(cell.id).radius || 0) * textFit,
                  transformOrigin: '0 0', transform: `scale(${textScale})` }), padding: cell.contentLayout?.padding ?? 24,
                alignItems: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[cell.contentLayout?.alignY || 'top'],
                justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[cell.contentLayout?.alignX || 'left'] }}>
                <Suspense fallback={<p role="status">Opening linked content.</p>}><CompositionLinkedContent link={link} onOpen={onOpenSource} /></Suspense></div>}
              {scape && <div className="composition-document-cell-profile"><ScapeTile link={scape} view={cell.scapeView} color={cell.scapeColor}
                work={cell.scapeWork} label={DOOR_NAME * (interactive ? textScale : paintScale)} /></div>}
              {cell.tile && <div className="composition-document-cell-profile">
                {/* A scaled page lays the tile out at its authored size, as the
                    editor does; a visitor's page at its real size, so the tile's
                    own minimum text sizes hold and it shows less instead. */}
                <div className="composition-document-profile-scale" style={{ width: frame.width / profileScale, height: frame.height / profileScale, transform: `scale(${profileScale})` }}>
                  <Suspense fallback={null}><CompositionProfileCard address={profileAddress}
                    identityPresentation={composition.identityPresentation} font={composition.font}
                    ink={profileTileInk(record(cell.id), ground)} interactive={interactive}
                    tile={cell.tile} layout={cell.profileLayout} picture={cell.picture}
                    overPicture={ids.some(id => id.startsWith('image:'))} /></Suspense></div></div>}
              {cell.strips && <div className="composition-document-cell-profile">
                <CompositionStrips works={stripWorks(composition, cell)} width={frame.width} height={frame.height}
                  picked={picks[cell.id] ?? null}
                  onPick={interactive ? id => setPicks(current => ({ ...current, [cell.id]: id })) : null} /></div>}
              {cell.details && <div className="composition-document-cell-profile">
                <div className="composition-document-profile-scale" style={{ width: frame.width / profileScale,
                  height: frame.height / profileScale, transform: `scale(${profileScale})` }}>
                  <NftDetailsCard asset={describedWork(cell)} font={composition.font}
                    ink={profileTileInk(record(cell.id), ground)} /></div></div>}
            </section>
            {ids.map(id => paintLayer(id, cell, moving ? slides.get(id) : null, slides.get(id) !== active))}
            {cell.slides && <>
              <span aria-hidden="true" className="composition-swipe-glow" data-advance={playedSwipeDirection(cell)}
                style={{ zIndex: order.length + 3, borderRadius: cell.radius || 0 }} />
              <span className="composition-slide-status" aria-live="polite">Slide {active + 1} of {slideCount(cell)}</span>
            </>}
            {interactive && slidesHoldWork(cell) && <SlideDots count={slideCount(cell)} active={active} zIndex={order.length + 3}
              onNext={() => turn(cell)} />}
            <CellCaption text={cell.captions?.[active]} shape={record(cell.id)} page={ground}
              font={composition.font} size={Math.max(11, 14 * paintScale)}
              style={{ inset: 0, zIndex: order.length + 3, borderRadius: cell.radius || 0 }} />
            <CompositionCellGrain cell={cell} grain={record(cell.id)?.grain}
              style={{ zIndex: order.length + 2 }} />
            {interactive && cell.href && <a className="composition-cell-link" href={cell.href} target="_blank" rel="noopener noreferrer"
              aria-label={record(cell.id)?.name || 'Open link'} style={{ zIndex: order.length + 2, borderRadius: cell.radius || 0 }} />}
            {scape && onOpenSource && <ScapeTileButton link={scape} onOpen={(source, button) => onOpenSource(source, button, grainOver(composition, cell))}
              style={{ zIndex: order.length + 2, borderRadius: cell.radius || 0 }} />}
            {!moving && overflowing && !cell.singleLine && <button type="button" className="composition-read-text" aria-label="Read full text" title="Read full text"
              style={{ zIndex: order.length + 3, color: textAppearance(record(overflowing).article).color,
                ...(textScale !== 1 && { right: 16 * textScale, bottom: 16 * textScale, transformOrigin: 'bottom right', transform: `scale(${textScale})` }) }}
              onClick={event => { event.stopPropagation(); setReading({ owner: composition, cell: paintScale === 1 ? cell : worldCells.get(cell.id), ids, source: event.currentTarget }); }}>
              <span className="composition-read-dots" aria-hidden="true"><span /><span /><span /></span>
            </button>}
          </div>;
      })}
      {layout && freeLayers.map(id => paintLayer(id))}
      {layout && <CompositionInnerLines frames={layout.cells.map(cell => cell.frame)} gap={layout.gap}
        appearance={innerLines && { ...innerLines, width: innerLines.width * layout.scale }}
        bounds={{ left: 0, top: 0, width: layout.width, height: layout.height }} style={{ zIndex: order.length }} />}
      {/* The scape's own grain over its page. */}
      <PageTexture texture={composition.texture} zIndex={order.length + 4} />
      {reading?.owner === composition && <CompositionTextReader articles={order.filter(id => reading.ids.includes(id) && id.startsWith('text:')).map(id => record(id).article)} trigger={reading.source}
        cell={reading.cell} surface={record(reading.cell.id)} onClose={() => setReading(null)} />}
    </section>
  </div>
  </OpenArtwork.Provider>;
}
