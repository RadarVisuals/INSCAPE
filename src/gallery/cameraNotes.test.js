import test from 'node:test';
import assert from 'node:assert/strict';
import { notesInView, readingTime, regionCamera } from './cameraNotes.js';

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
