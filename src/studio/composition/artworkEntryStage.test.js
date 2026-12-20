import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkEntryStage, artworkEntryReturn, pressTravelled } from './artworkEntryStage.js';

test('an entered work keeps its proportions and is centred on the screen', () => {
  const wide = artworkEntryStage({ width: 2000, height: 1000 }, { width: 1064, height: 864 });
  assert.deepEqual(wide, { width: 1000, height: 500, left: 32, top: 182 });
  const tall = artworkEntryStage({ width: 1000, height: 2000 }, { width: 1064, height: 864 });
  assert.deepEqual(tall, { width: 400, height: 800, left: 332, top: 32 });
});

test('a work without known dimensions fills the space inside the margin', () => {
  assert.deepEqual(artworkEntryStage(null, { width: 800, height: 600 }), { width: 736, height: 536, left: 32, top: 32 });
});

test('on a phone a work uses the screen to its edges, and one that follows its window fills it', () => {
  const sideways = { width: 750, height: 340 }, media = { width: 2000, height: 1000 };
  assert.deepEqual(artworkEntryStage(media, sideways), { width: 680, height: 340, left: 35, top: 0 });
  assert.deepEqual(artworkEntryStage(media, sideways, true), { width: 750, height: 340, left: 0, top: 0 });
});

test('the return move lands the stage on its cell', () => {
  const stage = { left: 100, top: 100, width: 400, height: 400 };
  assert.equal(artworkEntryReturn({ left: 0, top: 0, width: 200, height: 100 }, stage), 'translate(-200px, -250px) scale(0.25)');
});

test('only a press that stayed in place counts as a click on the work', () => {
  assert.equal(pressTravelled({ x: 10, y: 10 }, { x: 13, y: 14 }), false);
  assert.equal(pressTravelled({ x: 10, y: 10 }, { x: 30, y: 10 }), true);
  assert.equal(pressTravelled(null, { x: 0, y: 0 }), true);
});
