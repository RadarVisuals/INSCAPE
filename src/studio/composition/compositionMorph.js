import { createContext, useContext } from 'react';

// While a scape's room morphs from one page to the next, the page's cells and
// layers render as Motion elements from this context. Without it (the editor,
// galleries, a fading room) they stay plain elements.
export const CompositionMorph = createContext(null);
export const useCompositionMorph = () => useContext(CompositionMorph);

export const MORPH_EASE = [0.6, 0, 0.2, 1];
const ENTER_STAGGER = 0.04;

// Cells on both pages move and resize; cells only on the old page sink back
// and darken; cells only on the new page rise once the move is well under way.
export function compositionMorph({ m, AnimatePresence, key, duration, entering }) {
  return {
    m, AnimatePresence, key, entering,
    layout: { layout: { duration, ease: MORPH_EASE } },
    cell: {
      enter: { scale: 0.9, opacity: 0 },
      rest: order => ({ scale: 1, opacity: 1, transition: { delay: duration * 0.4 + order * ENTER_STAGGER, duration: duration * 0.5, ease: MORPH_EASE } }),
      exit: { scale: 0.82, opacity: 0, transition: { duration: duration * 0.45, ease: 'easeIn' } },
    },
    shade: {
      enter: { opacity: 0 }, rest: { opacity: 0 },
      exit: { opacity: 0.6, transition: { duration: duration * 0.45, ease: 'easeIn' } },
    },
  };
}
