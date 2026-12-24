import test from 'node:test';
import assert from 'node:assert/strict';
import { memberShows, positionsShowing } from './cellSlides.js';

test('only the works on the slide showing are on screen, and strips paint their own images', () => {
  const cell = { id: 'shape:a', members: ['image:1', 'image:2', 'text:1'], slides: [['image:2']] };
  const showing = (value, positions) => value.members.filter(id => memberShows(value, id, positions));
  assert.deepEqual(showing(cell, {}), ['image:1', 'text:1']);
  assert.deepEqual(showing(cell, { 'shape:a': 1 }), ['image:2']);
  assert.deepEqual(showing({ id: 'shape:b', members: ['image:1', 'text:1'], strips: true }, {}), ['text:1']);
});

test('a page can open on the slide that holds a work', () => {
  const linked = { id: 'shape:a', members: ['image:1', 'image:2'], slides: [['image:2']], swipeLink: 'swipe:both' };
  const cells = [linked, { id: 'shape:b', members: ['image:3'] }];
  assert.deepEqual(positionsShowing(cells, 'image:2'), { 'swipe:both': 1 });
  assert.deepEqual(positionsShowing(cells, 'image:3'), {});
  assert.deepEqual(positionsShowing(cells, undefined), {});
});
