import { useEffect, useRef } from 'react';
import { createPageWheel, scrollsItself } from './pageWheel.js';

// Keys that belong to what has the focus: a swiping cell or card, a field, a menu.
const OWN_KEYS = '[data-swipe-key], .persona-swipe, input, textarea, select, [contenteditable="true"], [role="slider"], [role="menu"], iframe';
const OWN_SWIPES = '[data-swipe-key], .persona-swipe, input, textarea, select, [role="slider"]';
const SWIPE = 48; // Pixels a finger travels before it turns the page.
const KEYS = { ArrowRight: 'next', PageDown: 'next', ArrowLeft: 'previous', PageUp: 'previous', ArrowDown: 'down', ArrowUp: 'up' };

const somethingInFront = () => document.querySelector('dialog[open]') !== null;

// Turning pages with the keyboard, the wheel, a trackpad or a finger. Going on,
// in whichever direction, is always the next page, so nothing is skipped.
export default function usePageInput(stage, route, go, enabled) {
  const latest = useRef(null);
  latest.current = { route, go };
  useEffect(() => {
    if (!enabled) return undefined;
    const turn = direction => latest.current.go(latest.current.route[direction]);
    const key = event => {
      const direction = KEYS[event.key];
      if (!direction || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || event.target.closest?.(OWN_KEYS) || somethingInFront()) return;
      event.preventDefault();
      turn(direction);
    };
    const node = stage.current, read = createPageWheel();
    const wheel = event => {
      if (event.ctrlKey || event.metaKey || somethingInFront() || scrollsItself(event.target, node, event)) return;
      event.preventDefault(); // A sideways stroke would leave the page for the previous site.
      const direction = read(event);
      if (direction) turn(direction > 0 ? 'next' : 'previous');
    };
    let finger = null;
    const down = event => {
      finger = event.pointerType === 'touch' && event.isPrimary && !event.target.closest(OWN_SWIPES)
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };
    const up = event => {
      if (event.pointerId !== finger?.id) return;
      const x = finger.x - event.clientX, y = finger.y - event.clientY;
      const travelled = Math.abs(x) > Math.abs(y) ? x : y;
      finger = null;
      if (Math.abs(travelled) >= SWIPE && !somethingInFront()) turn(travelled > 0 ? 'next' : 'previous');
    };
    const cancel = () => { finger = null; };
    window.addEventListener('keydown', key);
    node.addEventListener('wheel', wheel, { passive: false });
    const touches = { pointerdown: down, pointerup: up, pointercancel: cancel };
    for (const [type, listener] of Object.entries(touches)) node.addEventListener(type, listener);
    return () => {
      window.removeEventListener('keydown', key);
      node.removeEventListener('wheel', wheel);
      for (const [type, listener] of Object.entries(touches)) node.removeEventListener(type, listener);
    };
  }, [stage, enabled]);
}
