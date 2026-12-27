import { resolveLibraryImageAsset } from '../../library/resolveLibraryImageAsset.js';
import { withAvatar, withBrand } from '../../profile/identity/domain/identityEdits.js';

const LABELS = {
  logo: 'Choose your logo',
  wordmark: 'Choose the picture of your name',
  avatar: 'Choose your profile picture',
};

const mediaOf = asset => ({ url: asset.media.url, width: asset.media.width, height: asset.media.height });

export function withCardPicture(presentation, kind, asset) {
  if (kind !== 'avatar') return withBrand(presentation, { [kind]: asset && mediaOf(asset) });
  return withAvatar(presentation, asset && { stableAssetId: asset.stableAssetId, media: mediaOf(asset) });
}

// The next work clicked in the Library becomes this picture of the card.
export function cardPictureChoice(kind, { store, choices, onError }) {
  const request = { label: LABELS[kind], captureTarget: () => ({
    waits: true,
    async placeAsset(input, dimensions) {
      try {
        const asset = await resolveLibraryImageAsset(input, dimensions);
        if (request.cancelled || !store.isCurrent()) return false;
        const stableAssetId = asset.stableAssetId || input.stableAssetId || input.id;
        store.editIdentity(presentation => withCardPicture(presentation, kind, { ...asset, stableAssetId }));
        choices.end(request);
        return true;
      } catch (failure) {
        onError(failure.message);
        return false;
      }
    },
  }) };
  return request;
}
