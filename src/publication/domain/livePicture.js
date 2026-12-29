import { LUKSO_CHAIN_ID } from '../../library/config.js';

// Some works are stored whole on the blockchain and keep changing: a Burnt Pix
// starts black and grows with every refinement. A copy of such a picture would
// be out of date soon, and it is large. So Inscape keeps its address instead:
// the call that reads the token's LSP4Metadata, written as a web3:// URL
// (ERC-6860). Every viewer reads the newest picture from there. A published file
// names the token itself, the way LSP3 and LSP4 do (see publishedMedia.js).
const LSP4_METADATA_KEY = '0x9afb95cacc9f95858ec44aa8c3b685511002e30ae54415823f406128b85b238e';
const LIVE_PICTURE = new RegExp(
  `^web3://(0x[0-9a-f]{40}):${LUKSO_CHAIN_ID}/getDataForTokenId/(0x[0-9a-f]{64})/${LSP4_METADATA_KEY}$`, 'u');

export function parseLivePictureUrl(url) {
  const match = typeof url === 'string' ? LIVE_PICTURE.exec(url) : null;
  return match && { contractAddress: match[1], tokenId: match[2] };
}
export const isLivePictureUrl = url => Boolean(parseLivePictureUrl(url));

// Collections known to keep their pictures there and to change them. An indexer
// hands out a copy of such a picture on IPFS, which is soon out of date.
const LIVING_COLLECTIONS = new Set([
  '0x3983151e0442906000dab83c8b1cf3f2d2535f82', // Burnt Pix
]);

export const livePictureUrl = ({ contractAddress, tokenId }) =>
  `web3://${contractAddress}:${LUKSO_CHAIN_ID}/getDataForTokenId/${tokenId}/${LSP4_METADATA_KEY}`;

// The picture of a work as Inscape keeps it: a picture stored on the
// blockchain by its address there, any other picture as it is.
export function keptMedia(asset) {
  const { media } = asset;
  if (typeof media?.url !== 'string' || asset.tokenStandard === 'LSP7' || !/^0x[0-9a-f]{64}$/u.test(asset.tokenId || '')) return media;
  const onchain = LIVING_COLLECTIONS.has(asset.contractAddress) || /^data:/iu.test(media.url);
  return onchain ? { ...media, url: livePictureUrl(asset) } : media;
}
