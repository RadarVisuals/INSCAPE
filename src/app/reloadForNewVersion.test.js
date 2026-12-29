import assert from 'node:assert/strict';
import test from 'node:test';
import { mayReloadForPart, reloadForNewVersion } from './reloadForNewVersion.js';

const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};
// One page load: what the browser keeps between loads is passed in.
const load = (sessionStorage, type = 'navigate') => {
  const host = new EventTarget();
  host.reloads = 0;
  host.location = { reload: () => { host.reloads += 1; } };
  host.setTimeout = run => run();
  host.performance = { getEntriesByType: () => [{ type }] };
  Object.defineProperty(host, 'sessionStorage', { get: () => {
    if (!sessionStorage) throw new Error('Storage is blocked.');
    return sessionStorage;
  } });
  host.fail = () => {
    const event = new Event('vite:preloadError', { cancelable: true });
    host.dispatchEvent(event);
    return event.defaultPrevented;
  };
  reloadForNewVersion(host);
  return host;
};

for (const [name, kept] of [['with storage', storage()], ['without storage', null]]) {
  test(`a part that fails twice reloads the page once, ${name}`, () => {
    const first = load(kept);
    assert.equal(first.fail(), true);
    assert.equal(first.fail(), true, 'other parts wait for the same reload');
    assert.equal(first.reloads, 1);
    const second = load(kept, 'reload');
    assert.equal(second.fail(), false, 'the error reaches the page');
    assert.equal(second.fail(), false);
    assert.equal(second.reloads, 0);
  });
}

test('a part that fails because someone leaves does not bring them back', () => {
  const kept = storage();
  const host = load(kept);
  host.dispatchEvent(new Event('beforeunload'));
  host.fail();
  assert.equal(host.reloads, 0);
  const next = load(kept);
  next.fail();
  assert.equal(next.reloads, 1, 'the next page still has its turn');
});

test('a later release may reload the page again', () => {
  const host = { sessionStorage: storage() };
  assert.equal(mayReloadForPart(host, 1_000_000), true);
  assert.equal(mayReloadForPart(host, 1_060_000), false);
  assert.equal(mayReloadForPart(host, 1_700_000), true);
});
