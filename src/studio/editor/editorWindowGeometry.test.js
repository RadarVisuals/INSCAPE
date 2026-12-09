import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampEditorWindowHeight,
  clampEditorWindowPosition,
  presentationBoardAdjacentWindowGeometry,
  resizeSpaceWindow,
  spaceResizeControl,
} from './editorWindowGeometry.js';

test('all visible resize marks are inside their pointer targets, centred at normal sizes', () => {
  const viewport = { width: 1440, height: 900 };
  for (const size of [8, 32, 80, 240]) {
    const screen = { left: 120, top: 120, width: size, height: size };
    for (const edge of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      const control = spaceResizeControl(edge, screen, viewport);
      const x = parseFloat(control['--resize-mark-x']), y = parseFloat(control['--resize-mark-y']);
      assert.ok(x >= 0 && x + 8 <= 28 && y >= 0 && y + 8 <= 28, `${edge}: ${size}px visible mark falls outside click target`);
      if (size >= 56) assert.deepEqual([x, y], [10, 10], `${edge}: click target is centred on the visible mark`);
    }
  }
});

test('each resize edge preserves its opposite edge and enforces minimum dimensions', () => {
  const frame = { left: 120, top: 180, width: 360, height: 420 };
  const minimum = { width: 180, height: 100 }, bounds = { left: 8, top: 8, right: 7992, bottom: 7992 };
  for (const edge of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
    const next = resizeSpaceWindow(frame, edge, { x: 80, y: 40 }, minimum, bounds);
    assert.equal(edge.includes('w') ? next.left + next.width : next.left, edge.includes('w') ? 480 : 120);
    assert.equal(edge.includes('n') ? next.top + next.height : next.top, edge.includes('n') ? 600 : 180);
    assert.equal(next.width, frame.width + (edge.includes('w') ? -80 : edge.includes('e') ? 80 : 0));
    assert.equal(next.height, frame.height + (edge.includes('n') ? -40 : edge.includes('s') ? 40 : 0));
    const smallest = resizeSpaceWindow(frame, edge, { x: edge.includes('w') ? 9999 : -9999, y: edge.includes('n') ? 9999 : -9999 }, minimum, bounds);
    assert.ok(smallest.width >= 180 && smallest.height >= 100);
  }
  assert.deepEqual(resizeSpaceWindow(frame, 'nw', { x: -9999, y: -9999 }, minimum, bounds), { left: 8, top: 8, width: 472, height: 592 });
});

test('a free corner never snaps an axis the pointer did not move', () => {
  const frame = { left: 19, top: 31, width: 107, height: 163 };
  const bounds = { left: 0, top: 0, right: 1000, bottom: 1000 };
  for (const edge of ['nw', 'ne', 'sw', 'se']) for (const axis of ['x', 'y']) {
    const calls = [];
    const resized = resizeSpaceWindow(frame, edge, { x: axis === 'x' ? 10 : 0, y: axis === 'y' ? 10 : 0 },
      { width: 8, height: 8 }, bounds, (a, side, value) => { calls.push(a); return Math.round(value / 24) * 24; });
    assert.deepEqual(calls, [axis]);
    assert.equal(resized[axis === 'x' ? 'height' : 'width'], frame[axis === 'x' ? 'height' : 'width']);
    assert.equal(resized[axis === 'x' ? 'top' : 'left'], frame[axis === 'x' ? 'top' : 'left']);
  }
});

test('odd-size resize marks align to physical pixels without moving hit targets or authored edges', () => {
  const viewport = { width: 1440, height: 900 };
  for (const density of [1, 1.25, 1.5, 2]) for (const screen of [
    { left: 1279, top: 500, width: 173, height: 260 },
    { left: 100.3, top: 110.7, width: 177.6, height: 189.6 },
    { left: 8.8, top: 9.6, width: 8.8, height: 9.6 },
  ]) for (const edge of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
    const original = structuredClone(screen);
    const control = spaceResizeControl(edge, screen, viewport, density);
    const baseline = spaceResizeControl(edge, screen, viewport, 1);
    assert.deepEqual([control.left, control.top], [baseline.left, baseline.top], 'hit target stays at the actual resize anchor');
    const mark = { x: parseFloat(control['--resize-mark-x']), y: parseFloat(control['--resize-mark-y']) };
    for (const [axis, start] of [['x', 'left'], ['y', 'top']]) {
      const physical = (screen[start] + control[start] + mark[axis]) * density;
      assert.ok(Math.abs(physical - Math.round(physical)) < 1e-9, `${density}, ${edge}: ${axis} mark starts on a physical pixel`);
      assert.ok(mark[axis] >= -1e-9 && mark[axis] + 8 <= 28 + 1e-9, `${density}, ${edge}, ${axis}: painted mark ${mark[axis]} remains inside the hit target`);
    }
    assert.deepEqual(screen, original, 'painting never mutates the authored rectangle');
  }
});

test('detached space windows reclamp from wide to narrow using their measured size', () => {
  assert.deepEqual(clampEditorWindowPosition(
    { x: 1122, y: 72 }, { width: 286, height: 187 }, { width: 390, height: 668 },
  ), { x: 96, y: 72 });
});

test('content growth reclamps only the axis that no longer fits', () => {
  assert.deepEqual(clampEditorWindowPosition(
    { x: 700, y: 300 }, { width: 286, height: 360 }, { width: 1200, height: 700 },
  ), { x: 700, y: 300 });
  assert.deepEqual(clampEditorWindowPosition(
    { x: 700, y: 300 }, { width: 286, height: 520 }, { width: 1200, height: 700 },
  ), { x: 700, y: 172 });
});

test('valid detached positions survive viewport growth and tiny viewports retain a reachable origin', () => {
  assert.deepEqual(clampEditorWindowPosition(
    { x: 96, y: 72 }, { width: 286, height: 187 }, { width: 1440, height: 858 },
  ), { x: 96, y: 72 });
  assert.deepEqual(clampEditorWindowPosition(
    { x: 100, y: 100 }, { width: 286, height: 360 }, { width: 240, height: 300 },
  ), { x: 8, y: 8 });
});

test('detached Metadata opens beside the Display Module with one clear gutter and matching outer height', () => {
  assert.deepEqual(presentationBoardAdjacentWindowGeometry(
    { height: 420, right: 622, top: 44 },
    { height: 900, width: 1400 },
    { chromeGutter: 6 },
  ), { height: 426, position: { x: 634, y: 44 } });
});

test('adjacent Metadata placement remains reachable when the preferred right side does not fit', () => {
  assert.deepEqual(presentationBoardAdjacentWindowGeometry(
    { height: 420, right: 622, top: 44 },
    { height: 500, width: 800 },
    { chromeGutter: 6 },
  ), { height: 426, position: { x: 472, y: 44 } });
});

test('automatic Metadata sizing preserves a short Display Module match while manual resizing keeps its usable minimum', () => {
  assert.equal(clampEditorWindowHeight(160, 120, 500), 160);
  assert.equal(clampEditorWindowHeight(160, 120, 500, { minimum: 180 }), 180);
});

test('a resize stopped by the minimum size still ends on a grid line', () => {
  const frame = { left: 0, top: 0, width: 480, height: 480 };
  const bounds = { left: -1000, top: -1000, right: 1000, bottom: 1000 };
  const grid = (axis, side, value) => Math.round(value / 24) * 24;
  // 180 is not a whole number of 24px cells: the edge must stop at 192.
  const right = resizeSpaceWindow(frame, 'e', { x: -400, y: 0 }, { width: 180, height: 24 }, bounds, grid);
  assert.equal(right.width, 192);
  const left = resizeSpaceWindow(frame, 'w', { x: 400, y: 0 }, { width: 180, height: 24 }, bounds, grid);
  assert.deepEqual([left.left, left.width], [288, 192]);
});
