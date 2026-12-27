// The pupil in the sign-in drawing looks at the mouse, slowly. On a touch screen
// it stands still and only glances aside now and then. Reduced motion keeps it
// where it is drawn. All sizes are in the drawing's own pixels.
const PUPIL = { x: 68, y: 77 };
const REACH = { left: 13, right: 7, up: 1, down: 6 };
const NEAR = 140;
const SLOWNESS_MS = 260;
const GLANCE_MS = 1100;

// Where the pupil goes, measured from where it is drawn, to look at a point
// measured from the frame's corner. It never leaves the white of the eye.
export function lookAt(x, y) {
  const across = x - PUPIL.x;
  const down = y - PUPIL.y;
  const far = Math.max(NEAR, Math.hypot(across, down));
  return {
    x: across / far * (across < 0 ? REACH.left : REACH.right),
    y: down / far * (down < 0 ? REACH.up : REACH.down),
  };
}

const DRAWINGS = '.profile-sign-in, connect-modal';
const REST = { x: 0, y: 0 };
const pupil = { ...REST };
let followers = 0;
let stop = null;

const show = () => {
  for (const drawing of document.querySelectorAll(DRAWINGS)) {
    drawing.style.setProperty('--eye-x', `${pupil.x.toFixed(2)}px`);
    drawing.style.setProperty('--eye-y', `${pupil.y.toFixed(2)}px`);
  }
};

function start() {
  const watching = new AbortController();
  const { signal } = watching;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let goal = REST;
  let frame = 0;
  let before = 0;
  let timer = 0;

  const move = now => {
    const share = 1 - Math.exp(-Math.min(64, now - before) / SLOWNESS_MS);
    before = now;
    pupil.x += (goal.x - pupil.x) * share;
    pupil.y += (goal.y - pupil.y) * share;
    const there = Math.hypot(goal.x - pupil.x, goal.y - pupil.y) < .05;
    if (there) Object.assign(pupil, goal);
    show();
    frame = there ? 0 : requestAnimationFrame(move);
  };
  const look = point => {
    goal = still.matches ? REST : point;
    if (frame) return;
    before = performance.now();
    frame = requestAnimationFrame(move);
  };

  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const box = document.querySelector('.profile-sign-in__frame')?.getBoundingClientRect() || modalFrame();
    // The drawing is larger on a tall screen (signInFrame.js).
    const scale = box?.height / 584;
    if (box) look(lookAt((event.clientX - box.left) / scale, (event.clientY - box.top) / scale));
  }, { signal, passive: true });
  document.documentElement.addEventListener('pointerleave', () => look(REST), { signal });
  still.addEventListener('change', () => look(REST), { signal });

  const glance = () => {
    timer = setTimeout(() => {
      const angle = Math.random() * Math.PI;
      look(lookAt(PUPIL.x + Math.cos(angle) * NEAR, PUPIL.y + Math.sin(angle) * NEAR));
      timer = setTimeout(() => { look(REST); glance(); }, GLANCE_MS);
    }, 6000 + Math.random() * 6000);
  };
  if (matchMedia('(hover: none)').matches) glance();

  return () => {
    watching.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}

// While signing in the landing makes room for other pages, so the modal's own
// frame has to do then.
const modalFrame = () => document.querySelector('connect-modal')?.shadowRoot?.querySelector('lukso-modal > div')
  ?.assignedSlot?.parentElement.getBoundingClientRect();

// The landing and the modal over it share one eye. Returns what lets go of it.
export function followWithEye() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  followers += 1;
  stop ??= start();
  show();
  let following = true;
  return () => {
    if (!following) return;
    following = false;
    followers -= 1;
    if (followers) return;
    stop?.();
    stop = null;
    Object.assign(pupil, REST);
  };
}
