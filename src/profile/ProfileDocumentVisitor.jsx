import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { SpaceViewProvider, SpaceViewControls } from '../studio/editor/SpaceView.jsx';
import SpaceCanvasContent from '../studio/editor/SpaceCanvasContent.jsx';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { useProfileIdentity } from './identity/index.js';
import { createPublishedIdentityRackViewModel } from './publishedIdentityRackViewModel.js';
import { SharedDisplayToolsProvider, SharedDisplayToolWindows, SharedDisplayToolsLauncher } from '../studio/editor/SharedDisplayTools.jsx';
import useEditorLayout from '../studio/editor/useEditorLayout.js';
import VisitorEntryFocus from './VisitorEntryFocus.jsx';
import '../artwork/focus/focusMenuSurface.css';
import '../studio/editor/editor.css';
import './visitorGridWorld.css';
import InscapeWordmark from '../app/menus/InscapeWordmark.jsx';

const ImageWindows = lazy(() => import('../studio/image/ImageWindows.jsx'));
const ShapeWindows = lazy(() => import('../studio/shape/ShapeWindows.jsx'));
const KeeperWindows = lazy(() => import('../keeper/KeeperWindows.jsx'));
const TextWindows = lazy(() => import('../studio/text/TextWindows.jsx'));


export default function ProfileDocumentVisitor(props) {
  return <SharedDisplayToolsProvider key={[props.document.profile.address, props.document.documentId, props.document.revision].join(':')}>
    <SpaceViewProvider groupContent={props.document}><ProfileDocumentSession {...props} /><VisitorEntryFocus target={props.entryTarget} /></SpaceViewProvider></SharedDisplayToolsProvider>;
}

function ProfileDocumentSession({ document, onExit, onReturn, entryTarget, renderHeader }) {
  useStartupDestinationReady();
  const rootRef = useRef(null);
  useEffect(() => { rootRef.current?.focus({ preventScroll: true }); }, []);
  const layout = useEditorLayout();
  const profileIdentity = useProfileIdentity(document.profile.address);
  const identityRack = useMemo(() => createPublishedIdentityRackViewModel({
    document, identity: profileIdentity,
  }), [document, profileIdentity]);

  return <main ref={rootRef} tabIndex={-1} className="visitor-grid-world studio" data-space data-public-header={renderHeader ? true : undefined} data-layout={layout.mode}
    aria-label="Published INSCAPE scape" data-menu-surface data-guide-mode={document.appearance?.guideMode}
    >
    {renderHeader?.(identityRack)}
    <SpaceViewControls entryTarget={entryTarget} hostRef={rootRef} />
    <SharedDisplayToolWindows readOnly  />
    <footer className="visitor-grid-world__dock"><nav aria-label="Published profile navigation">
      <SharedDisplayToolsLauncher readOnly  />
      {((!renderHeader && onReturn) || onExit) && <div className="visitor-grid-world__actions">
        {!renderHeader && onReturn && <button onClick={onReturn} type="button">RETURN</button>}
        {onExit && <button onClick={onExit} type="button">EXIT</button>}
      </div>}
    </nav>{!renderHeader && <strong aria-label="Inscape" className="visitor-grid-world__brand"><InscapeWordmark /></strong>}</footer>
    <SpaceCanvasContent>
    {document.companions?.length > 0 && <Suspense fallback={null}>
      <KeeperWindows records={document.companions} profileAddress={document.profile.address}
        hostRef={rootRef} reducedMotion={layout.reducedMotion} />
    </Suspense>}
    {document.shapes?.length > 0 && <Suspense fallback={null}>
      <ShapeWindows records={document.shapes} presentations={document.canvas?.shapes} profileAddress={document.profile.address} />
    </Suspense>}
    {document.imageModules?.length > 0 && <Suspense fallback={<p role="status">Opening Image…</p>}>
      <ImageWindows initiallyOpenId={entryTarget?.moduleId} records={document.imageModules} presentations={document.canvas?.imageModules} profileAddress={document.profile.address} />
    </Suspense>}
    {document.texts?.length > 0 && <Suspense fallback={<p role="status">Opening Text…</p>}>
      <TextWindows initiallyOpenId={entryTarget?.moduleId} records={document.texts} presentations={document.canvas?.texts} profileAddress={document.profile.address} />
    </Suspense>}
    </SpaceCanvasContent>

  </main>;
}
