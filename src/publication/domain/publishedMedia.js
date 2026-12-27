import { IPFS_GATEWAY_URL, PROFILE_DOCUMENT_IPFS_GATEWAY_URL } from '../../library/config.js';
import { imageResourceIdentity } from '../../library/data/resolveContentUrl.js';
import { isLivePictureUrl, keptMedia } from './livePicture.js';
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
export const publishedMedia = media => withUrl(media, publishedMediaUrl);
export const loadableMedia = media => withUrl(media, loadableMediaUrl);

// The LUKSO indexer writes a missing attribute type as the word "undefined".
export const publishedAttributes = attributes => Array.isArray(attributes)
  ? attributes.map(item => item?.type === 'undefined' ? { ...item, type: null } : item) : attributes;

// Rich text as it is published: without settings that are not used (the editor
// writes those as null, or leaves them out).
export function publishedRichText(node) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return node;
  const { attrs, content, marks, ...rest } = node;
  const used = attrs && typeof attrs === 'object'
    ? Object.fromEntries(Object.entries(attrs).filter(([, value]) => value !== null)) : attrs;
  if (node.type === 'artwork' && used?.asset) {
    const media = publishedMedia(keptMedia(used.asset));
    used.asset = { ...used.asset, media,
      attributes: isLivePictureUrl(media?.url) ? [] : publishedAttributes(used.asset.attributes) };
  }
  return {
    ...rest,
    ...(used && Object.keys(used).length && { attrs: used }),
    ...(content !== undefined && { content: Array.isArray(content) ? content.map(publishedRichText) : content }),
    ...(marks !== undefined && { marks: Array.isArray(marks) ? marks.map(publishedRichText) : marks }),
  };
}
