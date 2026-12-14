import { useLayoutEffect } from 'react';

// How much of the profile text a tile shows. Level 0 is everything, spread
// over the tile's height; level 1 closes up that extra spacing; levels 2
// and 3 set the whole card a little smaller; each level after that lets go
// of one more detail, least missed first, so a tile gives up a line only
// when that line truly has no room.
export const PROFILE_FIT_LEVELS = 14;

// A wide tile sets the name beside the rest of the text, unless stacking
// keeps more of it. A tile a little wider than square stacks, unless side
// by side keeps more.
const WIDE = 2;
const LANDSCAPE = 1.3;
const arrangements = aspect => {
  if (aspect >= WIDE) return ['row', 'stack'];
  return aspect >= LANDSCAPE ? ['stack', 'row'] : ['stack'];
};

// The arrangement and level that keep the most text in view. `fits(layout, level)` lays the tile out
// that way and says whether everything shown stays inside it.
export function chooseProfileFit(fits, aspect) {
  let best = null;
  for (const layout of arrangements(aspect)) {
    const limit = best ? best.level : PROFILE_FIT_LEVELS;
    for (let level = 0; level < limit; level += 1) {
      if (fits(layout, level)) {
        best = { layout, level };
        break;
      }
    }
  }
  return best || { layout: 'stack', level: PROFILE_FIT_LEVELS - 1 };
}

const overflows = copy => copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1;

// The smallest the name is set to keep its longest word whole.
const NAME_FIT_MIN = .45;

// Sets the name just small enough that no word of it has to break. A word
// too long even at the smallest size may break after all.
function fitName(tile) {
  const name = tile.querySelector('.visitor-copy h2');
  tile.style.removeProperty('--name-fit');
  delete tile.dataset.nameBreak;
  if (!name || name.querySelector('.visitor-wordmark') || !name.clientWidth) return;
  const over = () => name.scrollWidth / name.clientWidth;
  let fit = 1;
  for (let tries = 0; tries < 4 && over() > 1.01 && fit > NAME_FIT_MIN; tries += 1) {
    fit = Math.max(NAME_FIT_MIN, fit / over() * .98);
    tile.style.setProperty('--name-fit', fit.toFixed(3));
  }
  if (over() > 1.01) tile.dataset.nameBreak = '';
}

const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Whether the text, set without the room a corner logo keeps for itself,
// still stays clear of the logo: short last lines often leave it free.
function clearOfLogo(tile) {
  const logo = tile.querySelector('.visitor-logo');
  if (!logo?.offsetWidth) return true;
  const mark = logo.getBoundingClientRect();
  const lines = tile.querySelectorAll('.visitor-copy :is(h2, p, li, dd, dt, a, span):not(:has(*))');
  return ![...lines].some(line => [...line.getClientRects()].some(rect => meets(rect, mark)));
}

// Keeps the tile's data-flow and data-fit at what fits, again whenever the
// tile changes size, its text changes or its fonts arrive. data-fit lists
// every level up to the chosen one: [data-fit~='3'] means "3 or more".
export function useProfileFit(ref, model, settings) {
  useLayoutEffect(() => {
    const tile = ref.current;
    if (!tile) return undefined;
    const fit = () => {
      const copy = tile.querySelector('.visitor-copy');
      if (!copy) return;
      const fits = (layout, level) => {
        tile.dataset.flow = layout;
        tile.dataset.fit = Array.from({ length: level }, (_, index) => index + 1).join(' ');
        delete tile.dataset.logoTight;
        fitName(tile);
        if (!overflows(copy)) return true;
        tile.dataset.logoTight = '';
        return !overflows(copy) && clearOfLogo(tile);
      };
      const chosen = chooseProfileFit(fits, tile.clientWidth / Math.max(1, tile.clientHeight));
      fits(chosen.layout, chosen.level);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(tile);
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
      resize.disconnect();
    };
  }, [ref, model, settings]);
}
