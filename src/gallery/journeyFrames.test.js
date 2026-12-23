import test from 'node:test';
import assert from 'node:assert/strict';
import { easeJourney, journeyFrames } from './journeyFrames.js';

const read = transform => {
  const [x, y] = transform.match(/translate\(([^)]*)\)/)[1].split(',').map(parseFloat), [sx, sy] = transform.match(/scale\(([^)]*)\)/)[1].split(',').map(Number);
  return { x, y, sx, sy };
};

test('a travelling work starts and ends exactly in place and never loses its proportions', () => {
  const from = { frame: { left: 700, top: 100, width: 600, height: 130 }, paint: { left: -20, top: -200, scale: .3 }, radius: 18 };
  const to = { frame: { left: 0, top: 0, width: 1440, height: 850 }, paint: { left: 370, top: 77, scale: .35 }, radius: 0 };
  const base = { left: 370, top: 77, scale: .35 }, rest = to.frame;
  const { frames, paints, corners } = journeyFrames({ from, to, rest, base });
  const seen = index => {
    const frame = read(frames.at(index).transform), paint = read(paints.at(index).transform);
    return { left: rest.left + frame.x, top: rest.top + frame.y, width: rest.width * frame.sx, height: rest.height * frame.sy,
      paintLeft: (base.left + paint.x) * frame.sx, paintTop: (base.top + paint.y) * frame.sy, across: base.scale * paint.sx * frame.sx, down: base.scale * paint.sy * frame.sy };
  };
  for (const [index, place] of [[0, from], [-1, to]]) {
    const at = seen(index), wanted = [place.frame.left, place.frame.top, place.frame.width, place.frame.height, place.paint.left, place.paint.top, place.paint.scale, place.paint.scale];
    Object.values(at).forEach((value, part) => assert.ok(Math.abs(value - wanted[part]) < 1e-6, `${index} ${part}`));
  }
  for (let index = 0; index < frames.length; index++) assert.ok(Math.abs(seen(index).across - seen(index).down) < 1e-9);
  const [across, down] = corners[0].borderRadius.split('/').map(parseFloat);
  assert.ok(Math.abs(across * 600 / 1440 - 18) < 1e-9 && Math.abs(down * 130 / 850 - 18) < 1e-9);
  assert.ok(easeJourney(0) < 1e-4 && easeJourney(1) > 1 - 1e-4);
});
