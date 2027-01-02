// The wall behind signing in: one slowly flowing cloth, which never starts again
// while the landing and LUKSO's modal follow each other. The landing holds it, or the
// page itself while the modal is open without a landing under it.
import { buildCells } from './signInCells.js';

const FADE_MS = 200;
const holders = [];
let wall = null;

// Apart from the first load, and fetched ahead by the Welcome page. Without it, or
// without WebGL, the wall is a still gradient (startveil.css).
export const loadCloth = () => import('./signInCloth.js');

function build() {
  const element = document.createElement('div');
  element.className = 'sign-in-wall';
  element.setAttribute('aria-hidden', 'true');
  const canvas = element.appendChild(document.createElement('canvas'));
  element.append(buildCells());
  const built = { element, holder: null, gone: false, stop: null };
  loadCloth().then(({ startCloth, layGrain }) => {
    if (built.gone) return;
    void layGrain();
    built.stop = startCloth(canvas);
    element.toggleAttribute('data-moving', true);
  }).catch(error => console.warn('The wall stays still:', error));
  return built;
}

function hang() {
  if (holders.includes(wall?.holder)) return;
  if (!holders.length) {
    if (!wall) return;
    wall.gone = true;
    wall.element.remove();
    wall.stop?.();
    wall = null;
    return;
  }
  const fresh = !wall;
  wall ??= build();
  [wall.holder] = holders;
  wall.holder.element.append(wall.element);
  // Over another page it comes with the modal, which fades in as well.
  if (fresh && wall.holder.element === document.body) wall.element.animate?.({ opacity: [0, 1] }, FADE_MS);
}

// Returns what lets go of it. The wall waits a moment for a next holder.
export function holdWall(element) {
  if (!element) return () => {};
  const holder = { element };
  holders.push(holder);
  hang();
  return () => {
    const place = holders.indexOf(holder);
    if (place < 0) return;
    holders.splice(place, 1);
    if (holders.length) hang();
    else setTimeout(hang);
  };
}
