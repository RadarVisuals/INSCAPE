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
const ROUND = { duration: 200, delay: 120, easing: 'ease' };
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
  const landing = document.querySelector('.visitor-landing');
  if (!landing) return null;
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const cells = [...landing.querySelectorAll('[data-cell-group]')].filter(cell => overlaps(box(cell), view));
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
  const header = document.querySelector('.visitor-header');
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

function move(name, state, frames, timing) {
  document.documentElement.animate(frames, { fill: 'both', ...timing, pseudoElement: `::view-transition-${state}(${name})` });
}

// Prepares a slide from the page now shown, or null when it cannot slide.
export function startPersonaSlide() {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const before = nameTiles('persona-from');
  if (!before) return null;
  let after = null;
  return {
    // The other page is laid out: name its tiles, once their pictures are in.
    async arrived() {
      before.clear();
      after = nameTiles('persona-to');
      if (after) await Promise.race([pictures(after.landing), wait(PICTURE_WAIT)]);
    },
    play() {
      // The box rounds its corners as soon as the other card starts to show.
      if (after) move(CARD, 'group', [{ borderRadius: before.corners }, { borderRadius: after.corners }], ROUND);
      const still = { transform: 'none' };
      const away = tile => ({ transform: `translate(${tile.x}px, ${tile.y}px)` });
      before.tiles.forEach((tile, index) => move(tile.name, 'old', [still, away(tile)],
        { duration: LEAVE.duration, delay: index * LEAVE.stagger, easing: LEAVE.easing }));
      after?.tiles.forEach((tile, index) => move(tile.name, 'new', [away(tile), still],
        { duration: ARRIVE.duration, delay: ARRIVE.delay + index * ARRIVE.stagger, easing: ARRIVE.easing }));
    },
    end() {
      before.clear();
      after?.clear();
    },
  };
}
