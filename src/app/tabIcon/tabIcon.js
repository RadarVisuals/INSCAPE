import { drawEyeIcon } from './eyeDrawing.js';
import { alertAt, glanceAt, GLANCE_SECONDS, LOOK_AROUND_SECONDS, STILL_ALERT } from './eyeMotion.js';

const EYE = '/assets/brand/inscape-eye.svg';
const SIZE = 32;
const MINUTE = 60_000;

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

// Plays `stateAt(seconds)` until `isOver(seconds)`.
function play(stateAt, isOver) {
  stopMotion?.();
  const paint = createPainter();
  const start = performance.now();
  const clock = new Worker(new URL('./clockWorker.js', import.meta.url), { type: 'module' });
  stopMotion = () => clock.terminate();
  clock.onmessage = () => {
    const seconds = (performance.now() - start) / 1000;
    if (isOver(seconds)) rest();
    else paint(stateAt(seconds));
  };
}

export function restTabIconAs(url) {
  resting = url || EYE;
  if (!stopMotion && !alerted) show(resting);
}

// The eye looks around, with rings, until the tab is opened. In an open tab it
// does that once.
export function alertTabIcon() {
  if (alerted) return;
  alerted = true;
  const seen = seconds => !document.hidden && seconds >= LOOK_AROUND_SECONDS;
  if (!calm()) play(alertAt, seen);
  else {
    stopMotion?.();
    stopMotion = null;
    createPainter()(STILL_ALERT);
    if (!document.hidden) setTimeout(rest, LOOK_AROUND_SECONDS * 1000);
  }
}

// Every 8 to 20 minutes the eye glances around for a moment, for no reason.
function glanceSometimes() {
  setTimeout(() => {
    if (!stopMotion && !alerted && resting === EYE && !calm()) {
      play(glanceAt, seconds => seconds >= GLANCE_SECONDS);
    }
    glanceSometimes();
  }, (8 + Math.random() * 12) * MINUTE);
}

export function startTabIcon() {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && alerted) rest();
  });
  glanceSometimes();
  // To see it on localhost without a real notification: open with ?tab-alert or
  // ?tab-glance. It starts after five seconds, time to go to another tab.
  if (!import.meta.env.DEV) return;
  const asked = new URLSearchParams(window.location.search);
  if (asked.has('tab-alert')) setTimeout(alertTabIcon, 5000);
  if (asked.has('tab-glance')) setTimeout(() => play(glanceAt, seconds => seconds >= GLANCE_SECONDS), 5000);
}
