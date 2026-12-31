import { workName } from '../library/workName.js';
import { assetPictureUrl } from '../artwork/livePictures.js';
import { resolveCameraPoint, resolveCameraSpot } from '../studio/saving/domain/cameraPoints.js';
import { createProfileDocumentAssetDossier } from '../profile/profileDocumentAssetDossier.js';
export const canvasDestinations = draft => (draft.cameraPoints?.points || []).map(item => {
  const spot = resolveCameraSpot(item, draft);
  return { id: item.id, name: item.name, view: resolveCameraPoint(item, draft), ...(item.note && { note: item.note }), ...(spot && { spot }) };
});

// Keep source metadata separate from the composition and retain every placement.
// The same asset can appear several times without duplicating its dossier.
export function canvasArtworkSources(model) {
  const sources = new Map();
  for (const { id, source, frame } of model.items) {
    if (source.kind !== 'image') continue;
    const asset = source.artwork?.asset;
    const key = asset?.stableAssetId || asset?.id || id;
    const existing = sources.get(key);
    if (existing) {
      existing.frames.push(frame);
      continue;
    }
    const dossier = createProfileDocumentAssetDossier(asset);
    sources.set(key, { id: key, name: dossier ? workName(asset) : 'Artwork source unavailable', dossier, media: assetPictureUrl(asset), frames: [frame] });
  }
  return [...sources.values()];
}
