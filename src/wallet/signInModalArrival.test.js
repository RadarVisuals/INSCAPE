import assert from 'node:assert/strict';
import test from 'node:test';
import { showWhole } from './signInModalArrival.js';

const modal = connectors => ({
  open: true, connectors, arriving: false,
  toggleAttribute(name, on) { assert.equal(name, 'data-arriving'); this.arriving = on; },
});

test('the sign-in modal stays unseen until its buttons are there', async () => {
  const slow = modal([]);
  const shown = showWhole(slow);
  await new Promise(resolve => { setTimeout(resolve, 40); });
  assert.equal(slow.arriving, true);
  slow.connectors = [{}];
  await shown;
  assert.equal(slow.arriving, false);
});

test('the sign-in modal shows itself anyway when a button does not come', async () => {
  const stuck = modal([]);
  await showWhole(stuck, { mostMs: 30 });
  assert.equal(stuck.arriving, false);
});
