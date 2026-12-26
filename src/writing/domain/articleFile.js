import { keccak256, sha256 } from 'viem';
import { hasAllowedKeys, hasExactKeys } from '../../app/recordValidation.js';
import { ARTICLE_TYPE } from '../../studio/text/domain/article.js';
import { PROFILE_DOCUMENT_LIMITS } from '../../publication/domain/constants.js';
import { isValidCid } from '../../publication/domain/cidValidation.js';
import { canonicalize } from '../../publication/domain/canonicalize.js';
import { isValidPublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';
import { ARTICLE_ID, firstArtwork, INTRODUCTION_MAX_LENGTH, isDate, MAX_ARTICLES, validArticleEntries } from './writingCollection.js';

// A published article is a file of its own on IPFS. The profile document holds
// only its listing: what its small page shows, where the file is, and the hash
// that proves a reader has the right one.
export const ARTICLE_FILE_TYPE = 'inscape.article';
export const ARTICLE_FILE_VERSION = 1;
const FILE_KEYS = ['type', 'version', 'id', 'title', 'introduction', 'font', 'body'];
// How LSP3 and LSP4 prove a linked file.
const HASH_METHOD = 'keccak256(utf8)';
const OPENING_LENGTH = 420;
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

// The address IPFS gives a file that fits in one block (up to 256 KiB).
function cidOf(bytes) {
  let bits = 0, buffer = 0, cid = 'b';
  for (const byte of [0x01, 0x55, 0x12, 0x20, ...sha256(bytes, 'bytes')]) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) { bits -= 5; cid += BASE32[(buffer >> bits) & 31]; }
    buffer &= (1 << bits) - 1;
  }
  return bits ? cid + BASE32[(buffer << (5 - bits)) & 31] : cid;
}

// The editor writes a setting that is not used as null, or leaves it out.
function withoutUnusedSettings(node) {
  const { attrs, content, marks, ...rest } = node;
  const used = attrs && Object.fromEntries(Object.entries(attrs).filter(([, value]) => value !== null));
  return { ...rest, ...(used && Object.keys(used).length && { attrs: used }),
    ...(content && { content: content.map(withoutUnusedSettings) }), ...(marks && { marks: marks.map(withoutUnusedSettings) }) };
}

// Entries are replaced, never changed, so each file is made and hashed once.
const files = new WeakMap();

// Dates stand in the listing, so the same words always make the same file.
export function articleFile(entry) {
  if (!files.has(entry)) files.set(entry, writeFile(entry));
  return files.get(entry);
}

function writeFile({ id, introduction, article }) {
  const text = JSON.stringify(canonicalize({ type: ARTICLE_FILE_TYPE, version: ARTICLE_FILE_VERSION, id,
    title: article.title, introduction, font: article.font, body: withoutUnusedSettings(article.content) }));
  const bytes = new TextEncoder().encode(text);
  return { text, hash: keccak256(bytes), url: 'ipfs://' + cidOf(bytes) };
}

const wordsOf = node => node.type === 'text' ? node.text : (node.content || []).map(wordsOf).join(node.type === 'listItem' ? ' ' : '');

function openingOf(entry) {
  const blocks = [];
  let room = OPENING_LENGTH;
  for (const node of entry.article.content.content || []) {
    const text = wordsOf(node).trim().slice(0, room);
    if (!text) continue;
    blocks.push({ text, ...(node.type === 'heading' && { heading: true }) });
    room -= text.length;
    if (room <= 0) break;
  }
  return blocks;
}

// What the small page of an article shows.
export function articleSummary(entry) {
  const cover = firstArtwork(entry)?.attrs.asset.media.url;
  return { id: entry.id, title: entry.article.title, introduction: entry.introduction,
    createdAt: entry.createdAt, updatedAt: entry.updatedAt, opening: openingOf(entry), ...(cover && { cover }) };
}

const validCover = cover => typeof cover === 'string' && cover.length <= PROFILE_DOCUMENT_LIMITS.maxUrlLength && isValidPublishedAssetUrl(cover);

export function articleListing(entry) {
  const { cover, ...summary } = articleSummary(entry);
  const { hash, url } = articleFile(entry);
  const file = { url, verification: { method: HASH_METHOD, data: hash } };
  // A picture stored whole on the blockchain is too large to list twice.
  return { ...summary, ...(validCover(cover) && { cover }), file };
}

const string = (value, maximum) => typeof value === 'string' && value.length <= maximum;
function validFile(file) {
  return hasExactKeys(file, ['url', 'verification']) && string(file.url, 200) && file.url.startsWith('ipfs://') && isValidCid(file.url.slice(7))
    && hasExactKeys(file.verification, ['method', 'data']) && file.verification.method === HASH_METHOD
    && string(file.verification.data, 66) && /^0x[0-9a-f]{64}$/u.test(file.verification.data);
}
function validListing(item) {
  return hasAllowedKeys(item, ['id', 'title', 'introduction', 'createdAt', 'updatedAt', 'opening', 'file'], ['cover'])
    && string(item.id, 100) && ARTICLE_ID.test(item.id) && string(item.title, 160) && string(item.introduction, INTRODUCTION_MAX_LENGTH)
    && isDate(item.createdAt) && isDate(item.updatedAt) && (item.cover === undefined || validCover(item.cover))
    && Array.isArray(item.opening) && item.opening.length <= OPENING_LENGTH
    && item.opening.every(block => hasAllowedKeys(block, ['text'], ['heading']) && string(block.text, OPENING_LENGTH) && [undefined, true].includes(block.heading))
    && item.opening.reduce((total, block) => total + block.text.length, 0) <= OPENING_LENGTH
    && validFile(item.file);
}
export const validArticleListings = items => Array.isArray(items) && items.length <= MAX_ARTICLES
  && items.every(validListing) && new Set(items.map(item => item.id)).size === items.length;

// The article in a file, with the dates it is listed under.
export function entryFromFile(file, { createdAt, updatedAt }) {
  if (!hasExactKeys(file, FILE_KEYS) || file.type !== ARTICLE_FILE_TYPE || file.version !== ARTICLE_FILE_VERSION) throw new Error('This is not an Inscape article.');
  const entry = { id: file.id, createdAt, updatedAt, introduction: file.introduction,
    article: { documentType: ARTICLE_TYPE, version: 1, title: file.title, font: file.font, content: file.body } };
  if (!validArticleEntries([entry])) throw new Error('This is not an Inscape article.');
  return entry;
}

// The one listing this file belongs to, if Inscape wrote it exactly like this.
export function listingOfFile(text, listings = []) {
  const file = JSON.parse(text);
  const listing = listings.find(item => item.id === file?.id);
  if (!listing) return null;
  const written = articleFile(entryFromFile(file, listing));
  return written.text === text && written.hash === listing.file.verification.data && written.url === listing.file.url ? listing : null;
}
