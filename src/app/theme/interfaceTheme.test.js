import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterfaceThemeStore, INTERFACE_THEME_KEY } from './interfaceTheme.js';

test('one device appearance persists independently of profile and artwork records', () => {
  const records = new Map([['composition', 'authored content']]);
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) };
  const target = { dataset: {} }, store = createInterfaceThemeStore({ storage, target });
  let notifications = 0; const unsubscribe = store.subscribe(() => notifications++);
  assert.equal(target.dataset.interfaceTheme, 'dark');
  store.setMode('light');
  assert.equal(target.dataset.interfaceTheme, 'light');
  assert.equal(records.get(INTERFACE_THEME_KEY), 'light');
  assert.equal(records.get('composition'), 'authored content');
  assert.equal(createInterfaceThemeStore({ storage }).getSnapshot().mode, 'light');
  assert.throws(() => store.setMode('carbon'), /Dark or Light/);
  assert.equal(notifications, 1); unsubscribe(); store.dispose();
});

test('failed persistence stays explicit, retries, and storage events synchronize other windows', () => {
  let broken = true, saved = null;
  const storage = { getItem: () => saved, setItem: (_key, value) => { if (broken) throw Error('Full'); saved = value; } };
  const events = new EventTarget(), target = { dataset: {} }, store = createInterfaceThemeStore({ storage, target, events });
  store.setMode('light'); assert.match(store.getSnapshot().error, /could not be saved/);
  assert.equal(saved, null); assert.equal(target.dataset.interfaceTheme, 'light');
  broken = false; store.setMode('light'); assert.equal(store.getSnapshot().error, null); assert.equal(saved, 'light');
  const event = new Event('storage'); Object.assign(event, { key: INTERFACE_THEME_KEY, newValue: 'dark' }); events.dispatchEvent(event);
  assert.equal(target.dataset.interfaceTheme, 'dark'); store.dispose();
  Object.assign(event, { newValue: 'light' }); events.dispatchEvent(event); assert.equal(target.dataset.interfaceTheme, 'dark');
});

test('everything stands in the colours of the page in view, and the last page to open covers the rest', () => {
  const painted = new Map(), saved = [];
  const storage = { getItem: () => null, setItem: key => saved.push(key) };
  const target = { dataset: {}, style: { setProperty: (name, value) => painted.set(name, value), removeProperty: name => painted.delete(name) } };
  const store = createInterfaceThemeStore({ storage, target });
  const tabs = {}, preview = {};
  assert.equal(target.dataset.palette, 'charcoal');
  store.showColours(tabs, null);
  assert.equal(target.dataset.palette, 'charcoal');
  store.showColours(preview, 210);
  assert.equal(target.dataset.palette, 'own');
  const dark = painted.get('--palette-canvas');
  store.setMode('light');
  assert.notEqual(painted.get('--palette-canvas'), dark);
  store.showColours(tabs, 'saffron');
  assert.equal(target.dataset.palette, 'own');
  store.showColours(preview, null);
  assert.equal(target.dataset.palette, 'saffron');
  assert.equal(painted.size, 0);
  store.hideColours(preview);
  assert.equal(target.dataset.palette, 'saffron');
  store.hideColours(tabs);
  assert.equal(target.dataset.palette, 'charcoal');
  assert.deepEqual(saved, [INTERFACE_THEME_KEY]);
  store.dispose();
});
