import { useEffect, useState } from 'react';
import { fetchMetadataJson } from '../library/data/fetchMetadataJson.js';
import { resolveContentUrl } from '../library/data/resolveContentUrl.js';
import { PROFILE_DOCUMENT_IPFS_GATEWAY_URL } from '../library/config.js';
import { PROFILE_DOCUMENT_LIMITS } from '../publication/domain/constants.js';
import { entryFromFile } from './domain/articleFile.js';

const loaded = new Map();

// Reads a published article from its own file. The hash in the listing, which
// the maker confirmed on LUKSO, proves that these are the published words.
export async function loadArticle(listing, { fetchImpl, signal } = {}) {
  const { url, verification } = listing.file, hash = verification.data;
  if (!loaded.has(hash)) {
    const file = await fetchMetadataJson(resolveContentUrl(url, { ipfsGateway: PROFILE_DOCUMENT_IPFS_GATEWAY_URL }), { fetchImpl, signal,
      timeoutMs: 20_000, maxBytes: PROFILE_DOCUMENT_LIMITS.maxArticleBytes, verification });
    if (file?.id !== listing.id) throw new Error('This file holds another article.');
    entryFromFile(file, listing);
    loaded.set(hash, file);
  }
  return entryFromFile(structuredClone(loaded.get(hash)), listing);
}

// The open article: `entry` once it is in, or `failed` with a way to try again.
export function useLoadedArticle(listing) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const key = listing ? listing.file.verification.data + attempt : null;
  useEffect(() => {
    if (!listing) return undefined;
    const controller = new AbortController();
    loadArticle(listing, { signal: controller.signal }).then(entry => setResult({ key, entry }), () => {
      if (!controller.signal.aborted) setResult({ key, failed: true });
    });
    return () => controller.abort();
  }, [listing, key]);
  return { ...(result?.key === key && result), retry: () => setAttempt(value => value + 1) };
}
