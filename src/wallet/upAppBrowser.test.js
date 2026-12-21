import assert from 'node:assert/strict';
import test from 'node:test';
import { isInUpAppBrowser, watchUpAppBrowser } from './upAppBrowser.js';

function announce(target, rdns) {
  target.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { rdns } } }));
}

test('only the UP app marks its own browser', () => {
  assert.equal(isInUpAppBrowser({ lukso: { isInAppBrowser: true } }), true);
  assert.equal(isInUpAppBrowser({ lukso: {} }), false);
  assert.equal(isInUpAppBrowser({}), false);
});

test('a late UP app provider is noticed once, the desktop extension never', () => {
  const target = new EventTarget();
  let detections = 0;
  watchUpAppBrowser(() => { detections += 1; }, target);
  announce(target, 'cloud.universalprofile');
  assert.equal(detections, 0);
  announce(target, 'cloud.universalprofile.mobile');
  announce(target, 'cloud.universalprofile.mobile');
  assert.equal(detections, 1);
});
