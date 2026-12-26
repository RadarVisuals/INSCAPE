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
// never take room from what visitors see: each shows only where it still fits
// while the tile is measured, so beside what visitors see.
function showInvites(tile, copy, invites) {
  for (const invite of invites) {
    invite.hidden = false;
    if (overflows(copy) || !invite.getClientRects().length) invite.hidden = true;
  }
  fitName(tile);
}

// While the maker types, marks what visitors do not see for want of room: a
// text or logo that was let go, and the lines cut off the text being typed.
// Runs while the tile is measured, so as visitors see it.
function markUnseen(tile, copy) {
  for (const node of copy.querySelectorAll('[data-unseen], [data-cut]')) {
    delete node.dataset.unseen;
    delete node.dataset.cut;
  }
  const typing = copy.querySelector('[data-card-active]');
  if (!typing) return;
  for (const node of copy.querySelectorAll('[data-card-field]:not([data-card-invite])')) {
    const hiddenByMaker = tile.hasAttribute(`data-hide-${node.dataset.cardField}`);
    if (!hiddenByMaker && !node.getClientRects().length) node.dataset.unseen = '';
  }
  const lines = typing.querySelector('p') || typing;
  if (typing.dataset.unseen === undefined && lines.scrollHeight > lines.clientHeight + 1) {
    typing.dataset.cut = '';
    typing.style.setProperty('--seen', `${lines.clientHeight}px`);
  }
}

// What scrolls while the maker types: one of the two columns, so the other one
// stays in place, or else the whole text.
const typingScroller = (tile, copy) => (tile.dataset.form === 'columns'
  && [...copy.children].find(column => column.querySelector('[data-card-active]'))) || copy;

// Scrolls just far enough to show the line the maker types on.
function showCaret(copy, scroller) {
  const input = copy.querySelector('[data-card-active] textarea');
  const text = copy.querySelector('[data-card-active] .card-typing-copy')?.firstChild;
  if (!input || !text) return;
  const range = document.createRange();
  range.setStart(text, Math.max(0, Math.min(input.selectionEnd, text.length) - 1));
  range.setEnd(text, Math.min(range.startOffset + 1, text.length));
  const line = range.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const scale = view.height / scroller.offsetHeight;
  const bottom = copy.getBoundingClientRect().top + copy.clientHeight * scale;
  if (line.bottom > bottom) scroller.scrollTop += (line.bottom - bottom) / scale;
  else if (line.top < view.top) scroller.scrollTop -= (view.top - line.top) / scale;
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
      const scrolled = typingScroller(tile, copy).scrollTop;
      // Measured as visitors see it, without what only the maker sees.
      const invites = [...copy.querySelectorAll('[data-card-invite]')];
      invites.forEach(invite => { invite.hidden = true; });
      tile.dataset.measuring = '';
      fits(chooseProfileFit(fits));
      markUnseen(tile, copy);
      if (invites.length) showInvites(tile, copy, invites);
      delete tile.dataset.measuring;
      const scroller = typingScroller(tile, copy);
      scroller.scrollTop = scrolled;
      showCaret(copy, scroller);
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
