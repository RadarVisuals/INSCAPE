import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { CHAPTER_TEMPLATES } from '../composition/compositionStarters.js';
import { placeWork } from '../house/houseActions.js';
import { buildProfileDocumentAsset } from '../../publication/domain/profileDocumentAsset.js';

// Open the development Studio with ?demo=house for a whole Profile page:
// a landing whose works glide to the front page after page, and chapters
// that open from its tiles. With &profile=0x… it shows that profile's works.
export function seedDevelopmentHouse(storage, profile, assets) {
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const id = root.createLanding();
  if (!id || !root.switchComposition(id)) return;
  const scope = createCompositionEditorScope(root);
  const works = assets.map((asset, n) => ({ id: 'artwork:demo-' + n, asset: buildProfileDocumentAsset(asset, asset.id), crop: null,
    transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } }));
  const work = n => works[n % works.length];
  const [card, , first, second] = scope.getCells().map(cell => cell.id);
  placeWork(scope, 0, first, work(0));
  placeWork(scope, 0, second, work(1));
  const next = (a, b) => {
    scope.editPages('duplicate', [scope.getPage()], scope.getGeneration());
    scope.editBento('swapCells', [a, b], scope.getGeneration());
  };
  next(first, card);
  next(second, first);
  chapter(scope, 'Works', 'explorer', [work(2)]);
  scope.editPages('duplicate', [scope.getPage()], scope.getGeneration());
  fill(scope, 'explorer', [work(3)]);
  chapter(scope, 'Index', 'index', [work(4)]);
  scope.showPage(0);
  scope.release();
}

function chapter(scope, name, template, placed) {
  scope.editPages('chapter', [scope.getPage(), name], scope.getGeneration());
  scope.applyStarter(template, scope.getGeneration());
  fill(scope, template, placed);
}

// Puts the works, in order, in the cells of the template that show one.
function fill(scope, template, placed) {
  const roles = CHAPTER_TEMPLATES.find(item => item.id === template).cells.map(cell => cell[4]);
  const cells = scope.getCells().filter((_, index) => ['image', 'explore', 'swipe'].includes(roles[index]));
  cells.slice(0, placed.length).forEach((cell, index) => placeWork(scope, scope.getPage(), cell.id, placed[index]));
}
