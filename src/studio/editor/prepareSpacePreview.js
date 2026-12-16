import { editorDecodedAsset } from './editorAssetDimensions.js';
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
  // The editor shows one page of a scape with pages; Preview shows them all.
  const scape = store.getFullDraft?.({ ...input.draft, canvas });
  const draft = await projectCanvas(scape ? { ...input, draft: scape, canvas: scape.canvas } : input);
  if (!current() || !draft) return null;
  if (textRecoveries(store, profileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);

  const entry = { id: activeWork.id, name: activeWork.name, draft };
  const published = publishedDocument?.profile?.address === profileAddress ? publishedPresentationSnapshot(publishedDocument) : null;
  // Only this work is being previewed. Links to other works use their public versions.
  const snapshot = { kind: 'preview', profileAddress, revision: store.getGeneration(),
    entries: [...(published?.entries || []).filter(item => item.id !== entry.id), entry] };
  return { entry, snapshot };
}
