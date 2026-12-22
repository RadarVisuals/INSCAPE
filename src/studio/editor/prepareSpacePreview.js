import { editorDecodedAsset } from './editorAssetDimensions.js';
import { placedScapeEntries } from '../composition/scapeTiles.js';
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

export default async function prepareSpacePreview(input) {
  const { current, store, profileAddress, canvas: canvas, projectionError, activeWork, publishedDocument } = input;
  if (!current()) return null;
  if (projectionError || !canvas) throw new Error(projectionError || 'The layout is not ready.');
  if (textRecoveries(store, profileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);

  const { publishedPresentationSnapshot } = await import('../../gallery/presentationSources.js');
  if (!current()) return null;
  const draft = await projectCanvas(input);
  if (!current() || !draft) return null;
  if (textRecoveries(store, profileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);

  const entry = { id: activeWork.id, name: activeWork.name, draft };
  const published = publishedDocument?.profile?.address === profileAddress ? publishedPresentationSnapshot(publishedDocument) : null;
  // The scapes placed on this one go along when it is published, so they show
  // as they are on this device. Links to other works use their public versions.
  const placed = await Promise.all(placedScapeEntries(draft, id => store.readComposition(id)).map(async item => {
    const shown = await projectCanvas({ ...input, draft: item.draft, canvas: item.draft.canvas });
    return { ...item, draft: shown };
  }));
  if (!current() || placed.some(item => !item.draft)) return null;
  const local = [...placed, entry];
  const others = (published?.entries || []).filter(item => !local.some(own => own.id === item.id));
  const snapshot = { kind: 'preview', profileAddress, revision: store.getGeneration(), entries: [...others, ...local] };
  return { entry, snapshot };
}
