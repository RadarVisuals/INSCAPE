import { useLayoutEffect } from 'react';

// How much of the profile text a tile shows. Level 0 is everything; each
// level after that lets go of one more detail, least missed first, so a tile
// gives up a line only when that line truly has no room.
export const PROFILE_FIT_LEVELS = 10;

// The card has two forms. A wide tile sets who the maker is beside what they
// say; every other tile sets it above. Under 400px, half the width is too
// narrow for a name.
const WIDE = 1.3;
const ROOM = 400;
export const profileForm = (width, height) => width >= ROOM && width >= height * WIDE ? 'columns' : 'stack';

// The level that keeps the most text in view. `fits(level)` lays the tile
// out that way and says whether everything shown stays inside it.
export function chooseProfileFit(fits) {
  let level = 0;
  while (level < PROFILE_FIT_LEVELS - 1 && !fits(level)) level += 1;
  return level;
}

const overflows = copy => copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1;

// The smallest the name is set to keep its longest word whole, in pixels.
const NAME_MIN = 13;

// Sets the name just small enough that no word of it has to break. A word
// too long even at the smallest size may break after all.
function fitName(tile) {
  const name = tile.querySelector('.visitor-copy h2');
  tile.style.removeProperty('--name-fit');
  delete tile.dataset.nameBreak;
  if (!name || name.querySelector('.visitor-wordmark') || !name.clientWidth) return;
  const over = () => name.scrollWidth / name.clientWidth;
  const smallest = Math.min(1, NAME_MIN / parseFloat(getComputedStyle(name).fontSize));
  let fit = 1;
  for (let tries = 0; tries < 4 && over() > 1.01 && fit > smallest; tries += 1) {
    fit = Math.max(smallest, fit / over() * .98);
    tile.style.setProperty('--name-fit', fit.toFixed(3));
  }
  if (over() > 1.01) tile.dataset.nameBreak = '';
}

// In the editor the empty texts of a selected card show as faint lines. They
// never take room from what visitors see: each shows only where it still fits.
function showInvites(tile, copy, invites) {
  for (const invite of invites) {
    invite.hidden = false;
    if (overflows(copy)) invite.hidden = true;
  }
  fitName(tile);
}

// Keeps the tile's data-form and data-fit at what fits, again whenever the
// tile changes size, its text changes or its fonts arrive. data-fit lists
// every level up to the chosen one: [data-fit~='3'] means "3 or more".
export function useProfileFit(ref, model, settings) {
  useLayoutEffect(() => {
    const tile = ref.current;
    if (!tile) return undefined;
    const fit = () => {
      const copy = tile.querySelector('.visitor-copy');
      if (!copy) return;
      tile.dataset.form = profileForm(tile.clientWidth, tile.clientHeight);
      const fits = level => {
        tile.dataset.fit = Array.from({ length: level }, (_, index) => index + 1).join(' ');
        fitName(tile);
        return !overflows(copy);
      };
      // Measured as visitors see it, without what only the maker sees.
      const invites = [...copy.querySelectorAll('[data-card-invite]')];
      invites.forEach(invite => { invite.hidden = true; });
      tile.dataset.measuring = '';
      fits(chooseProfileFit(fits));
      delete tile.dataset.measuring;
      if (invites.length) showInvites(tile, copy, invites);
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
