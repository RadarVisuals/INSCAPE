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

test('no two chapters share an address, whatever their names', () => {
  const same = [{ name: '' }, { name: 'Work' }, { name: 'Work' }, { name: 'Work 2' }, { name: 'Work' }];
  const slugs = same.map((_, number) => chapterSlug(same, number));
  assert.deepEqual(slugs, ['', 'work', 'work-2', 'work-2-2', 'work-3']);
  assert.equal(new Set(slugs).size, slugs.length);
  slugs.forEach((slug, number) => assert.equal(chapterOfSlug(same, slug), number));
});

test('an address that cannot be read opens the landing', () => {
  const chapters = [{ name: '' }, { name: 'Work' }];
  assert.equal(chapterOfSlug(chapters, '100%'), 0);
  assert.equal(chapterOfSlug(chapters, '%E0%A4%A'), 0);
});
