import { observeInitialArtwork } from '../app/navigation/initialArtworkPaint.js';
import { useLayoutEffect, useRef, useState } from 'react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';

const bareMount = { backgroundColor: 'transparent', clipPath: 'inset(0px round 0px)' };

// The public Gallery uses the same measured artwork for layout and editor transitions.
export default function CanvasJourney({ journey, hostRef, surface, duration = 650, targetReady = true, resolveTarget, revealLayers, onSourceReady, onComplete }) {
  const [plan, setPlan] = useState(null);
  // Once the copy has landed it is never painted again at its starting place.
  // Safari can render a frame between the end of the motion and the parent
  // removing this copy; that frame used to flash the small tile.
  const [landed, setLanded] = useState(false);
  useLayoutEffect(() => {
    if (journey && onSourceReady && surface.current) return observeInitialArtwork(surface.current, onSourceReady);
  }, [journey, onSourceReady, surface]);
  const latest = useRef(null); latest.current = { onComplete, resolveTarget, revealLayers };
  useLayoutEffect(() => {
    setPlan(null);
    setLanded(false);
    if (!journey) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { latest.current.onComplete(); return; }
    // Keep painting the captured source until Studio has fitted its own camera.
    if (!targetReady) return;
    let frame = 0, attempts = 0;
    const prepare = () => {
      const source = journey.source;
      const target = latest.current.resolveTarget(source);
      if (!target && attempts++ < 120) { frame = requestAnimationFrame(prepare); return; }
      if (!target) { latest.current.onComplete(); return; }
      setPlan({ blend: journey.address && journey.direction, from: source, to: target, scale: Math.max(source.paint.scale, target.paint.scale) });
    };
    if (journey.direction === 'list' || journey.direction === 'grid') prepare();
    else frame = requestAnimationFrame(() => { frame = requestAnimationFrame(prepare); });
    return () => cancelAnimationFrame(frame);
  }, [journey, targetReady]);
  useLayoutEffect(() => {
    if (!plan) return;
    const node = surface.current, canvas = node.querySelector('.composition-overview-canvas');
    const baseScale = parseFloat(canvas.style.width) / journey.source.model.area.width;
    const frame = value => ({ left: `${value.frame.left}px`, top: `${value.frame.top}px`, width: `${value.frame.width}px`,
      height: `${value.frame.height}px`, borderRadius: `${value.radius}px`, boxShadow: value.shadow || 'none',
      backgroundColor: plan.blend === 'overview' && value === plan.from ? 'transparent' : value.background });
    // The preview owns its resting layout; motion projects that painted size.
    // Deriving this from the surface also keeps nonnative miniatures consistent.
    const paint = value => ({ left: `${value.paint.left}px`, top: `${value.paint.top}px`,
      transform: `scale(${value.paint.scale / baseScale})` });
    const options = { duration, fill: 'both' };
    const ease = 'cubic-bezier(.4,0,.2,1)';
    // Hold the frame still at the Studio end while the two versions exchange paint.
    const move = project => {
      const from = project(plan.from), to = project(plan.to);
      if (plan.blend === 'overview') return [from, { ...from, offset: .22, easing: ease }, to];
      if (plan.blend === 'editor') return [{ ...from, easing: ease }, { ...to, offset: .76 }, to];
      return [{ ...from, easing: ease }, to];
    };
    const animations = [node.animate(move(frame), options), canvas.animate(move(paint), options)];
    animations.push(canvas.parentElement.animate(move(value => value.mount || bareMount), options));
    if (journey.direction === 'grid' || journey.direction === 'list' || plan.from.fadeIn) {
      const selector = hostRef.current?.dataset.layout === 'grid' ? '.composition-overview-grid-host'
        : '.composition-index-sidebar, .visitor-work-details, .composition-explorer-controls, .gallery-rail-toggle';
      for (const control of hostRef.current?.querySelectorAll(selector) || []) {
        animations.push(control.animate([{ opacity: 0, easing: 'ease-in-out' }, { opacity: 1 }], options));
      }
    }
    if (plan.blend === 'editor') {
      // Dissolve one opaque frame over the fully painted draft. Its backing also
      // covers the margins of a differently shaped publication, so moved/new
      // artwork cannot pop through there when the live layer becomes visible.
      // Fading both layers would dim identical pixels halfway through the blend.
      animations.push(node.animate([{ opacity: 1 }, { opacity: 1, offset: .76 }, { opacity: 0 }], options));
      for (const layer of latest.current.revealLayers()) {
        animations.push(layer.animate([
          { visibility: 'hidden', opacity: 0, easing: 'steps(1, end)' }, { visibility: 'visible', opacity: 1, offset: .76 },
          { visibility: 'visible', opacity: 1 },
        ], options));
      }
    } else if (plan.from.fadeIn) {
      animations.push(node.animate([{ opacity: 0 }, { opacity: 1, offset: .22 }, { opacity: 1 }], options));
    }
    // One clock drives every part of the flight. Left to itself Safari plays the
    // artwork's transform on the compositor and the frame's size on the main
    // thread; the two drift apart by a frame and the artwork shudders inside
    // its frame. Seeking all animations together keeps them in the same paint.
    animations.forEach(animation => animation.pause());
    let current = true, tick = 0;
    const start = performance.now();
    const step = now => {
      const time = Math.max(0, Math.min(now - start, duration));
      animations.forEach(animation => { animation.currentTime = time; });
      if (time < duration) tick = requestAnimationFrame(step); else finish();
    };
    tick = requestAnimationFrame(step);
    const finish = () => {
      if (!current) return;
      current = false;
      setLanded(true);
      setPlan(null);
      latest.current.onComplete();
      if (document.activeElement === document.body) hostRef.current?.focus({ preventScroll: true });
    };
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', finish);
    addEventListener('resize', finish);
    return () => { current = false; cancelAnimationFrame(tick); animations.forEach(animation => animation.cancel()); removeEventListener('resize', finish); preference.removeEventListener('change', finish); };
  }, [plan, journey, hostRef, surface, duration]);
  if (!journey || landed) return null;
  const source = journey.source, { model, name } = source;
  const scale = plan?.scale || source.paint.scale;
  return <div className="owner-canvas-journey" ref={surface} aria-hidden="true" inert="" data-direction={journey.direction} data-canvas-id={source.id}
    style={{ opacity: source.fadeIn ? 0 : undefined, left: source.frame.left, top: source.frame.top, width: source.frame.width, height: source.frame.height, borderRadius: source.radius, boxShadow: source.shadow, background: journey.address && journey.direction === 'overview' ? 'transparent' : source.background }}>
    <CompositionOverviewPreview model={model} name={name} viewport={plan?.to.frame || source.frame}
      mountStyle={source.mount} camera={{ scale, offset: { x: source.paint.left - model.area.left * scale, y: source.paint.top - model.area.top * scale } }} presenting />
  </div>;
}
