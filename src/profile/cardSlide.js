// A visitor goes through a door of the Profile page, to another door, back, or to
// the same maker's other profile. The works slide away as tiles and the other
// page's works slide into their places. The profile card takes the shape of the
// card on the other profile, and gives way to the menu of a folder. The picture
// of a door travels: from its tile to its work on the page behind it, and into
// that menu while the visitor is elsewhere. The page change itself is
// pageTransition.js; this gives the parts their names and their moves.

const CARD = 'slide-card';
const MENU = 'slide-menu';
const WORDS = 'slide-words';
const FOOT = 'slide-foot';
const HEADER = 'slide-header';
// How long the new page may hold up the slide while its pictures load.
const PICTURE_WAIT = 700;
// Each tile starts `stagger` after the one before it, and the last one at most
// `spread` after the first.
const LEAVE = { duration: 420, stagger: 35, spread: 210, easing: 'cubic-bezier(.6, 0, .8, .4)' };
const ARRIVE = { duration: 600, stagger: 60, spread: 360, easing: 'cubic-bezier(.15, .7, .2, 1)' };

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

const cornersOf = node => getComputedStyle(node.querySelector(':scope > .composition-document-cell') || node).borderRadius;
const nameOf = (page, id) => `slide-door-${page}-${id}`.replace(/[^\w-]/gu, '-');

// A scape shown whole on a tile has cells, works and a card of its own.
const insideTile = node => Boolean(node.parentElement.closest('[data-scape-tile]'));

// Where the whole work lies on the screen, also what its place cuts off of it.
function mediaOf(node) {
  const drawn = node.querySelector('[data-media-share]'), image = node.querySelector('img');
  if (drawn) {
    const { left, top, width, height } = drawn.getBoundingClientRect();
    const [x, y, wide, high] = drawn.dataset.mediaShare.split(' ').map(Number);
    return { left: left + x * width, top: top + y * height, width: wide * width, height: high * height };
  }
  if (!image?.naturalWidth) return null;
  const { left, top, width, height } = image.getBoundingClientRect(), turned = image.dataset.turned !== undefined;
  const [wide, high] = turned ? [image.naturalHeight, image.naturalWidth] : [image.naturalWidth, image.naturalHeight];
  const scale = Math.max(width / wide, height / high);
  const [x, y] = turned ? [.5, .5] : getComputedStyle(image).objectPosition.split(' ').map(share => parseFloat(share) / 100);
  return { left: left + (width - wide * scale) * x, top: top + (height - high * scale) * y, width: wide * scale, height: high * scale };
}

// The flat colour a work stands on. It travels apart from the work, so it can
// turn into the colour of the other place, a pixel within the work's edge so it
// never shows as a line around it; one with a texture stays in the picture.
function groundOf(node) {
  const ground = node.querySelector('[data-door-ground]');
  if (ground) return { node: ground, color: getComputedStyle(ground).backgroundColor };
  const fill = node.querySelector(':scope > .composition-document-cell > .composition-document-cell-surface .shape-fill[data-shape-kind="rectangle"]');
  if (!fill || fill.querySelector('.module-surface-grain') || getComputedStyle(fill.parentElement).filter !== 'none') return null;
  const { color, opacity } = getComputedStyle(fill);
  return { node: fill, color: `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)` };
}

// The pictures of the doors in view, each on the one place it has now: the work
// on the page behind its door, its picture on the card, or the door itself.
function doorPictures(landing, inView) {
  const { page, scape, lead } = landing.dataset, places = new Map();
  const place = (id, node, tile, picture = node) => {
    if (id && node && inView(node) && !places.has(id)) places.set(id, { name: nameOf(page, id), node, tile, media: mediaOf(picture), drawn: box(picture.querySelector('[data-media-share], img') || picture),
      painted: !picture.querySelector('[data-svg-paint]:not([data-svg-paint="ready"])') });
  };
  // Not on another slide of its cell.
  const work = scape && lead && [...landing.querySelectorAll(`[data-layer-id="${lead}"], [data-work="${lead}"]`)]
    .find(node => !insideTile(node) && !node.closest('[inert]'));
  if (work) place(scape, work.closest('[data-cell-group]') || work, true, work);
  for (const node of landing.querySelectorAll('[data-card-door]')) if (!insideTile(node)) place(node.dataset.cardDoor, node, false);
  if (!scape) for (const node of landing.querySelectorAll('[data-door]')) {
    const cell = node.closest('[data-cell-group]');
    if (!cell || insideTile(cell)) continue;
    const front = node.querySelector('.composition-door-edge ~ .composition-door-front');
    place(node.dataset.door, front || cell, true, node);
  }
  return [...places.values()];
}

// Studio's Preview lies over the page it was opened from.
const pageShown = () => document.querySelector('.studio-visitor-preview') || document;

// Names the card, the tiles and the doors on the page now shown, and says how
// each tile leaves it. The card can be out of view on a phone; null without a page.
function namePage(prefix, leaves = false) {
  const page = pageShown(), landing = page.querySelector('.visitor-landing');
  if (!landing) return null;
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const inView = node => overlaps(box(node), view);
  const cells = [...landing.querySelectorAll('[data-cell-group]')].filter(cell => !insideTile(cell) && inView(cell));
  // In a folder the menu above the works stands in for the card. It is no card:
  // the two give way to each other, each in its own place.
  const menu = landing.querySelector('.folder-menu');
  const card = menu ? inView(menu) && menu
    : cells.find(cell => [...cell.querySelectorAll('.composition-profile-card[data-tile="profile"]')].some(node => !insideTile(node)));
  const named = [], grounds = [];
  const name = (node, value) => {
    if (!node) return;
    node.style.viewTransitionName = value;
    named.push(node);
  };
  const cardBox = card && box(card);
  name(card, menu ? MENU : CARD);
  // Taken apart from the card, its words keep their size while the card
  // itself stretches into the other card's shape.
  if (card) {
    name(card.querySelector(':is(.persona-swipe, .visitor-profile-body, .visitor-card-back)'), WORDS);
    name(card.querySelector('.profile-card-foot'), FOOT);
  }
  name(page.querySelector('.visitor-header, .studio-visitor-bar'), HEADER);
  const out = node => wayOut(box(node), cardBox, view);
  const doors = doorPictures(landing, inView).map(door => {
    name(door.node, door.name);
    const ground = groundOf(door.node);
    if (ground) grounds.push(ground.node);
    return { ...door, ...(door.tile && out(door.node)), box: box(door.node), corners: cornersOf(door.node), ground: ground?.color };
  });
  const tiles = cells.filter(cell => !named.some(node => cell.contains(node))).map((cell, index) => {
    name(cell, `${prefix}-${index}`);
    return { name: `${prefix}-${index}`, ...out(cell) };
  });
  // What does not travel along: a name of its own keeps a part out of the picture
  // around it. On the page that leaves nothing is hidden, as it stays on the
  // screen as last painted until the other one is in; there the words and the
  // edges of a door fade out in their place. On the page that arrives they fade
  // in once the work is there.
  const labels = [...landing.querySelectorAll('.composition-door-edge, .composition-door-name')];
  const apart = (nodes, kind) => nodes.map((node, index) => {
    name(node, `${prefix}-${kind}-${index}`);
    return `${prefix}-${kind}-${index}`;
  });
  const still = apart(grounds, 'ground');
  const fading = leaves ? apart(labels, 'label') : [];
  if (!leaves) labels.forEach(node => { node.dataset.travelling = ''; });
  return { tiles, doors, still, fading, corners: card ? cornersOf(card) : '0px',
    clear: () => {
      named.forEach(node => node.style.removeProperty('view-transition-name'));
      labels.forEach(node => { delete node.dataset.travelling; });
    } };
}

const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
const pictures = page => Promise.allSettled([...page.querySelectorAll('.visitor-landing [data-cell-group] img')].map(image => image.decode()));
// A work drawn in an SVG says itself when it is in. The page stands still
// meanwhile, so this looks with a timer.
async function drawings(page) {
  const until = performance.now() + PICTURE_WAIT;
  while (page.querySelector('.visitor-landing [data-cell-group] [data-media-state="loading"]') && performance.now() < until) await wait(30);
}

const RULE = ':root:active-view-transition-type(card-slide)::view-transition';
// A picture that moves without its other place takes its own ground along.
const onGround = ({ ground, corners }) => ground ? `background: ${ground}; border-radius: ${corners};` : '';
// Each tile's way in or out as a CSS animation, which the browser itself ends
// with the page change. Script animations on these snapshots outlive a change
// that is cut short, and could crash the browser tab.
const tileRule = (state, { name, x, y, delay, ...tile }, keyframes, { duration, easing }) =>
  `${RULE}-${state}(${name}) { ${onGround(tile)} --slide-x: ${x}px; --slide-y: ${y}px;
    animation: ${keyframes} ${duration}ms ${delay}ms ${easing} both; }`;

const travel = ({ x, y }) => Math.abs(x + y);
const sameWay = (a, b) => Math.sign(a.x) === Math.sign(b.x) && Math.sign(a.y) === Math.sign(b.y);

// When and how far each tile slides, so that none slides under another. The new
// page fills from its middle to its edges, once the old one has emptied from its
// edges to its middle. Tiles that go the same way go equally far, so one never
// catches up with the one before it.
export function slideOrder(leaving, arriving) {
  const timed = (tiles, { stagger, spread }, start) => tiles.map((tile, index) => {
    const far = Math.max(...tiles.filter(other => sameWay(tile, other)).map(travel)) / travel(tile);
    return { ...tile, x: tile.x * far, y: tile.y * far, delay: Math.round(start + index * Math.min(stagger, spread / (tiles.length - 1 || 1))) };
  });
  const out = timed(leaving.toSorted((a, b) => travel(a) - travel(b)), LEAVE, 0);
  const emptied = out.length ? out.at(-1).delay + LEAVE.duration : 0;
  return { leaving: out, arriving: timed(arriving.toSorted((a, b) => travel(b) - travel(a)), ARRIVE, emptied) };
}

const TRAVEL = '560ms 120ms cubic-bezier(.65, 0, .2, 1) both';
const widthOf = ({ box, media }) => media?.width || box.right - box.left;

// Where the drawing of one page must lie in the travelling box while that box is
// at `place`, for its work to lie exactly where the work of `place` does.
export function drawingAt(drawing, place) {
  const wide = place.media.width / drawing.media.width, high = place.media.height / drawing.media.height;
  return { left: place.media.left - place.box.left - (drawing.media.left - drawing.box.left) * wide,
    top: place.media.top - place.box.top - (drawing.media.top - drawing.box.top) * high,
    width: (drawing.box.right - drawing.box.left) * wide, height: (drawing.box.bottom - drawing.box.top) * high };
}

// Whether the drawing of `from`, brought to the place of `to`, covers that place.
function covers(from, to) {
  if (!from.media || !to.media) return false;
  const scale = widthOf(to) / widthOf(from);
  const left = to.media.left + (from.drawn.left - from.media.left) * scale, right = to.media.left + (from.drawn.right - from.media.left) * scale;
  const top = to.media.top + (from.drawn.top - from.media.top) * scale, bottom = to.media.top + (from.drawn.bottom - from.media.top) * scale;
  return left <= to.box.left + 1 && right >= to.box.right - 1 && top <= to.box.top + 1 && bottom >= to.box.bottom - 1;
}

// Then it can travel alone: what its page showed more of the work is cut off
// gradually by the travelling box. Drawn more than twice as large it would show
// unsharp.
export const fills = (from, to) => widthOf(to) / widthOf(from) <= 2 && covers(from, to);

// How far a movement timed as TRAVEL is at `time`, both from 0 to 1.
function travelled(time) {
  const curve = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0, high = 1;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (curve(.65, .2, middle) < time) low = middle; else high = middle;
  }
  return curve(0, 1, low);
}

const SIDES = ['left', 'top', 'right', 'bottom'];
const mix = (a, b, share) => Object.fromEntries(SIDES.map(side => [side, a[side] + (b[side] - a[side]) * share]));
const sides = ({ left, top, width, height }) => ({ left, top, right: left + width, bottom: top + height });
const fillsItsBox = ({ box, drawn }) => !drawn || SIDES.every(side => side === 'left' || side === 'top' ? drawn[side] <= box[side] + 1 : drawn[side] >= box[side] - 1);

// Two crops of a work laid on each other show an outline with steps. This closes
// the travelling box to what both show halfway, and opens it again: at every
// moment one of the two fills it. As steps of [time, insets]; null when one of
// them fills it all the way.
export function closing(from, to) {
  if (!from.media || !to.media || !fillsItsBox(from) || !fillsItsBox(to) || covers(from, to) || covers(to, from)) return null;
  const room = place => ({ left: 0, top: 0, right: place.box.right - place.box.left, bottom: place.box.bottom - place.box.top });
  const halfway = drawing => mix(sides(drawingAt(drawing, from)), sides(drawingAt(drawing, to)), .5);
  const old = halfway(from), arriving = halfway(to), middle = mix(room(from), room(to), .5);
  const shared = { left: Math.max(old.left, arriving.left, 0), top: Math.max(old.top, arriving.top, 0),
    right: Math.min(old.right, arriving.right, middle.right), bottom: Math.min(old.bottom, arriving.bottom, middle.bottom) };
  return Array.from({ length: 21 }, (_, step) => {
    const share = travelled(step / 20), whole = mix(room(from), room(to), share);
    const shown = share < .5 ? mix(room(from), shared, share * 2) : mix(shared, room(to), share * 2 - 1);
    return [step / 20, { top: shown.top, right: whole.right - shown.right, bottom: whole.bottom - shown.bottom, left: shown.left }];
  });
}
function closingRules(from, to) {
  const steps = closing(from, to);
  if (!steps) return { keyframes: '', animation: '' };
  const frames = steps.map(([time, { top, right, bottom, left }]) =>
    `${time * 100}% { clip-path: inset(${[top, right, bottom, left].map(size => `${size.toFixed(2)}px`).join(' ')}); }`);
  return { keyframes: `@keyframes ${from.name}-closing { ${frames.join(' ')} }`, animation: `, ${from.name}-closing 560ms 120ms linear both` };
}

// In a cell with room around its work the other drawing would show beside it: it
// comes or goes on the way.
const BESIDE = '200ms 260ms';

// The box a work travels in, with the two drawings of it. The places can cut the
// work differently, so the drawings lie on each other all the way and it shows
// once. The larger drawing shows nearly all the way, so it is sharp wherever it
// is large. The one that leaves travels alone until the end when it fills the
// other place too; else a smaller one stays beneath the larger one that arrives.
function travelRules(from, to) {
  const aligned = from.media && to.media;
  const moves = state => aligned ? `${from.name}-${state} ${TRAVEL}` : 'none';
  const at = place => Object.entries(place).map(([side, size]) => `${side}: ${size}px;`).join(' ');
  const drawing = (state, door) => aligned ? `@keyframes ${from.name}-${state} {
      from { ${at(drawingAt(door, from))} } to { ${at(drawingAt(door, to))} } }
    ${RULE}-${state}(${from.name}) { inset: auto; object-fit: fill; animation: ${moves(state)}; }`
    : `${RULE}-${state}(${from.name}) { width: 100%; height: 100%; object-fit: cover; }`;
  const alone = fills(from, to), grows = widthOf(to) > widthOf(from);
  const fades = alone || grows
    ? `${RULE}-new(${from.name}) { z-index: 1; animation: ${moves('new')}, slide-fade-in ${alone || !to.painted ? '180ms 400ms' : '180ms 60ms'} ease both; }
    ${RULE}-old(${from.name}) { animation: ${moves('old')}, slide-fade-out ${alone || fillsItsBox(to) ? '120ms 560ms' : BESIDE} ease both; }`
    : `${RULE}-old(${from.name}) { z-index: 1; animation: ${moves('old')}, slide-fade-out 200ms 460ms ease both; }
    ${fillsItsBox(from) ? '' : `${RULE}-new(${from.name}) { animation: ${moves('new')}, slide-fade-in ${BESIDE} ease both; }`}`;
  const { keyframes, animation } = closingRules(from, to);
  return `${keyframes}
    @keyframes ${from.name}-ground { from { background-color: ${from.ground || 'transparent'}; } to { background-color: ${to.ground || 'transparent'}; } }
    ${RULE}-group(${from.name}) { z-index: 3; animation-duration: 560ms; animation-delay: 120ms;
      animation-timing-function: cubic-bezier(.65, 0, .2, 1); animation-fill-mode: both; }
    ${RULE}-image-pair(${from.name}) { --corners-from: ${from.corners}; --corners-to: ${to.corners};
      overflow: clip; padding: 1px; background-clip: content-box; animation: slide-corners 560ms 120ms ease both, ${from.name}-ground ${TRAVEL}${animation}; }
    ${drawing('old', from)}
    ${drawing('new', to)}
    ${fades}`;
}
const fadeRule = (state, { name, ...door }) => `${RULE}-group(${name}) { z-index: 3; }
  ${RULE}-${state}(${name}) { ${onGround(door)} animation: ${state === 'old' ? 'slide-fade-out 200ms 60ms' : 'slide-fade-in 280ms 380ms'} ease both; }`;

// How everything on both pages moves, as one style sheet.
export function slideRules(before, after) {
  const partner = (doors, door) => doors.find(item => item.name === door.name);
  const alone = (doors, others) => doors.filter(door => !partner(others, door));
  const left = alone(before.doors, after.doors), arrived = alone(after.doors, before.doors);
  const tiles = (page, doors) => [...page.tiles, ...doors.filter(door => door.tile)];
  const { leaving, arriving } = slideOrder(tiles(before, left), tiles(after, arrived));
  return [
    // Not `display: none`: Chromium can crash the tab on a snapshot without a box.
    ...[...before.still, ...after.still].map(name => `${RULE}-group(${name}) { visibility: hidden; }`),
    ...before.fading.map(name => `${RULE}-group(${name}) { z-index: 3; }
      ${RULE}-old(${name}) { animation: slide-fade-out 150ms ease both; }`),
    ...leaving.map(tile => tileRule('old', tile, 'slide-tile-leave', LEAVE)),
    ...arriving.map(tile => tileRule('new', tile, 'slide-tile-arrive', ARRIVE)),
    ...before.doors.filter(door => partner(after.doors, door)).map(door => travelRules(door, partner(after.doors, door))),
    ...left.filter(door => !door.tile).map(door => fadeRule('old', door)),
    ...arrived.filter(door => !door.tile).map(door => fadeRule('new', door)),
    // The box rounds its corners as soon as the other card starts to show.
    `${RULE}-image-pair(${CARD}) { --corners-from: ${before.corners}; --corners-to: ${after.corners}; }`,
  ].join('\n');
}

// Prepares a slide from the page now shown, or null when it cannot slide.
export function startCardSlide() {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const before = namePage('slide-from', true);
  if (!before) return null;
  let after = null;
  let ended = false;
  const moves = document.createElement('style');
  return {
    // The other page is laid out: once its pictures are in, name its tiles.
    async arrived() {
      before.clear();
      await Promise.race([Promise.all([pictures(pageShown()), drawings(pageShown())]), wait(PICTURE_WAIT)]);
      if (ended) return;
      after = namePage('slide-to');
      moves.textContent = slideRules(before, after || { tiles: [], doors: [], still: [], corners: before.corners });
      document.head.append(moves);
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
