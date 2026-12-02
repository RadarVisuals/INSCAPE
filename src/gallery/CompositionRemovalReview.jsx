import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import OwnerSystemWorkflowPublicationRack from '../studio/editor/OwnerSystemWorkflowPublicationRack.jsx';
import WorkbenchDestinationPanel from '../studio/editor/WorkbenchDestinationPanel.jsx';
import { workbenchSaveError } from '../studio/editor/namedWorkbenchActions.js';
import { publishedCanvasEntries } from '../publication/domain/publishedCanvases.js';
import { canonicalSerializeProfileDocumentV9 } from '../publication/domain/profileDocumentV9Serialization.js';
import '../profile/publicUtilityPanel.css';

// The publication owns online removal; the draft store owns one atomic local
// deletion. Local work is cleared only after the public revision is confirmed.
export default function CompositionRemovalReview({
  request,
  store,
  onRetry,
  getWalletPublicationContext,
  onPublicationConfirmed,
  onClose,
  onComplete,
}) {
  const dialog = useRef(null),
    localCommitted = useRef(false),
    saving = useRef(false);
  const publicDone = !request.ids.length;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const title = request.kind === 'gallery' ? 'Remove from Gallery' : 'Delete drafts';
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const current = () => dialog.current?.open && store.getProfileAddress() === request.profileAddress;
  const finishLocal = async () => {
    if (saving.current || !current()) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (request.drafts.length && !localCommitted.current) {
        if (store.getGeneration() !== request.generation)
          throw new Error('Local drafts changed while this review was open. Close it and review them again.');
        if (
          !store.deleteWorkbenches(
            request.drafts.map(item => item.id),
            { expectedGeneration: request.generation }
          )
        )
          throw workbenchSaveError(store);
        localCommitted.current = true;
      }
      if (request.drafts.length && !(await store.whenCommitted()))
        throw new Error('The local deletion could not be saved. Keep this tab open and retry saving.');
      if (current())
        onComplete(`${request.drafts.length} local drafts deleted.`);
    } catch (failure) {
      if (current()) setError(failure.message);
    } finally {
      saving.current = false;
      if (current()) setBusy(false);
    }
  };
  const publication = useMemo(
    () =>
      request.ids.length
        ? {
            document: request.document,
            ids: request.ids,
            entries: publishedCanvasEntries(request.document)
              .filter(entry => request.ids.includes(entry.id))
              .map(({ id, name }) => ({ id, name })),
            async verifyBaseline() {
              const latest = await onRetry();
              if (!dialog.current?.open || store.getProfileAddress() !== request.profileAddress)
                throw new Error('This review is no longer active.');
              if (latest?.status !== 'RESOLVED' || latest.busy || !latest.document)
                throw new Error('The latest publication could not be verified. Close this review and retry.');
              if (
                canonicalSerializeProfileDocumentV9(latest.document) !==
                canonicalSerializeProfileDocumentV9(request.document)
              )
                throw new Error('Gallery has changed. Close this review and select the works again.');
            },
          }
        : null,
    [request, onRetry, store]
  );
  return (
    <dialog
      ref={dialog}
      className="public-utility-panel system-workflow__token-scope"
      data-workflow-material="tactile"
      data-workflow-finish="flat"
      aria-label={title}
      onCancel={event => {
        event.preventDefault();
        if (publicDone && !saving.current) onClose();
      }}
    >
      {!publicDone ? (
        <OwnerSystemWorkflowPublicationRack
          galleryRemoval={publication}
          profileAddress={request.profileAddress}
          getWalletPublicationContext={getWalletPublicationContext}
          onClose={onClose}
          onPublished={(result, context) => {
            const remaining = new Set(publishedCanvasEntries(result.document).map(entry => entry.id));
            const allRemoved = request.ids.every(id => !remaining.has(id));
            onPublicationConfirmed(
              result,
              allRemoved
                ? {
                    destination: 'gallery',
                    removedTitles: publication.entries.map(entry => entry.name),
                  }
                : context
            );
            if (!allRemoved) {
              onClose();
              return;
            }
            onComplete(`${request.ids.length} works removed from Gallery. Local drafts were kept.`);
          }}
        />
      ) : (
        <WorkbenchDestinationPanel title={title} onClose={onClose} closeDisabled={busy}>
          <div className="workbench-destination-body">
            <p>
              Delete {request.drafts.length} {request.drafts.length === 1 ? 'draft' : 'drafts'} and their edit
              history from this device?
            </p>
            <ul className="gallery-removal-selection">
              {request.drafts.map(item => (
                <li key={item.id}>{item.name}</li>
              ))}
            </ul>
            <p>
              Published Gallery works stay online.{' '}
              This cannot be undone. An exported backup can be restored separately.
            </p>
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className="workbench-destination-action"
              disabled={busy}
              onClick={() => finishLocal()}
            >
              {busy
                ? 'Saving…'
                : localCommitted.current
                  ? 'Retry saving'
                  : 'Delete selected drafts'}
            </button>
            <button type="button" className="workbench-destination-action" disabled={busy} onClick={onClose}>
              Cancel
            </button>
          </div>
        </WorkbenchDestinationPanel>
      )}
    </dialog>
  );
}
