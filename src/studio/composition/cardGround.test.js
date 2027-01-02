import test from 'node:test';
import assert from 'node:assert/strict';
import { cardGradient, cardInk } from './cardGround.js';
import { DARK_INK, LIGHT_INK } from './profileTileInk.js';

const founder = { title: 'founder' };
const picture = { look: 'gradient', colour: 'picture' };

test('every card has the gradient, until its maker turns it off', () => {
  assert.deepEqual(cardGradient({}), picture);
  assert.deepEqual(cardGradient({ card: { look: 'contours', colour: 'picture' } }), picture);
  assert.equal(cardGradient({ card: { look: 'still', colour: 'picture' } }), null);
  assert.equal(cardGradient({ overPicture: true }), null, 'it never covers a picture');
});

test('a founder keeps their own background, and can choose the gradient', () => {
  assert.equal(cardGradient({ founder }), null);
  assert.equal(cardGradient({ founder, layout: { founderCard: false } }), null);
  for (const founderLook of ['gradient', 'contours']) assert.deepEqual(cardGradient({ founder, layout: { founderLook } }), picture);
  const custom = { founderLook: 'gradient', founderColours: 'custom', founderAccent: '#ffffff', founderSecond: '#ffee88' };
  assert.deepEqual(cardGradient({ founder, layout: custom }), { look: 'gradient', colour: '#ffffff', second: '#ffee88' });
});

test('the words take the ink that the card asks for', () => {
  const pale = { look: 'gradient', colour: '#ffffff', second: '#ffee88' };
  assert.equal(cardInk({ card: pale, cellInk: LIGHT_INK }), DARK_INK);
  assert.equal(cardInk({ cellInk: DARK_INK }), DARK_INK);
  assert.equal(cardInk({ founder, cellInk: DARK_INK }), LIGHT_INK);
});
