import test from 'node:test';
import assert from 'node:assert/strict';
import { movesFocusByKeyboard } from './keyboardFocus.js';

const on = list => ({ closest: selector => list && selector.includes(list) ? {} : null });

test('Tab turns the focus ring on, and so do arrows inside a menu or toolbar', () => {
  assert.ok(movesFocusByKeyboard({ key: 'Tab', target: on() }));
  assert.ok(movesFocusByKeyboard({ key: 'Tab', shiftKey: true, target: on() }));
  assert.ok(movesFocusByKeyboard({ key: 'ArrowDown', target: on('[role=menu]') }));
});

test('shortcuts, typing and moving a work never turn it on', () => {
  for (const key of ['v', ' ', 'Escape', 'Enter', 'Delete', 'Shift', 'Control', 'ArrowLeft'])
    assert.ok(!movesFocusByKeyboard({ key, target: on() }), key);
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey'])
    assert.ok(!movesFocusByKeyboard({ key: 'Tab', [modifier]: true, target: on('[role=menu]') }), modifier);
});
