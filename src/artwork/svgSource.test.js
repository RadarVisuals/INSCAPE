import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineSvgShape } from './svgSource.js';

const base64 = svg => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

test('an inline SVG with only a viewBox takes its shape from the viewBox', () => {
  // Burnt Pix writes its art this way: no width or height of its own.
  const burnt = '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 1025 1025"><rect width="1025" height="1025"/></svg>';
  assert.deepEqual(inlineSvgShape(base64(burnt)), { width: 1025, height: 1025 });
  assert.deepEqual(inlineSvgShape(`data:image/svg+xml,${encodeURIComponent('<svg viewBox="0 0 300 100"></svg>')}`), { width: 300, height: 100 });
});

test('an SVG with its own size, or no SVG at all, keeps what the browser reports', () => {
  assert.equal(inlineSvgShape(base64('<svg width="40" height="20" viewBox="0 0 400 200"></svg>')), null);
  assert.equal(inlineSvgShape('https://example.com/art.svg'), null);
  assert.equal(inlineSvgShape(base64('<svg></svg>')), null);
});
