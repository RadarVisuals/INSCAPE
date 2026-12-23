import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkEntry } from './artworkEntry.js';
import { artworkPlace, overlap, samePlace } from './workPlaces.js';

const artwork = { id: 'a', crop: { x: .2, y: .5, zoom: 2 }, transform: { quarterTurns: 1, mirrorX: true, mirrorY: false }, asset: { name: 'Work', media: { url: 'x', width: 0, height: 0 } } };

test('a single work opens uncropped but turned, and its scale reads in its own pixels', () => {
  const entry = artworkEntry(artwork, { width: 600, height: 400 });
  assert.equal(entry.model.area.width / entry.model.area.height, 400 / 600);
  assert.equal(entry.model.area.height / entry.pixelScale, 600);
  assert.equal(entry.artwork.crop, null);
  assert.deepEqual(entry.artwork.transform, artwork.transform);
});

test('a cropped work leaves from exactly the part its cell shows', () => {
  const { model } = artworkEntry(artwork, { width: 600, height: 400 });
  const frame = { left: 100, top: 50, width: 200, height: 100 }, media = { left: 40, top: -100, width: 400, height: 600 };
  const { paint } = artworkPlace({ frame, media, radius: 4 }, model, '');
  assert.deepEqual([paint.left, paint.top], [-60, -150]);
  assert.ok(Math.abs(paint.scale * model.area.width - 400) < 1e-9);
  // A living work in the shape of its window covers the cell.
  const living = artworkPlace({ frame, media, radius: 0 }, model, '', { width: 1000, height: 1000 }).paint;
  assert.deepEqual(living, { left: 0, top: -50, scale: .2 });
});

test('a place counts as settled only when nothing in it moved', () => {
  const place = { frame: { left: 1, top: 1, width: 5, height: 5 }, paint: { left: 0, top: 0, scale: 1 } };
  assert.equal(samePlace(place, structuredClone(place)), true);
  assert.equal(samePlace(place, { ...place, frame: { ...place.frame, top: 3 } }), false);
  assert.equal(samePlace(null, place), false);
  assert.deepEqual(overlap({ left: 0, top: 0, width: 10, height: 10 }, { left: 6, top: 8, width: 10, height: 10 }), { left: 6, top: 8, width: 4, height: 2 });
});
