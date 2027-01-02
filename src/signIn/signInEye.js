import { VALLEY } from './signInFrame.js';

// The iris in the sign-in drawing looks at the mouse, slowly. On a touch screen
// it stands still and only glances aside now and then. Reduced motion keeps it
// where it is drawn. All sizes are in the drawing's own pixels.
const IRIS = { x: 34, y: -25.4 };
// How far it moves at most, so that it stays within the white.
const REACH = { x: 11, y: 7 };
const NEAR = 300;
const SLOWNESS_MS = 260;
const GLANCE_MS = 1100;

// Where the iris goes, measured from where it is drawn, to look at a point
// measured from the middle of the valley.
export function lookAt(x, y) {
  const across = x - IRIS.x;
  const down = y - IRIS.y;
  const far = Math.max(NEAR, Math.hypot(across, down));
  return { x: across / far * REACH.x, y: down / far * REACH.y };
}

const DRAWINGS = '.profile-sign-in, connect-modal';
const REST = { x: 0, y: 0 };
const iris = { ...REST };
let followers = 0;
let stop = null;

const show = () => {
  for (const drawing of document.querySelectorAll(DRAWINGS)) {
    drawing.style.setProperty('--eye-x', `${iris.x.toFixed(2)}px`);
    drawing.style.setProperty('--eye-y', `${iris.y.toFixed(2)}px`);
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
    iris.x += (goal.x - iris.x) * share;
    iris.y += (goal.y - iris.y) * share;
    const there = Math.hypot(goal.x - iris.x, goal.y - iris.y) < .05;
    if (there) Object.assign(iris, goal);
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
    if (box) look(lookAt(event.clientX - box.left - box.width / 2, event.clientY - box.top - VALLEY));
  }, { signal, passive: true });
  document.documentElement.addEventListener('pointerleave', () => look(REST), { signal });
  still.addEventListener('change', () => look(REST), { signal });

  const glance = () => {
    timer = setTimeout(() => {
      const angle = Math.random() * Math.PI;
      look(lookAt(IRIS.x + Math.cos(angle) * NEAR, IRIS.y + Math.sin(angle) * NEAR));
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
    Object.assign(iris, REST);
  };
}
