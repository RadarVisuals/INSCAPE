// The profile picture as it stands online, in the form the Library gives an
// NFT. While the maker keeps that picture, Publish needs no Library for it, and
// facts that load later do not change the publication under way.
export function publishedAvatarRecord(identity, previous) {
  const asset = previous?.identityPresentation.avatar.asset;
  const { mode, stableAssetId, selectedMedia } = identity.avatar;
  if (!asset || mode !== 'inscape' || stableAssetId !== asset.stableAssetId || selectedMedia?.url !== asset.media.url) return null;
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
    originalImageUrl: asset.media.url,
    imageWidth: asset.media.width,
    imageHeight: asset.media.height,
    mediaType: asset.media.type,
    creators: asset.creators,
    attributes: asset.attributes,
    fieldProvenance: { creators: creator ? { scope: creator.scope, source: creator.source } : null },
  };
}
