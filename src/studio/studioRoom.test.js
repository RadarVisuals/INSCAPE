import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultStudioRoom } from './studioRoom.js';

test('Studio opens on Profile until the Profile page is published', () => {
  assert.equal(defaultStudioRoom(null, false), 'profile');
  assert.equal(defaultStudioRoom(null, true), 'scapes');
});

test('while the publication is unknown, or once a room is chosen, Studio keeps that', () => {
  assert.equal(defaultStudioRoom(null, undefined), 'scapes');
  assert.equal(defaultStudioRoom('scapes', false), 'scapes');
  assert.equal(defaultStudioRoom('profile', true), 'profile');
});
