import { normalizeProfileAddress } from '../../library/config.js';
import { confirmedLinksOf } from './confirmedLinks.js';

// Going to the same maker's other profile: their card stays and takes the
// shape of the other card, while the works around it slide away as tiles and
// the other profile's works slide into their places. The page change itself
// is pageTransition.js; this gives the tiles their names and their moves.

const CARD = 'persona-card';
const WORDS = 'persona-words';
const FOOT = 'persona-foot';
const HEADER = 'persona-header';
// How long the new page may hold up the slide while its pictures load.
const PICTURE_WAIT = 700;
const LEAVE = { duration: 480, stagger: 50, easing: 'cubic-bezier(.6, 0, .8, .4)' };
const ARRIVE = { duration: 640, delay: 290, stagger: 80, easing: 'cubic-bezier(.15, .7, .2, 1)' };

export function areLinkedProfiles(from, to) {
  return confirmedLinksOf(from).includes(normalizeProfileAddress(to));
}

const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

// How far a tile travels to be out of view: the shortest way that does not
// cross the card. Boxes have left, top, right and bottom.
export function wayOut(tile, card, view) {
  const ways = [
    { x: view.left - tile.right, y: 0, swept: { ...tile, left: view.left } },
    { x: view.right - tile.left, y: 0, swept: { ...tile, right: view.right } },
    { x: 0, y: view.top - tile.bottom, swept: { ...tile, top: view.top } },
    { x: 0, y: view.bottom - tile.top, swept: { ...tile, bottom: view.bottom } },
  ].sort((a, b) => Math.abs(a.x + a.y) - Math.abs(b.x + b.y));
  const { x, y } = ways.find(way => !card || !overlaps(way.swept, card)) || ways[0];
  return { x, y };
}

const box = element => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
};

// Names the card and the tiles on the page now shown, and says how each tile
// leaves it. Null where there is no Profile page with a profile card in view.
function nameTiles(prefix) {
  // Studio's Preview lies over the page it was opened from.
  const page = document.querySelector('.studio-visitor-preview') || document;
  const landing = page.querySelector('.visitor-landing');
  if (!landing) return null;
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  // Of a page with several pages only the one on show takes part.
  const shown = landing.querySelector('.page-stage-page[data-current]') || landing;
  const cells = [...shown.querySelectorAll('[data-cell-group]')].filter(cell => overlaps(box(cell), view));
  const card = cells.find(cell => cell.querySelector('.composition-profile-card[data-tile="profile"]'));
  if (!card) return null;
  const cardBox = box(card);
  card.style.viewTransitionName = CARD;
  // Taken apart from the card, its words keep their size while the card
  // itself stretches into the other card's shape.
  const words = card.querySelector(':is(.persona-swipe, .visitor-profile-body, .visitor-card-back)');
  const foot = card.querySelector('.profile-card-foot');
  if (words) words.style.viewTransitionName = WORDS;
  if (foot) foot.style.viewTransitionName = FOOT;
  const header = page.querySelector('.visitor-header, .studio-visitor-bar');
  if (header) header.style.viewTransitionName = HEADER;
  const tiles = cells.filter(cell => cell !== card).map((cell, index) => {
    const name = `${prefix}-${index}`;
    cell.style.viewTransitionName = name;
    return { name, ...wayOut(box(cell), cardBox, view) };
  });
  return {
    landing,
    tiles,
    corners: getComputedStyle(card.querySelector('.composition-document-cell')).borderRadius,
    clear() {
      for (const node of [header, words, foot, ...cells]) node?.style.removeProperty('view-transition-name');
    },
  };
}

const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
const pictures = landing => Promise.allSettled([...landing.querySelectorAll('[data-cell-group] img')].map(image => image.decode()));

// Each tile's way in or out as a CSS animation, which the browser itself ends
// with the page change. Script animations on these snapshots outlive a change
// that is cut short, and could crash the browser tab.
const tileRule = (state, { name, x, y }, index, keyframes, { duration, delay = 0, stagger, easing }) =>
  `:root:active-view-transition-type(persona-slide)::view-transition-${state}(${name}) { --slide-x: ${x}px; --slide-y: ${y}px;
    animation: ${keyframes} ${duration}ms ${delay + index * stagger}ms ${easing} both; }`;

// Prepares a slide from the page now shown, or null when it cannot slide.
export function startPersonaSlide() {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const before = nameTiles('persona-from');
  if (!before) return null;
  let after = null;
  let ended = false;
  const moves = document.createElement('style');
  return {
    // The other page is laid out: name its tiles, once their pictures are in.
    async arrived() {
      before.clear();
      if (ended) return;
      after = nameTiles('persona-to');
      moves.textContent = [
        ...before.tiles.map((tile, index) => tileRule('old', tile, index, 'persona-tile-leave', LEAVE)),
        ...(after?.tiles || []).map((tile, index) => tileRule('new', tile, index, 'persona-tile-arrive', ARRIVE)),
        // The box rounds its corners as soon as the other card starts to show.
        `:root { --persona-corners-from: ${before.corners}; --persona-corners-to: ${(after || before).corners}; }`,
      ].join('\n');
      document.head.append(moves);
      if (after) await Promise.race([pictures(after.landing), wait(PICTURE_WAIT)]);
    },
    // Finished, or cut short by the next page change, which may name the same
    // tiles again right away.
    end() {
      if (ended) return;
      ended = true;
      before.clear();
      after?.clear();
      moves.remove();
    },
  };
}
