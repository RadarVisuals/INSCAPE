// The focus ring is for people who find their way with the keyboard. Browsers
// also show it when code moves the focus after any key, such as a shortcut, so
// this marks the page only while someone moves the focus by keyboard. The rule
// in index.css hides every ring without the mark.
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
const ARROW_LISTS = '[role=menu],[role=toolbar],[role=tablist],[role=listbox],[role=radiogroup],[role=slider],.space-toolbar__popup';

export function movesFocusByKeyboard({ key, ctrlKey, altKey, metaKey, target }) {
  if (ctrlKey || altKey || metaKey) return false;
  return key === 'Tab' || ARROWS.includes(key) && Boolean(target?.closest?.(ARROW_LISTS));
}

export const usesKeyboardFocus = () => document.documentElement.hasAttribute('data-keyboard-focus');

export function trackKeyboardFocus() {
  const root = document.documentElement;
  // On the window and in capture: menus and tools stop these events.
  window.addEventListener('keydown', event => {
    if (movesFocusByKeyboard(event)) root.setAttribute('data-keyboard-focus', '');
  }, true);
  window.addEventListener('pointerdown', () => root.removeAttribute('data-keyboard-focus'), true);
}
