import { useMemo, useRef, useState } from 'react';
import useBackButton from '../ui/useBackButton.js';
import useHeldDialog from '../ui/useHeldDialog.js';
import EditorPublicationRack from './editor/EditorPublicationRack.jsx';
import StudioWindow from './StudioWindow.jsx';
import { compositionSaveError } from './editor/compositionActions.js';
import { LANDING_ID } from './saving/domain/compositionCollection.js';
import { publishedCompositions } from '../publication/domain/publishedCompositions.js';
import { canonicalSerializeProfileDocument } from '../publication/domain/profileDocumentSerialization.js';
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
  const dialog = useHeldDialog();
  const localCommitted = useRef(false),
    saving = useRef(false);
  const publicDone = !request.ids.length;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const title = request.kind !== 'gallery' ? 'Delete drafts'
    : request.ids.includes(LANDING_ID) ? 'Unpublish Profile page' : 'Remove from Gallery';
  // The other part of the removal, taking work offline, closes itself.
  useBackButton(publicDone, () => (saving.current ? false : onClose()));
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
          !store.deleteCompositions(
            request.drafts.map(item => item.id),
            { expectedGeneration: request.generation }
          )
        )
          throw compositionSaveError(store);
        localCommitted.current = true;
      }
      if (request.drafts.length && !(await store.whenCommitted()))
        throw new Error('The local deletion could not be saved. Keep this tab open and retry saving.');
      if (current())
        onComplete(`${request.drafts.length} local ${request.drafts.length === 1 ? 'draft' : 'drafts'} deleted.`);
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
            entries: publishedCompositions(request.document)
              .filter(entry => request.ids.includes(entry.id))
              .map(({ id, name }) => ({ id, name, draft: store.listCompositions().some(item => item.id === id) })),
            async verifyBaseline() {
              const latest = await onRetry();
              if (!dialog.current?.open || store.getProfileAddress() !== request.profileAddress)
                throw new Error('This review is no longer active.');
              if (latest?.status !== 'RESOLVED' || latest.busy || !latest.document)
                throw new Error('The latest publication could not be verified. Close this review and retry.');
              if (
                canonicalSerializeProfileDocument(latest.document) !==
                canonicalSerializeProfileDocument(request.document)
              )
                throw new Error('Gallery has changed. Close this review and select the scapes again.');
            },
          }
        : null,
    [dialog, request, onRetry, store]
  );
  return (
    <dialog
      ref={dialog}
      className="public-utility-panel studio__token-scope"
      data-workflow-material="tactile"
      data-workflow-finish="flat"
      aria-label={title}
      onCancel={() => { if (publicDone && !saving.current) onClose(); }}
    >
      {!publicDone ? (
        <EditorPublicationRack
          galleryRemoval={publication}
          profileAddress={request.profileAddress}
          getWalletPublicationContext={getWalletPublicationContext}
          onClose={onClose}
          onPublished={(result, context) => {
            const remaining = new Set(publishedCompositions(result.document).map(entry => entry.id));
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
            const kept = publication.entries.every(entry => entry.draft) ? ' Local drafts were kept.' : '';
            const folders = request.ids.length - 1;
            onComplete((request.ids.includes(LANDING_ID)
              ? `Your Profile page is offline${folders ? `, with its ${folders === 1 ? 'folder' : `${folders} folders`}` : ''}.`
              : `${request.ids.length} ${request.ids.length === 1 ? 'scape' : 'scapes'} removed from Gallery.`) + kept);
          }}
        />
      ) : (
        <StudioWindow title={title} onClose={onClose} closeDisabled={busy}>
          <div className="studio-window-body">
            <p className="studio-window-lead">
              Delete {request.drafts.length} {request.drafts.length === 1 ? 'draft' : 'drafts'} from this device?
            </p>
            <ul className="publish-list">
              {request.drafts.map(item => (
                <li key={item.id}><span className="publish-name">{item.name}</span></li>
              ))}
            </ul>
            <p>
              Their undo history goes too, and this cannot be undone. Work in your Gallery stays online.
              A backup you downloaded can bring them back.
            </p>
            {error && <p role="alert">{error}</p>}
          </div>
          <footer className="studio-window-footer">
            <button type="button" className="studio-window-button" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="studio-window-primary"
              disabled={busy}
              onClick={() => finishLocal()}
            >
              {busy
                ? 'Saving…'
                : localCommitted.current
                  ? 'Try again'
                  : request.drafts.length === 1 ? 'Delete draft' : 'Delete drafts'}
            </button>
          </footer>
        </StudioWindow>
      )}
    </dialog>
  );
}
