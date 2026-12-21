import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { ARTWORK_DOCUMENT_HTML, keepCanvasInPlace } from './artworkDocumentHost.js';

function host() {
  const listeners = {}, timers = [], forwarded = [], upward = [], loads = [];
  const urls = [], revoked = [], steps = [];
  const parent = { postMessage: data => upward.push(data) };
  const child = { postMessage: data => forwarded.push(JSON.parse(JSON.stringify(data))) };
  const frame = { contentWindow: child, style: {}, remove() {}, removeAttribute(name) {
    if (name === 'style') for (const key of Object.keys(this.style)) delete this.style[key];
  }, addEventListener: (_, callback) => { steps.push('listen'); loads.push(callback); },
  getBoundingClientRect: () => { steps.push(`measure ${frame.style.width}`); },
  set src(address) { steps.push('start'); frame.address = address; } };
  const svg = { createElementNS: () => ({}), documentElement: { append() {}, prepend() {} } };
  const context = {
    parent, addEventListener: (name, callback) => { listeners[name] = callback; },
    document: { createElement: () => frame, body: { append() { steps.push('attach'); } } },
    DOMParser: class { parseFromString() { return svg; } },
    XMLSerializer: class { serializeToString() { return '<svg/>'; } },
    setTimeout: callback => timers.push(callback), location: { pathname: '/artwork' },
    Blob, URL: {
      createObjectURL() { const url = `blob:test-${urls.length + 1}`; urls.push(url); return url; },
      revokeObjectURL: url => revoked.push(url),
    },
  };
  vm.runInNewContext(ARTWORK_DOCUMENT_HTML.match(/<script>([\s\S]*)<\/script>/)[1], context);
  const send = (data, source = parent) => listeners.message({ source, data });
  const source = (visible, options = {}) => send({ type: 'inscape:artwork-source', svg: '<svg/>', visible, ...options });
  const pinch = () => { let stopped = false; listeners.gesturestart({ preventDefault: () => { stopped = true; } }); return stopped; };
  return { pinch, send, source, frame, child, wait: () => timers.forEach(callback => callback()), loads,
    load: () => { send({ type: 'inscape:artwork-started' }, child); loads[0](); }, forwarded, upward, urls, revoked, steps, unload: () => listeners.pagehide() };
}
const visibility = visible => ({ type: 'inscape:html-artwork-visibility', visible });

test('only the current parent source can project the retained native document', () => {
  const h = host(), projection = { width: 96, height: 64, matrix: [-2.5, 0, 0, 2.5, 270, -.5] };
  h.source(true, { sourceId: 7, projection });
  assert.equal(h.frame.style.width, '96px');
  assert.equal(h.frame.style.transform, 'matrix(-2.5,0,0,2.5,270,-0.5)');
  const message = { type: 'inscape:artwork-projection', sourceId: 7, projection: null };
  h.send(message, h.child); h.send({ ...message, sourceId: 6 });
  h.send({ ...message, projection: { ...projection, matrix: [NaN, 0, 0, 1, 0, 0] } });
  assert.equal(h.frame.style.width, '96px');
  const updated = { ...projection, matrix: [0, -3, 3, 0, 20, 270] };
  h.send({ ...message, projection: updated });
  assert.equal(h.frame.style.transform, 'matrix(0,-3,3,0,20,270)');
  assert.equal(h.urls.length, 1);
  h.send(message); assert.deepEqual(h.frame.style, {});
  h.unload(); assert.deepEqual(h.revoked, h.urls);
});
test('an artwork starts in a frame that already has its size', () => {
  const h = host();
  h.source(true, { sourceId: 1, projection: { width: 96, height: 64, matrix: [1, 0, 0, 1, 0, 0] } });
  assert.deepEqual(h.steps, ['attach', 'measure 96px', 'listen', 'start']);
});
test('the latest visibility survives source preparation and child navigation', () => {
  const h = host(); h.send(visibility(true)); h.source(true); h.send(visibility(false));
  h.forwarded.length = 0; h.load(); assert.deepEqual(h.forwarded, [visibility(false)]);
  assert.equal(h.upward[0].type, 'inscape:artwork-loaded');
  h.send(visibility(true)); assert.deepEqual(h.forwarded.at(-1), visibility(true));
});
test('an initially hidden source receives pause on its first load', () => {
  const h = host(); h.source(false); h.load(); assert.deepEqual(h.forwarded, [visibility(false)]);
});
test('only parent booleans can alter visibility, and unrelated fields are not relayed', () => {
  const h = host(); h.source(true); h.load(); h.forwarded.length = 0;
  h.send(visibility(false), {}); h.send(visibility('false')); h.send(visibility(null));
  assert.deepEqual(h.forwarded, []);
  h.send({ ...visibility(false), unrelated: 'ignored' }); assert.deepEqual(h.forwarded, [visibility(false)]);
});
test('density and inspection still reach the same document without reloading it', () => {
  const h = host(); h.source(true);
  h.send({ type: 'inscape:artwork-density', scale: 2 }); h.load();
  h.send({ type: 'inscape:inspect-artwork' }); h.send({ type: 'inscape:release-artwork' });
  assert.deepEqual(h.forwarded.slice(-4), [{ type: 'inscape:artwork-density', scale: 2 }, visibility(true),
    { type: 'inscape:inspect-artwork' }, { type: 'inscape:release-artwork' }]);
});

test('one hundred artwork host lifetimes revoke their source URL without inspection creating copies', () => {
  for (let cycle = 0; cycle < 100; cycle++) {
    const h = host(); h.source(true); h.load();
    for (let inspection = 0; inspection < 10; inspection++) {
      h.send({ type: 'inscape:prepare-artwork', requestId: inspection });
      h.send({ type: 'inscape:inspect-artwork' });
      h.send({ type: 'inscape:release-artwork' });
    }
    h.source(true);
    assert.equal(h.urls.length, 1, 'the host keeps one document through inspection and duplicate source messages');
    assert.equal(h.revoked.length, 0, 'the live document still owns its source');
    h.unload();
    assert.deepEqual(h.revoked, h.urls, 'leaving the host releases its source URL');
  }
});

test('a browser that refuses a blob frame gets the artwork through an ordinary address', () => {
  const h = host(); h.source(true);
  h.loads[0](); // An empty error page is not the artwork.
  assert.deepEqual(h.upward, []);
  h.wait(); assert.equal(h.frame.address, '/artwork?svg');
  h.loads[1](); assert.deepEqual(h.forwarded, [{ type: 'inscape:svg', svg: '<svg/>' }]);
  h.send({ type: 'inscape:svg-shown' }, h.child);
  assert.deepEqual(h.upward.map(message => message.type), ['inscape:artwork-loaded']);
});
test('an artwork that started keeps its frame, however long it loads', () => {
  const h = host(); h.source(true);
  h.send({ type: 'inscape:artwork-started' }, h.child); h.wait();
  assert.equal(h.frame.address, h.urls[0]); assert.deepEqual(h.upward, []);
  h.loads[0](); assert.equal(h.upward.length, 1);
});
test('a browser that refused a blob frame before gets the ordinary address at once', () => {
  const h = host(); h.source(true, { direct: true });
  assert.equal(h.frame.address, '/artwork?svg'); assert.equal(h.loads.length, 1);
});
test('only Safari gets software canvases, and a WebGL canvas stays as it is', () => {
  const options = (vendor, type) => {
    class Canvas { getContext(_type, value) { return value; } }
    keepCanvasInPlace(vendor, Canvas);
    return new Canvas().getContext(type, { alpha: false });
  };
  assert.deepEqual(options('Apple Computer, Inc.', '2d'), { alpha: false, willReadFrequently: true });
  assert.deepEqual(options('Apple Computer, Inc.', 'webgl'), { alpha: false });
  assert.deepEqual(options('Google Inc.', '2d'), { alpha: false });
});
test('a pinch over a work never zooms the page around it', () => {
  assert.equal(host().pinch(), true);
});
