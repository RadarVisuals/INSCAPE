import { seamOverlap } from '../studio/composition/compositionPaintLayout.js';

const samples = 24;

// cubic-bezier(.4, 0, .2, 1), solved for x so the samples follow the curve.
export function easeJourney(time) {
  const curve = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0, high = 1;
  for (let step = 0; step < 20; step++) { const middle = (low + high) / 2; if (curve(middle, .4, .2) < time) low = middle; else high = middle; }
  return curve((low + high) / 2, 0, 1);
}

// The travel of a work between two places. A place is a `frame` on the screen,
// the part of the work painted in it (`paint`: left, top and scale, in the
// frame) and the frame's corner `radius`. The moving node rests at `rest` with
// the work painted in it at `base`; only transforms move it, so the compositor
// paints every frame without layout. The frame scales unevenly when its shape
// changes; the work carries the inverse scale, so it stays in proportion. Both
// follow the same dense samples and so cannot drift.
export function journeyFrames({ from, to, rest, base }) {
  const frames = [], paints = [], corners = [], seams = [];
  for (let index = 0; index <= samples; index++) {
    const offset = index / samples, amount = easeJourney(offset), mix = (a, b) => a + (b - a) * amount;
    const x = mix(from.frame.width, to.frame.width) / rest.width, y = mix(from.frame.height, to.frame.height) / rest.height;
    const scale = mix(from.paint.scale, to.paint.scale) / base.scale, radius = mix(from.radius || 0, to.radius || 0);
    frames.push({ offset, transform: `translate(${mix(from.frame.left, to.frame.left) - rest.left}px, ${mix(from.frame.top, to.frame.top) - rest.top}px) scale(${x}, ${y})` });
    paints.push({ offset, transform: `translate(${mix(from.paint.left, to.paint.left) / x - base.left}px, ${mix(from.paint.top, to.paint.top) / y - base.top}px) scale(${scale / x}, ${scale / y})` });
    corners.push({ offset, borderRadius: `${radius / x}px / ${radius / y}px` });
  }
  // Held until the next sample, so each keeps enough for the smaller of the two.
  for (let index = 0; index <= samples; index++) {
    const scales = [index, Math.min(samples, index + 1)].map(at => from.paint.scale + (to.paint.scale - from.paint.scale) * easeJourney(at / samples));
    seams.push({ offset: index / samples, easing: 'steps(1, end)', '--seam-overlap': String(seamOverlap(Math.min(...scales) / base.scale)) });
  }
  return { frames, paints, corners, seams };
}

// The travelling frame as a part of the screen, `bounds`, for a layer that
// stays still while the frame passes under it.
export function journeyClips({ from, to, bounds }) {
  const right = bounds.left + bounds.width, bottom = bounds.top + bounds.height;
  return Array.from({ length: samples + 1 }, (_, index) => {
    const offset = index / samples, amount = easeJourney(offset), mix = (a, b) => a + (b - a) * amount;
    const at = edge => mix(edge(from.frame), edge(to.frame));
    return { offset, clipPath: `inset(${at(f => f.top) - bounds.top}px ${right - at(f => f.left + f.width)}px ${bottom - at(f => f.top + f.height)}px ${at(f => f.left) - bounds.left}px round ${mix(from.radius || 0, to.radius || 0)}px)` };
  });
}
