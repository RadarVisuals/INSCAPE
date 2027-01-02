import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import StudioWindow from '../StudioWindow.jsx';
import PublishingInvitation from '../../publication/PublishingInvitation.jsx';
import { createCanonicalPublication, PROFILE_DOCUMENT_PUBLICATION_STATUS } from '../../publication/domain/profileDocumentPublication.js';
import { blockCid } from '../../publication/domain/blockCid.js';
import useBackButton from '../../ui/useBackButton.js';
import { profileDocumentContentFingerprint } from '../../publication/domain/profileDocumentSerialization.js';
import { assertValidProfileDocument } from '../../publication/domain/profileDocumentValidation.js';
import { useProfileDocumentPublication } from '../../publication/state/useProfileDocumentPublication.js';
import { usePublicationRecovery } from '../../publication/state/usePublicationRecovery.js';
import { uploadProfileDocument } from '../../publication/storage/profileDocumentUploadClient.js';
import AlphaSupportPanel from '../../app/support/AlphaSupportPanel.jsx';
import { publicationUploadIssue } from '../../app/support/publicationUploadIssue.js';
import { ALPHA_SUPPORT_CODES } from '../../app/support/alphaSupport.js';
import { createPublicationContext } from '../../publication/publicationContext.js';
import { buildEditorPublicationDocument } from '../editorPreviewDocument.js';
import { compositionPublicationCandidates, compositionPublicationChanges, ticksAtOpening, withPlacedScapes, sharedProfileChanged, buildCompositionPublication, buildGalleryRemoval, canReplaceInvalidPublication, resolvePublicationBaseline,
  assertPublicationBaselineCurrent } from '../../publication/domain/compositionPublication.js';
import { publishedAvatarRecord } from '../../publication/domain/publishedAvatarRecord.js';
import { publishedCompositions } from '../../publication/domain/publishedCompositions.js';
import { galleryEntries } from '../../profile/landingEntry.js';
import { placedScapes } from '../../publication/domain/compositionLinks.js';
import { isCompositionCollection, LANDING_ID } from '../saving/domain/compositionCollection.js';
import useLibraryBrowser from '../../library/useLibraryBrowser.js';
import PageLink from '../../publication/PageLink.jsx';
import { PROFILE_DETAILS, publicationId } from '../../publication/domain/onlineBasis.js';
import { rememberSent } from '../../publication/storage/scapesOnline.js';
import { useScapesOnline } from '../../publication/state/useScapesOnline.js';
import { takeOnlineVersions } from '../../publication/storage/takeOnlineVersions.js';
import UseOnlineVersion from '../UseOnlineVersion.jsx';
import { onlineWarning } from '../NewerOnline.jsx';
import { countTiles } from '../composition/emptyTiles.js';
import { publishedProfileResolutionStore } from '../../publication/state/publishedProfileResolutionStore.js';
import { useReadAgain } from '../../publication/state/useReadAgain.js';
import '../../publication/publishWindow.css';

// Where the maker sees what went online: the Profile page and its folders are not in the Gallery.
function showsOnProfile(ids, document) {
  const gallery = galleryEntries(publishedCompositions(document).map(({ id, content }) => ({ id, draft: content })));
  return ids.includes(LANDING_ID) || !gallery.some(({ id }) => ids.includes(id));
}

export default function EditorPublicationRack({ galleryRemoval, ...props }) {
  if (galleryRemoval) {
    return <GalleryRemovalPublication key={props.profileAddress + ':' + galleryRemoval.ids.join(',') + ':' + galleryRemoval.document.revision}
      galleryRemoval={galleryRemoval} {...props} />;
  }
  return <StudioPublication {...props} />;
}

function GalleryRemovalPublication({ galleryRemoval, ...props }) {
  const { document, ids, entries } = galleryRemoval;
  const withoutDraft = entries.filter(entry => !entry.draft);
  const buildSnapshot = useCallback((exportedAt = document.exportedAt) => {
    if (document.profile.address !== props.profileAddress) throw new Error('This publication belongs to a different profile.');
    return buildGalleryRemoval(document, ids, exportedAt);
  }, [document, ids, props.profileAddress]);
  const page = ids.includes(LANDING_ID), along = entries.length - 1;
  const title = page ? 'Unpublish Profile page' : 'Remove from Gallery';
  return <PublicationDelivery {...props} removalTitle={title} verifyBaseline={galleryRemoval.verifyBaseline} buildSnapshot={buildSnapshot}
    startLabel={title}>
    {() => <section className="studio-window-section">
      <p className="studio-window-lead">{page ? `Your Profile page goes offline${along ? `, with its ${along === 1 ? 'folder' : `${along} folders`}` : ''}.`
        : entries.length === 1 ? 'This scape leaves your Gallery.'
        : `These ${entries.length} scapes leave your Gallery together.`}</p>
      <ul aria-label="Selected scapes" className="publish-list">{entries.map(entry =>
        <li key={entry.id}><span className="publish-name">{entry.name}</span></li>)}</ul>
      <p className="studio-window-hint">{withoutDraft.length
        ? `There is no draft of ${withoutDraft.map(entry => `“${entry.name}”`).join(' and ')} on this device. Open it in the editor first if you want to keep it.`
        : 'The drafts stay on this device. You can delete them separately.'}</p>
    </section>}
  </PublicationDelivery>;
}

function StudioPublication({ assetRecords, profile, profileAddress, publishedResolution, studioDraft, canvas: canvas,
  preparationError, store, initialSelectedIds, cameFrom, renderPicture,
  readLatest = address => publishedProfileResolutionStore.repository.resolve(address), ...delivery }) {
  const [replacementConsent, setReplacementConsent] = useState(null);
  const replacementAvailable = canReplaceInvalidPublication(publishedResolution, profileAddress);
  const replaceInvalid = replacementAvailable && replacementConsent === publishedResolution;
  const baseline = useMemo(() => {
    try { return { document: resolvePublicationBaseline(publishedResolution, profileAddress, { replaceInvalid }) }; }
    catch (error) { return { document: null, error: error.message }; }
  }, [publishedResolution, profileAddress, replaceInvalid]);
  useReadAgain(publishedResolution, profileAddress);
  const previous = baseline.document;
  const firstPublication = publishedResolution?.status === 'UNAVAILABLE';
  const sharedRequired = firstPublication || replacementAvailable;

  const noSavedReplacement = replacementAvailable && store?.getRecordState().status === 'absent';
  const recordState = useMemo(() => {
    if (noSavedReplacement) return { error: 'This device has no saved scapes for this profile. Open Studio on the device with your drafts, or restore a Studio backup here.' };
    try { return { record: store?.getBackupSnapshot({ ...studioDraft, ...(canvas ? { canvas: canvas } : {}) }) }; }
    catch (error) { return { error: error.message }; }
  }, [store, studioDraft, canvas, noSavedReplacement]);
  const record = recordState.record;
  // Every scape shares the profile details, the picture among them.
  const identity = (isCompositionCollection(record) ? record.shared : record)?.identityPresentation;
  const publishedAvatar = useMemo(() => identity ? publishedAvatarRecord(identity, previous) : null, [identity, previous]);
  const avatarId = identity?.avatar.mode === 'inscape' ? identity.avatar.stableAssetId : null;
  const referenceIds = useMemo(() => avatarId && !publishedAvatar ? [avatarId] : [], [avatarId, publishedAvatar]);
  const browser = useLibraryBrowser(profileAddress, false, referenceIds);
  // The reference reader covers other canvases; the current canvas supplies
  // its refined records. Both can contain the same NFT. Reconcile that overlap
  // here, before the document builder validates one record per identity.
  const publicationAssets = useMemo(() => new Map([
    ...(browser.records || []), ...(assetRecords || []), ...(publishedAvatar ? [publishedAvatar] : []),
  ].map(asset => [asset.id, asset])), [browser.records, assetRecords, publishedAvatar]);
  // Without the profile picture no scape can be prepared.
  const pictureMissing = Boolean(avatarId && !publicationAssets.has(avatarId));
  const pictureLoading = pictureMissing && browser.referencesStatus === 'loading';
  const candidates = useMemo(() => record && !pictureMissing ? compositionPublicationCandidates({ record, profile,
    assetRecords: publicationAssets }) : [], [record, profile, publicationAssets, pictureMissing]);
  const changes = useMemo(() => compositionPublicationChanges(candidates, previous, publicationAssets), [candidates, previous, publicationAssets]);
  const sharedChanged = useMemo(() => sharedProfileChanged(candidates, previous, publicationAssets), [candidates, previous, publicationAssets]);
  // What is the same online is up to date here; what differs may be older.
  const unchangedIds = useMemo(() => candidates.length ? [...changes.filter(item => !item.changed).map(item => item.id),
    ...(sharedChanged ? [] : [PROFILE_DETAILS])] : [], [candidates, changes, sharedChanged]);
  const comparison = useScapesOnline(store, publishedResolution, record, unchangedIds);
  const held = comparison.held;
  // A choice counts for the publication it was made against: when another one
  // turns up meanwhile, the maker chooses again.
  const online = previous ? publicationId(previous) : null;
  const [choice, setChoice] = useState(null);
  const chosen = choice?.online === online ? choice : null;
  const choose = part => setChoice({ online, ids: chosen?.ids, shared: chosen?.shared, ...part });
  const selectedIds = useMemo(() => chosen?.ids ?? (replacementAvailable ? []
    : initialSelectedIds?.filter(id => !held[id]) ?? ticksAtOpening(changes, cameFrom, held)),
  [chosen, replacementAvailable, initialSelectedIds, changes, cameFrom, held]);
  // Profile details and the shared Keeper go along with every publication
  // as soon as they differ from the published ones: they belong to every
  // scape, so there is nothing to choose. Only when they may be older than
  // what is online, the maker decides.
  const sharedHeld = sharedChanged && held[PROFILE_DETAILS];
  const publishShared = sharedRequired || (sharedHeld ? Boolean(chosen?.shared) : sharedChanged);
  const chosenChanges = useMemo(() => selectedIds.filter(id => changes.some(item => item.id === id && item.changed)), [selectedIds, changes]);
  // Scapes placed on a chosen page go along when they are new or changed.
  const selectedChanges = useMemo(() => withPlacedScapes(candidates, chosenChanges, held)
    .filter(id => changes.some(item => item.id === id && item.changed)), [candidates, chosenChanges, changes, held]);
  const alongIds = useMemo(() => withPlacedScapes(candidates, candidates.flatMap(item => chosenChanges.includes(item.id)
    ? placedScapes(item.content).filter(id => !held[id]) : []), held), [candidates, chosenChanges, held]);
  const emptyTiles = useMemo(() => candidates.filter(item => selectedChanges.includes(item.id))
    .reduce((sum, item) => sum + countTiles(item.content).empty, 0), [candidates, selectedChanges]);
  const collectionInput = useMemo(() => ({ candidates, selectedIds: selectedChanges, includeShared: publishShared, previousDocument: previous,
    assetRecords: publicationAssets, held }), [candidates, selectedChanges, publishShared, previous, publicationAssets, held]);

  // Profile details can go along on their own later, but a first publication
  // without a scape would show visitors nothing.
  const nothingChosen = store && !baseline.error && !recordState.error && !pictureMissing && !selectedChanges.length
    && (firstPublication || !publishShared);
  const emptyNote = pictureLoading ? 'Loading your profile picture…' : !nothingChosen ? null
    : changes.some(item => item.changed) ? 'Pick at least one scape.' : sharedHeld ? 'Choose which profile details to keep.' : 'There is nothing new to publish.';
  const builderInput = useMemo(() => ({ assetRecords: publicationAssets, profile, profileAddress, studioDraft, canvas: canvas }),
    [publicationAssets, profile, profileAddress, studioDraft, canvas]);
  const buildSnapshot = useCallback((exportedAt = previous?.exportedAt || new Date(0), prepared) => {
    if (preparationError) throw new Error(preparationError);
    if (recordState.error) throw new Error(recordState.error);
    if (store && baseline.error) throw new Error(baseline.error);
    if (emptyNote) throw new Error(emptyNote);
    if (pictureMissing) throw new Error('Your profile picture could not be loaded. Close Publish and open it again to retry.');
    return store ? buildCompositionPublication({ ...collectionInput, exportedAt })
      : buildEditorPublicationDocument({ ...builderInput, exportedAt, previousDocument: prepared || previous });
  }, [builderInput, preparationError, store, collectionInput, baseline.error, previous, recordState.error, emptyNote, pictureMissing]);
  // Read the live publication again just before the wallet step, beside the
  // shared resolution: refreshing that one would mark the verified snapshot
  // stale. Only a mismatch refreshes it, so Publish offers a new preparation.
  const verifyBaseline = useCallback(async () => {
    try { assertPublicationBaselineCurrent(await readLatest(profileAddress), previous, profileAddress); }
    catch (error) {
      publishedProfileResolutionStore.resolve(profileAddress).catch(() => {});
      throw error;
    }
  }, [readLatest, profileAddress, previous]);
  const rememberSending = useCallback(snapshot => {
    if (previous) rememberSent(profileAddress, comparison, publishShared ? [...selectedChanges, PROFILE_DETAILS] : selectedChanges, snapshot);
  }, [previous, profileAddress, comparison, publishShared, selectedChanges]);
  const takeOnline = id => takeOnlineVersions(store, [id], publishedResolution);
  const startLabel = publishLabel(changes.filter(item => selectedChanges.includes(item.id)), publishShared && !nothingChosen && !pictureMissing);
  return <PublicationDelivery {...delivery} profileAddress={profileAddress} buildSnapshot={buildSnapshot}
    startLabel={startLabel} emptyNote={emptyNote}
    verifyBaseline={verifyBaseline} onSending={store ? rememberSending : undefined} selectedIds={store ? selectedChanges : undefined}>
    {disabled => <>
      {store && replacementAvailable && <section className="studio-window-section publish-warning">
        <header>
          <h3>What is online cannot be opened</h3>
          <p>You can replace it with the scapes you pick below, plus your profile details and Keeper.
            Scapes you leave out cannot be brought back from the broken version.</p>
        </header>
        <label className="studio-window-row"><span>Replace what is online with my selection</span>
          <input type="checkbox" checked={replaceInvalid} disabled={disabled || noSavedReplacement}
            onChange={event => setReplacementConsent(event.target.checked ? publishedResolution : null)} /></label>
      </section>}
      {store && !noSavedReplacement && !pictureMissing && <PublishSelection changes={changes} selectedIds={selectedIds}
        selectedChanges={selectedChanges} alongIds={alongIds} publishShared={publishShared} disabled={disabled} renderPicture={renderPicture}
        comparison={comparison} sharedHeld={sharedHeld} onChoose={ids => choose({ ids })} onChooseShared={shared => choose({ shared })}
        onUseOnline={takeOnline} />}
      {emptyTiles > 0 && <p role="status" className="publish-status">{emptyTiles === 1
        ? 'One tile is still empty. Visitors see it as a plain block.'
        : `${emptyTiles} tiles are still empty. Visitors see them as plain blocks.`}</p>}
      {store && <section className="studio-window-section">
        <PageLink profileAddress={profileAddress} live={Boolean(previous)} />
      </section>}
      <details className="publish-explainer"><summary>What becomes public?</summary>
        <p>Public: the images, text and shapes you marked public, how your scapes are laid out, your Keeper and your profile details.</p>
        <p>Private: private layers, how you sort your Library, your activity and your settings.</p>
        <p>Your NFTs are already public on LUKSO. Publishing only changes how Inscape shows them.</p>
      </details>
    </>}
  </PublicationDelivery>;
}

// What this publication holds, in the words of its button.
function publishLabel(chosen, publishShared) {
  if (chosen.length === 1) return `Publish ${chosen[0].name}`;
  const folders = chosen.filter(item => item.folder).length, scapes = chosen.length - folders;
  const counted = [[scapes, 'scape'], [folders, 'folder']].filter(([count]) => count).map(([count, name]) => `${count} ${name}${count > 1 ? 's' : ''}`);
  if (counted.length) return `Publish ${counted.join(' and ')}`;
  return publishShared ? 'Publish profile details' : 'Publish';
}

const HELD_NOTES = {
  newer: 'There is a newer version online. Tick this only to replace it with the one on this device.',
  unsure: 'Different from what is online, and Inscape cannot tell which one is newer. Tick this only to replace what is online.',
};

function changeNote(item, goesAlong, heldAs) {
  if (heldAs) return HELD_NOTES[heldAs];
  if (goesAlong) return `${item.folder ? 'A folder on your Profile page' : 'Placed on a page you publish'}, so it goes along${item.folder ? '' : ', also to your Gallery'}`;
  return item.first ? 'Not online yet' : 'Changed since you last published';
}

// The scapes that changed, each with its picture; what is online already takes
// one line. Profile details and Keeper belong to every scape, so they go along
// on their own when changed.
function PublishSelection({ changes, selectedIds, selectedChanges, alongIds, publishShared, disabled, onChoose, renderPicture,
  comparison: { held, edited }, sharedHeld, onChooseShared, onUseOnline }) {
  const onlineChoice = id => <UseOnlineVersion disabled={disabled} warning={onlineWarning([id], edited)} onUse={() => onUseOnline(id)} />;
  const changed = changes.filter(item => item.changed);
  const online = changes.filter(item => !item.changed).map(item => item.name);
  return <section className="studio-window-section">
    {changed.length > 0 && <fieldset className="publish-works" aria-label="Scapes to publish" disabled={disabled}
      data-single={changed.length === 1 || undefined}>
      {changed.map(item => {
        const goesAlong = alongIds.includes(item.id);
        const chosen = selectedChanges.includes(item.id);
        return <div className="publish-work" role="group" aria-label={item.name} key={item.id}>
          <label>
            <span className="publish-picture" aria-hidden="true">{renderPicture?.(item.id)}</span>
            <input type="checkbox" checked={chosen} disabled={goesAlong}
              onChange={event => onChoose(event.target.checked
                ? [...selectedIds, item.id] : selectedIds.filter(id => id !== item.id))} />
            <span className="publish-work-text">
              <span className="publish-name">{item.name}</span>
              <small>{changeNote(item, goesAlong, held[item.id])}</small>
            </span>
          </label>
          {held[item.id] && onlineChoice(item.id)}
          {/* A selected scape's problem shows once, in the message below. */}
          {chosen && item.emptyFolders.length > 0 && <small className="publish-problem">
            {item.emptyFolders.map(name => `“${name}”`).join(' and ')} {item.emptyFolders.length === 1 ? 'has' : 'have'} no work yet. Visitors see an empty tile there.</small>}
          {item.error && !chosen && <small className="publish-problem">{item.error}</small>}
        </div>;
      })}
    </fieldset>}
    {sharedHeld ? <div className="publish-work publish-details" role="group" aria-label="Profile details and Keeper">
      <label>
        <input type="checkbox" checked={publishShared} disabled={disabled} onChange={event => onChooseShared(event.target.checked)} />
        <span className="publish-work-text">
          <span className="publish-name">Profile details and Keeper</span>
          <small>{HELD_NOTES[sharedHeld]}</small>
        </span>
      </label>
      {onlineChoice(PROFILE_DETAILS)}
    </div> : publishShared && <p>Your profile details and Keeper go along.</p>}
    {online.length > 0 && <p>Already online: {online.join(', ')}.</p>}
  </section>;
}

const STEP_COUNT = 3;

// How far the publication is: prepared, uploaded, confirmed. The words beside
// it say what is happening now.
function PublishProgress({ done }) {
  return <div className="publish-progress" role="progressbar" aria-label="Publishing"
    aria-valuemin={0} aria-valuemax={STEP_COUNT} aria-valuenow={done}>
    <span style={{ width: `${100 * done / STEP_COUNT}%` }} />
  </div>;
}

// The steps of every publication: prepare, upload, confirm in the wallet. The
// caller says what goes online. `removalTitle` names one that takes work offline.
export function PublicationDelivery({ initialSnapshot = null, removalTitle, getWalletPublicationContext, profileAddress,
  onClose, onMotionComplete, onPublished, onSaveSpace, phase, buildSnapshot, selectedIds, verifyBaseline, onSending, startLabel, emptyNote, articleText = null, verifyArticle, children }) {
  const [snapshot, setSnapshot] = useState(() => initialSnapshot ? assertValidProfileDocument(initialSnapshot) : null);
  const [message, setMessage] = useState('');
  const [operationPhase, setOperationPhase] = useState(null);
  const [supportIssue, setSupportIssue] = useState(null);
  // An upload without a clear answer: first 'CHECK' whether it arrived, which
  // needs no signature. If it did not, upload it 'AGAIN'.
  const [unanswered, setUnanswered] = useState(null);
  const snapshotRef = useRef(snapshot);
  const snapshotDraftFingerprintRef = useRef(null);
  const snapshotGenerationRef = useRef(0);
  const cidRef = useRef('');
  const cidGenerationRef = useRef(0);
  const draftGenerationRef = useRef({ fingerprint: null, generation: 0 });
  const draftState = useMemo(() => {
    try {
      return { error: null, fingerprint: profileDocumentContentFingerprint(buildSnapshot()) };
    } catch (error) {
      return { error: error?.message || 'The public presentation could not be prepared.', fingerprint: null };
    }
  }, [buildSnapshot]);
  if (draftGenerationRef.current.fingerprint !== draftState.fingerprint) {
    draftGenerationRef.current = {
      fingerprint: draftState.fingerprint,
      generation: draftGenerationRef.current.generation + 1,
    };
  }
  const draftFingerprint = draftState.fingerprint;
  const stale = Boolean(snapshotRef.current
    && snapshotDraftFingerprintRef.current !== draftFingerprint);

  const getPublicationContext = useCallback(() => createPublicationContext({
    cid: cidRef.current,
    cidGeneration: cidGenerationRef.current,
    draftFingerprint,
    draftGeneration: draftGenerationRef.current.generation,
    getWalletPublicationContext,
    profileAddress,
    snapshot: snapshotRef.current,
    snapshotDraftFingerprint: snapshotDraftFingerprintRef.current,
    snapshotGeneration: snapshotGenerationRef.current,
  }), [draftFingerprint, getWalletPublicationContext, profileAddress]);
  const uploadContextRef = useRef(getPublicationContext);
  uploadContextRef.current = getPublicationContext;
  const uploadControllerRef = useRef(null);
  const mounted = useRef(false);
  const publishing = useRef(false);
  const uploadNext = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; uploadControllerRef.current?.abort(); };
  }, []);
  const publication = useProfileDocumentPublication(
    getPublicationContext,
    `${draftGenerationRef.current.generation}:${snapshotGenerationRef.current}:${cidGenerationRef.current}:${stale}`,
  );
  const publicationBusy = ['VERIFYING_CID', 'AWAITING_WALLET', 'CONFIRMING_TRANSACTION', 'VERIFYING_PUBLICATION']
    .includes(publication.status);
  const busy = ['PREPARING', 'CHECKING_ACCESS', 'AUTHORIZING', 'UPLOADING', 'VERIFYING_CID', 'BASELINE', 'WALLET'].includes(operationPhase) || publicationBusy;
  // The button you pressed switches off while it works; the window takes over
  // the keyboard, so Escape still reaches it afterwards.
  const panel = useRef(null);
  useEffect(() => { if (busy) panel.current.focus({ preventScroll: true }); }, [busy]);
  const recovery = usePublicationRecovery(profileAddress, publication.status, busy);

  const prepareSnapshot = useCallback(() => {
    try {
      setSupportIssue(null);
      setOperationPhase('PREPARING');
      if (!draftFingerprint) throw new Error(draftState.error || 'This cannot be published yet.');
      const next = buildSnapshot(new Date(), snapshot);
      if (!removalTitle && onSaveSpace && !onSaveSpace(next.canvas)) throw new Error('The canvas could not be saved.');
      snapshotRef.current = next;
      snapshotDraftFingerprintRef.current = draftFingerprint;
      snapshotGenerationRef.current += 1;
      setSnapshot(next);
      setUnanswered(null);
      cidGenerationRef.current += 1;
      cidRef.current = '';
      publication.invalidate('A new snapshot was prepared; verify its CID before publication.');
      setOperationPhase('PREPARED');
      setMessage('Prepared.');
      uploadNext.current = true;
    } catch (error) {
      const nextMessage = error?.message || 'This could not be prepared. Try again.';
      setMessage(nextMessage);
      setSupportIssue({ code: ALPHA_SUPPORT_CODES.PREVIEW_VALIDATION_FAILED,
        phase: 'PUBLICATION_SNAPSHOT', providerCategory: 'LOCAL_VALIDATION' });
      setOperationPhase(null);
    }
  }, [buildSnapshot, draftFingerprint, draftState.error, removalTitle, onSaveSpace, publication, snapshot]);

  const uploadSnapshot = useCallback(async () => {
    if (uploadControllerRef.current) return;
    const controller = new AbortController();
    uploadControllerRef.current = controller;
    let uploadPhase = 'CHECKING_ACCESS';
    try {
      setSupportIssue(null);
      if (!snapshot) throw new Error('Prepare first, then upload.');
      if (stale) throw new Error('Your scapes changed. Prepare again.');
      if (!cidRef.current) {
        setOperationPhase('CHECKING_ACCESS');
        setMessage('Checking access to the upload service…');
        const uploaded = await uploadProfileDocument(snapshot, {
          getContext: () => uploadContextRef.current(), signal: controller.signal, articleText,
          onPhase: phase => {
            if (controller.signal.aborted) return;
            uploadPhase = phase;
            setOperationPhase(phase);
            setMessage(phase === 'AUTHORIZING' ? 'Sign the request in your wallet. It only allows this upload.' : 'Uploading…');
          },
        });
        if (controller.signal.aborted) return;
        cidGenerationRef.current += 1;
        cidRef.current = uploaded.cid;
      }
      setOperationPhase('VERIFYING_CID');
      setMessage('Checking the upload…');
      uploadPhase = 'VERIFYING_CID';
      await verifyArticle?.(controller.signal);
      if (controller.signal.aborted) return;
      const verified = await publication.verifyCid(snapshot, cidRef.current, { stale: false });
      if (controller.signal.aborted) return;
      if (!verified && unanswered) throw new Error('The upload was not found.');
      setUnanswered(null);
      setOperationPhase(verified ? 'VERIFIED' : null);
      setMessage(verified ? 'Uploaded. Last step: confirm in your wallet.'
        : 'The upload could not be checked. Try again.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const missing = unanswered && uploadPhase === 'VERIFYING_CID';
      const issue = missing ? publicationUploadIssue({ code: 'UPLOAD_NOT_FOUND' }, uploadPhase) : publicationUploadIssue(error, uploadPhase);
      if (missing) {
        publication.reset();
        setUnanswered('AGAIN');
      } else if (issue.code === 'UPLOAD_OUTCOME_UNKNOWN') {
        cidRef.current = blockCid(createCanonicalPublication(snapshot).bytes) || '';
        cidGenerationRef.current += 1;
        setUnanswered(cidRef.current ? 'CHECK' : 'AGAIN');
      }
      setMessage(issue.message);
      setSupportIssue(issue);
      setOperationPhase(null);
    } finally {
      if (uploadControllerRef.current === controller) uploadControllerRef.current = null;
    }
  }, [articleText, publication, snapshot, stale, unanswered, verifyArticle]);

  // Preparing touches nothing outside this device, so the same press goes on to
  // the upload. The transaction always waits for a press of its own.
  useEffect(() => {
    if (!uploadNext.current || !snapshot) return;
    uploadNext.current = false;
    uploadSnapshot();
  }, [snapshot, uploadSnapshot]);

  const publish = useCallback(async () => {
    if (publishing.current || uploadControllerRef.current) return;
    publishing.current = true;
    setSupportIssue(null);
    try {
      setOperationPhase('BASELINE');
      setMessage('Checking that nothing changed online meanwhile…');
      await verifyBaseline?.();
      if (!mounted.current) return;
      onSending?.(snapshot);
      setOperationPhase('WALLET');
      setMessage('Confirm the transaction in your wallet.');
      const confirmed = await publication.publish();
      // Studio delivers the original submitter's verified receipt even after
      // switching workspaces. A closed Gallery review no longer owns its UI.
      if (removalTitle && !mounted.current) return;
      if (!confirmed?.result?.document) {
        setMessage('Not published: the transaction was not confirmed.');
        setOperationPhase(null);
        return;
      }
      setOperationPhase('PUBLISHED');
      setMessage('Done. It is live.');
      onPublished?.({ ...confirmed.result, transactionHash: confirmed.receipt?.transactionHash || confirmed.transactionHash },
        { destination: selectedIds && showsOnProfile(selectedIds, confirmed.result.document) ? 'profile' : 'gallery' });
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error?.message || 'What is online could not be checked. Try again.');
      setOperationPhase(null);
    } finally {
      publishing.current = false;
    }
  }, [removalTitle, onPublished, onSending, publication, selectedIds, snapshot, verifyBaseline]);

  const verifiedReady = Boolean(publication.verified) && !publication.transactionHash;
  const rejectedSnapshot = !stale && supportIssue?.code === 'INVALID_PROFILE_DOCUMENT';
  const published = operationPhase === 'PUBLISHED' || publication.status === PROFILE_DOCUMENT_PUBLICATION_STATUS.PUBLISHED;
  const progressMessage = publication.status === PROFILE_DOCUMENT_PUBLICATION_STATUS.CONFIRMING_TRANSACTION
    ? 'Sent. Waiting for LUKSO to confirm…'
    : publication.status === PROFILE_DOCUMENT_PUBLICATION_STATUS.VERIFYING_PUBLICATION
      ? 'Confirmed. Checking what is online…' : message;
  const action = !snapshot || stale || unanswered === 'AGAIN' ? prepareSnapshot : verifiedReady ? publish : uploadSnapshot;
  const step = published ? 4 : !snapshot || stale ? 1
    : verifiedReady || publication.transactionHash || ['BASELINE', 'WALLET'].includes(operationPhase) ? 3 : 2;
  const buttonLabel = publishButtonLabel({ operationPhase, publicationStatus: publication.status, published,
    removalTitle, step, startLabel, rejectedSnapshot, unanswered, uploaded: Boolean(cidRef.current), supportCode: supportIssue?.code });
  const showSupport = Boolean(publication.error || supportIssue);

  const statusMessage = !busy && recovery.blocked ? 'Finish the earlier publication first.'
    : supportIssue ? message : publication.error || (draftState.error ? null : progressMessage);
  const close = () => {
    if (busy || publishing.current || uploadControllerRef.current) return false;
    onClose?.();
    return true;
  };
  useBackButton(true, close);
  return <StudioWindow title={removalTitle || 'Publish'} onClose={close}
    closeLabel={removalTitle ? 'Close removal' : 'Close Publication'} closeDisabled={busy} aria-busy={busy}
    panelRef={panel} tabIndex={-1}
    aria-label={removalTitle || 'Publish'} className="publish-window"
    data-chrome data-menu-surface data-panel-phase={phase} onKeyDown={event => {
      if (event.key !== 'Escape') return;
      if (removalTitle) { event.preventDefault(); event.stopPropagation(); }
      close();
    }} onTransitionEnd={(event) => {
      if (event.target === event.currentTarget && event.propertyName === 'opacity') onMotionComplete?.();
    }}>
    <div className="studio-window-body">
    <PublishingInvitation profileAddress={profileAddress} />
    {children(busy || operationPhase === 'PUBLISHED')}
    {draftState.error && (emptyNote ? <p role="status">{emptyNote}</p> : <p role="alert">{draftState.error}</p>)}
    {!busy && recovery.blocked && <PublicationRecovery recovery={recovery} publication={publication}
      onSettled={nextMessage => { setOperationPhase(null); setMessage(nextMessage); }} onPublished={onPublished} />}
    <section className="studio-window-section">
      {(busy || step > 1) && <PublishProgress done={step - 1} />}
      {statusMessage && <p role="status" className="publish-status">{statusMessage}</p>}
      <p className="studio-window-hint">{removalTitle
        ? 'Earlier versions can stay findable online, even after this.'
        : 'Once uploaded, this version stays public, also after you change it later.'}
        {step === 1 && ' Your wallet asks twice: once to upload, once to confirm.'}</p>
    </section>
    {showSupport && <details className="publish-support"><summary>Get help with this problem</summary><AlphaSupportPanel compact
        code={supportIssue?.code || publication.supportCode || ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST}
        phase={supportIssue?.phase || (publication.supportCode === ALPHA_SUPPORT_CODES.CID_VERIFICATION_FAILED
          ? 'CID_VERIFY' : 'PUBLICATION')}
        providerCategory={supportIssue?.providerCategory || (publication.supportCode ? 'LUKSO_PROVIDER' : undefined)}
        profileAddress={profileAddress} routeClass="OWNER" transactionHash={publication.transactionHash}
         /></details>}
    </div>
    <footer className="studio-window-footer">
      {removalTitle && <button type="button" className="studio-window-button" disabled={busy} onClick={close}>Cancel</button>}
      <button type="button" className="studio-window-primary" data-wide
        disabled={busy || rejectedSnapshot || operationPhase === 'PUBLISHED' || recovery.blocked || Boolean(draftState.error) || Boolean(publication.transactionHash && publication.error)}
        onClick={action}>{buttonLabel}</button>
    </footer>
  </StudioWindow>;
}

// The main button names the step it takes, or what it is waiting for.
function publishButtonLabel({ operationPhase, publicationStatus, published, removalTitle, step, startLabel, rejectedSnapshot, unanswered, uploaded, supportCode }) {
  const waiting = {
    BASELINE: 'Checking…',
    PREPARING: 'Preparing…',
    CHECKING_ACCESS: 'Checking…',
    AUTHORIZING: 'Sign in your wallet…',
    UPLOADING: 'Uploading…',
    VERIFYING_CID: 'Checking upload…',
  }[operationPhase];
  if (waiting) return waiting;
  if (operationPhase === 'WALLET') {
    if (publicationStatus === PROFILE_DOCUMENT_PUBLICATION_STATUS.CONFIRMING_TRANSACTION) return 'Waiting for LUKSO…';
    if (publicationStatus === PROFILE_DOCUMENT_PUBLICATION_STATUS.VERIFYING_PUBLICATION) return 'Checking…';
    return 'Confirm in your wallet…';
  }
  if (published) return removalTitle ? 'Removed' : 'Published';
  if (step === 1) return startLabel;
  if (rejectedSnapshot) return 'This cannot be published';
  if (step === 3) return 'Confirm in wallet';
  if (unanswered) return unanswered === 'CHECK' ? 'Check whether it arrived' : 'Upload again';
  if (uploaded) return 'Check upload again';
  if (supportCode) return 'Try upload again';
  return 'Upload';
}

// An earlier publication whose outcome is unknown or not yet acknowledged.
function PublicationRecovery({ recovery, publication, onSettled, onPublished }) {
  const [forgetting, setForgetting] = useState(false);
  const settled = ['PUBLISHED', 'FAILED'].includes(recovery.status);
  const acknowledge = () => {
    const acknowledged = recovery.acknowledge();
    if (!acknowledged) return;
    publication.reset();
    onSettled(recovery.message);
    if (acknowledged.result) onPublished?.({ ...acknowledged.result, transactionHash: recovery.record?.transactionHash },
      { destination: showsOnProfile(acknowledged.result.document.compositions.map(item => item.id), acknowledged.result.document) ? 'profile' : 'gallery' });
  };
  return <section className="studio-window-section publish-warning">
    <header><h3>Earlier publication</h3><p role="status">{recovery.message}</p></header>
    {recovery.record?.transactionHash && <small className="publish-hash">Transaction {recovery.record.transactionHash}</small>}
    <div className="studio-window-actions">
      {settled
        ? <button type="button" className="studio-window-button" onClick={acknowledge}>OK</button>
        : <button type="button" className="studio-window-button" disabled={recovery.status === 'CHECKING'} onClick={recovery.check}>Check again</button>}
      {recovery.status === 'UNKNOWN' && (forgetting
        ? <button type="button" className="studio-window-button" onClick={() => {
          setForgetting(false);
          if (recovery.acknowledge()) publication.reset();
        }}>Yes, I checked my wallet</button>
        : <button type="button" className="studio-window-button" onClick={() => setForgetting(true)}>Ignore it</button>)}
    </div>
    {recovery.status === 'UNKNOWN' && forgetting && <p className="studio-window-hint">Only ignore it after checking your wallet's
      activity. If it did go through, it shows online once it is confirmed.</p>}
  </section>;
}
