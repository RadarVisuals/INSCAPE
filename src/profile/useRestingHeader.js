import { useEffect } from 'react';
import useMediaQuery from '../ui/useMediaQuery.js';

// The three numbers of the resting top bar, in milliseconds.
const WAIT = 3000; // how long the mouse is still before the bar goes
const FADE_OUT = 400;
const FADE_IN = 150;

// How often to look whether what keeps the bar (a menu, a window) is gone.
const LOOK_AGAIN = 250;
const WITH_A_MOUSE = '(min-width: 701px) and (hover: hover) and (pointer: fine)';

// What keeps the bar: the pointer on it, a menu or window that is open, or
// keyboard focus in it. Focus that the page itself placed does not count.
const inUse = (header, byKeyboard) => header.matches(':hover')
  || header.querySelector('[aria-expanded="true"]')
  || document.querySelector('dialog[open], :popover-open, [aria-modal="true"]')
  || (byKeyboard && header.querySelector(':focus-visible'));

// Beside a work or a text the top bar goes away while the mouse is still, and
// returns as soon as it moves (visitorProfile.css). It keeps its place and can
// still be pointed at: a living work in a frame keeps the mouse to itself, but
// moving up to the bar always brings it back. Scrolling alone does not, so it
// stays away while someone reads.
export default function useRestingHeader(header, active) {
  const resting = useMediaQuery(WITH_A_MOUSE) && active;
  useEffect(() => {
    const bar = header.current;
    if (!resting || !bar) return undefined;
    let timer, place, byKeyboard = false;
    const later = (step, delay) => {
      clearTimeout(timer);
      timer = setTimeout(step, delay);
    };
    const fade = duration => bar.style.setProperty('--resting-fade', `${duration}ms`);
    const rest = () => {
      if (inUse(bar, byKeyboard)) { later(stay, LOOK_AGAIN); return; }
      fade(FADE_OUT);
      bar.dataset.resting = '';
    };
    const stay = () => inUse(bar, byKeyboard) ? later(stay, LOOK_AGAIN) : later(rest, WAIT);
    const wake = () => {
      if ('resting' in bar.dataset) {
        fade(FADE_IN);
        delete bar.dataset.resting;
      }
      later(rest, WAIT);
    };
    // Browsers also send a move when the page shifts under a still mouse.
    const move = ({ screenX, screenY }) => {
      const moved = place && (place.x !== screenX || place.y !== screenY);
      place = { x: screenX, y: screenY };
      if (moved) wake();
    };
    const press = () => { byKeyboard = false; wake(); };
    const key = () => { byKeyboard = true; wake(); };
    // Tab from the browser's own bar arrives without a key press on the page.
    const focus = () => { if ('resting' in bar.dataset) byKeyboard = true; wake(); };
    window.addEventListener('pointermove', move, { capture: true, passive: true });
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', key, true);
    bar.addEventListener('focusin', focus);
    later(rest, WAIT);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', key, true);
      bar.removeEventListener('focusin', focus);
      bar.style.removeProperty('--resting-fade');
      delete bar.dataset.resting;
    };
  }, [header, resting]);
}
