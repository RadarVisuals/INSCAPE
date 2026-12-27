import assert from 'node:assert/strict';
import test from 'node:test';
import { articlesWith, articlesWithout, articleState, newestFirst } from './articlePublication.js';
import { articleListing } from './articleFile.js';
import { createWritingArticle } from './writingCollection.js';

const article = (id, title, createdAt = '2026-12-01T10:00:00.000Z') => {
  const entry = createWritingArticle(createdAt, id);
  entry.article.title = title;
  return entry;
};

test('an article is online until its words change; a later date alone changes nothing', () => {
  const entry = article('article:one', 'Stairs');
  assert.equal(articleState(entry, []), 'local');
  assert.equal(articleState({ ...entry, updatedAt: '2026-12-02T10:00:00.000Z' }, [articleListing(entry)]), 'online');
  assert.equal(articleState({ ...entry, introduction: 'Down' }, [articleListing(entry)]), 'changed');
});

test('publishing one article leaves the others as they are online', () => {
  const one = article('article:one', 'Stairs'), two = article('article:two', 'Hood', '2026-12-03T10:00:00.000Z');
  const published = articlesWith(articlesWith([], one), two);
  assert.deepEqual(published, [articleListing(two), articleListing(one)]);
  const changed = { ...one, introduction: 'Down' };
  assert.deepEqual(articlesWith(published, changed), [articleListing(two), articleListing(changed)]);
  assert.deepEqual(articlesWithout(published, two.id), [articleListing(one)]);
  assert.deepEqual(newestFirst([one, two]), [two, one]);
});

test('an article needs words and a title before it goes online', () => {
  assert.throws(() => articlesWith([], article('article:one', '')), /still empty/u);
  assert.throws(() => articlesWith([], { ...article('article:one', ' '), introduction: 'Down' }), /title/u);
});
