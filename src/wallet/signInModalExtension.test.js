import assert from 'node:assert/strict';
import test from 'node:test';
import { putExtensionFirst, withPhoneFallback } from './signInModalExtension.js';

// LUKSO's view with its buttons, in an open sign-in modal.
function openView() {
  const view = new EventTarget();
  view.isConnected = true;
  view.modal = { open: true };
  view.getRootNode = () => ({ host: view.modal });
  view.codes = 0;
  view.requestUpdate = () => {};
  view.handleConnectMobile = () => { view.codes += 1; };
  view.answer = (type, detail) => view.dispatchEvent(new CustomEvent(type, { detail }));
  return view;
}
const page = { hasFocus: () => true };
const press = (view, connect) => withPhoneFallback(view, connect, { page, codeMs: 5 })();
const failing = (view, error) => press(view, async () => view.answer('on-error', { error }));

test('the code for the phone comes when the extension is missing or fails', async () => {
  const missing = openView();
  await press(missing, async () => {});
  assert.equal(missing.codes, 1);
  for (const error of [{ code: -32001 }, new Error('wrapped', { cause: { code: -32001 } }), new Error('unknown'), undefined]) {
    const view = openView();
    await failing(view, error);
    assert.equal(view.codes, 1);
  }
});

test('the buttons stay after an answer the visitor can act on', async () => {
  for (const code of [4001, -32005, 4901]) {
    for (const error of [{ code }, new Error('wrapped', { cause: { code } })]) {
      const view = openView();
      await failing(view, error);
      assert.equal(view.codes, 0, String(code));
    }
  }
  const connected = openView();
  await press(connected, async () => connected.answer('on-connect', {}));
  assert.equal(connected.codes, 0);
});

test('a silent extension gives way to the code once, but not while its window is open', async () => {
  const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
  const ask = async (focused, close = false) => {
    const view = openView();
    let end;
    const options = { page: { hasFocus: () => focused }, silentMs: 500, codeMs: 5 };
    const asked = withPhoneFallback(view, () => new Promise(resolve => { end = resolve; }), options)();
    if (close) view.modal.open = false;
    await wait(700);
    const codes = view.codes;
    view.answer('on-error', { error: new Error('late') });
    end();
    await asked;
    return [codes, view.codes];
  };
  assert.deepEqual(await Promise.all([ask(true), ask(false), ask(true, true)]), [[1, 1], [0, 1], [0, 0]]);
});

test('the buttons come back when no code can be made', async () => {
  const view = openView();
  view.handleConnectMobile = () => { view.isConnecting = true; };
  await press(view, async () => {});
  assert.equal(view.isConnecting, true);
  await new Promise(resolve => { setTimeout(resolve, 50); });
  assert.equal(view.isConnecting, false);
});

test('the extension comes first on a computer whose browser can have it', () => {
  const order = facts => {
    const view = { ...facts, renderConnectors: () => ['phone', 'extension'] };
    putExtensionFirst({ get: () => ({ addInitializer: change => change(view) }) });
    return view.renderConnectors();
  };
  assert.deepEqual(order({ browserSupportExtension: true }), ['extension', 'phone']);
  assert.deepEqual(order({ browserSupportExtension: false }), ['phone', 'extension']);
  assert.deepEqual(order({ browserSupportExtension: true, device: { isMobile: true } }), ['phone', 'extension']);
});
