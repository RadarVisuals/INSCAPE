import { fetchMetadataJson } from '../../../library/data/fetchMetadataJson.js';
import { decodeVerifiedOnchainJsonDataUri } from '../../../library/data/onchainDataUri.js';
import { resolveContentUrl } from '../../../library/data/resolveContentUrl.js';

// A profile's LSP3 metadata can live anywhere its owner points it. It is read
// with the same limits as NFT metadata: a deadline that also covers a stalled
// body, a size cap, and the hash the profile stores for it.
const LSP3_MAX_BYTES = 512 * 1024;

export async function readLsp3Profile(erc725, { ipfsGateway, fetchImpl = globalThis.fetch, signal } = {}) {
  const { value } = await erc725.getData('LSP3Profile');
  const uri = value?.url;
  if (typeof uri !== 'string' || !uri) return { value: null };
  if (/^data:/iu.test(uri)) return { value: decodeVerifiedOnchainJsonDataUri(uri, value.verification) };
  const url = resolveContentUrl(uri, { ipfsGateway });
  if (!url) return { value: null };
  return { value: await fetchMetadataJson(url, { fetchImpl, signal, maxBytes: LSP3_MAX_BYTES,
    verification: value.verification }) };
}
