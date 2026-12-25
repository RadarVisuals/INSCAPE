import { lazy, Suspense, useMemo } from 'react';
import { assertValidProfileDocument } from '../publication/domain/profileDocumentValidation.js';

import { resolvePublicCanvasTarget } from './profileOverviewModel.js';
import { compositionDocument, publishedCompositions } from '../publication/domain/publishedCompositions.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import './profileOverview.css';

const ProfileOverview = lazy(() => import('./ProfileOverview.jsx'));
const ProfileDocumentVisitor = lazy(() => import('./ProfileDocumentVisitor.jsx'));

export default function ProfileDocumentPreview({ document: input, entry, account, ownerDestinations,
  onReturnToSpace, onExit, onReturn, onConnect,
  onDisconnect, onOpenOverview, onOpenDoor, onOpenCanvas, onOpenWriting, onOpenArticle, fallback }) {
  const document = useMemo(() => assertValidProfileDocument(input), [input]);
  const target = useMemo(() => resolvePublicCanvasTarget(document, entry?.target), [document, entry?.target]);
  const unavailableTarget = Boolean(entry?.target && !target);
  // Without a deep link the visitor view opens the first composition.
  const shown = useMemo(() => {
    const entries = publishedCompositions(document);
    const entry = entries.find(item => item.id === target?.compositionId) || entries[0];
    return entry ? compositionDocument(document, entry) : null;
  }, [document, target]);
  // A Gallery deep link opens its composition in the visitor view instead.
  const section = entry?.section === 'Gallery' && entry.target ? 'Profile' : entry?.section || 'Profile';
  const overview = !shown || entry && (section !== 'Profile' || !target);
  return <Suspense fallback={fallback}>
    {overview
      ? <ProfileOverview key={document.profile.address} document={document}
          section={section} scapeId={entry?.scape} articleId={entry?.articleId}
          unavailableTarget={unavailableTarget}
          {...{ account, ownerDestinations, onReturnToSpace, onOpenOverview, onOpenDoor,
            onOpenCanvas, onOpenWriting, onOpenArticle, onReturn, onConnect, onDisconnect }} />
      : <ProfileDocumentVisitor key={JSON.stringify([document.profile.address, document.documentId, document.revision, target])}
          document={shown} entryTarget={target} onExit={onExit} onReturn={onReturn} onConnect={onConnect}
          renderHeader={entry && (model => <PublicWorkspaceHeader model={model} account={account} current="Gallery"
            emptyTabs={document.articles?.length ? [] : ['Writing']}
            onProfile={onOpenOverview} onWorks={onOpenCanvas} onWriting={onOpenWriting}
            ownerDestinations={ownerDestinations} onConnect={onConnect} onDisconnect={onDisconnect} />)} />}
  </Suspense>;
}
