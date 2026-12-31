import assert from 'node:assert/strict';
import test from 'node:test';
import { areHere, whenHere } from './together.js';

test('the parts of a screen are here once the last one is, and each is fetched once', async () => {
  const asked = [];
  const arrive = {};
  const load = part => { asked.push(part); return new Promise(resolve => { arrive[part] = resolve; }); };
  const all = whenHere(['/a.svg', '/b.svg'], { load });
  await Promise.resolve();
  arrive['/a.svg']();
  await whenHere(['/a.svg'], { load });
  assert.equal(areHere(['/a.svg']), true);
  assert.equal(areHere(['/a.svg', '/b.svg']), false);
  arrive['/b.svg']();
  await all;
  assert.equal(areHere(['/a.svg', '/b.svg']), true);
  assert.deepEqual(asked, ['/a.svg', '/b.svg']);
});

test('a part that does not come holds nothing up', async () => {
  await whenHere(['/gone.svg'], { load: () => Promise.reject(new Error('404')) });
  assert.equal(areHere(['/gone.svg']), true);
});
