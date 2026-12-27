import { keptAvatarMedia } from './assetReference.js';
import { keptMedia } from './livePicture.js';

// The profile picture as it stands online, in the form the Library gives an
// NFT. While the maker keeps that picture, Publish needs no Library for it, and
// facts that load later do not change the publication under way.
export function publishedAvatarRecord(identity, previous) {
  const asset = previous?.identityPresentation.avatar.asset;
  const { mode, stableAssetId } = identity.avatar;
  const media = asset && keptMedia(asset);
  if (!asset || mode !== 'inscape' || stableAssetId !== asset.stableAssetId
    || keptAvatarMedia(identity.avatar)?.url !== media.url) return null;
  const [creator] = asset.creators;
  return {
    id: asset.stableAssetId,
    chainId: asset.chainId,
    contractAddress: asset.contractAddress,
    tokenId: asset.tokenId,
    standard: asset.tokenStandard,
    name: asset.name,
    description: asset.description,
    collectionName: asset.collectionName,
    originalImageUrl: media.url,
    imageWidth: media.width,
    imageHeight: media.height,
    mediaType: media.type,
    creators: asset.creators,
    attributes: asset.attributes,
    fieldProvenance: { creators: creator ? { scope: creator.scope, source: creator.source } : null },
  };
}
