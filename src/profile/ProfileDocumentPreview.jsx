import { lazy, Suspense, useMemo } from 'react';
import { assertValidProfileDocument } from '../publication/domain/profileDocumentValidation.js';

import { resolvePublicCanvasTarget } from './profileOverviewModel.js';
import { compositionDocument, publishedCompositions } from '../publication/domain/publishedCompositions.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import './profileOverview.css';

const ProfileOverview = lazy(() => import('./ProfileOverview.jsx'));
const ProfileDocumentVisitor = lazy(() => import('./ProfileDocumentVisitor.jsx'));

export default function ProfileDocumentPreview({ document: input, entry, account, ownerDestinations,
  onManageWorks, onNewComposition, onEditComposition, onReturnToWorkbench, onExit, onReturn, onConnect,
  onDisconnect, onOpenOverview, onOpenCanvas, onOpenWriting }) {
  const document = useMemo(() => assertValidProfileDocument(input), [input]);
  const target = useMemo(() => resolvePublicCanvasTarget(document, entry?.target), [document, entry?.target]);
  const unavailableTarget = Boolean(entry?.target && !target);
  const gallery = entry?.surface === 'canvas' && !entry.target;
  const writing = entry?.surface === 'writing';
  // Without a deep link the visitor view opens the first composition.
  const shown = useMemo(() => {
    const entries = publishedCompositions(document);
    const entry = entries.find(item => item.id === target?.compositionId) || entries[0];
    return entry ? compositionDocument(document, entry) : null;
  }, [document, target]);
  const overview = !shown || entry && ((!target && entry.surface !== 'canvas') || unavailableTarget);
  return <Suspense fallback={<main className="public-shell" role="status">Opening publication…</main>}>
    {(overview || gallery || writing)
      ? <ProfileOverview key={document.profile.address} document={document} works={gallery} writing={writing}
          unavailableTarget={unavailableTarget}
          {...{ account, ownerDestinations, onManageWorks, onNewComposition, onEditComposition, onReturnToWorkbench, onOpenOverview,
            onOpenCanvas, onOpenWriting, onReturn, onConnect, onDisconnect }} />
      : <ProfileDocumentVisitor key={JSON.stringify([document.profile.address, document.documentId, document.revision, target])}
          document={shown} entryTarget={target} onExit={onExit} onReturn={onReturn} onConnect={onConnect}
          renderHeader={entry && (model => <PublicWorkspaceHeader model={model} account={account} current="Gallery"
            onProfile={onOpenOverview} onWorks={onOpenCanvas} onWriting={onOpenWriting}
            ownerDestinations={ownerDestinations} onConnect={onConnect} onDisconnect={onDisconnect} />)} />}
  </Suspense>;
}
