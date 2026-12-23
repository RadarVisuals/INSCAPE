import test from 'node:test';
import assert from 'node:assert/strict';
import { balloonPlace, notesInView, readingTime, regionCamera } from './cameraNotes.js';

const area = { left: 0, top: 0, width: 2000, height: 1000 }, size = { width: 1000, height: 600 };
const door = { id: 'door', note: 'The only door.', view: { left: 900, top: 400, width: 200, height: 200 } };
const figure = { id: 'figure', note: 'He waits.', view: { left: 1000, top: 500, width: 20, height: 20 } };
const silent = { id: 'silent', view: { left: 100, top: 100, width: 200, height: 200 } };
const points = [figure, door, silent];
const at = view => regionCamera(view, size, area);

test('the whole work shows one dot where two details would lie on each other, and none without a note', () => {
  const { here, dots } = notesInView(points, at(area), size, { area });
  assert.equal(here, null);
  assert.deepEqual([...dots.keys()], ['door']);
});

test('coming close to a detail shows its note, however the visitor got there, and the dot inside it', () => {
  for (const chosenId of [null, 'door']) {
    const { here, dots } = notesInView(points, at(door.view), size, { chosenId, area });
    assert.equal(here, 'door');
    assert.deepEqual([...dots.keys()], ['figure']);
  }
  assert.equal(notesInView(points, at(figure.view), size, { area }).here, 'figure');
});

test('on the way to a chosen point its dot is gone and its note not there yet', () => {
  const { here, dots } = notesInView(points, at(area), size, { chosenId: 'door', area });
  assert.equal(here, null);
  assert.equal(dots.has('door'), false);
});

test('a note that covers the whole work does not appear by itself', () => {
  const whole = { id: 'whole', note: 'All of it.', view: area };
  assert.equal(notesInView([whole], at(area), size, { area }).here, null);
  assert.equal(notesInView([whole], at(area), size, { chosenId: 'whole', area }).here, 'whole');
});

test('a longer note takes longer to read', () => {
  assert.equal(readingTime(undefined), 0);
  assert.ok(readingTime('one two three four five six') > readingTime('one two'));
});

test('of two notes placed from the same view, the one nearest to the middle opens by itself', () => {
  const left = { ...door, id: 'left', spot: { left: 920, top: 500 } }, right = { ...door, id: 'right', spot: { left: 1005, top: 500 } };
  const { here, dots } = notesInView([left, right], at(door.view), size, { area });
  assert.equal(here, 'right');
  assert.deepEqual([...dots.keys()], ['left']);
});

test('a balloon stays in sight, above its spot or below it near the top, and keeps pointing at it', () => {
  const balloon = { width: 200, height: 60 }, free = { left: 0, right: size.width, bottom: size.height };
  const middle = balloonPlace({ x: 500, y: 300 }, balloon, free);
  assert.deepEqual([middle.x, middle.above, middle.tail], [400, true, 100]);
  const corner = balloonPlace({ x: 30, y: 20 }, balloon, free);
  assert.deepEqual([corner.x, corner.above, corner.tail], [8, false, 22]);
  assert.equal(balloonPlace({ x: 500, y: 129 }, balloon, free).above, false, 'the back button lies there');
});

test('a balloon keeps clear of open information, and goes when that covers its spot', () => {
  const balloon = { width: 200, height: 60 }, free = { left: 400, right: size.width, bottom: size.height };
  assert.equal(balloonPlace({ x: 430, y: 300 }, balloon, free).x, 408);
  assert.equal(balloonPlace({ x: 390, y: 300 }, balloon, free), null);
  assert.equal(balloonPlace({ x: 500, y: 450 }, balloon, { left: 0, right: size.width, bottom: 400 }), null);
});

test('a visitor who zooms in on a dot at the side of the screen gets its note', () => {
  const near = at(door.view), spot = { left: (size.width * .15 - near.offset.x) / near.scale, top: (size.height / 2 - near.offset.y) / near.scale };
  const far = { left: (size.width * .02 - near.offset.x) / near.scale, top: spot.top };
  const elsewhere = { ...door.view, left: door.view.left + door.view.width * 3 };
  assert.equal(notesInView([{ ...door, view: elsewhere, spot }], near, size, { area }).here, door.id);
  assert.equal(notesInView([{ ...door, view: elsewhere, spot: far }], near, size, { area }).here, null);
});
