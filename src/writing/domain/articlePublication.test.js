import assert from 'node:assert/strict';
import test from 'node:test';
import { articlesWith, articlesWithout, articleState, compareArticles, newestFirst, takeOnlineArticle } from './articlePublication.js';
import { basisWithSent } from '../../publication/domain/onlineBasis.js';
import { emptyBasis } from '../../publication/storage/onlineBasisStorage.js';
import { articleListing } from './articleFile.js';
import { addArticle, createEmptyWriting, createWritingArticle } from './writingCollection.js';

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

test('an article published elsewhere since is newer online, one written on here is not', () => {
  const first = article('article:one', 'Stairs'), other = article('article:two', 'Hood');
  const { basis } = compareArticles(emptyBasis(), [first, other], [articleListing(first), articleListing(other)], '1');
  const elsewhere = { ...first, introduction: 'Written on the other computer' };
  const published = [articleListing(elsewhere), articleListing(other)];
  const mine = { ...other, introduction: 'Written here' };
  const { held, edited } = compareArticles(basis, [first, mine], published, '2');
  assert.deepEqual([held, edited], [{ [first.id]: 'newer' }, []]);
  assert.equal(articleState(first, published, held), 'newer');
  assert.equal(articleState(mine, published, held), 'changed');
  assert.equal(articleState(mine, published, compareArticles(emptyBasis(), [mine], published, '2').held), 'unsure');
});

test('publishing over a newer article counts as up to date once it is online', () => {
  const first = article('article:one', 'Stairs');
  const elsewhere = { ...first, introduction: 'There' }, mine = { ...first, introduction: 'Here' };
  const before = compareArticles(compareArticles(emptyBasis(), [first], [articleListing(first)], '1').basis,
    [mine], [articleListing(elsewhere)], '2');
  assert.deepEqual(before.held, { [first.id]: 'newer' });
  const sent = basisWithSent(before.basis, before.items, before.held, [first.id], '3');
  const later = { ...mine, introduction: 'Here, and further' };
  assert.deepEqual(compareArticles(sent, [later], [articleListing(mine)], '3').held, {});
});

test('taking the online article keeps your own words as a copy when there are any', () => {
  const mine = { ...article('article:one', 'Stairs'), introduction: 'Here' }, online = { ...mine, introduction: 'There' };
  const writing = addArticle(createEmptyWriting('0x' + '1'.repeat(40)), mine);
  assert.deepEqual(takeOnlineArticle(writing, online, false).articles, [online]);
  const [copy, taken] = takeOnlineArticle(writing, online, true, 'article:copy').articles;
  assert.deepEqual(taken, online);
  assert.deepEqual([copy.id, copy.introduction, copy.article.title], ['article:copy', 'Here', 'Stairs (this device)']);
});
