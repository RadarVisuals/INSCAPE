import { keccak256 } from 'viem';
import { withoutAssetFacts } from './currentAssetFacts.js';
import { publishedMediaUrl } from './publishedMedia.js';
import { canonicalize } from './canonicalize.js';

// Another computer can publish something newer than what this one holds. So this
// device remembers, for each scape, article and the profile details, which
// online version its own copy was made from. Without that, "different from what
// is online" could mean newer here as well as older here.
//
// basis = { items: { [id]: { publication, online, local } }, sent }
//   publication  the last publication in which this copy was up to date
//   online       fingerprint of the online version then
//   local        fingerprint of the copy here then
//   sent         what this device last sent to the wallet: { publication, items: { [id]: local } }

export const PROFILE_DETAILS = 'profile';

export const publicationId = document => `${document.revision}@${document.exportedAt}`;

const isEmpty = value => value === null || value === undefined
  || typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length;

// A published file rounds sizes, names pictures by their ipfs:// address and
// leaves out empty settings. That alone is no difference.
function asPublished(value) {
  if (typeof value === 'number') return Math.round(value * 1000) / 1000 || 0;
  if (typeof value === 'string') return publishedMediaUrl(value);
  if (Array.isArray(value)) return value.map(asPublished);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, asPublished(item)])
    .filter(([, item]) => !isEmpty(item)));
}

// The public facts of an NFT follow the Library in every publication, so they
// say nothing about who changed a scape last.
export const fingerprint = value =>
  keccak256(new TextEncoder().encode(JSON.stringify(canonicalize(asPublished(withoutAssetFacts(value))))));

// items: { id, local, online, same }. `online` is null for work that is not
// online, and `same` tells whether both hold the same work.
// `held` are the ones that may not replace the online version unasked:
//   'newer'   published elsewhere since this copy was made
//   'unsure'  different, and nothing here tells which one is newer
// `edited` are the held ones that hold work of their own here.
export function compareWithOnline(basis, items, publication) {
  const known = {}, held = {}, edited = [];
  for (const { id, local, online, same } of items) {
    const before = basis.items[id];
    if (online === null) {
      if (before) known[id] = before;
      continue;
    }
    const sent = basis.sent?.publication === publication ? basis.sent.items[id] : undefined;
    if (sent) known[id] = { publication, online, local: sent };
    else if (before && (before.publication === publication || before.online === online)) known[id] = { ...before, publication, online };
    else if (local === online || same?.()) known[id] = { publication, online, local };
    else {
      held[id] = before ? 'newer' : 'unsure';
      if (before) known[id] = before;
      if (before?.local !== local) edited.push(id);
    }
  }
  return { basis: { ...basis, items: known }, held, edited };
}

// After sending, the new publication holds the chosen work of this device and
// leaves the rest as it was. Changed work that was not chosen is not online, so
// it stays known as work of this device alone.
export function basisWithSent(basis, items, chosenIds, publication) {
  const sent = items.filter(({ id }) => chosenIds.includes(id));
  return { ...basis, sent: { publication, items: Object.fromEntries(sent.map(({ id, local }) => [id, local])) } };
}
