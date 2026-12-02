import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import WorkbenchMiniature from '../ownerSystemWorkflow/WorkbenchMiniature.jsx';
import { useArticleFlow } from '../../text/TextFrame.jsx';
import TextViewport from '../../text/TextViewport.jsx';
import ArticleView from '../../text/ArticleView.jsx';
import { textWindowStyle, textOutputStyle } from '../../text/domain/article.js';
import '../ownerSystemWorkflow/navigator.css';
import '../../text/text.css';
import { fitCanvasRegion } from './fitCanvasRegion.js';
import { projectCroppedMediaRectangle } from '../../lattice/rendering/latticeCrop.js';
import { workbenchPaintGeometry } from '../ownerSystemWorkflow/workbenchPaintGeometry.js';

const NativeComposition = lazy(() => import('./NativeComposition.jsx'));

function projectFrame(frame, area, scale) {
  return { left: (frame.left - area.left) * scale, top: (frame.top - area.top) * scale,
    width: frame.width * scale, height: frame.height * scale };
}

function contentFrame(frame, area, scale) {
  return { ...projectFrame(frame, area, scale), width: frame.width, height: frame.height,
    transform: `scale(${scale})` };
}

function TextPreview({ item, scale, area }) {
  const { article, frames } = item.source;
  const windows = [{ id: item.id, window: item.frame }, ...frames];
  const flow = useArticleFlow(article, windows.map(frame => frame.id));
  return windows.map(({ id, window: frame }, index) => <div key={id} className="navigator-object" style={contentFrame(frame, area, scale)}>
    <div className="text-module-body" style={{ ...textWindowStyle(article), ...textOutputStyle(article, frame),
      '--workbench-content-scale': 1, '--workbench-content-width': `${frame.width}px`, '--workbench-paint-width': `${frame.width}px`, '--workbench-paint-height': `${frame.height}px` }}>
      <TextViewport article={article} mode="read" flow={frames.length ? flow : undefined} flowIndex={index}>
        {!frames.length && <ArticleView article={article} />}
      </TextViewport>
    </div>
  </div>);
}

export default function WorkbenchOverviewPreview({ mountStyle, model, name, region = model.area, highlights = [], presenting = false, sidePreview = false, measureLayout = false, thumbnail = false, crop = null, viewport = null, camera = null, emptyHint = 'Open this Workbench to begin.' }) {
  const host = useRef(null), canvas = useRef(null), [measured, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    // An animated preview supplies its paint viewport. Measuring its changing
    // outer rectangle would re-render every artwork on each animation frame.
    if (viewport) return;
    const measure = () => {
      const node = host.current;
      if (sidePreview || measureLayout) setSize({ width: node.clientWidth, height: node.clientHeight });
      else { const { width, height } = node.getBoundingClientRect(); setSize({ width, height }); }
    };
    // Switching back from the animated viewport must measure before paint;
    // waiting for ResizeObserver briefly removes every artwork at scale zero.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host.current); addEventListener('resize', measure);
    return () => { observer.disconnect(); removeEventListener('resize', measure); };
  }, [viewport, sidePreview, measureLayout]);
  const size = viewport || measured;
  const { area, items } = model;
  const covered = thumbnail && size.width > 0 && size.height > 0
    ? projectCroppedMediaRectangle({ left: 0, top: 0, ...size }, area, crop || { x: .5, y: .5, zoom: 1 }) : null;
  const { scale, left, top } = camera ? { scale: camera.scale, left: camera.offset.x + area.left * camera.scale, top: camera.offset.y + area.top * camera.scale }
    : covered ? { ...covered, scale: covered.width / area.width }
    : fitCanvasRegion(area, region, size, presenting ? 0 : 16);
  const native = model.composition;
  // Fitting native Composition changes paint scale, never responsive layout.
  const density = globalThis.devicePixelRatio || 1, surfaceDensity = native ? 1 : density;
  const paintScale = scale * surfaceDensity;
  useLayoutEffect(() => {
    if (!native) return;
    const node = canvas.current;
    if (sidePreview) {
      // Neighbor cards move through a scaled ancestor. Their fit stays in local
      // layout coordinates; the centered card owns settled physical alignment.
      Object.assign(node.style, { left: `${left}px`, top: `${top}px`, transform: 'none' });
      return;
    }
    const origin = host.current.getBoundingClientRect();
    const x = Math.round((origin.left + left) * density) / density - origin.left;
    const y = Math.round((origin.top + top) * density) / density - origin.top;
    // Put the shared surface on the layout grid first. A large translation that
    // cancels a fractional ancestor still resamples translucent Shape edges.
    // Only the browser's remaining CSS layout quantization belongs in a matrix.
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, transform: 'none' });
    const bounds = node.getBoundingClientRect();
    const dx = origin.left + x - bounds.left, dy = origin.top + y - bounds.top;
    if (Math.abs(dx) > 1e-7 || Math.abs(dy) > 1e-7) node.style.transform = `matrix(1,0,0,1,${dx},${dy})`;
  }, [native, sidePreview, left, top, density, size.width, size.height]);
  const interactive = native && presenting && !thumbnail && !sidePreview;
  return <div className="workbench-overview-preview" style={mountStyle} ref={host} role={interactive ? 'group' : 'img'} aria-label={`${presenting ? 'Canvas' : 'Preview'} of ${name}`} data-presenting={presenting || undefined}>
    <div ref={canvas} className="workbench-overview-canvas" data-world-width={area.width} data-native-interactive={interactive || undefined}
      aria-hidden={interactive ? undefined : true} inert={interactive ? undefined : ''} style={{ width: area.width * paintScale, height: area.height * paintScale,
      left: native ? left : 0, top: native ? top : 0,
      transform: native ? 'none' : `matrix(${1 / surfaceDensity},0,0,${1 / surfaceDensity},${left},${top})`, background: 'var(--thumbnail-background, var(--interface-environment))' }}>
        {scale > 0 && native && <div className="workbench-native-preview" style={{ width: area.width * scale, height: area.height * scale }}>
          <Suspense fallback={<span hidden data-artwork-module-pending />}><NativeComposition composition={native} interactive={interactive} layoutWidth={area.width} paintScale={scale} /></Suspense>
        </div>}
        {scale > 0 && !native && items.map(item => {
          const frame = projectFrame(item.frame, area, paintScale);
          return item.source.kind === 'text' ? <TextPreview key={item.id} item={item} scale={paintScale} area={area} />
          : <WorkbenchMiniature key={item.id} item={{ ...item, scale: paintScale, frame }}
            paint={item.source.kind === 'image' ? workbenchPaintGeometry(frame) : undefined} />;
        })}
        {scale > 0 && highlights.map((frame, index) => <div key={index} className="canvas-presentation-highlight" style={{ ...projectFrame(frame, area, paintScale), outlineWidth: 2 * surfaceDensity }} />)}
    </div>
    {!native && !items.length && !thumbnail && <p className="workbench-overview-empty">Nothing on the canvas yet.{emptyHint && <><br /><span>{emptyHint}</span></>}</p>}
  </div>;
}
