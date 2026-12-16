import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterSlug, chapterOfSlug } from './scapeRoomAddress.js';

const chapters = [{ start: 0, end: 0, name: '' }, { start: 1, end: 3, name: 'Wolkenstad, deel één' }, { start: 4, end: 4, name: '' }];

test('a chapter reads in a link by its name, the landing without one', () => {
  assert.equal(chapterSlug(chapters, 0), '');
  assert.equal(chapterSlug(chapters, 1), 'wolkenstad-deel-een');
  assert.equal(chapterSlug(chapters, 2), 'chapter-3');
});

test('a link opens its chapter, and the landing when it names none', () => {
  assert.equal(chapterOfSlug(chapters, 'wolkenstad-deel-een'), 1);
  assert.equal(chapterOfSlug(chapters, 'chapter-3'), 2);
  assert.equal(chapterOfSlug(chapters, 'gone'), 0);
  assert.equal(chapterOfSlug(chapters, ''), 0);
});

test('two chapters with one name each have their own address', () => {
  const chapters = [{ name: '' }, { name: 'Works' }, { name: 'Works' }];
  assert.deepEqual([1, 2].map(number => chapterSlug(chapters, number)), ['works', 'works-2']);
  assert.equal(chapterOfSlug(chapters, 'works-2'), 2);
});
