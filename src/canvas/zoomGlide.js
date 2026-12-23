// A stepped wheel, a button or a key asks for a jump in scale. The picture
// follows it as one movement: every frame it covers a fixed part of what is
// left, counted in log scale so that in and out feel equally fast. Each new
// step only adds to what is left.
const EASE_MS = 60; // 90% of the way in about 140 ms.
const NEARLY_THERE = .0008;

// The part of `left` to cover in a frame that took `elapsed` ms. Two short
// frames cover exactly as much as one long frame.
export const glideStep = (left, elapsed) => Math.abs(left) < NEARLY_THERE ? left : left * (1 - Math.exp(-elapsed / EASE_MS));

// What is left after a new step. Turning around starts from where the picture
// is; the ends of the range (`min` and `max` as factors) are approached gently.
export function glideTarget(left, factor, { min = 0, max = Infinity } = {}) {
  const amount = Math.log(factor), wanted = left * amount < 0 ? amount : left + amount;
  return Math.max(Math.min(0, Math.log(min)), Math.min(Math.max(0, Math.log(max)), wanted));
}

export function createZoomGlide(apply, reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let left = 0, frame = 0, before = null, anchor;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; left = 0; before = null; };
  const tick = time => {
    const step = glideStep(left, Math.min(100, before === null ? 1000 / 60 : Math.max(1, time - before)));
    before = time;
    left -= step;
    frame = left ? requestAnimationFrame(tick) : 0;
    if (!left) before = null;
    apply(Math.exp(step), anchor);
  };
  return {
    stop,
    push(factor, point, range) {
      anchor = point;
      left = glideTarget(left, factor, range);
      if (!left) { stop(); return; }
      if (reduced()) { const whole = Math.exp(left); stop(); apply(whole, anchor); return; }
      frame ||= requestAnimationFrame(tick);
    },
  };
}
