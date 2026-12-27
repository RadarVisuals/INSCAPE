import { drawEyeIcon } from './eyeDrawing.js';
import { alertAt, LOOK_AROUND_SECONDS, STILL_ALERT } from './eyeMotion.js';

const EYE = '/assets/brand/inscape-eye.svg';
const SIZE = 32;

// The icon at rest: Inscape's eye, or the logo of the maker whose page is open.
let resting = EYE;
let stopMotion = null;
let alerted = false;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function show(url) {
  const icon = document.querySelector('link[rel="icon"]');
  if (!icon) return;
  if (url === EYE) icon.type = 'image/svg+xml';
  else icon.removeAttribute('type');
  icon.href = url;
}

function createPainter() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  let shown = '';
  return state => {
    const next = JSON.stringify(state);
    if (next === shown) return;
    shown = next;
    drawEyeIcon(context, SIZE, state);
    show(canvas.toDataURL());
  };
}

function rest() {
  stopMotion?.();
  stopMotion = null;
  alerted = false;
  show(resting);
}

function lookAround() {
  const paint = createPainter();
  const start = performance.now();
  const clock = new Worker(new URL('./clockWorker.js', import.meta.url), { type: 'module' });
  stopMotion = () => clock.terminate();
  clock.onmessage = () => {
    const seconds = (performance.now() - start) / 1000;
    if (!document.hidden && seconds >= LOOK_AROUND_SECONDS) rest();
    else paint(alertAt(seconds));
  };
}

export function restTabIconAs(url) {
  resting = url || EYE;
  if (!alerted) show(resting);
}

// The eye looks around, with rings, until the tab is opened. In an open tab it
// does that once.
export function alertTabIcon() {
  if (alerted) return;
  alerted = true;
  if (!calm()) {
    lookAround();
    return;
  }
  createPainter()(STILL_ALERT);
  if (!document.hidden) setTimeout(rest, LOOK_AROUND_SECONDS * 1000);
}

export function startTabIcon() {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && alerted) rest();
  });
  // To see it on localhost without a real notification: open with ?tab-alert.
  // It starts after five seconds, time to go to another tab.
  const asked = new URLSearchParams(window.location.search);
  if (import.meta.env.DEV && asked.has('tab-alert')) setTimeout(alertTabIcon, 5000);
}
