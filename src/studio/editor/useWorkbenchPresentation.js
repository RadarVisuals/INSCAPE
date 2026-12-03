import { useMemo, useRef, useState } from 'react';
import { loadWorkbenchLayout } from './workbenchLayoutStorage.js';
import useWorkbenchLayoutPersistence from './useWorkbenchLayoutPersistence.js';
import { restoreSharedTools } from './sharedDisplayToolsState.js';
import { restoreTextToolsView } from '../text/sharedTextToolsState.js';
import { createDefaultWorkbenchPresentation } from '../../publication/domain/workbenchPresentation.js';
import { captureWorkbenchPresentation } from './workbenchPresentationCapture.js';

// Initialized once within the existing keyed Workbench lifetime. Restoring a
// backup discards the old layout cache; module and selection owners stay separate.
export function useWorkbenchLayoutSession({ profileAddress, draft, storage, workbenchId, cells, restored }) {
  const [restoredWorkspace] = useState(() =>
    restored
      ? { layout: null, views: {} }
      : loadWorkbenchLayout(profileAddress, draft, storage, workbenchId, cells)
  );
  const [sharedTools, setSharedTools] = useState(() => restoreSharedTools(restoredWorkspace.views));
  const [initialTextTools] = useState(() =>
    restoreTextToolsView(
      restoredWorkspace.views,
      draft.texts,
      restoredWorkspace.layout?.texts || draft.canvas?.texts
    )
  );
  const initialWorkbench = useRef(restoredWorkspace.layout || draft.canvas || null);
  const [workbenchLayout] = useState(() => {
    const { area, lockedLayerIds, ...layout } =
      initialWorkbench.current || createDefaultWorkbenchPresentation();
    return layout;
  });
  return {
    restoredWorkspace,
    initialWorkbench,
    workbenchLayout,
    sharedTools,
    setSharedTools,
    initialTextTools,
  };
}

// The same validated projection feeds Preview, publication, backup and switching.
// This hook never writes authored content; the existing cache owns persistence.
export default function useWorkbenchPresentation({
  profileAddress,
  draft,
  store,
  storage,
  workbenchId,
  layoutSession,
  modules,
  activeModuleId,
}) {
  const { restoredWorkspace, workbenchLayout, sharedTools } = layoutSession;
  const { views: textViews, presentations: textPresentations } = modules.text;
  const { presentations: imagePresentations } = modules.images;
  const { presentations: shapePresentations } = modules.shapes;
  const workbenchProjection = useMemo(
    () =>
      captureWorkbenchPresentation({
        layout: {
          ...workbenchLayout,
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
      workbenchLayout,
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
  const workbench = workbenchProjection.value;
  const workspaceViews = Object.fromEntries([
    ['ui:tools', { ...sharedTools, targetId: activeModuleId }],
    ...Object.entries(textViews),
  ]);
  const layoutPersistence = useWorkbenchLayoutPersistence({
    profile: profileAddress,
    draft,
    workbenchId,
    cells: store.getCells?.(),
    layout: workbench,
    views: workspaceViews,
    storage,
    initial: restoredWorkspace,
    canSave: store.hasWriteAccess,
  });
  return { projection: workbenchProjection, persistence: layoutPersistence };
}
