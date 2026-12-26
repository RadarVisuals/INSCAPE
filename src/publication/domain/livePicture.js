import { LUKSO_CHAIN_ID } from '../../library/config.js';

// Some works are stored whole on the blockchain and keep changing: a Burnt Pix
// starts black and grows with every refinement. A copy of such a picture would
// be out of date soon, and it is large. So Inscape keeps its address instead:
// the call that reads the token's LSP4Metadata, written as a web3:// URL
// (ERC-6860). Every viewer reads the newest picture from there.
const LSP4_METADATA_KEY = '0x9afb95cacc9f95858ec44aa8c3b685511002e30ae54415823f406128b85b238e';
const LIVE_PICTURE = new RegExp(
  `^web3://(0x[0-9a-f]{40}):${LUKSO_CHAIN_ID}/getDataForTokenId/(0x[0-9a-f]{64})/${LSP4_METADATA_KEY}$`, 'u');

export function parseLivePictureUrl(url) {
  const match = typeof url === 'string' ? LIVE_PICTURE.exec(url) : null;
  return match && { contractAddress: match[1], tokenId: match[2] };
}
export const isLivePictureUrl = url => Boolean(parseLivePictureUrl(url));

export const livePictureUrl = ({ contractAddress, tokenId }) =>
  `web3://${contractAddress}:${LUKSO_CHAIN_ID}/getDataForTokenId/${tokenId}/${LSP4_METADATA_KEY}`;

// The picture of a work as Inscape keeps it: a picture stored on the
// blockchain by its address there, any other picture as it is.
export function keptMedia(asset) {
  const { media } = asset;
  const onchain = asset.tokenStandard === 'LSP8' && asset.tokenId
    && typeof media?.url === 'string' && /^data:/iu.test(media.url);
  return onchain ? { ...media, url: livePictureUrl(asset) } : media;
}
export const withKeptMedia = asset => ({ ...asset, media: keptMedia(asset) });
