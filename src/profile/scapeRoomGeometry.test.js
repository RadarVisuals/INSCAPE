import test from 'node:test';
import assert from 'node:assert/strict';
import { roomLayout, roomWalls, clampPage, ROOM_DEPTH } from './scapeRoomGeometry.js';

test('a page fits the room centred and pages only where it is large enough to read', () => {
  const wide = roomLayout({ width: 1920, height: 1000 });
  assert.equal(wide.paged, true);
  assert.equal(wide.page.left + wide.page.width / 2, 960);
  assert.ok(Math.abs(wide.page.width / wide.page.height - 1.6) < 1e-9);
  assert.ok(Math.abs(wide.back.width - wide.page.width * ROOM_DEPTH) < 1e-9);
  assert.ok(Math.abs(wide.back.left + wide.back.width / 2 - 960) < 1e-9);
  assert.equal(roomLayout({ width: 1000, height: 640 }).paged, false);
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
