import { assertArticle, ARTICLE_TYPE, exact } from '../../studio/text/domain/article.js';
import { normalizeProfileAddress } from '../../library/config.js';

// The owner's local articles for Writing. One row per profile in the workspace,
// next to the Library and the scape drafts, and part of every backup.
export const WRITING_COLLECTION_TYPE = 'inscape-local-writing';
export const WRITING_COLLECTION_VERSION = 1;
export const MAX_ARTICLES = 64;
export const INTRODUCTION_MAX_LENGTH = 600;
export const ARTICLE_ID = /^article:[A-Za-z0-9_-]{1,80}$/u;

const isDate = value => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));

export function createEmptyWriting(profileAddress) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!profile) throw new TypeError('A valid profile address is required.');
  return { documentType: WRITING_COLLECTION_TYPE, version: WRITING_COLLECTION_VERSION, profileAddress: profile, articles: [] };
}

export function assertValidWriting(value, profileAddress) {
  if (!exact(value, ['documentType', 'version', 'profileAddress', 'articles'])
    || value.documentType !== WRITING_COLLECTION_TYPE || value.version !== WRITING_COLLECTION_VERSION
    || !Array.isArray(value.articles) || value.articles.length > MAX_ARTICLES) throw new Error('Unsupported Writing record.');
  const profile = normalizeProfileAddress(value.profileAddress);
  if (!profile || profile !== value.profileAddress) throw new Error('Invalid Writing profile.');
  if (profileAddress !== undefined && profile !== normalizeProfileAddress(profileAddress)) throw new Error('Writing belongs to a different profile.');
  assertArticleEntries(value.articles);
  return value;
}

// The same article entries live in Writing and, once published, in the profile document.
function assertArticleEntries(entries) {
  const ids = new Set();
  for (const entry of entries) {
    if (!exact(entry, ['id', 'createdAt', 'updatedAt', 'introduction', 'article'])
      || !ARTICLE_ID.test(entry.id) || ids.has(entry.id)
      || !isDate(entry.createdAt) || !isDate(entry.updatedAt)
      || typeof entry.introduction !== 'string' || entry.introduction.length > INTRODUCTION_MAX_LENGTH) throw new Error('Invalid article in Writing.');
    ids.add(entry.id);
    assertArticle(entry.article);
  }
}
export function validArticleEntries(entries) {
  if (!Array.isArray(entries) || entries.length > MAX_ARTICLES) return false;
  try { assertArticleEntries(entries); return true; } catch { return false; }
}

export function readWriting(raw, profileAddress) {
  if (raw === null || raw === undefined) return createEmptyWriting(profileAddress);
  return assertValidWriting(JSON.parse(raw), profileAddress);
}

function newArticleId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return 'article:' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

// A Writing article reads as a page: a serif face and no frame of its own.
export function createWritingArticle(now = new Date().toISOString(), id = newArticleId()) {
  return {
    id, createdAt: now, updatedAt: now, introduction: '',
    article: { documentType: ARTICLE_TYPE, version: 1, title: '', font: 'literata', content: { type: 'doc', content: [{ type: 'paragraph' }] } },
  };
}

// `writing` was read through assertValidWriting, so a change checks only the
// article it touches: checking all of them on every keystroke made typing slow.
export function addArticle(writing, entry) {
  if (writing.articles.length >= MAX_ARTICLES) throw new Error(`Writing can hold ${MAX_ARTICLES} articles.`);
  if (writing.articles.some(item => item.id === entry?.id)) throw new Error('Invalid article in Writing.');
  assertArticleEntries([entry]);
  return { ...writing, articles: [entry, ...writing.articles] };
}

export function changeArticle(writing, id, change, now = new Date().toISOString()) {
  const current = writing.articles.find(entry => entry.id === id);
  if (!current) throw new Error('This article no longer exists.');
  const next = { ...current, ...change, id, createdAt: current.createdAt, updatedAt: now };
  assertArticleEntries([next]);
  return { ...writing, articles: writing.articles.map(entry => entry.id === id ? next : entry) };
}

export function removeArticle(writing, id) {
  return { ...writing, articles: writing.articles.filter(entry => entry.id !== id) };
}

// Newest work first, so the article you were writing is always at hand.
export function articlesByRecentChange(writing) {
  return [...writing.articles].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export const firstArtwork = entry => entry.article.content.content?.find(node => node.type === 'artwork') || null;

export const bodyIsEmpty = entry => (entry.article.content.content || [])
  .every(block => block.type === 'paragraph' && !block.content?.length);

export const articleIsEmpty = entry => !entry.article.title.trim() && !entry.introduction.trim() && bodyIsEmpty(entry);
