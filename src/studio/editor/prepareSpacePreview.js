import { editorDecodedAsset } from './editorAssetDimensions.js';
import { placedScapeEntries } from '../composition/scapeTiles.js';
import { doorWork, folderIds } from '../../profile/doors.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';

async function projectCanvas({ current, draft, profileAddress, canvas: canvas, library, publicationProfile }) {
  const { records, decodedDimensions } = library;
  const { buildEditorPreviewDocument } =
    await import('../editorPreviewDocument.js');
  if (!current()) return null;
  const previewRecords = records.map(asset =>
    editorDecodedAsset(
      asset,
      decodedDimensions.get(asset?.id)
    )
  );
  return buildEditorPreviewDocument({
    assetRecords: previewRecords,
    profile: publicationProfile,
    profileAddress,
    studioDraft: draft,
    canvas: canvas,
  });
}

// Visitors see a folder through its door on the Profile page, so its preview is
// that page with the folder open. One without works or without the card has no door.
function openFolder({ store, activeWork, draft }) {
  const page = activeWork.id !== LANDING_ID && store.readComposition(LANDING_ID)?.draft;
  return page && folderIds(page).includes(activeWork.id) && doorWork(draft, activeWork.id) ? page : null;
}

export default async function prepareSpacePreview(input) {
  const { current, store, profileAddress, canvas: canvas, projectionError, activeWork, publishedDocument } = input;
  if (!current()) return null;
  if (projectionError || !canvas) throw new Error(projectionError || 'The layout is not ready.');
  if (textRecoveries(store, profileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);

  const { publishedPresentationSnapshot } = await import('../../gallery/presentationSources.js');
  if (!current()) return null;
  const page = openFolder(input);
  const draft = await projectCanvas(page ? { ...input, draft: page, canvas: page.canvas } : input);
  if (!current() || !draft) return null;
  if (textRecoveries(store, profileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);

  const entry = page ? { id: LANDING_ID, name: 'Profile page', draft } : { id: activeWork.id, name: activeWork.name, draft };
  const published = publishedDocument?.profile?.address === profileAddress ? publishedPresentationSnapshot(publishedDocument) : null;
  // The scapes placed on this one go along when it is published, so they show
  // as they are on this device. Links to other works use their public versions.
  const placed = await Promise.all(placedScapeEntries(draft, id => page && id === activeWork.id ? { ...activeWork, draft: input.draft } : store.readComposition(id)).map(async item => {
    const shown = await projectCanvas({ ...input, draft: item.draft, canvas: item.draft.canvas });
    return { ...item, draft: shown };
  }));
  if (!current() || placed.some(item => !item.draft)) return null;
  const local = [...placed, entry];
  const others = (published?.entries || []).filter(item => !local.some(own => own.id === item.id));
  const snapshot = { kind: 'preview', profileAddress, revision: store.getGeneration(), entries: [...others, ...local] };
  return { entry, snapshot, folderId: page ? activeWork.id : null };
}
