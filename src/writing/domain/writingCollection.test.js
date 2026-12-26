import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addArticle, articleIsEmpty, articlesByRecentChange, assertValidWriting, bodyIsEmpty, changeArticle, createEmptyWriting,
  createWritingArticle, MAX_ARTICLES, readWriting, removeArticle,
} from './writingCollection.js';
import { mergeBackup } from '../../studio/saving/workspaceBackupMerge.js';

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';
const article = (id, at = '2026-12-01T10:00:00.000Z') => createWritingArticle(at, id);
const words = (entry, text) => ({ ...entry, article: { ...entry.article, content: { type: 'doc', content: [
  { type: 'paragraph', content: [{ type: 'text', text }] }] } } });

test('an empty profile starts with no articles, and stored Writing reads back unchanged', () => {
  assert.deepEqual(readWriting(null, A).articles, []);
  const writing = addArticle(createEmptyWriting(A), article('article:one'));
  assert.deepEqual(readWriting(JSON.stringify(writing), A), writing);
});

test('Writing refuses another profile, unknown fields and duplicate ids', () => {
  const writing = addArticle(createEmptyWriting(A), article('article:one'));
  assert.throws(() => readWriting(JSON.stringify(writing), B), /different profile/u);
  assert.throws(() => assertValidWriting({ ...writing, extra: true }), /Unsupported Writing/u);
  assert.throws(() => assertValidWriting({ ...writing, articles: [writing.articles[0], writing.articles[0]] }), /Invalid article/u);
  assert.throws(() => assertValidWriting({ ...writing, articles: [{ ...writing.articles[0], id: 'composition:one' }] }), /Invalid article/u);
});

test('changing an article keeps its id and creation date and moves it to the front', () => {
  let writing = addArticle(addArticle(createEmptyWriting(A), article('article:old')), article('article:new'));
  writing = changeArticle(writing, 'article:old', { introduction: 'Look closer.' }, '2026-12-02T10:00:00.000Z');
  const changed = writing.articles.find(entry => entry.id === 'article:old');
  assert.equal(changed.introduction, 'Look closer.');
  assert.equal(changed.createdAt, '2026-12-01T10:00:00.000Z');
  assert.equal(articlesByRecentChange(writing)[0].id, 'article:old');
  assert.throws(() => changeArticle(writing, 'article:gone', {}), /no longer exists/u);
  assert.deepEqual(removeArticle(writing, 'article:old').articles.map(entry => entry.id), ['article:new']);
});

test('an article with nothing written counts as empty', () => {
  const entry = article('article:one');
  assert.equal(articleIsEmpty(entry), true);
  assert.equal(articleIsEmpty(words(entry, 'The eye looks back.')), false);
  assert.equal(articleIsEmpty({ ...entry, introduction: 'Hello' }), false);
  assert.equal(bodyIsEmpty({ ...entry, introduction: 'Hello' }), true);
});

test('Writing holds a limited number of articles', () => {
  let writing = createEmptyWriting(A);
  for (let index = 0; index < MAX_ARTICLES; index++) writing = addArticle(writing, article('article:a' + index));
  assert.throws(() => addArticle(writing, article('article:last')), /can hold/u);
});

test('merging a backup adds new articles and never overwrites a different local article', () => {
  const local = addArticle(createEmptyWriting(A), words(article('article:shared'), 'Local words.'));
  const incoming = addArticle(addArticle(createEmptyWriting(A), words(article('article:shared'), 'Backup words.')), article('article:new'));
  const { workspace, stats } = mergeBackup({ library: null, compositions: null, textRecovery: null, writing: local },
    { library: null, compositions: null, textRecovery: null, writing: incoming }, 'imported', 'abcdef0123456789');
  const ids = workspace.writing.articles.map(entry => entry.id);
  assert.deepEqual(ids.sort(), ['article:new', 'article:shared', 'article:shared-abcdef012345'].sort());
  assert.equal(workspace.writing.articles.find(entry => entry.id === 'article:shared').article.content.content[0].content[0].text, 'Local words.');
  assert.equal(stats.conflicts.length, 1);
});
