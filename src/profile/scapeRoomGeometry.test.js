import test from 'node:test';
import assert from 'node:assert/strict';
import { roomLayout, roomWalls, clampPage } from './scapeRoomGeometry.js';
import { ROOM_DEPTH, cellDepth } from '../studio/composition/compositionMorph.js';

test('a page fits the room centred and pages only where it is large enough to read', () => {
  const wide = roomLayout({ width: 1920, height: 1000 });
  assert.equal(wide.paged, true);
  assert.equal(wide.page.left + wide.page.width / 2, 960);
  assert.ok(Math.abs(wide.page.width / wide.page.height - 1.6) < 1e-9);
  assert.ok(Math.abs(wide.back.width - wide.page.width * ROOM_DEPTH) < 1e-9);
  assert.ok(Math.abs(wide.back.left + wide.back.width / 2 - 960) < 1e-9);
  assert.equal(roomLayout({ width: 1000, height: 640 }).paged, false);
});

test('a narrow wall beside the page still gives a room, with a shorter ladder', () => {
  const narrow = roomLayout({ width: 1200, height: 720 });
  assert.equal(narrow.paged, true);
  assert.equal(narrow.page.left, 64);
  assert.equal(narrow.shortRungs, true);
  assert.equal(roomLayout({ width: 1920, height: 1000 }).shortRungs, false);
});

test('a large screen shows the page at the size it is made, with open space around it', () => {
  const { scale, page } = roomLayout({ width: 2560, height: 1340 });
  assert.equal(scale, 1);
  assert.deepEqual([page.width, page.height, page.left, page.top], [1600, 1000, 480, 170]);
});

test('the walls meet the back wall at its corners', () => {
  const { frame, back } = roomLayout({ width: 1600, height: 900 });
  const walls = roomWalls(frame, back);
  assert.deepEqual(walls.map(wall => wall.id), ['top', 'right', 'bottom', 'left']);
  assert.deepEqual(walls[0].points[3], [back.left, back.top]);
  assert.deepEqual(walls[1].points[2], [back.left + back.width, back.top + back.height]);
});

test('navigation stays within the pages', () => {
  assert.equal(clampPage(-1, 3), 0);
  assert.equal(clampPage(5, 3), 2);
  assert.equal(clampPage(1, 3), 1);
});

test('a cell further back shrinks toward the centre of the page and darkens', () => {
  const page = { width: 1600, height: 1000 };
  assert.deepEqual(cellDepth({ left: 0, top: 0, width: 400, height: 200 }, page, 0), { scale: 1, x: 0, y: 0, shade: 0, z: 0 });
  const back = cellDepth({ left: 0, top: 0, width: 400, height: 200 }, page, 1);
  assert.ok(Math.abs(back.scale - ROOM_DEPTH) < 1e-9);
  assert.ok(Math.abs(back.x - 600 * (1 - ROOM_DEPTH)) < 1e-9 && Math.abs(back.y - 400 * (1 - ROOM_DEPTH)) < 1e-9);
  assert.equal(back.shade, 0.6);
});
