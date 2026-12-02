import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import OwnerSystemWorkflowPublicationRack from '../ownerSystemWorkflow/OwnerSystemWorkflowPublicationRack.jsx';
import WorkbenchDestinationPanel from '../ownerSystemWorkflow/WorkbenchDestinationPanel.jsx';
import { workbenchSaveError } from '../ownerSystemWorkflow/namedWorkbenchActions.js';
import { publishedCanvasEntries } from '../../profileDocument/domain/publishedCanvases.js';
import { canonicalSerializeProfileDocumentV9 } from '../../profileDocument/domain/profileDocumentV9Serialization.js';
import '../../profileDocument/components/publicUtilityPanel.css';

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
  const [publicDone, setPublicDone] = useState(!request.ids.length);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const title =
    request.kind === 'blank'
      ? 'Start blank'
      : request.kind === 'gallery'
        ? 'Remove from Gallery'
        : 'Delete drafts';
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const current = () => dialog.current?.open && store.getProfileAddress() === request.profileAddress;
  const finishLocal = async (justConfirmed = false) => {
    if (saving.current || !current()) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (request.kind === 'blank' && !justConfirmed && !localCommitted.current) {
        const latest = await onRetry();
        if (!current()) return;
        const empty =
          !latest?.busy &&
          ((latest?.status === 'UNAVAILABLE' && latest.address === request.profileAddress) ||
            (latest?.status === 'RESOLVED' &&
              latest.document?.profile.address === request.profileAddress &&
              !publishedCanvasEntries(latest.document).length));
        if (!empty)
          throw new Error(
            'The publication changed or could not be verified. Close this review and check Gallery again.'
          );
      }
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
      if (request.kind === 'blank' && store.listWorkbenches().length)
        throw new Error('Local drafts changed. Close this review and check the remaining drafts.');
      if (current())
        onComplete(
          request.kind === 'blank'
            ? 'Start blank complete: no published works or local drafts remain.'
            : `${request.drafts.length} local drafts deleted.`
        );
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
            startBlank: request.kind === 'blank',
            localCount: request.drafts.length,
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
              if (request.kind === 'blank' && store.getGeneration() !== request.generation)
                throw new Error('Local drafts changed. Close this review and review Start blank again.');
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
            const allRemoved =
              request.ids.every(id => !remaining.has(id)) &&
              (request.kind !== 'blank' || remaining.size === 0);
            onPublicationConfirmed(
              result,
              allRemoved
                ? {
                    destination: 'gallery',
                    removedTitles: publication.entries.map(entry => entry.name),
                    silent: request.kind === 'blank',
                  }
                : context
            );
            if (!allRemoved) {
              onClose();
              return;
            }
            if (request.kind === 'blank') {
              setPublicDone(true);
              void finishLocal(true);
            } else onComplete(`${request.ids.length} works removed from Gallery. Local drafts were kept.`);
          }}
        />
      ) : (
        <WorkbenchDestinationPanel title={title} onClose={onClose} closeDisabled={busy}>
          <div className="workbench-destination-body">
            {request.kind === 'blank' && (
              <p>{request.ids.length ? 'Gallery is now empty.' : 'No published works remain.'}</p>
            )}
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
              {request.kind === 'blank'
                ? 'Your profile identity and source artwork library stay.'
                : 'Published Gallery works stay online.'}{' '}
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
                  : request.kind === 'blank'
                    ? 'Delete all local drafts'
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
