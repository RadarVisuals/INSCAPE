import { buildEditorPreviewDocument } from '../editorPreviewDocument.js';
import { editorDecodedAsset } from '../editor/editorAssetDimensions.js';

// The Profile page as visitors will get it, read again from the editor's
// store after every change made on the page itself.
export function houseEntry({ store, library, profileAddress, publicationProfile }, entry, snapshot) {
  const scape = store.getFullDraft(store.getSnapshot());
  const draft = buildEditorPreviewDocument({
    assetRecords: library.records.map(asset => editorDecodedAsset(asset, library.decodedDimensions.get(asset?.id))),
    profile: publicationProfile, profileAddress, studioDraft: scape, canvas: scape.canvas,
  });
  const next = { ...entry, draft };
  return { entry: next, snapshot: { ...snapshot, revision: store.getGeneration(),
    entries: snapshot.entries.map(item => item.id === entry.id ? next : item) } };
}
