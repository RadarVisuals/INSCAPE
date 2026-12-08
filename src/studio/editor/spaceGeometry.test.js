import test from 'node:test';
import assert from 'node:assert/strict';
import { clampSpacePosition, projectSpaceBounds, unprojectSpacePosition, SPACE_BOUNDS, CANVAS_WIDTH, CANVAS_HEIGHT } from './spaceGeometry.js';
import { clampSpaceMove } from '../../canvas/spaceViewScale.js';
import { createDefaultCanvasLayout, isValidCanvasLayout } from '../../publication/domain/canvasLayout.js';
import { loadSpaceLayout, saveSpaceLayout } from './spaceLayoutStorage.js';

test('window movement uses the fixed 2000 by 4000 work area, independent of screen size', () => {
  assert.equal(CANVAS_WIDTH, 2000);
  assert.equal(CANVAS_HEIGHT, 4000);
  assert.deepEqual(clampSpacePosition({ left: 1200, top: 1600 }, { width: 600, height: 400 }), { left: 1200, top: 1600 });
  assert.deepEqual(clampSpacePosition({ left: 20000, top: -100 }, { width: 600, height: 400 }), { left: 1392, top: 8 });
  const rectangle = { left: 100, top: 200, width: 700, height: 400 };
  assert.deepEqual(clampSpaceMove(rectangle, { x: 4000, y: 3000 }, SPACE_BOUNDS), { x: 1192, y: 3000 });
  const projected = projectSpaceBounds(.5, { x: -1000, y: -300 });
  assert.deepEqual(projected, { left: -996, top: -296, right: -4, bottom: 1696 });
  assert.deepEqual(clampSpaceMove({ left: -300, top: 1500, width: 200, height: 100 }, { x: 400, y: 400 }, projected), { x: 96, y: 96 });
});

test('outlying windows round-trip through existing layout storage in the local layout cache', () => {
  const profile = `0x${'1'.repeat(40)}`, draft = { canvas: createDefaultCanvasLayout() };
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  for (const position of [32, 2200, 7392, 12000]) {
    const layout = createDefaultCanvasLayout();
    layout.area = { left: position, top: 0, width: 2000, height: 4000 };
    assert.equal(isValidCanvasLayout(layout), true);
    assert.equal(saveSpaceLayout(profile, draft, layout, {}, storage), true);
    const raw = [...values.values()];
    assert.deepEqual(loadSpaceLayout(profile, draft, storage).layout, layout);
    assert.deepEqual([...values.values()], raw, 'reading older layouts never clamps or rewrites them');
  }
});

test('screen placement removes camera pan and zoom before applying authored bounds', () => {
  const original = { left: 1092.25, top: 160.5 };
  for (const scale of [.25, .5, 1, 1.37, 2]) {
    const offset = { x: -250.25, y: -100.5 };
    const screen = { left: original.left * scale + offset.x, top: original.top * scale + offset.y };
    assert.deepEqual(unprojectSpacePosition(screen, scale, offset), original);
    const nearBoundary = unprojectSpacePosition({ left: 3950, top: -105 }, .5, offset);
    assert.deepEqual(clampSpacePosition(nearBoundary, { width: 240, height: 180 }), { left: 1752, top: 8 });
  }
});
