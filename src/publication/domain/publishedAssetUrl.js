import { IPFS_GATEWAY_URL } from '../../library/config.js';
import { isSafeOnchainSvgDataUri } from '../../library/data/onchainDataUri.js';
import { isValidCid } from './cidValidation.js';
import { isLivePictureUrl } from './livePicture.js';

const FORBIDDEN = /[\s\u0000-\u001f\u007f\\<>"']/u;
const ENCODED_CONTROL = /%(?:0[0-9a-f]|1[0-9a-f]|7f)/iu;

function parseHttps(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
  return url.href;
}

export function parsePublishedAssetUrl(value) {
  if (typeof value !== 'string' || !value || value !== value.trim()) return null;
  if (/^data:/iu.test(value)) {
    return isSafeOnchainSvgDataUri(value) ? { scheme: 'data', value } : null;
  }
  if (value.length > 2048 || FORBIDDEN.test(value) || ENCODED_CONTROL.test(value) || value.startsWith('//')) return null;
  if (isLivePictureUrl(value)) return { scheme: 'web3', value };
  if (/^ipfs:\/\//iu.test(value)) {
    const reference = value.slice(7);
    const [cid, ...parts] = reference.split('/');
    if (!isValidCid(cid) || reference.includes('?') || reference.includes('#')
      || parts.some((part) => !part || part === '.' || part === '..')) return null;
    return { scheme: 'ipfs', value: `ipfs://${cid.startsWith('B') ? `b${cid.slice(1).toLowerCase()}` : cid}${parts.length ? `/${parts.join('/')}` : ''}` };
  }
  const https = parseHttps(value);
  return https ? { scheme: 'https', value: https } : null;
}

export function isValidPublishedAssetUrl(value) { return Boolean(parsePublishedAssetUrl(value)); }

// Pictures load from the artwork gateway: the profile gateway may serve only the
// profile files that were uploaded through it.
// A picture on the blockchain (web3://) keeps its address: useLivePicture reads it.
export function resolvePublishedAssetUrl(value, { ipfsGateway = IPFS_GATEWAY_URL } = {}) {
  const parsed = parsePublishedAssetUrl(value);
  if (!parsed) return null;
  if (parsed.scheme !== 'ipfs') return parsed.value;
  const gateway = parseHttps(String(ipfsGateway || ''));
  if (!gateway) return null;
  const target = new URL(gateway);
  target.pathname = `${target.pathname.replace(/\/+$/u, '')}/${parsed.value.slice(7)}`;
  return target.href;
}
