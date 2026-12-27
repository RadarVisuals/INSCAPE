import assert from 'node:assert/strict';
import test from 'node:test';
import { keccak256 } from 'viem';
import { loadArticle } from '../loadArticle.js';
import { articleFile, articleListing, entryFromFile, listingOfFile, validArticleListings } from './articleFile.js';
import { createWritingArticle } from './writingCollection.js';

function article(words = 'It bends here.') {
  const entry = createWritingArticle('2026-12-03T19:20:00.000Z', 'article:bend');
  entry.introduction = 'Where does the thread surface?';
  entry.article.title = 'The bend in the thread';
  entry.article.content.content = [
    { type: 'heading', attrs: { level: 2, textAlign: null }, content: [{ type: 'text', text: 'One' }] },
    { type: 'paragraph', attrs: { textAlign: null }, content: [{ type: 'text', text: words }] },
  ];
  return entry;
}

test('an article file holds the words, without dates or unused settings', () => {
  const entry = article();
  const file = JSON.parse(articleFile(entry).text);
  assert.deepEqual(file, { type: 'inscape.article', version: 1, id: 'article:bend', title: 'The bend in the thread',
    introduction: 'Where does the thread surface?', font: entry.article.font, body: { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'One' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'It bends here.' }] },
    ] } });
  const later = { ...entry, updatedAt: '2026-12-05T10:00:00.000Z' };
  assert.equal(articleFile(later).hash, articleFile(entry).hash, 'the same words are the same file');
  const back = entryFromFile(file, entry);
  assert.equal(articleFile(back).text, articleFile(entry).text);
  assert.equal(back.updatedAt, entry.updatedAt);
});

test('a listing says what the small page shows and where the file is', () => {
  const listing = articleListing(article('word '.repeat(400)));
  assert.deepEqual(listing.opening[0], { text: 'One', heading: true });
  assert.equal(listing.opening.reduce((total, block) => total + block.text.length, 0), 420);
  assert.match(listing.file.url, /^ipfs:\/\/bafkrei[a-z2-7]{52}$/u);
  assert.ok(validArticleListings([listing]));
  assert.ok(!validArticleListings([listing, listing]), 'one article is listed once');
  assert.ok(!validArticleListings([{ ...listing, cover: 'javascript:alert(1)' }]));
  assert.ok(!validArticleListings([{ ...listing, file: { ...listing.file, verification: { method: 'keccak256(utf8)', data: '0x12' } } }]));
});

test('an emoji on the edge of the opening is left out, not cut in half', () => {
  const { opening } = articleListing(article('w'.repeat(416) + '🌊 and more'));
  assert.equal(opening.at(-1).text, 'w'.repeat(416));
});

test('only the exact file belongs to a listing', () => {
  const entry = article();
  const listing = articleListing(entry), { text } = articleFile(entry);
  assert.equal(listingOfFile(text, [listing]), listing);
  assert.equal(listingOfFile(text, []), null);
  assert.equal(listingOfFile(' ' + text, [listing]), null);
  assert.equal(listingOfFile(articleFile(article('Other words.')).text, [listing]), null);
});

test('a reader gets the article only when its file has the listed hash', async () => {
  const entry = article('Read me.');
  const listing = articleListing(entry), { text } = articleFile(entry);
  const reply = body => async () => new Response(body, { headers: { 'content-type': 'application/json' } });
  await assert.rejects(loadArticle(listing, { fetchImpl: reply(text.replace('Read me.', 'Changed.')) }));
  const other = articleFile({ ...entry, id: 'article:other' }).text;
  const wrong = { ...listing, file: { ...listing.file, verification: { ...listing.file.verification, data: keccak256(new TextEncoder().encode(other)) } } };
  await assert.rejects(loadArticle(wrong, { fetchImpl: reply(other) }), /another article/u);
  const loaded = await loadArticle(listing, { fetchImpl: reply(text) });
  assert.equal(articleFile(loaded).text, text);
  assert.equal(loaded.createdAt, entry.createdAt);
});
