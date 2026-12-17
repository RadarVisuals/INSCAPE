import { useCellSwipe, wrapSlide } from './useCellSwipe.js';
import NftDetailsCard from './NftDetailsCard.jsx';
import { shownWork } from './nftDetails.js';
import { slideCount, slideIndex, slideKey, slideOf, swipeOffset } from './cellSlides.js';
import { compositionFluidText } from './compositionFluidText.js';
import { Fragment, lazy, memo, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { TextContentPage } from '../text/TextContentPage.jsx';
import { textAppearance, textWindowStyle } from '../text/domain/article.js';
import ShapeSurface from '../shape/ShapeSurface.jsx';
import CompositionCellGrain from './CompositionCellGrain.jsx';
import { compositionPaintLayout, projectCompositionLayout } from './compositionPaintLayout.js';
import { CompositionImage } from './CompositionImage.jsx';
import { compositionModuleWindow, compositionResponsiveLayout, visibleCompositionInnerLines } from './compositionEditorDocument.js';
import { editorCellClip, compositionMemberAnchor } from './editorCellGeometry.js';
import CompositionInnerLines from './CompositionInnerLines.jsx';
import CompositionTextPreview from './CompositionTextPreview.jsx';
import CompositionTextReader from './CompositionTextReader.jsx';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { profileTileInk } from './profileTileInk.js';
import CellCaption from './CellCaption.jsx';
import PageTexture from './PageTexture.jsx';
import { useCompositionRoom, cellDepth } from './compositionMorph.js';
import { compositionDetails } from './compositionExplore.js';
import CompositionCellExplorer from './CompositionCellExplorer.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import ChapterIndexTile from './ChapterIndexTile.jsx';
import { morphKey } from './compositionPages.js';
import './compositionDocument.css';

const FIT_MINIMUM_WIDTH = 640;
// A visitor's page may shrink as a whole, but its text never below three
// quarters of its size: 16 px body text stays at least 12 px on screen.
// The floor is in CSS pixels, so it grows when the visitor zooms in.
const TEXT_SCALE_FLOOR = 0.75;
const scaledRect = (rect, factor) => ({ ...rect, left: rect.left * factor, top: rect.top * factor,
  width: rect.width * factor, height: rect.height * factor });
const samePixels = (a, b) => ['left', 'top', 'width', 'height'].every(side => Math.abs(a[side] - b[side]) < 0.5);
// In a morph a layer fills the box that moves it: its own, or its cell's.
const FILLED = { left: 0, top: 0, width: '100%', height: '100%' };
// A work that takes another's place in a travelling cell fades in over it.
const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };

const CompositionLinkedContent = lazy(() => import('./CompositionLinkedContent.jsx'));
const CompositionProfileCard = lazy(() => import('./CompositionProfileCard.jsx'));

const LayerContent = memo(function LayerContent({ id, item, cell, background, rect, composition, reportOverflow, paintScale = 1 }) {
  if (!item) return null;
  if (id.startsWith('shape:')) return <ShapeSurface record={item} paintScale={paintScale} hideGrain={Boolean(background && cell.grainOverContent !== false)} continuousFill={Boolean(background && composition.bento?.gap > 0)} radius={background ? cell.radius : undefined}
    hideOutline={Boolean(background && visibleCompositionInnerLines(composition.innerLines))} />;
  if (id.startsWith('image:')) {
    const anchor = compositionMemberAnchor(cell, [id]);
    return <CompositionImage record={item} alignment={anchor?.members.length === 1 ? anchor : undefined} size={rect} />;
  }
  const article = cell ? compositionFluidText(item.article, rect.width, compositionModuleWindow(composition, id).width) : item.article;
  const appearance = textAppearance(article);
  const excerpt = Boolean(cell);
  return <>
    {appearance.edges?.grain > 0 && <span aria-hidden="true" className="module-surface-grain" />}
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
export default function CompositionDocumentCanvas({
  composition, width, onOpenSource, layoutWidth, paintScale: requestedPaintScale = 1, profileAddress, interactive = true, fit = false,
}) {
  const room = useCompositionRoom(), morph = room?.morph;
  const host = useRef(null), [measured, setMeasured] = useState(0);
  const canvas = useRef(null), [origin, setOrigin] = useState({ left: 0, top: 0 });
  const measureOrigin = useCallback(() => {
    if (!canvas.current) return;
    // Only where the canvas falls within a physical pixel matters, so a scroll
    // by whole pixels changes nothing and repaints nothing.
    const rect = canvas.current.getBoundingClientRect(), dpr = globalThis.devicePixelRatio || 1;
    const left = rect.left - Math.floor(rect.left * dpr) / dpr, top = rect.top - Math.floor(rect.top * dpr) / dpr;
    setOrigin(previous => previous.left === left && previous.top === top ? previous : { left, top });
  }, []);
  useLayoutEffect(() => {
    const node = host.current;
    const measure = () => {
      setMeasured(node.clientWidth);
      measureOrigin();
    };
    // A scroll moves every canvas on the page (overview previews, stacked
    // pages) and changes no width: each looks where it lies once a frame.
    let frame = 0;
    const scrolled = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        measureOrigin();
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.parentElement);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', scrolled, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', scrolled, true);
    };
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
  const { positions, range, events: swipeEvents } = useCellSwipe(composition, canvas);
  const [reading, setReading] = useState(null);
  const [readouts, setReadouts] = useState({ owner: null, items: {} });
  // Render measurements belong to this document and are refreshed on size/font
  // changes. They affect this preview only, never authored rectangles or text.
  const reportOverflow = useCallback((id, measurement) => setReadouts(previous => {
    const items = previous.owner === composition ? previous.items : {}, old = items[id];
    if (old?.overflow === measurement.overflow) return previous;
    return { owner: composition, items: { ...items, [id]: measurement } };
  }), [composition]);
  const textReadouts = readouts.owner === composition ? readouts.items : {};
  // In the visitor's house a cell not filled yet leaves no gap on a phone.
  const house = Boolean(room);
  const world = useMemo(() => viewportWidth > 0 ? compositionResponsiveLayout(composition, viewportWidth, { house }) : null, [composition, viewportWidth, house]);
  const worldCells = useMemo(() => new Map(world?.cells.map(cell => [cell.id, cell]) || []), [world]);
  const projected = useMemo(() => projectCompositionLayout(world, paintScale), [world, paintScale]);
  useLayoutEffect(measureOrigin, [projected, measureOrigin]);
  const layout = useMemo(() => compositionPaintLayout(projected, globalThis.devicePixelRatio || 1, origin), [projected, origin]);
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
  // A work explored in its cell, and the cells on this page that show a
  // detail of it: a click on one turns the explored work to that detail.
  const details = useMemo(() => {
    if (!interactive || !layout || !composition.cells.some(cell => cell.opens === 'explore')) return new Map();
    const works = new Map(layout.cells.flatMap(cell => {
      const id = cell.members.find(member => records.get(member)?.artwork && layout.windows[member]);
      if (!id) return [];
      const anchor = compositionMemberAnchor(cell, [id]);
      return [[cell.id, { artwork: records.get(id).artwork, window: layout.windows[id], alignment: anchor?.members.length === 1 ? anchor : undefined }]];
    }));
    return compositionDetails(layout.cells, works);
  }, [interactive, layout, composition.cells, records]);
  const [turns, setTurns] = useState({});
  const turnTo = (detail, cell) => setTurns(previous => ({ ...previous, [detail.explorer]: { camera: detail.camera, from: cell.id, at: performance.now() } }));
  // The work a details cell describes: what its source cell shows now, or
  // is swiping to.
  const describedWork = cell => {
    const source = composition.cells.find(item => item.id === cell.details);
    if (!source) return null;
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
    const contentRect = localText ? scaledRect(sourceRect, textFit) : rect;
    const worldCell = worldCells.get(cell?.id);
    const textCell = worldCell && { ...worldCell, frame: scaledRect(worldCell.frame, textFit) };
    const clip = parent && !inside && (slide != null || cell.clipContent !== false)
      ? localText ? editorCellClip(worldCell.frame, sourceRect, worldCell.radius || 0, textFit) : editorCellClip(parent, rect, corner)
      : undefined;
    // In a morph each layer moves in its own Motion box: text and cards only
    // move (they would stretch), an image box resizes and its picture inside
    // keeps its proportions. A picture that covers its cell is carried by the
    // cell's box instead: Motion has one box fewer to measure and move.
    const image = id.startsWith('image:');
    const carried = Boolean(morph && parent && image && !cell.slides && samePixels(rect, parent));
    const Layer = carried ? morph.m.div : 'div';
    // Its clip follows its box, also while it leaves a cell that changes size.
    const clipPath = carried && clip ? `inset(0 round ${corner}px)` : clip;
    // Carried on one page and boxed on another, a layer is another element
    // and fades over: a Motion box cannot stop measuring while it lives.
    const layer = <Layer key={carried ? `carried:${id}` : id} {...(carried && FADE)}
      className={`composition-document-layer${text ? ' text-window' : ''}`}
      data-layer-id={id} data-cell-member={cell?.id} inert={inactive ? '' : undefined}
      data-text={text || undefined}
      style={{ ...(article ? textWindowStyle(article) : {}), ...(morph ? FILLED : local), zIndex: layerOrder.get(id),
        ...(localText && { width: contentRect.width, height: contentRect.height, transformOrigin: '0 0', transform: `scale(${textScale})` }),
        ...(slide != null && { '--layer-slide': slide }),
        '--space-content-width': `${contentRect.width}px`,
        '--space-paint-width': `${contentRect.width}px`,
        '--space-paint-height': `${contentRect.height}px`,
        '--space-content-scale': 1,
        clipPath }}><LayerContent paintScale={paintScale}
          id={id} item={record(id)} cell={localText ? textCell : cell} rect={contentRect}
          composition={composition} reportOverflow={reportOverflow} /></Layer>;
    if (!morph || carried) return layer;
    return <morph.m.div key={id} className="composition-morph-layer" layout={image || 'position'}
      layoutDependency={morph.key} transition={morph.layout} {...FADE}
      style={{ left: local.left, top: local.top, width: local.width, height: local.height, zIndex: layerOrder.get(id) }}>{layer}</morph.m.div>;
  };
  const Group = morph ? morph.m.div : 'div';
  // In the room a cell stands at its depth on this page and shifts a little
  // against the pointer, less the further back it stands.
  const depthOf = cell => cellDepth(cell.frame, layout, cell.depth || 0);
  const roomStyle = depth => room ? {
    translate: `calc(var(--room-parallax-x, 0) * ${-6 * (1 - depth.z)}px) calc(var(--room-parallax-y, 0) * ${-4 * (1 - depth.z)}px)` } : {};
  const motionOf = (cell, depth) => morph ? { layout: true, layoutDependency: morph.key, transition: morph.layout, variants: morph.cell,
    initial: 'enter', animate: 'rest', exit: 'exit', custom: { order: morph.entering.get(cell.id) ?? null, depth } } : {};
  const Presence = morph ? morph.AnimatePresence : Fragment;
  const presenceProps = morph ? { initial: false } : {};
  // A cell that follows another travels as that cell, once per page.
  const followed = layout && new Set(layout.cells.map(cell => cell.id));
  const groupKey = cell => cell.follows && !followed.has(cell.follows)
    && layout.cells.filter(other => other.follows === cell.follows).length === 1 ? morphKey(cell) : cell.id;
  const layers = (ids, paint) => morph ? <morph.AnimatePresence initial={false}>{ids.map(paint)}</morph.AnimatePresence> : ids.map(paint);
  return <div className="composition-document-viewport" ref={host} style={width ? { width } : undefined}>
    <section ref={canvas} className="composition-document-canvas" aria-label="Scape layout" data-mobile={layout?.mobile || undefined}
      data-show-frame={composition.showFrame === true || undefined}
      style={{ width: layout?.width, height: layout?.height || 1, borderRadius: (composition.frameRadius || 0) * (layout?.scale || 1),
        background: composition.backgroundColor || undefined, '--composition-frame-outline-width': `${paintScale}px`, '--composition-glow-width': `${4 * paintScale}px`, '--composition-frame-line': composition.frameColor || undefined, '--composition-frame-line-opacity': `${(composition.frameOpacity ?? 1) * 100}%` }}>
      {layout && <Presence {...presenceProps}>{layout.cells.map(cell => {
        const moving = range?.key === slideKey(cell);
        const active = moving ? wrapSlide(range.nearest, slideCount(cell)) : slideIndex(cell, positions);
        const visible = index => {
          if (!moving) return index === active;
          const count = slideCount(cell), ahead = wrapSlide(index - active, count);
          return Math.min(ahead, count - ahead) <= 2;
        };
        const ids = membersByCell.get(cell.id).filter(id => visible(slides.get(id)));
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
        const link = composition.links?.find(item => item.id === cell.content);
        // Neighbouring slides overlap by one pixel: two soft edges side by
        // side would let a thin line of the page through between them.
        const step = (direction, size) => direction * Math.max(0, size - 1) + 'px';
        const depth = depthOf(cell);
        return <Group key={groupKey(cell)} {...motionOf(cell, depth)} className="composition-cell-group" data-cell-group={cell.id} data-swipe-key={cell.slides ? slideKey(cell) : undefined} data-swiping={moving || undefined} data-vertical-swipe={cell.slides && slideY !== 0 || undefined}
            style={{ ...(moving ? { ...frame, '--slide-x': step(slideX, frame.width), '--slide-y': step(slideY, frame.height), '--slide-count': slideCount(cell), borderRadius: cell.radius || 0 }
              : morph ? { ...frame, borderRadius: cell.radius || 0 } : frame), ...roomStyle(depth) }}
            {...(cell.slides && { ...swipeEvents(cell), tabIndex: 0, role: 'group', 'aria-label': record(cell.id)?.name || 'Cell', 'data-slide': active + 1 })}>
            <section className="composition-document-cell" data-cell-id={cell.id}
              style={{ left: 0, top: 0, width: '100%', height: '100%', zIndex: layerOrder.get(cell.id) ?? -1, borderRadius: cell.radius || 0 }}>
              <div className="composition-document-cell-surface" style={surfaceStyle}><LayerContent paintScale={paintScale}
                id={cell.id} item={record(cell.id)} cell={paintScale === 1 ? cell : worldCells.get(cell.id)} rect={frame} background composition={composition} /></div>
              {visible(0) && link && <div inert={active !== 0 ? '' : undefined} className="composition-document-cell-content" style={{
                ...(textScale !== 1 && { width: frame.width / textScale, height: frame.height / textScale,
                  right: 'auto', bottom: 'auto', borderRadius: (worldCells.get(cell.id).radius || 0) * textFit,
                  transformOrigin: '0 0', transform: `scale(${textScale})` }), padding: cell.contentLayout?.padding ?? 24,
                alignItems: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[cell.contentLayout?.alignY || 'top'],
                justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[cell.contentLayout?.alignX || 'left'] }}>
                <Suspense fallback={<p role="status">Opening linked content.</p>}><CompositionLinkedContent link={link} onOpen={onOpenSource} /></Suspense></div>}
              {cell.tile === 'index' && <ChapterIndexTile font={composition.font} interactive={interactive}
                ink={profileTileInk(record(cell.id), composition.backgroundColor)} scale={profileScale} frame={frame} />}
              {cell.tile && cell.tile !== 'index' && <div className="composition-document-cell-profile">
                {/* A scaled page lays the tile out at its authored size, as the
                    editor does; a visitor's page at its real size, so the tile's
                    own minimum text sizes hold and it shows less instead. */}
                <div className="composition-document-profile-scale" style={{ width: frame.width / profileScale, height: frame.height / profileScale, transform: `scale(${profileScale})` }}>
                  <Suspense fallback={null}><CompositionProfileCard address={profileAddress}
                    identityPresentation={composition.identityPresentation} font={composition.font}
                    ink={profileTileInk(record(cell.id), composition.backgroundColor)} interactive={interactive}
                    tile={cell.tile} layout={cell.profileLayout} picture={cell.picture}
                    overPicture={ids.some(id => id.startsWith('image:'))} /></Suspense></div></div>}
              {cell.details && <div className="composition-document-cell-profile">
                <div className="composition-document-profile-scale" style={{ width: frame.width / profileScale,
                  height: frame.height / profileScale, transform: `scale(${profileScale})` }}>
                  <NftDetailsCard asset={describedWork(cell)} font={composition.font}
                    ink={profileTileInk(record(cell.id), composition.backgroundColor)} /></div></div>}
            </section>
            {interactive && cell.opens === 'explore' && ids.length > 0
              ? <CompositionCellExplorer page={morph?.key} size={{ width: frame.width, height: frame.height }} radius={cell.radius || 0}
                zIndex={Math.min(...ids.map(id => layerOrder.get(id)))}
                label={record(ids.find(id => id.startsWith('image:')))?.artwork?.asset.name || 'The work'}
                request={turns[cell.id]}>{layers(ids, id => paintLayer(id, cell, moving ? slides.get(id) : null, slides.get(id) !== active))}</CompositionCellExplorer>
              : layers(ids, id => paintLayer(id, cell, moving ? slides.get(id) : null, slides.get(id) !== active))}
            {cell.slides && <>
              <span aria-hidden="true" className="composition-swipe-glow" data-advance={cell.swipeDirection || 'left'}
                style={{ zIndex: order.length + 3, borderRadius: cell.radius || 0 }} />
              <span className="composition-slide-status" aria-live="polite">Slide {active + 1} of {slideCount(cell)}</span>
            </>}
            <CellCaption text={cell.captions?.[active]} shape={record(cell.id)} page={composition.backgroundColor}
              font={composition.font} size={Math.max(11, 14 * paintScale)}
              style={{ inset: 0, zIndex: order.length + 3, borderRadius: cell.radius || 0 }} />
            <CompositionCellGrain cell={cell} grain={record(cell.id)?.grain}
              style={{ zIndex: order.length + 2 }} />
            {interactive && cell.href && <a className="composition-cell-link" href={cell.href} target="_blank" rel="noopener noreferrer"
              aria-label={record(cell.id)?.name || 'Open link'} style={{ zIndex: order.length + 2, borderRadius: cell.radius || 0 }} />}
            {!moving && overflowing && !cell.singleLine && <button type="button" className="composition-read-text" aria-label="Read full text" title="Read full text"
              style={{ zIndex: order.length + 3, color: textAppearance(record(overflowing).article).color,
                ...(textScale !== 1 && { right: 16 * textScale, bottom: 16 * textScale, transformOrigin: 'bottom right', transform: `scale(${textScale})` }) }}
              onClick={event => { event.stopPropagation(); setReading({ owner: composition, cell: paintScale === 1 ? cell : worldCells.get(cell.id), ids, source: event.currentTarget }); }}>
              <span className="composition-read-dots" aria-hidden="true"><span /><span /><span /></span>
            </button>}
            {details.has(cell.id) && <button type="button" className="composition-cell-open" data-detail
              aria-label="Show this detail in the work" style={{ zIndex: order.length + 2, borderRadius: cell.radius || 0 }}
              onClick={() => turnTo(details.get(cell.id), cell)} />}
            {interactive && cell.opens && cell.opens !== 'explore' && room?.onCellOpen && <button type="button" className="composition-cell-open"
              aria-label={room.describeOpen(cell)}
              style={{ zIndex: order.length + 2, borderRadius: cell.radius || 0 }} onClick={event => room.onCellOpen(cell, event.currentTarget)}>
              {/* An empty tile names where it leads. */}
              {!ids.length && !cell.captions?.[active] && room.nameOpen?.(cell) && <span className="composition-cell-open-name"
                style={{ fontSize: Math.max(13, 22 * paintScale), color: profileTileInk(record(cell.id), composition.backgroundColor),
                  fontFamily: ARTICLE_FONTS.find(entry => entry.id === composition.font)?.family }}>{room.nameOpen(cell)}</span>}
            </button>}
            {morph ? <morph.m.span aria-hidden="true" className="composition-morph-shade" variants={morph.shade} custom={{ depth }}
              style={{ zIndex: order.length + 5, borderRadius: cell.radius || 0 }} />
              : depth.shade > 0 && <span aria-hidden="true" className="composition-morph-shade"
                style={{ zIndex: order.length + 5, borderRadius: cell.radius || 0, opacity: depth.shade }} />}
          </Group>;
      })}</Presence>}
      {layout && freeLayers.map(id => paintLayer(id))}
      {layout && <CompositionInnerLines frames={layout.cells.map(cell => cell.frame)} gap={layout.gap}
        appearance={innerLines && { ...innerLines, width: innerLines.width * layout.scale }}
        bounds={{ left: 0, top: 0, width: layout.width, height: layout.height }} style={{ zIndex: order.length }} />}
      {/* The scape's grain over its page; the Profile page lays it over the whole screen instead. */}
      <PageTexture texture={composition.texture} zIndex={order.length + 4} />
      {reading?.owner === composition && <CompositionTextReader articles={order.filter(id => reading.ids.includes(id) && id.startsWith('text:')).map(id => record(id).article)} trigger={reading.source}
        cell={reading.cell} surface={record(reading.cell.id)} onClose={() => setReading(null)} />}
    </section>
  </div>;
}
