import { observeInitialArtwork } from '../app/navigation/initialArtworkPaint.js';
import { useLayoutEffect, useRef, useState } from 'react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';

const bareMount = { backgroundColor: 'transparent', clipPath: 'inset(0px round 0px)' };
const flightSamples = 24;

// cubic-bezier(.4, 0, .2, 1), solved for x so the samples follow the curve.
function easeOut(time) {
  const curve = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0, high = 1;
  for (let step = 0; step < 20; step++) { const middle = (low + high) / 2; if (curve(middle, .4, .2) < time) low = middle; else high = middle; }
  return curve((low + high) / 2, 0, 1);
}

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
    const options = { duration, fill: 'both' };
    const ease = 'cubic-bezier(.4,0,.2,1)';
    // Hold the frame still at the Studio end while the two versions exchange paint.
    const move = project => {
      const from = project(plan.from), to = project(plan.to);
      if (plan.blend === 'overview') return [from, { ...from, offset: .22, easing: ease }, to];
      if (plan.blend === 'editor') return [{ ...from, easing: ease }, { ...to, offset: .76 }, to];
      return [{ ...from, easing: ease }, to];
    };
    // The flight rests at its destination and only transforms move it, so the
    // compositor paints every frame without layout. The frame scales unevenly
    // when its shape changes; the artwork carries the inverse scale, so it stays
    // in proportion. Both follow the same dense samples and so cannot drift.
    const progress = time => plan.blend === 'overview' ? (time < .22 ? 0 : easeOut((time - .22) / .78))
      : plan.blend === 'editor' ? (time < .76 ? easeOut(time / .76) : 1) : easeOut(time);
    const rest = plan.to.frame, left = canvas.offsetLeft, top = canvas.offsetTop;
    const frames = [], paints = [];
    for (let index = 0; index <= flightSamples; index++) {
      const offset = index / flightSamples, amount = progress(offset), mix = (a, b) => a + (b - a) * amount;
      const width = mix(plan.from.frame.width, rest.width), height = mix(plan.from.frame.height, rest.height);
      const x = width / rest.width, y = height / rest.height, scale = mix(plan.from.paint.scale, plan.to.paint.scale) / baseScale;
      frames.push({ offset, transform: `translate(${mix(plan.from.frame.left, rest.left) - rest.left}px, ${mix(plan.from.frame.top, rest.top) - rest.top}px) scale(${x}, ${y})` });
      paints.push({ offset, transform: `translate(${mix(plan.from.paint.left, plan.to.paint.left) / x - left}px, ${mix(plan.from.paint.top, plan.to.paint.top) / y - top}px) scale(${scale / x}, ${scale / y})` });
    }
    // Safari can paint a frame before or after a compositor animation without
    // applying it. Underneath, the flight therefore always shows the pose of the
    // current end: the tile when it starts, the destination once it lands.
    const pose = index => { node.style.transform = frames[index].transform; canvas.style.transform = paints[index].transform; };
    pose(0);
    const linear = { ...options, easing: 'linear' };
    const animations = [node.animate(frames, linear), canvas.animate(paints, linear)];
    const surfaceStyle = value => ({ backgroundColor: plan.blend === 'overview' && value === plan.from ? 'transparent' : value.background });
    if (surfaceStyle(plan.from).backgroundColor !== surfaceStyle(plan.to).backgroundColor) animations.push(node.animate(move(surfaceStyle), options));
    const mount = value => value.mount || bareMount;
    if (JSON.stringify(mount(plan.from)) !== JSON.stringify(mount(plan.to))) animations.push(canvas.parentElement.animate(move(mount), options));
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
    let current = true;
    const finish = () => {
      if (!current) return;
      current = false;
      pose(flightSamples);
      setLanded(true);
      setPlan(null);
      latest.current.onComplete();
      if (document.activeElement === document.body) hostRef.current?.focus({ preventScroll: true });
    };
    Promise.all(animations.map(animation => animation.finished)).then(finish, () => {});
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', finish);
    addEventListener('resize', finish);
    return () => { current = false; animations.forEach(animation => animation.cancel()); removeEventListener('resize', finish); preference.removeEventListener('change', finish); };
  }, [plan, journey, hostRef, surface, duration]);
  if (!journey || landed) return null;
  const source = journey.source, { model, name } = source;
  const scale = plan?.scale || source.paint.scale;
  return <div className="owner-canvas-journey" ref={surface} aria-hidden="true" inert="" data-direction={journey.direction} data-canvas-id={source.id}
    style={{ opacity: source.fadeIn ? 0 : undefined, ...(plan?.to || source).frame, borderRadius: (plan?.to || source).radius, boxShadow: (plan?.to || source).shadow, transformOrigin: '0 0', background: journey.address && journey.direction === 'overview' ? 'transparent' : source.background }}>
    <CompositionOverviewPreview model={model} name={name} viewport={plan?.to.frame || source.frame}
      mountStyle={source.mount} camera={{ scale, offset: { x: source.paint.left - model.area.left * scale, y: source.paint.top - model.area.top * scale } }} presenting />
  </div>;
}
