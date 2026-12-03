import { useMemo, useRef, useState } from 'react';
import { loadSpaceLayout } from './spaceLayoutStorage.js';
import useSpaceLayoutPersistence from './useSpaceLayoutPersistence.js';
import { restoreSharedTools } from './sharedDisplayToolsState.js';
import { restoreTextToolsView } from '../text/sharedTextToolsState.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';
import { captureCanvasLayout } from './canvasLayoutCapture.js';

// Initialized once within the existing keyed Space lifetime. Restoring a
// backup discards the old layout cache; module and selection owners stay separate.
export function useSpaceLayoutSession({ profileAddress, draft, storage, compositionId, cells, restored }) {
  const [restoredWorkspace] = useState(() =>
    restored
      ? { layout: null, views: {} }
      : loadSpaceLayout(profileAddress, draft, storage, compositionId, cells)
  );
  const [sharedTools, setSharedTools] = useState(() => restoreSharedTools(restoredWorkspace.views));
  const [initialTextTools] = useState(() =>
    restoreTextToolsView(
      restoredWorkspace.views,
      draft.texts,
      restoredWorkspace.layout?.texts || draft.canvas?.texts
    )
  );
  const initialSpace = useRef(restoredWorkspace.layout || draft.canvas || null);
  const [spaceLayout] = useState(() => {
    const { area, lockedLayerIds, ...layout } =
      initialSpace.current || createDefaultCanvasLayout();
    return layout;
  });
  return {
    restoredWorkspace,
    initialSpace,
    spaceLayout,
    sharedTools,
    setSharedTools,
    initialTextTools,
  };
}

// The same validated projection feeds Preview, publication, backup and switching.
// This hook never writes authored content; the existing cache owns persistence.
export default function useCanvasLayout({
  profileAddress,
  draft,
  store,
  storage,
  compositionId,
  layoutSession,
  modules,
  activeModuleId,
}) {
  const { restoredWorkspace, spaceLayout, sharedTools } = layoutSession;
  const { views: textViews, presentations: textPresentations } = modules.text;
  const { presentations: imagePresentations } = modules.images;
  const { presentations: shapePresentations } = modules.shapes;
  const spaceProjection = useMemo(
    () =>
      captureCanvasLayout({
        layout: {
          ...spaceLayout,
          ...(draft.canvas?.lockedLayerIds ? { lockedLayerIds: draft.canvas.lockedLayerIds } : {}),
          ...(draft.canvas?.area ? { area: draft.canvas.area } : {}),
        },
        identityOpen: false,
        texts: draft.texts,
        textPresentations,
        imageModules: draft.imageModules,
        imagePresentations,
        savedImagePresentations: draft.canvas?.imageModules,
        shapes: draft.shapes,
        shapePresentations,
        savedShapePresentations: draft.canvas?.shapes,
      }),
    [
      draft.canvas?.area,
      draft.canvas?.lockedLayerIds,
      spaceLayout,
      draft.texts,
      textPresentations,
      draft.imageModules,
      draft.canvas?.imageModules,
      imagePresentations,
      draft.shapes,
      draft.canvas?.shapes,
      shapePresentations,
    ]
  );
  const canvas = spaceProjection.value;
  const workspaceViews = Object.fromEntries([
    ['ui:tools', { ...sharedTools, targetId: activeModuleId }],
    ...Object.entries(textViews),
  ]);
  const layoutPersistence = useSpaceLayoutPersistence({
    profile: profileAddress,
    draft,
    compositionId,
    cells: store.getCells?.(),
    layout: canvas,
    views: workspaceViews,
    storage,
    initial: restoredWorkspace,
    canSave: store.hasWriteAccess,
  });
  return { projection: spaceProjection, persistence: layoutPersistence };
}
