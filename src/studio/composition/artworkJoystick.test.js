import test from 'node:test';
import assert from 'node:assert/strict';
import { joystickState } from './artworkJoystick.js';

test('the joystick presses the arrow keys of eight directions and rests near its centre', () => {
  assert.deepEqual(joystickState(0, 0).keys, []);
  assert.deepEqual(joystickState(6, -6).keys, []);
  assert.deepEqual(joystickState(40, 5).keys, ['ArrowRight']);
  assert.deepEqual(joystickState(-5, -40).keys, ['ArrowUp']);
  assert.deepEqual(joystickState(-30, 30).keys, ['ArrowDown', 'ArrowLeft']);
  assert.deepEqual(joystickState(300, 0).knob, { x: 30, y: 0 });
});
