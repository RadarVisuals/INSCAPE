import test from 'node:test';
import assert from 'node:assert/strict';
import { homeCamera, keptAroundHome, scaleWithScreen, stepAside } from './viewerCamera.js';

const area = { left: 0, top: 0, width: 2000, height: 1000 }, size = { width: 1000, height: 800 };
const box = ({ scale, offset }) => ({ left: offset.x, right: offset.x + area.width * scale, top: offset.y, bottom: offset.y + area.height * scale });

test('a work opens whole and in the middle, a wide scape fills an upright phone from its left', () => {
  const home = box(homeCamera(area, size));
  assert.ok(home.left > 0 && home.top > 0);
  assert.ok(Math.abs(home.left - (size.width - home.right)) < 1e-9 && Math.abs(home.top - (size.height - home.bottom)) < 1e-9);
  const phone = box(homeCamera(area, { width: 390, height: 600 }, true));
  assert.equal(Math.abs(phone.left), 0);
  assert.equal(phone.bottom - phone.top, 600);
});

test('a wide scape with an empty left edge opens on its first work on an upright phone', () => {
  const phone = { width: 300, height: 600 }, shown = phone.width / .6;
  const item = (left, width) => ({ frame: { left, top: 400, width, height: 200 } });
  const start = (...items) => -homeCamera(area, phone, true, items).offset.x / .6;
  const near = (value, wanted) => assert.ok(Math.abs(value - wanted) < 1e-9, `${value} is not ${wanted}`);
  near(start(item(1500, 200), item(900, 200)), 1000 - shown / 2);
  near(start(item(900, 800)), 900);
  near(start(item(1900, 100)), area.width - shown);
  near(start(item(450, 200)), 550 - shown / 2);
  for (const items of [[], [item(0, 100)], [item(100, 200), item(900, 200)], [item(-50, 3000)], [item(350, 200)], [item(-900, 200)]]) near(start(...items), 0);
});

test('an upright scape moves aside on an upright phone for a text its middle would cut', () => {
  // The screen shows 500 of its 700, so from the middle it begins at 100.
  const upright = { left: 0, top: 0, width: 700, height: 1000 }, phone = { width: 300, height: 600 };
  const item = (left, width) => ({ frame: { left, top: 400, width, height: 50 } });
  const start = (scape, ...items) => {
    const { scale, offset } = homeCamera(scape, phone, true, items);
    return Math.round(-offset.x / scale);
  };
  assert.equal(start(upright, item(40, 200)), 30);
  assert.equal(start(upright, item(500, 160)), 170);
  const scenery = [item(0, 400), item(-10, 720), item(400, 300)];
  assert.equal(start(upright, ...scenery, item(40, 200)), 30, 'what reaches the side may be cut');
  for (const items of [[], scenery, [item(200, 200)], [item(40, 200), item(500, 160)]]) {
    assert.equal(start(upright, ...items), 100);
  }
  const tall = { ...upright, width: 900 };
  assert.equal(start(tall, item(40, 100)), 200, 'its subject stays near the middle');
  const square = { ...upright, width: 1000 };
  assert.equal(start(square, item(200, 200)), 250);
});

test('a single work can be dragged at any size but never off the screen', () => {
  const { scale, offset } = homeCamera(area, size), home = box({ scale, offset });
  for (const small of [scale / 3, scale]) {
    const moved = { scale: small, offset: { x: size.width * .4 - area.width * small / 2, y: size.height * .8 - area.height * small / 2 } };
    assert.equal(keptAroundHome(moved, area, size), moved);
    const lost = box(keptAroundHome({ scale: small, offset: { x: -9000, y: 7000 } }, area, size));
    assert.ok(Math.abs((lost.left + lost.right) / 2) < 1e-9 && Math.abs((lost.top + lost.bottom) / 2 - size.height) < 1e-9);
  }
  const large = box(keptAroundHome({ scale: scale * 3, offset: { x: 5000, y: -9000 } }, area, size));
  assert.ok(large.left <= home.left + 1e-9 && large.right >= home.right - 1e-9 && large.top <= home.top + 1e-9 && large.bottom >= home.bottom - 1e-9);
  const free = { scale: scale * 3, offset: { x: size.width / 2 - area.width * scale * 1.5, y: size.height / 2 - area.height * scale * 1.5 } };
  assert.equal(keptAroundHome(free, area, size), free);
});

test('zooming out brings a work back to the middle, unless the visitor dragged it away', () => {
  const { scale, offset } = homeCamera(area, size), middle = camera => camera.offset.x + area.width * camera.scale / 2;
  // Zoomed in on its left edge, then out again around the right of the screen.
  const near = { scale: scale * 2, offset: { x: offset.x, y: offset.y } };
  const out = keptAroundHome({ scale, offset: { x: offset.x - 300, y: offset.y } }, area, size, undefined, near);
  assert.ok(Math.abs(middle(out) - size.width / 2) < 1e-9);
  const dragged = { scale, offset: { x: offset.x - 200, y: offset.y } };
  const smaller = keptAroundHome({ scale: scale / 2, offset: { x: -900, y: offset.y } }, area, size, undefined, dragged);
  assert.ok(Math.abs(middle(smaller) - (size.width / 2 - 200)) < 1e-9);
});

test('a work the visitor moved comes back exactly after any round of window sizes', () => {
  const chosen = { scale: .8371, offset: { x: -431.25, y: 96.5 } };
  let camera = chosen, before = size;
  for (const next of [{ width: 560, height: 800 }, { width: 390, height: 664 }, { width: 1800, height: 500 }, size]) {
    camera = scaleWithScreen(camera, area, before, next); before = next;
  }
  for (const [now, first] of [[camera.scale, chosen.scale], [camera.offset.x, chosen.offset.x], [camera.offset.y, chosen.offset.y]]) assert.ok(Math.abs(now - first) < 1e-9);
});

test('a work steps aside for its information, to the middle of the rest or up to the margin', () => {
  const small = { scale: .15, offset: { x: 350, y: 325 } };
  const moved = small.offset.x + stepAside(small, area, size, { left: 400, bottom: 0 }).x;
  assert.ok(Math.abs(moved - (400 + (600 - 300) / 2)) < 1e-9);
  const home = homeCamera(area, size), { x, y } = stepAside(home, area, size, { left: 400, bottom: 0 });
  assert.ok(Math.abs(x) < 1e-9 && y === 0, 'a wide work already reaches the margin');
  assert.ok(stepAside(small, area, size, { left: 0, bottom: 500 }).y < 0);
  assert.deepEqual(stepAside({ scale: .15, offset: { x: 650, y: 0 } }, area, size, { left: 400, bottom: 0 }), { x: 0, y: 0 });
});
