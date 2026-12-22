import test from 'node:test';
import assert from 'node:assert/strict';
import { closestScale, panWork, toggleWork, WHOLE_WORK, workPlace, zoomWork } from './artworkZoom.js';
import { listenToArtworkZoom } from './artworkZoomInput.js';

const screen = { width: 1000, height: 800 }, stage = { left: 100, top: 200, width: 800, height: 400 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('a work opens on its stage, and that is its smallest size', () => {
  assert.deepEqual(workPlace(WHOLE_WORK, stage, screen), stage);
  assert.equal(zoomWork(WHOLE_WORK, stage, screen, .2, 4).scale, 1);
});

test('zooming keeps the point under the pointer once the work covers the screen', () => {
  const start = zoomWork(WHOLE_WORK, stage, screen, 2.5, 8), point = { x: 620, y: 350 };
  const before = workPlace(start, stage, screen), after = workPlace(zoomWork(start, stage, screen, 1.6, 8, point), stage, screen);
  near(after.width, before.width * 1.6);
  near((point.x - after.left) / after.width, (point.x - before.left) / before.width);
  near((point.y - after.top) / after.height, (point.y - before.top) / before.height);
});

test('a work cannot be lost off screen, and stays centred where it does not fill it', () => {
  const far = panWork({ scale: 1.5, x: 0, y: 0 }, stage, screen, { x: 9000, y: 9000 });
  assert.deepEqual(workPlace(far, stage, screen), { left: 0, top: 100, width: 1200, height: 600 });
  const back = panWork(far, stage, screen, { x: -9000, y: 0 });
  assert.equal(workPlace(back, stage, screen).left, 1000 - 1200);
});

test('a resized window keeps showing the same part', () => {
  const view = panWork({ scale: 3, x: 0, y: 0 }, stage, screen, { x: -160, y: 0 });
  const smaller = { left: 50, top: 100, width: 400, height: 200 }, room = { width: 500, height: 400 };
  const part = (place, width) => (width / 2 - place.left) / place.width;
  near(part(workPlace(view, stage, screen), 1000), part(workPlace(view, smaller, room), 500));
});

test('a double tap goes closer and back; a large file opens to its own pixels', () => {
  const closer = toggleWork(WHOLE_WORK, stage, screen, 4, { x: 500, y: 400 });
  assert.equal(closer.scale, 2.5);
  assert.equal(toggleWork(closer, stage, screen, 4, { x: 1, y: 1 }), WHOLE_WORK);
  assert.equal(closestScale(stage, 100), 4);
  assert.equal(closestScale(stage, 8000), 10);
});

function fixture() {
  const layer = new EventTarget(), work = { closest: () => null }, calls = [];
  layer.setPointerCapture = () => {};
  const record = name => (...args) => calls.push([name, ...args]);
  listenToArtworkZoom(layer, { pan: record('pan'), zoom: record('zoom'), toggle: record('toggle'), whole: record('whole'), close: record('close') }, new EventTarget());
  layer.closest = () => null;
  const send = (type, target, x, y, pointerId = 1, timeStamp = 0) => {
    const event = new Event(type);
    for (const [key, value] of Object.entries({ target, clientX: x, clientY: y, pointerId, button: 0, timeStamp })) Object.defineProperty(event, key, { value });
    layer.dispatchEvent(event);
  };
  return { layer, work, send, calls, names: () => calls.map(call => call[0]) };
}

test('a still press beside the work closes it', () => {
  const { layer, send, names } = fixture();
  send('pointerdown', layer, 5, 5); send('pointermove', layer, 7, 6); send('pointerup', layer, 7, 6);
  assert.deepEqual(names(), ['close']);
});

test('a drag never closes the work, wherever it starts or ends', () => {
  for (const from of ['work', 'layer']) {
    const f = fixture();
    f.send('pointerdown', f[from], 300, 300); f.send('pointermove', f.layer, 100, 300); f.send('pointermove', f.layer, 5, 5); f.send('pointerup', f.layer, 5, 5);
    assert.ok(f.names().includes('pan'));
    assert.ok(!f.names().includes('close'));
  }
});

test('a pinch zooms around its fingers and never closes the work', () => {
  const { layer, work, send, calls, names } = fixture();
  send('pointerdown', layer, 100, 100, 1); send('pointerdown', work, 200, 100, 2);
  send('pointermove', layer, 300, 100, 2);
  send('pointerup', layer, 300, 100, 2); send('pointerup', layer, 100, 100, 1);
  assert.deepEqual(names(), ['pan', 'zoom']);
  assert.deepEqual(calls[1].slice(1, 3), [2, { x: 200, y: 100 }]);
});

test('two quick taps go closer, two slow ones do nothing', () => {
  const tap = (f, time) => { f.send('pointerdown', f.work, 50, 60, 1, time); f.send('pointerup', f.work, 50, 60, 1, time); };
  const quick = fixture(); tap(quick, 0); tap(quick, 200);
  assert.deepEqual(quick.calls, [['toggle', { x: 50, y: 60 }]]);
  const slow = fixture(); tap(slow, 0); tap(slow, 900);
  assert.deepEqual(slow.calls, []);
});
