import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { placeWork } from '../house/houseActions.js';
import { buildProfileDocumentAsset } from '../../publication/domain/profileDocumentAsset.js';

// Open the development Studio with ?demo=house for a Profile page of three
// pages whose works glide: each page brings another work to the front.
export function seedDevelopmentHouse(storage, profile, assets) {
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const id = root.createLanding();
  if (!id || !root.switchComposition(id)) return;
  const scope = createCompositionEditorScope(root);
  const artwork = asset => ({ id: 'artwork:demo-' + asset.tokenId, asset: buildProfileDocumentAsset(asset, asset.id), crop: null,
    transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } });
  const [card, , first, second] = scope.getCells().map(cell => cell.id);
  placeWork(scope, 0, first, artwork(assets[0]));
  placeWork(scope, 0, second, artwork(assets[3]));
  const next = (from, a, b) => {
    scope.editPages('duplicate', [from], scope.getGeneration());
    scope.editBento('swapCells', [a, b], scope.getGeneration());
  };
  next(0, first, card);
  next(1, second, first);
  scope.showPage(0);
  scope.release();
}
