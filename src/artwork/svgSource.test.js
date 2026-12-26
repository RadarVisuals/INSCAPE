import test from 'node:test';
import assert from 'node:assert/strict';
import { isRecovering, inlineSvgShape, readSvgArtwork } from './svgSource.js';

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

test('every part of a download that arrives is reported, so a slow one is not given up', async t => {
  let part = 0;
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    pull(stream) { if (part++ < 3) stream.enqueue(new TextEncoder().encode(' ')); else stream.close(); },
  })));
  const arrived = t.mock.fn();
  // There is no DOMParser here: only the download matters.
  await assert.rejects(readSvgArtwork('https://example.com/art.svg', undefined, arrived));
  assert.equal(arrived.mock.callCount(), 3);
});

test('a picture that is still being read does not count as one that failed to load', () => {
  assert.equal(isRecovering(null, null), false);
  assert.equal(isRecovering('https://a.example/art.svg', null), false);
  assert.equal(isRecovering('https://a.example/art.svg', 'https://a.example/art.svg'), true);
});
