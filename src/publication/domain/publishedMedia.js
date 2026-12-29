import { IPFS_GATEWAY_URL, PROFILE_DOCUMENT_IPFS_GATEWAY_URL } from '../../library/config.js';
import { imageResourceIdentity } from '../../library/data/resolveContentUrl.js';
import { isLivePictureUrl, keptMedia, livePictureUrl, parseLivePictureUrl } from './livePicture.js';
import { parsePublishedAssetUrl, resolvePublishedAssetUrl } from './publishedAssetUrl.js';

// A published file names a picture on IPFS by its ipfs:// address, as LUKSO's
// own metadata does, so it never depends on one gateway. Inside the app the
// same picture is a gateway URL that the browser can load.
export function publishedMediaUrl(url) {
  if (typeof url !== 'string' || !/^https:/iu.test(url)) return url;
  const gateway = [IPFS_GATEWAY_URL, PROFILE_DOCUMENT_IPFS_GATEWAY_URL].find(base => url.startsWith(base));
  const address = gateway
    ? `ipfs://${url.slice(gateway.length).split(/[?#]/u)[0]}`
    : imageResourceIdentity(url);
  return /^ipfs:/u.test(address) && parsePublishedAssetUrl(address)?.value || url;
}

// Older files hold gateway URLs. They read back as the same picture.
export function loadableMediaUrl(url) {
  const address = publishedMediaUrl(url);
  return typeof address === 'string' && /^ipfs:/iu.test(address) ? resolvePublishedAssetUrl(address) || url : url;
}

const withUrl = (media, convert) => media && typeof media === 'object' && !Array.isArray(media) && typeof media.url === 'string'
  ? { ...media, url: convert(media.url) } : media;

// LSP3 and LSP4 name a picture that is an NFT by its contract and token id. A
// published file does the same for a picture on the blockchain; inside the app
// that is one web3:// URL. Files and drafts that hold the URL still read back.
function tokenOrUrl(media) {
  const token = parseLivePictureUrl(media?.url);
  if (!token) return media;
  const { url: _url, ...rest } = media;
  return { address: token.contractAddress, tokenId: token.tokenId, ...rest };
}
function alwaysUrl(media) {
  if (typeof media?.address !== 'string' || typeof media.tokenId !== 'string' || Object.hasOwn(media, 'url')) return media;
  const { address, tokenId, ...rest } = media;
  return { url: livePictureUrl({ contractAddress: address.toLowerCase(), tokenId: tokenId.toLowerCase() }), ...rest };
}
export const publishedMedia = media => tokenOrUrl(withUrl(media, publishedMediaUrl));
export const loadableMedia = media => withUrl(alwaysUrl(media), loadableMediaUrl);

// The small picture of an article is only an address, without a size.
const withCover = (listing, convert) => listing?.cover === undefined ? listing : { ...listing, cover: convert(listing.cover) };
export const publishedListing = listing => withCover(listing, url => {
  const media = tokenOrUrl({ url });
  return media.url ?? media;
});
export const readableListing = listing => withCover(listing, cover => alwaysUrl(cover)?.url ?? cover);

// The LUKSO indexer writes a missing attribute type as the word "undefined".
export const publishedAttributes = attributes => Array.isArray(attributes)
  ? attributes.map(item => item?.type === 'undefined' ? { ...item, type: null } : item) : attributes;

// Rich text without settings that are not used (the editor writes those as
// null, or leaves them out), and with the media of its artworks converted.
function richText(node, convert) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return node;
  const { attrs, content, marks, ...rest } = node;
  const used = attrs && typeof attrs === 'object'
    ? Object.fromEntries(Object.entries(attrs).filter(([, value]) => value !== null)) : attrs;
  if (node.type === 'artwork' && used?.asset) {
    const media = withUrl(keptMedia({ ...used.asset, media: alwaysUrl(used.asset.media) }), publishedMediaUrl);
    used.asset = { ...used.asset, media: convert(media),
      attributes: isLivePictureUrl(media?.url) ? [] : publishedAttributes(used.asset.attributes) };
  }
  const convertAll = nodes => Array.isArray(nodes) ? nodes.map(item => richText(item, convert)) : nodes;
  return {
    ...rest,
    ...(used && Object.keys(used).length && { attrs: used }),
    ...(content !== undefined && { content: convertAll(content) }),
    ...(marks !== undefined && { marks: convertAll(marks) }),
  };
}
export const publishedRichText = node => richText(node, tokenOrUrl);
export const readableRichText = node => richText(node, media => media);
