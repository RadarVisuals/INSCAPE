import { articleFile, articleListing } from './articleFile.js';
import { articleIsEmpty } from './writingCollection.js';

// 'local': only here. 'changed': online, with newer words here. 'online': the same in both places.
export function articleState(entry, published) {
  const online = published.find(item => item.id === entry.id);
  if (!online) return 'local';
  return online.file.verification.data === articleFile(entry).hash ? 'online' : 'changed';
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
