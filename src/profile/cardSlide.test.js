import test from 'node:test';
import assert from 'node:assert/strict';
import { closing, drawingAt, fills, slideOrder, slideRules, wayOut } from './cardSlide.js';
import { areLinkedProfiles, rememberConfirmedLinks } from './linkedProfiles/confirmedLinks.js';

const view = { left: 0, top: 0, right: 1400, bottom: 900 };
const card = { left: 30, top: 660, right: 490, bottom: 860 };

test('a tile leaves by the shortest way out of view', () => {
  const portrait = { left: 30, top: 80, right: 490, bottom: 660 };
  assert.deepEqual(wayOut(portrait, card, view), { x: -490, y: 0 });
});

test('a tile never crosses the card on its way out', () => {
  const beside = { left: 490, top: 80, right: 800, bottom: 860 };
  // Left is shortest, but the card is there.
  assert.deepEqual(wayOut(beside, card, view), { x: 0, y: 820 });
});

test('a page fills from its middle to its edges, once the other one is empty', () => {
  const edge = { name: 'edge', x: -300, y: 0 }, middle = { name: 'middle', x: -700, y: 0 }, below = { name: 'below', x: 0, y: 400 };
  const { leaving, arriving } = slideOrder([middle, edge, below], [edge, below, middle]);
  assert.deepEqual(leaving.map(tile => tile.name), ['edge', 'below', 'middle']);
  assert.deepEqual(arriving.map(tile => tile.name), ['middle', 'below', 'edge']);
  // The same way, equally far.
  assert.deepEqual(arriving.map(tile => [tile.x, tile.y]), [[-700, 0], [0, 400], [-700, 0]]);
  assert.ok(arriving[0].delay > leaving.at(-1).delay);
  assert.ok(arriving[0].delay < arriving[1].delay && arriving[1].delay < arriving[2].delay);
  assert.equal(slideOrder([], [edge]).arriving[0].delay, 0);
});

test('only confirmed links count as the same maker', () => {
  const own = `0x${'a'.repeat(40)}`, other = `0x${'b'.repeat(40)}`;
  assert.equal(areLinkedProfiles(own, other), false);
  rememberConfirmedLinks(own, [other]);
  assert.equal(areLinkedProfiles(own, other.toUpperCase().replace('0X', '0x')), true);
});

test('a door travels when both pages show it, and leaves or fades when only one does', () => {
  const door = (name, tile, size) => ({ name, tile, corners: '4px', x: 10, y: 0,
    box: { left: 0, top: 0, right: size, bottom: size }, media: null, painted: true });
  const page = doors => ({ tiles: [], still: [], fading: [], doors, corners: '4px' });
  const rules = slideRules(page([door('both', true, 900), door('gone', true, 400)]), page([door('both', false, 90), door('new', false, 90)]));
  assert.match(rules, /-group\(both\)[^}]*560ms/);
  assert.match(rules, /-old\(gone\)[^}]*slide-tile-leave/);
  assert.match(rules, /-new\(new\)[^}]*slide-fade-in/);
  assert.doesNotMatch(rules, /slide-tile-(leave|arrive)[^}]*both\(/);
});

test('a work that its door cuts differently lies on itself all the way', () => {
  // Whole and small in a large cell, and covering a wide tile.
  const onPage = { box: { left: 200, top: 50, right: 700, bottom: 850 }, media: { left: 200, top: 50, width: 300, height: 300 } };
  const onDoor = { box: { left: 600, top: 100, right: 1200, bottom: 500 }, media: { left: 600, top: 0, width: 600, height: 600 } };
  for (const place of [onPage, onDoor]) for (const drawing of [onPage, onDoor]) {
    const at = drawingAt(drawing, place), wide = at.width / (drawing.box.right - drawing.box.left);
    assert.equal(place.box.left + at.left + (drawing.media.left - drawing.box.left) * wide, place.media.left);
    assert.equal(place.box.top + at.top + (drawing.media.top - drawing.box.top) * wide, place.media.top);
    assert.equal(drawing.media.width * wide, place.media.width);
  }
  assert.deepEqual(drawingAt(onDoor, onDoor), { left: 0, top: 0, width: 600, height: 400 });
});

test('a whole work fills the door that crops it, and the cropped one does not fill its page', () => {
  const whole = { box: { left: 0, top: 0, right: 400, bottom: 600 }, drawn: { left: 0, top: 100, right: 400, bottom: 500 },
    media: { left: 0, top: 100, width: 400, height: 400 } };
  const cropped = { box: { left: 500, top: 100, right: 1000, bottom: 400 }, drawn: { left: 500, top: 100, right: 1000, bottom: 400 },
    media: { left: 500, top: 0, width: 500, height: 500 } };
  assert.equal(fills(whole, cropped), true);
  assert.equal(fills(cropped, whole), false);
  // Too small to show large.
  assert.equal(fills({ ...whole, media: { ...whole.media, width: 200 } }, cropped), false);
});

test('two crops of a work never show an outline with steps', () => {
  const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
  const place = (frame, media) => ({ box: frame, drawn: frame, media });
  const tall = place(box(0, 0, 300, 600), { left: -150, top: 0, width: 600, height: 600 });
  const wide = place(box(700, 100, 800, 400), { left: 700, top: -100, width: 800, height: 800 });
  const steps = closing(tall, wide);
  assert.deepEqual(steps[0], [0, { top: 0, right: 0, bottom: 0, left: 0 }]);
  for (const inset of Object.values(steps.at(-1)[1])) assert.ok(Math.abs(inset) < .01);
  const [, middle] = steps.find(([time]) => time >= .35);
  for (const inset of Object.values(middle)) assert.ok(inset > 0);
  // A drawing that shows the work whole fills a cropped place all the way.
  const whole = place(box(300, 0, 900, 600), { left: 300, top: 0, width: 600, height: 600 });
  const small = place(box(0, 0, 150, 200), { left: -25, top: 0, width: 200, height: 200 });
  for (const crop of [tall, small]) for (const [from, to] of [[whole, crop], [crop, whole]]) assert.equal(closing(from, to), null);
  // A work that leaves room around it in its cell keeps the cell in view.
  assert.equal(closing({ ...tall, drawn: box(0, 0, 300, 300) }, wide), null);
});

test('the colour a work stands on turns into that of its other place, and goes along when there is none', () => {
  const door = (name, ground) => ({ name, tile: true, corners: '4px', x: 10, y: 0, ground,
    box: { left: 0, top: 0, right: 90, bottom: 90 }, media: null, painted: true });
  const page = doors => ({ tiles: [], still: [], fading: [], doors, corners: '4px' });
  const rules = slideRules(page([door('both', 'gold'), door('gone', 'red')]), page([door('both')]));
  assert.match(rules, /both-ground \{ from \{ background-color: gold; \} to \{ background-color: transparent; \}/);
  assert.match(rules, /-image-pair\(both\)[^}]*both-ground 560ms 120ms/);
  assert.match(rules, /-old\(gone\)[^}]*background: red/);
});
