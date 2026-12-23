// A step of a wheel, a button or a key asks for a jump. The picture follows it
// as one movement: it speeds up and slows down gently, and a new step only adds
// to what is left, so a turning wheel shows no separate steps.
export const EASE_MS = 70; // 90% of the way in about 270 ms.

// What is left to cover, and the speed at which that happens (per ms), after
// `elapsed` ms. Two short frames cover exactly as much as one long frame.
export function glideStep(left, speed, elapsed, ease = EASE_MS) {
  const bend = left / ease - speed, fade = Math.exp(-elapsed / ease), rest = left + bend * elapsed;
  return [rest * fade, (rest / ease - bend) * fade];
}

// What is left after a new step. Turning around starts from where the picture
// is; the ends of the range (`min` and `max` as factors) are approached gently.
export function glideTarget(left, factor, { min = 0, max = Infinity } = {}) {
  const amount = Math.log(factor), wanted = left * amount < 0 ? amount : left + amount;
  return Math.max(Math.min(0, Math.log(min)), Math.min(Math.max(0, Math.log(max)), wanted));
}

// Never so fast that the picture would shoot past its end, or still move the
// other way after turning around.
const keepSpeed = (speed, left, ease) => left > 0 ? Math.max(0, Math.min(speed, left / ease)) : Math.min(0, Math.max(speed, left / ease));

// Follows several amounts at once. `apply` receives what to add this frame, and
// whether that was the last of it.
function createGlide(apply, nearly, reduced) {
  let left = [], speed = [], frame = 0, before = null, ease = EASE_MS;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; left = []; speed = []; before = null; };
  const tick = time => {
    const elapsed = Math.min(100, before === null ? 1000 / 60 : Math.max(1, time - before)), steps = [];
    before = time;
    left.forEach((amount, index) => {
      const [rest, next] = glideStep(amount, speed[index], elapsed, ease), done = Math.abs(rest) < nearly;
      steps[index] = done ? amount : amount - rest;
      left[index] = done ? 0 : rest;
      speed[index] = done ? 0 : next;
    });
    const last = !left.some(Boolean);
    if (last) stop(); else frame = requestAnimationFrame(tick);
    apply(steps, last);
  };
  return {
    stop,
    moving: () => frame !== 0,
    left: index => left[index] || 0,
    push(next, nextEase = EASE_MS) {
      if (!next.some(Boolean)) { stop(); return; }
      if (!nextEase || reduced()) { stop(); apply(next, true); return; }
      ease = nextEase;
      speed = next.map((amount, index) => keepSpeed(speed[index] || 0, amount, ease));
      left = next;
      frame ||= requestAnimationFrame(tick);
    },
  };
}

const lessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createZoomGlide(apply, reduced = lessMotion) {
  let anchor;
  const glide = createGlide(([step], last) => apply(Math.exp(step), anchor, last), .0002, reduced);
  return {
    stop: glide.stop, moving: glide.moving,
    push(factor, point, range, ease) {
      anchor = point;
      glide.push([glideTarget(glide.left(0), factor, range)], ease);
    },
  };
}

export function createPanGlide(apply, reduced = lessMotion) {
  const glide = createGlide(([x, y], last) => apply({ x, y }, last), .3, reduced);
  const add = (left, amount) => left * amount < 0 ? amount : left + amount;
  return { stop: glide.stop, moving: glide.moving, push: ({ x, y }, ease) => glide.push([add(glide.left(0), x), add(glide.left(1), y)], ease) };
}
