import test from 'node:test';
import assert from 'node:assert/strict';
import { homeCamera, keptAroundHome } from './viewerCamera.js';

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

test('a single work stays in the middle when small and never drifts away when enlarged', () => {
  const { scale } = homeCamera(area, size), home = box({ scale, offset: homeCamera(area, size).offset });
  const small = box(keptAroundHome({ scale: scale / 3, offset: { x: -900, y: 700 } }, area, size));
  assert.ok(Math.abs((small.left + small.right) / 2 - size.width / 2) < 1e-9);
  assert.ok(Math.abs((small.top + small.bottom) / 2 - size.height / 2) < 1e-9);
  const large = box(keptAroundHome({ scale: scale * 3, offset: { x: 5000, y: -9000 } }, area, size));
  assert.ok(large.left <= home.left + 1e-9 && large.right >= home.right - 1e-9 && large.top <= home.top + 1e-9 && large.bottom >= home.bottom - 1e-9);
  const free = { scale: scale * 3, offset: { x: size.width / 2 - area.width * scale * 1.5, y: size.height / 2 - area.height * scale * 1.5 } };
  assert.equal(keptAroundHome(free, area, size), free);
});
