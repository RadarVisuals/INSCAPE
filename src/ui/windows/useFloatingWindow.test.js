import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  captureFloatingWindowPointer,
  markFloatingWindowResizing,
  releaseFloatingWindowPointer,
} from './useFloatingWindow.js';

function pointerTarget() {
  const captures = new Set();
  return {
    captures,
    hasPointerCapture(pointerId) { return captures.has(pointerId); },
    releasePointerCapture(pointerId) { captures.delete(pointerId); },
    setPointerCapture(pointerId) { captures.add(pointerId); },
  };
}

test('pointer capture helpers retain and release the exact active pointer', () => {
  const currentTarget = pointerTarget();
  const event = { currentTarget, pointerId: 7 };
  captureFloatingWindowPointer(event);
  assert.deepEqual([...currentTarget.captures], [7]);
  releaseFloatingWindowPointer({ currentTarget, pointerId: 8 });
  assert.deepEqual([...currentTarget.captures], [7]);
  releaseFloatingWindowPointer(event);
  assert.deepEqual([...currentTarget.captures], []);
});

test('resize-state marking is symmetric and safe without a window element', () => {
  const attributes = new Set();
  const element = {
    dataset: {},
    removeAttribute(name) { attributes.delete(name); delete this.dataset.resizing; },
  };
  markFloatingWindowResizing(element, true);
  attributes.add('data-resizing');
  assert.equal(element.dataset.resizing, '');
  markFloatingWindowResizing(element, false);
  assert.equal(attributes.has('data-resizing'), false);
  assert.equal('resizing' in element.dataset, false);
  assert.doesNotThrow(() => markFloatingWindowResizing(null, false));
});

test('headless hook owns viewport clamping, cancellation paths and the stable public interface', async () => {
  const source = await readFile(new URL('./useFloatingWindow.js', import.meta.url), 'utf8');
  assert.match(source, /addEventListener\?\.\('resize', handleResize\)/);
  assert.match(source, /clampFloatingWindowSize\(current, nextViewport\)/);
  assert.match(source, /clampFloatingWindowPosition\(position, nextSize, nextViewport\)/);
  assert.match(source, /pointerId !== event\.pointerId/);
  assert.match(source, /allowInteractiveTarget = false/);
  assert.match(source, /LATTICE_FLOATING_WINDOW_MOVE_CLICK_THRESHOLD/);
  assert.match(source, /event\.type === 'pointerup'/);
  assert.match(source, /suppressMoveClickRef\.current = false/);
  assert.match(source, /releaseFloatingWindowPointer\(event\)/);
  assert.match(source, /markFloatingWindowResizing\(resizeGestureRef\.current\?\.rack, false\)/);
  assert.match(source, /consumeClickSuppression: consumeMoveClickSuppression/);
  assert.match(source, /cancel: cancelMove/);
  assert.match(source, /rackWidthResize:/);
  assert.match(source, /resize: \{ begin: beginResize, finish: finishResize, keyDown: resizeByKey, update: updateResize \}/);
  assert.match(source, /windowPosition,/);
  assert.match(source, /windowSize,/);
  assert.match(source, /initialSize = null/);
  assert.match(source, /initialSize\s*\? clampFloatingWindowSize\(initialSize, initialViewport\)/);
});

test('Browser workspace delegates only floating-window behavior to the extracted hook', async () => {
  const source = await readFile(new URL('../../library/browser/useBrowserWorkspace.js', import.meta.url), 'utf8');
  assert.match(source, /useFloatingWindow\(\)/);
  assert.match(source, /move: floatingWindow\.move/);
  assert.match(source, /rackWidthResize: floatingWindow\.rackWidthResize/);
  assert.match(source, /resize: floatingWindow\.resize/);
  assert.match(source, /windowPosition: floatingWindow\.windowPosition/);
  assert.match(source, /windowSize: floatingWindow\.windowSize/);
  assert.doesNotMatch(source, /resizeGestureRef|moveGestureRef|data\.resizing|addEventListener\?\.\('resize'/);
});
