import test from 'node:test';
import assert from 'node:assert/strict';
import { memberShows } from './cellSlides.js';

test('only the works on the slide showing are on screen, and strips paint their own images', () => {
  const cell = { id: 'shape:a', members: ['image:1', 'image:2', 'text:1'], slides: [['image:2']] };
  const showing = (value, positions) => value.members.filter(id => memberShows(value, id, positions));
  assert.deepEqual(showing(cell, {}), ['image:1', 'text:1']);
  assert.deepEqual(showing(cell, { 'shape:a': 1 }), ['image:2']);
  assert.deepEqual(showing({ id: 'shape:b', members: ['image:1', 'text:1'], strips: true }, {}), ['text:1']);
});
