import { flushSync } from 'react-dom';

// Through a door on a phone. The other page is there at once, and nothing waits
// for its pictures. A folder opens from the tile that was pressed; the way back
// fades in.
export function stepThroughDoor(commit, scape) {
  const door = scape && document.querySelector(`.visitor-landing [data-goes-to="${CSS.escape(scape)}"]`)?.getBoundingClientRect();
  flushSync(commit);
  const page = document.querySelector('.visitor-landing .composition-document-viewport');
  if (!page || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!door) {
    page.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    return;
  }
  const { left, top } = page.getBoundingClientRect();
  const transformOrigin = `${door.left + door.width / 2 - left}px ${door.top + door.height / 2 - top}px`;
  page.animate([{ opacity: 0, transform: 'scale(.94)', transformOrigin }, { opacity: 1, transform: 'none', transformOrigin }],
    { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}
