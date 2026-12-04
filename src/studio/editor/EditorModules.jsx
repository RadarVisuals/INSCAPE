import { lazy, Suspense } from 'react';
import SpaceCanvasContent from './SpaceCanvasContent.jsx';

const TextWindows = lazy(() => import('../text/TextWindows.jsx'));
const ImageWindows = lazy(() => import('../image/ImageWindows.jsx'));
const ShapeWindows = lazy(() => import('../shape/ShapeWindows.jsx'));
const KeeperWindows = lazy(() => import('../../keeper/KeeperWindows.jsx'));

// Concrete module mounts; content behavior stays in each existing module.
export default function EditorModules({
  store,
  draft,
  profileAddress,
  modules,
  restoredWorkspace,
  preferences: spacePreferences,
  selectionState,
  library,
  reducedMotion,
  workspaceRef,
  spaceNavigationRef,
  companionPositions,
  suspended,
  exiting,
}) {
  const { onPresentation: registerTextPresentation, onView: registerTextView } = modules.text;
  const { onPresentation: registerImagePresentation } = modules.images;
  const { onPresentation: registerShapePresentation } = modules.shapes;
  const { register: registerModuleAssetTarget } = modules.targets;
  const keeperRecords = store.keeper
    ? store.keeper.records()
    : draft.companions;
  const savedLayout = draft.canvas;
  const modulePresentations = key => savedLayout?.[key] || [];

  return (
    <SpaceCanvasContent suspended={suspended}>
      {keeperRecords?.length > 0 && (
        <Suspense fallback={<span hidden data-artwork-module-pending />}>
          <KeeperWindows
            navigationRef={spaceNavigationRef}
            records={keeperRecords}
            store={store}
            profileAddress={profileAddress}
            hostRef={workspaceRef}
            dockPositions={companionPositions}
            registerTarget={registerModuleAssetTarget}
            reducedMotion={reducedMotion}
            suspended={suspended}
            exiting={exiting}
          />
        </Suspense>
      )}
      {draft.shapes?.length > 0 && (
        <Suspense fallback={<span hidden data-artwork-module-pending />}>
          <ShapeWindows
            records={draft.shapes}
            store={store}
            profileAddress={profileAddress}
            presentations={modulePresentations('shapes')}
            onPresentationChange={registerShapePresentation}
            onActivate={selectionState.focusModule}
            windowSnap={spacePreferences.shortcutSnap}
            suspended={suspended}
          />
        </Suspense>
      )}
      {draft.imageModules?.length > 0 && (
        <Suspense fallback={<p role="status" data-artwork-module-pending>Opening Image…</p>}>
          <ImageWindows
            records={draft.imageModules}
            library={library}
            store={store}
            profileAddress={profileAddress}
            presentations={modulePresentations('imageModules')}
            onPresentationChange={registerImagePresentation}
            registerTarget={registerModuleAssetTarget}
            onActivate={selectionState.focusModule}
            suspended={suspended}
          />
        </Suspense>
      )}
      {draft.texts?.length > 0 && (
        <Suspense fallback={<p role="status" data-artwork-module-pending>Opening Text…</p>}>
          <TextWindows
            views={restoredWorkspace.views}
            onViewChange={registerTextView}
            records={draft.texts}
            store={store}
            profileAddress={profileAddress}
            windowSnap={spacePreferences.shortcutSnap}
            presentations={modulePresentations('texts')}
            onPresentationChange={registerTextPresentation}
            registerTarget={registerModuleAssetTarget}
            suspended={suspended}
          />
        </Suspense>
      )}
    </SpaceCanvasContent>
  );
}
