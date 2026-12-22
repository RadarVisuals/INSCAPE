import test from 'node:test';
import assert from 'node:assert/strict';
import { fitCanvasRegion } from '../../gallery/fitCanvasRegion.js';
import { contentRegion, fillRegion, panRegion, shownRegion, zoomRegion } from './scapeFraming.js';

// A huge canvas whose works fill one band near the bottom.
const area = { left: 0, top: -4766, width: 5120, height: 8298 };
const items = [{ frame: { left: -5, top: 648, width: 2000, height: 1200 } }, { frame: { left: 2400, top: 1500, width: 2726, height: 2032 } }];
const tile = { width: 300, height: 600 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

test('a tile shows everything on the scape, not the empty canvas around it', () => {
  assert.deepEqual(contentRegion({ area, items }), { left: 0, top: 648, width: 5120, height: 2884 });
  assert.deepEqual(contentRegion({ area, items: [] }), area);
});

test('a region stays whole and centred in a tile of any shape', () => {
  const region = contentRegion({ area, items });
  for (const size of [tile, { width: 600, height: 300 }, { width: 400, height: 400 }]) {
    const shown = shownRegion(region, size);
    near(shown.width / shown.height, size.width / size.height);
    assert.ok(shown.width >= region.width - 1e-6 && shown.height >= region.height - 1e-6);
    near(shown.left + shown.width / 2, region.left + region.width / 2);
    near(shown.top + shown.height / 2, region.top + region.height / 2);
  }
});

test('Fill covers a tile of any shape, and dragging goes on from what it shows', () => {
  const region = contentRegion({ area, items });
  for (const size of [tile, { width: 600, height: 200 }, { width: 358, height: 505 }]) {
    const { scale, left, top } = fitCanvasRegion(area, region, size, 0, true);
    const works = { left: left + (region.left - area.left) * scale, top: top + (region.top - area.top) * scale };
    assert.ok(works.left <= 1e-6 && works.left + region.width * scale >= size.width - 1e-6);
    assert.ok(works.top <= 1e-6 && works.top + region.height * scale >= size.height - 1e-6);
    // The same picture as a region, which is where a drag starts.
    const shown = fillRegion(region, size), same = panRegion(shown, size, { x: 0, y: 0 }, area);
    near(size.width / shown.width, scale);
    near(area.left - left / scale, shown.left);
    near(area.top - top / scale, shown.top);
    for (const key of Object.keys(shown)) near(same[key], shown[key]);
  }
});

test('zooming keeps the point under the pointer, also far into a huge scape', () => {
  const point = { x: 60, y: 300 }, before = shownRegion(contentRegion({ area, items }), tile);
  const after = zoomRegion(before, tile, 40, area, point);
  near(after.width, before.width / 40);
  near(after.left + after.width * .2, before.left + before.width * .2);
  near(after.top + after.height * .5, before.top + before.height * .5);
});

test('the scape follows the pointer and cannot be lost off the tile', () => {
  const region = zoomRegion(contentRegion({ area, items }), tile, 4, area);
  const moved = panRegion(region, tile, { x: 30, y: -60 }, area);
  near(moved.left, region.left - region.width * .1);
  near(moved.top, region.top + region.height * .1);
  const lost = panRegion(region, tile, { x: -1e6, y: 1e6 }, area);
  near(lost.left + lost.width / 2, area.left + area.width);
  near(lost.top + lost.height / 2, area.top);
});
