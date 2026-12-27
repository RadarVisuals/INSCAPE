import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { holdSignInModal } from './signInModalFocus.js';

const names = ['window', 'document', 'MutationObserver', 'requestAnimationFrame'];
const before = {};
let observers;
let frames;
let buttons;

class Modal extends EventTarget {
  open = true;
  isConnected = true;
  parentNode = {};
  handleClose() {
    this.open = false;
    this.dispatchEvent(new Event('on-close'));
  }
}

const press = key => {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
  window.dispatchEvent(event);
  return event;
};
const mutate = () => observers.forEach(callback => callback());

beforeEach(() => {
  for (const name of names) before[name] = globalThis[name];
  observers = new Set();
  frames = [];
  buttons = [];
  globalThis.window = new EventTarget();
  globalThis.document = { querySelectorAll: () => buttons };
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  globalThis.MutationObserver = class {
    constructor(callback) { this.callback = callback; }
    observe() { observers.add(this.callback); }
    disconnect() { observers.delete(this.callback); }
  };
});
afterEach(() => { for (const name of names) globalThis[name] = before[name]; });

const button = () => ({
  focused: 0, getClientRects: () => [1], closest: () => null, focus() { this.focused += 1; },
});

test('the page is out of reach while sign-in is open, and Escape closes it', () => {
  const page = { inert: false };
  const modal = new Modal();
  holdSignInModal(modal, { page });
  assert.equal(page.inert, true);
  press('a');
  assert.equal(modal.open, true);
  assert.equal(press('Escape').defaultPrevented, true);
  assert.equal(modal.open, false);
  assert.equal(page.inert, false);
  assert.equal(press('Escape').defaultPrevented, false, 'Escape is the page\'s own again');
});

test('the page comes back however the modal goes away', () => {
  const ways = {
    connected: modal => { modal.open = false; modal.dispatchEvent(new Event('on-connect')); },
    'closed without an event': modal => { modal.open = false; mutate(); },
    'removed while open': modal => { modal.isConnected = false; mutate(); },
    'released by its owner': (modal, release) => release(),
  };
  for (const [way, leave] of Object.entries(ways)) {
    const page = { inert: false };
    const modal = new Modal();
    leave(modal, holdSignInModal(modal, { page }));
    assert.equal(page.inert, false, way);
    assert.equal(observers.size, 0, way);
    assert.equal(frames.length, 0, `${way}: only a visitor who closes it returns to the button`);
  }
});

test('closing returns to the sign-in button, also when the page draws it later', () => {
  const modal = new Modal();
  holdSignInModal(modal, { page: { inert: false } });
  modal.handleClose();
  frames.shift()();
  buttons = [button()];
  frames.shift()();
  assert.equal(buttons[0].focused, 1);
  assert.equal(frames.length, 0);
});

test('a visitor who already moves on keeps their own place', () => {
  const modal = new Modal();
  holdSignInModal(modal, { page: { inert: false } });
  modal.handleClose();
  buttons = [button()];
  press('Tab');
  frames.shift()();
  assert.equal(buttons[0].focused, 0);
});

test('going back in the browser closes sign-in and leaves the focus to the new page', () => {
  const page = { inert: false };
  const modal = new Modal();
  holdSignInModal(modal, { page });
  buttons = [button()];
  window.dispatchEvent(new Event('popstate'));
  assert.equal(modal.open, false);
  assert.equal(page.inert, false);
  frames.forEach(frame => frame());
  assert.equal(buttons[0].focused, 0);
});

test('on the landing Escape and a click beside it keep the modal, and Escape leaves the QR code', () => {
  const modal = new Modal();
  let gone = 0;
  holdSignInModal(modal, { page: { inert: false }, landing: true, onGone: () => { gone += 1; } });
  modal.modalView = 'qr_code';
  press('Escape');
  assert.equal(modal.open, true);
  assert.equal(modal.modalView, 'up_connection');
  const beside = new Event('on-backdrop-click', { bubbles: true });
  let stopped = false;
  beside.stopPropagation = () => { stopped = true; };
  window.dispatchEvent(beside);
  assert.equal(stopped, true, 'the click never reaches the modal');
  window.dispatchEvent(new Event('popstate'));
  assert.equal(modal.open, false);
  assert.equal(gone, 1);
  assert.equal(frames.length, 0);
});
