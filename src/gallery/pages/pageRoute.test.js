import assert from 'node:assert/strict';
import test from 'node:test';
import { pagePlace, pageRoute, pagesAround } from './pageRoute.js';

// Three groups: a bento with three works, a bento alone, a bento with one work.
const groups = [{ pages: [0, 1, 2, 3] }, { pages: [4] }, { pages: [5, 6] }];

test('going on visits every page once, in order', () => {
  const visited = [0];
  while (pageRoute(groups, visited.at(-1)).next !== null) visited.push(pageRoute(groups, visited.at(-1)).next);
  assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 6]);
  while (pageRoute(groups, visited.at(-1)).previous !== null) visited.push(pageRoute(groups, visited.at(-1)).previous);
  assert.deepEqual(visited.slice(7), [5, 4, 3, 2, 1, 0]);
});

test('down and up go to the page that opens a group', () => {
  assert.equal(pageRoute(groups, 2).down, 4);
  assert.equal(pageRoute(groups, 2).up, 0);
  assert.equal(pageRoute(groups, 0).up, null);
  assert.equal(pageRoute(groups, 4).up, 0);
  assert.equal(pageRoute(groups, 6).down, null);
});

test('every step a visitor can take leads to a page that is already there', () => {
  const shown = groups.map(group => group.pages[0]);
  for (const index of [0, 1, 2, 3, 4, 5, 6]) {
    const around = pagesAround(groups, shown, index), { next, previous, up, down } = pageRoute(groups, index);
    for (const page of [next, previous, up, down]) assert.ok(page === null || around.includes(page));
  }
});

test('the next work lies beside the page and the next group below it', () => {
  const shown = [1, 4, 5], mounted = pagesAround(groups, shown, 1);
  const place = page => pagePlace(groups, shown, mounted, 1, page);
  assert.deepEqual(place(1), { x: 0, y: 0 });
  assert.deepEqual(place(2), { x: 1, y: 0 });
  assert.deepEqual(place(0), { x: -1, y: 0 });
  assert.deepEqual(place(4), { x: 0, y: 1 });
});
