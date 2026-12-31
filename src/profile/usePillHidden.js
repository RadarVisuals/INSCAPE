import { useEffect, useState } from 'react';
import { pillAfterScroll } from './pillScroll.js';

// Something in the pill is open, or the keyboard is in it.
const IN_USE = '[aria-expanded="true"], :focus-visible';
// These lie over the page and scroll by themselves.
const OVER_THE_PAGE = 'dialog, .work-viewer';

// Every room scrolls in an element of its own; a small list inside one is not it.
const isRoom = (node, page) => node instanceof Element && node.clientHeight > page.clientHeight / 2
  && !node.closest(OVER_THE_PAGE);

// Whether scrolling took the phone's pill out of sight. `pill` is a child of the page.
export default function usePillHidden(pill, active) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const node = pill.current, page = node?.parentElement;
    if (!active || !page) return undefined;
    let room = null, state = null;
    const show = () => {
      state = { hidden: false, turned: room ? room.scrollTop : 0 };
      setHidden(false);
    };
    const follow = ({ target }) => {
      if (node.contains(target) || !isRoom(target, page)) return;
      if (target !== room || node.querySelector(IN_USE)) {
        room = target;
        show();
        return;
      }
      state = pillAfterScroll(state, { top: room.scrollTop, height: room.scrollHeight, room: room.clientHeight });
      setHidden(state.hidden);
    };
    const showForKeyboard = () => { if (node.querySelector(':focus-visible')) show(); };
    page.addEventListener('scroll', follow, { capture: true, passive: true });
    node.addEventListener('focusin', showForKeyboard);
    return () => {
      page.removeEventListener('scroll', follow, { capture: true });
      node.removeEventListener('focusin', showForKeyboard);
      setHidden(false);
    };
  }, [pill, active]);
  return hidden;
}
