export const LUKSO_CHAIN_ID = 42;
// LSP-0-ERC725Account interface, shared by wallet admission and hosted uploads.
export const LSP0_ERC165_INTERFACE_ID = '0x24871b3d';
export const ERC165_ABI = [{ type: 'function', name: 'supportsInterface', stateMutability: 'view',
  inputs: [{ name: 'interfaceId', type: 'bytes4' }], outputs: [{ name: '', type: 'bool' }] }];
export const LUKSO_INDEXER_URL = import.meta.env?.VITE_LUKSO_INDEXER_URL
  || 'https://envio.lukso-mainnet.universal.tech/v1/graphql';
export const UP_IMAGE_SERVICE_URL = 'https://api.universalprofile.cloud/image/';
const DEFAULT_IPFS_GATEWAY_URL = 'https://api.universalprofile.cloud/ipfs/';
// No public fallback gateways by default: ipfs.io and dweb.link answer
// browser image requests with rate limits (429) and CORP blocks.
const DEFAULT_IPFS_GATEWAY_FALLBACK_URLS = '';

export function normalizePublicHttpsEndpoint(value) {
  const candidate = String(value || '').trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    parsed.hash = '';
    parsed.pathname = `${parsed.pathname.replace(/\/+$/u, '') || ''}/`;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizePublicHttpsEndpointList(value) {
  const seen = new Set();
  return String(value || '').split(/[\n,]/u).map(normalizePublicHttpsEndpoint).filter((endpoint) => {
    if (!endpoint || seen.has(endpoint)) return false;
    seen.add(endpoint); return true;
  }).join(',');
}

export const IPFS_GATEWAY_URL = normalizePublicHttpsEndpoint(import.meta.env?.VITE_IPFS_GATEWAY_URL)
  || DEFAULT_IPFS_GATEWAY_URL;
export const IPFS_GATEWAY_FALLBACK_URLS = normalizePublicHttpsEndpointList(
  import.meta.env?.VITE_IPFS_GATEWAY_FALLBACK_URLS || DEFAULT_IPFS_GATEWAY_FALLBACK_URLS
);
export const PROFILE_DOCUMENT_IPFS_GATEWAY_URL = normalizePublicHttpsEndpoint(
  import.meta.env?.VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_URL
) || IPFS_GATEWAY_URL;
export const LUKSO_RPC_URL = import.meta.env?.VITE_LUKSO_RPC_URL || 'https://rpc.mainnet.lukso.network';
export const LUKSO_RPC_FALLBACK_URLS = import.meta.env?.VITE_LUKSO_RPC_FALLBACK_URLS || '';
export const PROFILE_DOCUMENT_IPFS_GATEWAY_FALLBACK_URLS = normalizePublicHttpsEndpointList(
  import.meta.env?.VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_FALLBACK_URLS
);
export const LIBRARY_PAGE_SIZE = 24;
// The indexer answers 100 rows about as fast as 24; fewer pages means fewer
// moments where new works land in the grid.
export const INDEXER_PAGE_SIZE = 100;

export function normalizeProfileAddress(value) {
  const candidate = String(value || '').trim();
  return /^0x[a-fA-F0-9]{40}$/.test(candidate) ? candidate.toLowerCase() : null;
}
