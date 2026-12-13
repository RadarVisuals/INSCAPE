import test from 'node:test';
import assert from 'node:assert/strict';
import { furthestFitting, succeeds } from './furthestFitting.js';

test('an edit that does not fit stops at the last value that does, in either direction', () => {
  assert.equal(furthestFitting(10, 200, value => value <= 87), 87);
  assert.equal(furthestFitting(100, 0, value => value >= 42), 42);
  assert.equal(furthestFitting(10, 50, () => true), 50);
  assert.equal(furthestFitting(10, 50, value => value === 10), 10);
  const fits = succeeds(value => { if (value > 5) throw new Error('too big'); });
  assert.equal(fits(5), true); assert.equal(fits(6), false);
});
