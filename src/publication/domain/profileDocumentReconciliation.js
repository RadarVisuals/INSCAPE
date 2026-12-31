import { COMPOSITION_LAYOUT_KEYS, projectCompositionEditorDocument, pruneCellMembers } from '../../studio/composition/compositionEditorDocument.js';
import { assignSlide, slideOf, slideCount, pruneSwipeLinks } from '../../studio/composition/cellSlides.js';
import { currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import { restoreCameraPoints } from '../../studio/saving/domain/cameraPoints.js';
import { artworkLayers, artworkRecords, projectArtworkLayers, reconcileArtworkLayers } from '../../studio/saving/domain/artworkLayers.js';
import { restorePublishedCanvasGroups } from './publishedCanvasGroups.js';
import { reconcileRemovedSpaceMembers } from '../../studio/saving/domain/canvasGroups.js';
import {
  createBlankCompositionDraft,
  assertValidStudioDraft,
} from '../../studio/saving/domain/studioDraft.js';
import { assertValidCompositionDocument } from './profileDocumentValidation.js';
import { restoreImageModules } from '../../studio/image/imageModule.js';
import { restoreShapes } from '../../studio/shape/shapes.js';
import { restoreKeeperDocks } from '../../keeper/keeper.js';
import { restoreTextModules } from '../../studio/text/domain/article.js';
import { createDefaultCanvasLayout } from './canvasLayout.js';

function restoredIdentity(identity) {
  return {
    ...(identity.card ? { card: structuredClone(identity.card) } : {}),
    ...(identity.brand ? { brand: structuredClone(identity.brand) } : {}),
    alias: identity.alias,
    avatar: {
      mode: identity.avatar.mode,
      stableAssetId: identity.avatar.asset?.stableAssetId || null,
      shape: identity.avatar.shape,
      ...(identity.avatar.asset?.media?.url && identity.avatar.asset.media.type === 'image' ? { selectedMedia: {
        url: identity.avatar.asset.media.url, width: identity.avatar.asset.media.width, height: identity.avatar.asset.media.height,
      } } : {}),
    },
    bio: { ...identity.bio },
    tags: structuredClone(identity.tags),
    visibility: { ...identity.visibility },
  };
}

// The published profile details and shared Keeper, for a device without its own.
export function restoreSharedProfile(document) {
  return {
    identityPresentation: restoredIdentity(document.identityPresentation),
    ...(document.companions ? { companions: restoreKeeperDocks(document.companions) } : {}),
  };
}

// Restores one published composition document (see publishedCompositions.js)
// through the module boundaries, keeping private local work.
export function reconcileStudioDraftFromProfileDocument(documentInput, currentDraftInput = null) {
  const document = assertValidCompositionDocument(documentInput);
  if (currentDraftInput !== null) {
    const current = assertValidStudioDraft(currentDraftInput);
    if (current.profileAddress !== document.profile.address) {
      throw new TypeError('The local draft and published document belong to different profiles');
    }
  }
  const hidden = new Set((currentDraftInput?.cells || []).filter(cell =>
    currentDraftInput.shapes.find(shape => shape.id === cell.id)?.visibility === 'PRIVATE').flatMap(cell => [cell.id, ...cell.members]));
  const keepHidden = (restored, current = [], published = []) => restored.map(item => hidden.has(item.id) && !published.some(value => value.id === item.id)
    ? structuredClone(current.find(value => value.id === item.id)) : item);
  const shapes = keepHidden(restoreShapes(document.shapes, currentDraftInput?.shapes), currentDraftInput?.shapes, document.shapes);
  const companions = restoreKeeperDocks(document.companions, currentDraftInput?.companions);
  const imageModules = keepHidden(restoreImageModules(document.imageModules, currentDraftInput?.imageModules), currentDraftInput?.imageModules, document.imageModules);
  const texts = keepHidden(restoreTextModules(document.texts, currentDraftInput?.texts), currentDraftInput?.texts, document.texts);
  let canvas = document.canvas ? { ...createDefaultCanvasLayout(), ...structuredClone(document.canvas) } : null;
  const privateTextWindows = (currentDraftInput?.canvas?.texts || []).filter(w => texts.some(t => t.id === w.id && (t.visibility === 'PRIVATE' || hidden.has(t.id) && !document.texts?.some(item => item.id === t.id))));
  if (privateTextWindows.length) {
    canvas ||= createDefaultCanvasLayout();
    canvas.texts = [...(canvas.texts || []), ...structuredClone(privateTextWindows)];
  }
  const privateShapeWindows = (currentDraftInput?.canvas?.shapes || []).filter(w => shapes.some(shape => shape.id === w.id && (shape.visibility === 'PRIVATE' || hidden.has(shape.id) && !document.shapes?.some(item => item.id === shape.id))));
  if (privateShapeWindows.length) {
    canvas ||= createDefaultCanvasLayout();
    canvas.shapes = [...(canvas.shapes || []), ...structuredClone(privateShapeWindows)];
  }
  const privateImageWindows = (currentDraftInput?.canvas?.imageModules || []).filter(w => imageModules.some(image => image.id === w.id && (image.visibility === 'PRIVATE' || hidden.has(image.id) && !document.imageModules?.some(item => item.id === image.id))));
  if (canvas) delete canvas.companions;
  if (privateImageWindows.length) {
    canvas ||= createDefaultCanvasLayout();
    canvas.imageModules = [...(canvas.imageModules || []), ...structuredClone(privateImageWindows)];
  }
  const restored = {
    ...createBlankCompositionDraft(document.profile.address),
    ...Object.fromEntries(COMPOSITION_LAYOUT_KEYS.filter(key => Object.hasOwn(document, key)).map(key => [key, structuredClone(document[key])])),
    identityPresentation: restoredIdentity(document.identityPresentation),
    ...(canvas ? { canvas: canvas } : {}),
    ...((document.shapes || currentDraftInput?.shapes) ? { shapes } : {}),
    ...((document.companions || currentDraftInput?.companions) ? { companions } : {}),
    ...((document.imageModules || currentDraftInput?.imageModules) ? { imageModules } : {}),
    ...((document.texts || currentDraftInput?.texts) ? { texts } : {}),
  };
  const canvasGroups = restorePublishedCanvasGroups(document, currentDraftInput, restored);
  if (canvasGroups) restored.canvasGroups = canvasGroups;
  const cameraPoints = restoreCameraPoints(document.cameraPoints, currentDraftInput?.cameraPoints);
  if (cameraPoints) restored.cameraPoints = cameraPoints;
  if (document.artworkLayers || currentDraftInput?.artworkLayers) {
    if (currentDraftInput?.artworkLayers && JSON.stringify(projectArtworkLayers(currentDraftInput, document)) === JSON.stringify(artworkLayers(document))) {
      restored.artworkLayers = reconcileArtworkLayers(currentDraftInput, { ...restored, artworkLayers: currentDraftInput.artworkLayers }).artworkLayers;
    } else {
      const publicIds = new Set(artworkRecords(document).map(item => item.id));
      const available = new Set(artworkRecords(restored).map(item => item.id));
      const privateLayers = artworkLayers(currentDraftInput).flatMap(layer => {
        if (typeof layer === 'string') return !publicIds.has(layer) && available.has(layer) ? [layer] : [];
        const children = layer.children.filter(id => !publicIds.has(id) && available.has(id));
        return children.length ? [{ ...layer, children }] : [];
      });
      restored.artworkLayers = [...artworkLayers(document), ...privateLayers];
    }
  }
  if (restored.cells && currentDraftInput?.cells) {
    const available = new Set(artworkRecords(restored).map(item => item.id));
    const published = new Set(artworkRecords(document).map(item => item.id));
    const previousPublic = projectCompositionEditorDocument(currentDraftInput);
    restored.cells = pruneSwipeLinks([
      ...restored.cells.map(cell => {
        const previous = currentDraftInput.cells.find(item => item.id === cell.id);
        if (!previous) return cell;
        if (JSON.stringify(previousPublic.cells.find(item => item.id === cell.id)) === JSON.stringify(cell))
          return pruneCellMembers(structuredClone(previous), available);
        const privateMembers = previous.members.filter(id => available.has(id) && !published.has(id));
        let merged = { ...cell, members: [...cell.members, ...privateMembers] };
        const privateLayout = pruneCellMembers(previous, new Set(privateMembers));
        for (const key of ['fitText', 'memberAnchors']) if (privateLayout[key]?.length) merged[key] = [...(cell[key] || []), ...privateLayout[key]];
        if (privateLayout.mobile.placements?.length) merged.mobile = { ...cell.mobile,
          placements: [...(cell.mobile.placements || []), ...privateLayout.mobile.placements] };
        const requiredSlides = Math.max(slideCount(merged), ...privateMembers.map(id => slideOf(previous, id) + 1));
        if (requiredSlides > slideCount(merged)) merged.slides = [...(merged.slides || []), ...Array.from({ length: requiredSlides - slideCount(merged) }, () => [])];
        for (const id of privateMembers) merged = assignSlide(merged, [id], slideOf(previous, id));
        if (previous.lockedMembers) merged.lockedMembers = previous.lockedMembers.filter(id => merged.members.includes(id));
        return merged;
      }),
      ...currentDraftInput.cells.filter(cell => !restored.cells.some(item => item.id === cell.id) && available.has(cell.id) && !published.has(cell.id))
        .map(cell => pruneCellMembers(structuredClone(cell), available)),
    ]);
    if (JSON.stringify(previousPublic.cells.map(cell => cell.id)) === JSON.stringify(document.cells.map(cell => cell.id))) {
      const order = currentDraftInput.cells.map(cell => cell.id);
      restored.cells.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    }
    const retainedLinks = (currentDraftInput.links || []).filter(link => restored.cells.some(cell => cell.content === link.id)
      && !restored.links?.some(item => item.id === link.id));
    if (retainedLinks.length) restored.links = [...(restored.links || []), ...structuredClone(retainedLinks)];
    if (currentDraftInput.canvas?.lockedLayerIds)
      restored.canvas.lockedLayerIds = currentDraftInput.canvas.lockedLayerIds.filter(id => available.has(id));
  }
  if (currentDraftInput?.canvas?.companions) {
    restored.canvas ||= createDefaultCanvasLayout();
    restored.canvas.companions = structuredClone(currentDraftInput.canvas.companions);
  }
  return currentStudioDraft(reconcileRemovedSpaceMembers(currentDraftInput, restored));
}
