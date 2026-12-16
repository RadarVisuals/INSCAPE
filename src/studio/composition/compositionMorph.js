import { createContext, useContext } from 'react';

// A scape's page shown in the visitor's room. Cells there stand at a depth,
// shift with the pointer, can take the visitor elsewhere, and morph between
// pages: then the page's cells and layers render as Motion elements from
// `morph`. Outside a room (the editor, galleries) there is no context and
// cells stay plain elements.
export const CompositionRoom = createContext(null);
export const useCompositionRoom = () => useContext(CompositionRoom);

// The back wall is the page drawn this much smaller about its centre.
export const ROOM_DEPTH = 0.58;
const MORPH_EASE = [0.6, 0, 0.2, 1];
const ENTER_STAGGER = 0.04;

// A cell at depth z (0 front, 1 back wall) shrinks toward the room's centre
// and darkens.
export function cellDepth(frame, page, z = 0) {
  const scale = 1 - z * (1 - ROOM_DEPTH), x = frame.left + frame.width / 2, y = frame.top + frame.height / 2;
  return { scale, x: (page.width / 2 - x) * (1 - scale), y: (page.height / 2 - y) * (1 - scale), shade: 0.6 * z, z };
}

// Cells on both pages move and resize; cells only on the old page sink back
// and darken; cells only on the new page rise once the move is well under
// way, all of them done when the move is.
export function compositionMorph({ m, AnimatePresence, key, duration, entering }) {
  const move = { duration, ease: MORPH_EASE }, sink = { duration: duration * 0.45, ease: 'easeIn' };
  return {
    m, AnimatePresence, key, entering,
    layout: { layout: move },
    cell: {
      enter: ({ depth }) => ({ scale: depth.scale * 0.9, x: depth.x, y: depth.y, opacity: 0 }),
      rest: ({ order, depth }) => ({ scale: depth.scale, x: depth.x, y: depth.y, opacity: 1,
        transition: order == null ? move : { delay: duration * 0.35 + Math.min(order, 5) * ENTER_STAGGER, duration: duration * 0.45, ease: MORPH_EASE } }),
      exit: ({ depth }) => ({ scale: depth.scale * 0.82, opacity: 0, transition: sink }),
    },
    shade: {
      enter: ({ depth }) => ({ opacity: depth.shade }),
      rest: ({ depth }) => ({ opacity: depth.shade, transition: move }),
      exit: ({ depth }) => ({ opacity: Math.max(0.6, depth.shade), transition: sink }),
    },
  };
}
