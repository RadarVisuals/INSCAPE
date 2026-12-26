import { articleIsEmpty } from './writingCollection.js';

const canonical = value => JSON.stringify(value, (key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().filter(name => item[name] !== null).map(name => [name, item[name]])) : item);
// Opening an article or undoing a change moves its date, not what it says.
const words = ({ introduction, article }) => canonical({ introduction, article });

// 'local': only here. 'changed': online, with newer words here. 'online': the same in both places.
export function articleState(entry, published) {
  const online = published.find(item => item.id === entry.id);
  if (!online) return 'local';
  return words(online) === words(entry) ? 'online' : 'changed';
}

export function articlesWith(published, entry) {
  if (articleIsEmpty(entry)) throw new Error('This article is still empty.');
  if (!entry.article.title.trim()) throw new Error('Give your article a title first.');
  const known = published.some(item => item.id === entry.id);
  return known ? published.map(item => item.id === entry.id ? entry : item) : [entry, ...published];
}

export const articlesWithout = (published, id) => published.filter(item => item.id !== id);

export const newestFirst = articles => [...articles].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
