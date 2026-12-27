import test from 'node:test';
import assert from 'node:assert/strict';
import { listenToFrame } from './frameInput.js';

function fixture() {
  const listeners = {}, own = { closest: () => ({}) }, elsewhere = { closest: () => null };
  const host = { ...own, getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 100 }) };
  const changes = []; let finished = 0;
  const frame = { value: 'start', pan: (value, move) => ({ value, move }), zoom: (value, factor, point) => ({ value, factor, point }),
    onChange: change => changes.push(change), onFinish: () => { finished++; } };
  const stop = listenToFrame(host, () => frame, {
    addEventListener: (type, listener) => { listeners[type] = listener; },
    removeEventListener: type => { delete listeners[type]; } }, apply => ({ push: apply, stop: () => {} }));
  const send = (type, event) => {
    const seen = { prevented: false, stopped: false };
    listeners[type]({ type, target: host, stopPropagation: () => {}, preventDefault: () => { seen.prevented = true; }, stopImmediatePropagation: () => { seen.stopped = true; }, ...event });
    return seen;
  };
  return { listeners, own, elsewhere, changes, send, stop, finished: () => finished };
}

test('every way out of framing keeps the result', () => {
  for (const [type, event] of [
    ['pointerdown', 'elsewhere'], ['focusin', 'elsewhere'], ['pagehide', {}],
    ['keydown', { key: 'Escape' }], ['keydown', { key: 'Enter' }], ['keydown', { key: 'z', ctrlKey: true }],
  ]) {
    const f = fixture();
    f.send(type, event === 'elsewhere' ? { target: f.elsewhere } : event);
    assert.equal(f.finished(), 1, `${type} ${event.key || ''}`);
  }
});

test('the frame and its toolbar do not end framing', () => {
  const f = fixture();
  f.send('pointerdown', { target: f.own }); f.send('focusin', { target: f.own }); f.send('keydown', { target: f.own, key: 'Enter' });
  assert.equal(f.finished(), 0);
  f.stop();
  assert.deepEqual(f.listeners, {});
});

test('wheel and keys zoom and move the work instead of the canvas', () => {
  const f = fixture();
  assert.deepEqual(f.send('wheel', { deltaY: -500, clientX: 150, clientY: 100 }), { prevented: true, stopped: true });
  const { factor, point } = f.changes.pop();
  assert.ok(factor > 1);
  assert.deepEqual(point, { x: .25, y: .5 });
  f.send('keydown', { key: 'ArrowLeft' });
  assert.deepEqual(f.changes.pop(), { value: 'start', move: { x: -.1, y: 0 } });
  assert.deepEqual(f.send('wheel', { target: f.elsewhere, deltaY: 5 }), { prevented: false, stopped: false });
  // Delete must not reach the editor, but the browser keeps its own keys.
  assert.deepEqual(f.send('keydown', { key: 'Delete' }), { prevented: false, stopped: true });
  assert.equal(f.changes.length, 0);
});
