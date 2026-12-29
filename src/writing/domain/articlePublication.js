import { articleFile, articleListing } from './articleFile.js';
import { compareWithOnline } from '../../publication/domain/onlineBasis.js';
import { addArticle, articleIsEmpty, createWritingArticle } from './writingCollection.js';

const wordsOnline = (id, published) => published.find(item => item.id === id)?.file.verification.data ?? null;

// Which articles here may be older than the ones online.
export function compareArticles(basis, articles, published, publication) {
  const items = articles.map(entry => ({ id: entry.id, local: articleFile(entry).hash, online: wordsOnline(entry.id, published) }));
  return { items, ...compareWithOnline(basis, items, publication) };
}

// 'local': only here. 'online': the same in both places. 'changed': online, with
// newer words here. 'unsure': different, and either one can be newer. 'newer':
// published from another browser or computer since.
export function articleState(entry, published, held = {}) {
  const online = wordsOnline(entry.id, published);
  if (!online) return 'local';
  if (online === articleFile(entry).hash) return 'online';
  return held[entry.id] || 'changed';
}

const COPY_SUFFIX = ' (this device)';

// Puts the online article in the place of the one here. Words that exist only
// here stay, as an article of their own.
export function takeOnlineArticle(writing, online, keepOwn, copyId = createWritingArticle().id) {
  const own = writing.articles.find(entry => entry.id === online.id);
  const taken = { ...writing, articles: writing.articles.map(entry => entry.id === online.id ? online : entry) };
  if (!own || !keepOwn) return taken;
  const title = (own.article.title || 'Untitled article').slice(0, 160 - COPY_SUFFIX.length).trimEnd() + COPY_SUFFIX;
  return addArticle(taken, { ...own, id: copyId, article: { ...own.article, title } });
}

export function articlesWith(published, entry) {
  if (articleIsEmpty(entry)) throw new Error('This article is still empty.');
  if (!entry.article.title.trim()) throw new Error('Give your article a title first.');
  const listing = articleListing(entry);
  const known = published.some(item => item.id === entry.id);
  return known ? published.map(item => item.id === entry.id ? listing : item) : [listing, ...published];
}

export const articlesWithout = (published, id) => published.filter(item => item.id !== id);

export const newestFirst = articles => [...articles].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
