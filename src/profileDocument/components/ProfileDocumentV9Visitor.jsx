import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { WorkbenchViewProvider, WorkbenchViewControls } from '../../public/ownerSystemWorkflow/WorkbenchView.jsx';
import WorkbenchCanvasContent from '../../public/ownerSystemWorkflow/WorkbenchCanvasContent.jsx';
import { useStartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import { useProfileIdentity } from '../../profileIdentity/index.js';
import { createPublishedIdentityRackViewModel } from './publishedIdentityRackViewModel.js';
import { SharedDisplayToolsProvider, SharedDisplayToolWindows, SharedDisplayToolsLauncher } from '../../public/ownerSystemWorkflow/SharedDisplayTools.jsx';
import useOwnerSystemWorkflowLayout from '../../public/ownerSystemWorkflow/useOwnerSystemWorkflowLayout.js';
import VisitorEntryFocus from './VisitorEntryFocus.jsx';
import '../../lattice/rendering/latticeMenuSurface.css';
import '../../public/ownerSystemWorkflow/ownerSystemWorkflow.css';
import './visitorGridWorld.css';

const ImageWorkbench = lazy(() => import('../../imageModule/ImageWorkbench.jsx'));
const ShapeWorkbench = lazy(() => import('../../shapes/ShapeWorkbench.jsx'));
const KeeperWorkbench = lazy(() => import('../../keeper/KeeperWorkbench.jsx'));
const TextWorkbench = lazy(() => import('../../text/TextWorkbench.jsx'));


export default function ProfileDocumentV9Visitor(props) {
  return <SharedDisplayToolsProvider key={[props.document.profile.address, props.document.documentId, props.document.revision].join(':')}>
    <WorkbenchViewProvider groupContent={props.document}><ProfileDocumentV9Session {...props} /><VisitorEntryFocus target={props.entryTarget} /></WorkbenchViewProvider></SharedDisplayToolsProvider>;
}

function ProfileDocumentV9Session({ document, onExit, onReturn, entryTarget, renderHeader }) {
  useStartupDestinationReady();
  const rootRef = useRef(null);
  useEffect(() => { rootRef.current?.focus({ preventScroll: true }); }, []);
  const layout = useOwnerSystemWorkflowLayout();
  const profileIdentity = useProfileIdentity(document.profile.address);
  const identityRack = useMemo(() => createPublishedIdentityRackViewModel({
    document, identity: profileIdentity,
  }), [document, profileIdentity]);

  return <main ref={rootRef} tabIndex={-1} className="visitor-grid-world system-workflow" data-workbench data-public-header={renderHeader ? true : undefined} data-layout={layout.mode}
    aria-label="Published INSCAPE composition" data-lattice-menu-surface data-guide-mode={document.appearance?.guideMode}
    >
    {renderHeader?.(identityRack)}
    <WorkbenchViewControls entryTarget={entryTarget} hostRef={rootRef} />
    <SharedDisplayToolWindows readOnly  />
    <footer className="visitor-grid-world__dock"><nav aria-label="Published profile navigation">
      <SharedDisplayToolsLauncher readOnly  />
      {((!renderHeader && onReturn) || onExit) && <div className="visitor-grid-world__actions">
        {!renderHeader && onReturn && <button onClick={onReturn} type="button">RETURN</button>}
        {onExit && <button onClick={onExit} type="button">EXIT</button>}
      </div>}
    </nav>{!renderHeader && <strong aria-label="INSCAPE" className="visitor-grid-world__brand"><span aria-hidden="true" /></strong>}</footer>
    <WorkbenchCanvasContent>
    {document.keeperDocks?.length > 0 && <Suspense fallback={null}>
      <KeeperWorkbench records={document.keeperDocks} profileAddress={document.profile.address}
        hostRef={rootRef} reducedMotion={layout.reducedMotion} />
    </Suspense>}
    {document.shapes?.length > 0 && <Suspense fallback={null}>
      <ShapeWorkbench records={document.shapes} presentations={document.workbench?.shapes} profileAddress={document.profile.address} />
    </Suspense>}
    {document.imageModules?.length > 0 && <Suspense fallback={<p role="status">Opening Image…</p>}>
      <ImageWorkbench initiallyOpenId={entryTarget?.moduleId} records={document.imageModules} presentations={document.workbench?.imageModules} profileAddress={document.profile.address} />
    </Suspense>}
    {document.texts?.length > 0 && <Suspense fallback={<p role="status">Opening Text…</p>}>
      <TextWorkbench initiallyOpenId={entryTarget?.moduleId} records={document.texts} presentations={document.workbench?.texts} profileAddress={document.profile.address} />
    </Suspense>}
    </WorkbenchCanvasContent>

  </main>;
}
