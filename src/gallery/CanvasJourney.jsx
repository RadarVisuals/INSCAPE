import { useLayoutEffect, useRef, useState } from 'react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import { CANVAS_GROUND } from './workPlaces.js';
import { journeyClips, journeyFrames } from './journeyFrames.js';

export const JOURNEY_MS = 340;
// How many frames a place may take to settle before the work simply appears.
const PATIENCE = 120;

// The grain of the work's tile stays on the work from its first to its last
// frame. It hands over between two still layers with the same grain in the same
// place: one cut to the work, one over the whole viewer (`grains`, in that
// order). What one gives up the other takes on, so together they stay even.
function playGrain([upon, around], { from, to }, homeward) {
  if (!upon) return [];
  const options = { duration: JOURNEY_MS, fill: 'both' }, full = upon.style.opacity;
  const swap = { ...options, easing: 'ease', direction: homeward ? 'reverse' : 'normal' };
  return [upon.animate(journeyClips({ from, to, bounds: upon.getBoundingClientRect() }), options),
    upon.animate({ opacity: [full, 0] }, swap), around.animate({ opacity: [0, full] }, swap)];
}

function play(node, canvas, { from, to, rest, base }, grainMoves, finish) {
  const options = { duration: JOURNEY_MS, fill: 'both' }, linear = { ...options, easing: 'linear' };
  const { frames, paints, corners, seams } = journeyFrames({ from, to, rest, base });
  // Safari can paint a frame before or after a compositor animation without
  // applying it. Underneath, the flight therefore always shows the pose of the
  // current end: the tile when it starts, the destination once it lands.
  const pose = index => { node.style.transform = frames.at(index).transform; canvas.style.transform = paints.at(index).transform; };
  node.style.transformOrigin = canvas.style.transformOrigin = '0 0';
  pose(0);
  const animations = [node.animate(frames, linear), canvas.animate(paints, linear), canvas.animate(seams, linear)];
  if (from.radius || to.radius) animations.push(node.animate(corners, linear));
  const ground = from.ground && to.ground && from.ground !== to.ground && canvas.querySelector(CANVAS_GROUND);
  if (ground) animations.push(ground.animate([{ backgroundColor: from.ground, easing: 'cubic-bezier(.4,0,.2,1)' }, { backgroundColor: to.ground }], options));
  animations.push(...grainMoves);
  let current = true;
  const land = () => { if (current) { current = false; pose(-1); finish(); } };
  Promise.all(animations.map(animation => animation.finished)).then(land, () => {});
  addEventListener('resize', land);
  return () => {
    current = false;
    removeEventListener('resize', land);
    animations.forEach(animation => animation.cancel());
    // A living work is moved itself, and stays.
    node.style.transform = canvas.style.transform = '';
  };
}

// Flies a work between the place it came from and the viewer. A copy travels,
// painted from `source`; a living work (`live` gives its frame) travels itself.
// `resolve` gives both places, null while one is not settled, or false when
// there is no place to go.
export default function CanvasJourney({ source, live, resolve, grains, homeward = false, onDepart, onLand }) {
  const [plan, setPlan] = useState(null);
  // Once the copy has landed it is never painted again at its starting place.
  // Safari can render a frame between the end of the motion and the parent
  // removing this copy; that frame used to flash the small tile.
  const [landed, setLanded] = useState(false);
  const surface = useRef(null);
  const latest = useRef(null); latest.current = { live, resolve, grains, homeward, onDepart, onLand };
  useLayoutEffect(() => {
    let frame = 0, attempts = 0;
    const prepare = () => {
      const places = latest.current.resolve();
      if (places) setPlan({ ...places, scale: Math.max(places.from.paint.scale, places.to.paint.scale) });
      else if (places === false || ++attempts > PATIENCE) latest.current.onLand(false);
      else frame = requestAnimationFrame(prepare);
    };
    prepare();
    return () => cancelAnimationFrame(frame);
  }, []);
  useLayoutEffect(() => {
    if (!plan) return undefined;
    const own = latest.current.live?.(), node = own || surface.current, canvas = node.querySelector('.composition-overview-canvas');
    const rest = own ? node.getBoundingClientRect() : plan.to.frame;
    const world = Number(canvas.dataset.worldWidth);
    const styled = name => parseFloat(canvas.style[name]) || 0;
    const base = { scale: styled('width') / world, left: styled('left'), top: styled('top') };
    latest.current.onDepart?.();
    return play(node, canvas, { ...plan, rest, base }, playGrain(latest.current.grains(), plan, latest.current.homeward), () => { setLanded(true); latest.current.onLand(true); });
  }, [plan]);
  if (live || landed) return null;
  const { model, name, paint } = source, scale = plan?.scale || paint.scale, { frame, radius } = plan?.to || source;
  return <div className="work-journey" ref={surface} aria-hidden="true" inert=""
    style={{ ...frame, borderRadius: radius }}>
    <CompositionOverviewPreview model={model} name={name} viewport={frame}
      camera={{ scale, offset: { x: paint.left - model.area.left * scale, y: paint.top - model.area.top * scale } }} presenting />
  </div>;
}
