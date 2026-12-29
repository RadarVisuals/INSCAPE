// Stepping to the previous or next work in the Gallery. The artwork viewport
// is snapshotted on its own (view-transition type `gallery-step`, name
// `gallery-artwork`) and its old and new pictures are driven here, so the
// settings from the tuning panel apply at once. See compositionIndex.css.

export const GALLERY_STEP_TYPE = 'gallery-step';
const VIEWPORT = '.composition-explorer-viewport';
const PLATE = '.composition-overview-canvas';
const FRAME_PAD = 24 / 1600;

function typedViewTransitions() {
  return Boolean(document.startViewTransition && globalThis.ViewTransition?.prototype
    && 'types' in ViewTransition.prototype);
}

// The plate (the bento's own canvas) in the coordinates of `relative`.
export function plateRect(root, relative) {
  const plate = root?.querySelector(`${VIEWPORT} ${PLATE}`);
  if (!plate || !relative) return null;
  const a = plate.getBoundingClientRect(), b = relative.getBoundingClientRect();
  if (!a.width || !a.height) return null;
  return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
}

export function boxGeometry(plate, depth) {
  const pad = plate.width * FRAME_PAD;
  const outer = { left: plate.left - pad, top: plate.top - pad, width: plate.width + pad * 2, height: plate.height + pad * 2 };
  const cx = plate.left + plate.width / 2, cy = plate.top + plate.height / 2;
  const inner = { left: cx - plate.width * depth / 2, top: cy - plate.height * depth / 2,
    width: plate.width * depth, height: plate.height * depth };
  const corners = rect => [[rect.left, rect.top], [rect.left + rect.width, rect.top],
    [rect.left + rect.width, rect.top + rect.height], [rect.left, rect.top + rect.height]];
  const o = corners(outer), i = corners(inner);
  // Each wall runs from an outer edge in to the matching inner edge.
  const walls = [0, 1, 2, 3].map(side => {
    const next = (side + 1) % 4;
    const points = [o[side], o[next], i[next], i[side]];
    const from = side === 0 ? [cx, outer.top] : side === 1 ? [outer.left + outer.width, cy]
      : side === 2 ? [cx, outer.top + outer.height] : [outer.left, cy];
    const to = side === 0 ? [cx, inner.top] : side === 1 ? [inner.left + inner.width, cy]
      : side === 2 ? [cx, inner.top + inner.height] : [inner.left, cy];
    return { points: points.map(point => point.join(',')).join(' '), from, to };
  });
  const edges = o.map((corner, index) => [corner, i[index]]);
  return { outer, inner, walls, edges };
}

function origin(plate) {
  return plate ? `${plate.left + plate.width / 2}px ${plate.top + plate.height / 2}px` : '50% 50%';
}

function snapshotAnimations(tuning, direction, oldPlate, newPlate) {
  const D = tuning.duration, depth = tuning.depth;
  if (tuning.mode === 'slide') {
    const away = `translateX(${-direction * 30}%) scale(.94)`, from = `translateX(${direction * 30}%) scale(.94)`;
    return {
      old: [[{ transform: 'none', opacity: 1 }, { transform: away, opacity: 0 }],
        { duration: D * .6, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }],
      new: [[{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { delay: D * .12, duration: D * .6, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }],
    };
  }
  if (tuning.mode === 'fade') {
    return {
      old: [[{ opacity: 1 }, { opacity: 0 }], { duration: D * .5, easing: 'ease', fill: 'both' }],
      new: [[{ opacity: 0 }, { opacity: 1 }], { duration: D * .5, easing: 'ease', fill: 'both' }],
    };
  }
  const leave = D * .48, enter = leave * .7;
  const oldOrigin = origin(oldPlate), newOrigin = origin(newPlate);
  const near = depth + (1 - depth) * .15;
  return {
    old: [[
      { transformOrigin: oldOrigin, transform: 'scale(1)', filter: 'brightness(1)', opacity: 1 },
      { transformOrigin: oldOrigin, transform: `scale(${depth})`, filter: 'brightness(.25)', opacity: .85, offset: .75 },
      { transformOrigin: oldOrigin, transform: `scale(${depth})`, filter: 'brightness(0)', opacity: 0 },
    ], { duration: leave, easing: 'cubic-bezier(.5,0,.75,.3)', fill: 'both' }],
    new: [[
      { transformOrigin: newOrigin, transform: `scale(${depth})`, filter: 'brightness(0)', opacity: 0 },
      { transformOrigin: newOrigin, transform: `scale(${near})`, filter: 'brightness(.3)', opacity: 1, offset: .25 },
      { transformOrigin: newOrigin, transform: 'scale(1)', filter: 'brightness(1)', opacity: 1 },
    ], { delay: enter, duration: D - enter, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }],
  };
}

// Runs one step. `update` must change the DOM synchronously (flushSync).
// A step while another runs finishes the running one first: steps never queue.
export function createGalleryStepper() {
  let running = null;
  const finish = () => {
    const current = running;
    running = null;
    current?.cancel();
  };
  const step = ({ root, direction, tuning, update, box }) => {
    finish();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!typedViewTransitions()) {
      update();
      if (reduced && !document.startViewTransition) return;
      const artwork = root?.querySelector(`${VIEWPORT} > .composition-overview-preview`);
      const fade = artwork?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
      running = { cancel: () => fade?.finish() };
      return;
    }
    const settings = reduced ? { ...tuning, mode: 'fade', duration: 500 } : tuning;
    const boxed = settings.mode === 'box' && tuning.boxVisibility === 'during';
    const oldPlate = plateRect(root, root?.querySelector(VIEWPORT));
    if (boxed) box?.prepare();
    const transition = document.startViewTransition({ types: [GALLERY_STEP_TYPE], update });
    let boxAnimation = null;
    const ticket = { cancel: () => { transition.skipTransition(); boxAnimation?.cancel(); box?.settle(); } };
    running = ticket;
    transition.ready.then(() => {
      if (running !== ticket) return;
      const newPlate = plateRect(root, root?.querySelector(VIEWPORT));
      const frames = snapshotAnimations(settings, direction, oldPlate, newPlate);
      const element = document.documentElement;
      element.animate(frames.old[0], { ...frames.old[1], pseudoElement: '::view-transition-old(gallery-artwork)' });
      element.animate(frames.new[0], { ...frames.new[1], pseudoElement: '::view-transition-new(gallery-artwork)' });
      if (boxed) boxAnimation = box?.play(settings.duration);
    }).catch(() => {});
    transition.finished.finally(() => {
      if (running !== ticket) return;
      running = null;
      // The box stays until its own fade has run out.
      if (boxAnimation) boxAnimation.finished.then(() => box?.settle(), () => {});
      else box?.settle();
    }).catch(() => {});
  };
  return { step, finish };
}
