import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindowHistory } from './windowHistory.js';

// A browser with two pages behind the visitor. `run` lets everything that waits happen.
function setup(entries = [{ page: 'before' }, { page: 'here' }]) {
  const waiting = [];
  let at = entries.length - 1, listener;
  const go = offset => waiting.push(() => { at += offset; listener(); });
  const host = {
    setTimeout: action => waiting.push(action),
    addEventListener: (type, action) => { listener = action; },
    history: { get state() { return entries[at]; }, go,
      pushState(state) { entries.length = ++at; entries.push(state); } },
  };
  // The history itself moves a moment after it is asked to.
  const step = () => waiting.shift()();
  const run = () => { while (waiting.length) waiting.shift()(); };
  const closed = [], open = createWindowHistory(host);
  return { run, step, closed, history: host.history, open: (name, stays = () => false) => open(() => stays() ? false : closed.push(name)),
    back(steps = 1) { go(-steps); run(); }, forward() { go(1); run(); } };
}

test('back closes what is open, from the front, before it leaves the page', () => {
  const { open, back, run, closed, history } = setup();
  open('work'); run();
  open('information'); run();
  assert.deepEqual(history.state, { page: 'here', inscapeWindow: 2 });
  back();
  assert.deepEqual(closed, ['information']);
  back();
  assert.deepEqual(closed, ['information', 'work']);
  assert.deepEqual(history.state, { page: 'here' });
  back();
  assert.deepEqual(history.state, { page: 'before' });
});

test('back over several steps closes them all', () => {
  const { open, back, run, closed } = setup();
  open('work'); open('information'); run();
  back(2);
  assert.deepEqual(closed, ['information', 'work']);
});

test('what closes in another way takes its step along', () => {
  const { open, back, run, closed, history } = setup();
  const work = open('work'), information = open('information'); run();
  work(); information(); run();
  assert.deepEqual(history.state, { page: 'here' });
  assert.deepEqual(closed, []);
  back();
  assert.deepEqual(history.state, { page: 'before' });
});

test('a window that may not close yet stays, and back closes it later', () => {
  const { open, back, closed, run, history } = setup();
  let busy = true;
  open('publish', () => busy); run();
  back();
  assert.deepEqual(closed, []);
  assert.deepEqual(history.state, { page: 'here', inscapeWindow: 1 });
  busy = false; back();
  assert.deepEqual(closed, ['publish']);
  assert.deepEqual(history.state, { page: 'here' });
});

test('one window in place of another uses the same step', () => {
  const { open, back, run, closed, history } = setup();
  const first = open('first'); run();
  first(); open('second'); run();
  assert.equal(history.state.inscapeWindow, 1);
  back();
  assert.deepEqual(closed, ['second']);
});

test('a window that opens while another one leaves keeps its own step', () => {
  const { open, step, run, closed, history } = setup();
  const first = open('first'); run();
  first(); step(); open('second'); run();
  assert.equal(history.state.inscapeWindow, 1);
  assert.deepEqual(closed, []);
});

test('forward finds nothing to open and returns', () => {
  const { open, back, forward, run, closed, history } = setup();
  open('work'); run(); back(); forward();
  assert.deepEqual(history.state, { page: 'here' });
  assert.deepEqual(closed, ['work']);
});

test('after a reload with a work open, back leaves the page at once', () => {
  const { open, back, run, closed, history } = setup([{ page: 'before' }, { page: 'here' },
    { page: 'here', inscapeWindow: 1 }, { page: 'here', inscapeWindow: 2 }]);
  run();
  assert.deepEqual(history.state, { page: 'here' });
  const work = open('work'); run(); work(); run();
  assert.deepEqual(closed, []);
  back();
  assert.deepEqual(history.state, { page: 'before' });
});
