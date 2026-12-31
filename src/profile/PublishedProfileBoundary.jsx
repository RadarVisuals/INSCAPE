import { lazy, Suspense, useEffect } from 'react';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import { StartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { shortProfileAddress } from './identity/domain/profileIdentity.js';
import { plainName } from './identity/domain/plainName.js';
import { canReplaceInvalidPublication } from '../publication/domain/canReplaceInvalidPublication.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import PublishedProfileDocumentPreview from './PublishedProfileDocumentPreview.jsx';
import { LinkedProfilesProvider } from './linkedProfiles/LinkedProfiles.jsx';
import { PUBLISHED_PROFILE_STATUS } from '../publication/storage/luksoPublishedProfileRepository.js';
import './publishedProfileStatus.css';
import '../studio/editor/workflowTactile.css';
import MadeWithInscape from './MadeWithInscape.jsx';
import AlphaSupportPanel from '../app/support/AlphaSupportPanel.jsx';
import { ALPHA_SUPPORT_CODES } from '../app/support/alphaSupport.js';
import { overviewRoomOpeners } from '../studio/studioRoom.js';
const VisitorProfile = lazy(() => import('./VisitorProfile.jsx'));
const PublishedCanvasGallery = lazy(() => import('./PublishedCanvasGallery.jsx'));
const PublishedWriting = lazy(() => import('./PublishedWriting.jsx'));

// The parts of a published page open one inside the other. Asked for together,
// while its document is still being read, they do not wait for each other.
const PAGE_PARTS = [() => import('./ProfileDocumentPreview.jsx'), () => import('./ProfileOverview.jsx')];
const SECTION_PARTS = {
  Profile: () => import('./VisitorLanding.jsx'),
  Gallery: () => import('./PublishedCanvasGallery.jsx'),
  Writing: () => import('./PublishedWriting.jsx'),
};
function loadPageAhead(section) {
  // A part that does not come is asked for again where it is shown.
  for (const load of [...PAGE_PARTS, SECTION_PARTS[section]]) load?.().catch(() => {});
}

const emptyEntries = [];
const emptySnapshot = { entries: emptyEntries };

const STATUS_COPY = Object.freeze({
  CONTEXT_REQUIRED: ['Which profile?', 'Open Inscape from a Universal Profile, or add a profile address to the link while developing.'],
  NOT_A_PROFILE: ['No profile at this address', 'This address is not a Universal Profile. Check the link, or ask the artist for theirs.'],
  LOADING: ['Opening profile…', 'Reading and checking the published profile.'],
  UNAVAILABLE: ['Nothing published yet', 'This Universal Profile has not published anything on Inscape.'],
  INVALID: ['This publication can’t be read', 'The published profile could not be verified. It may come from an older version of Inscape. Publishing again from Studio replaces it.'],
  ERROR: ['Profile temporarily unavailable', 'The LUKSO network or the IPFS gateway could not be reached. Try again in a moment.']
});

// Trying again would give the same answer.
const NOTHING_TO_RETRY = ['CONTEXT_REQUIRED', 'NOT_A_PROFILE'];

function RetryButton({ state, onRetry }) {
  return <button type="button" className="published-profile-retry" onClick={onRetry} disabled={state?.busy}
    aria-disabled={state?.busy} aria-busy={state?.busy}>{state?.busy ? 'Trying again…' : 'Try again'}</button>;
}

// Support details are for the owner; a visitor only needs to know what happened.
function PublishedStatusSurface({ state, own, onRetry, onReviewReplacement }) {
  const [title, message] = STATUS_COPY[state?.status] || STATUS_COPY.ERROR;
  const failed = [PUBLISHED_PROFILE_STATUS.INVALID, PUBLISHED_PROFILE_STATUS.ERROR].includes(state?.status);
  const supportRequired = own && failed;
  return <main className="published-profile-status" data-menu-surface
    data-published-focus-fallback tabIndex="-1" aria-label="Published profile status">
    {state?.status !== PUBLISHED_PROFILE_STATUS.LOADING && <StartupDestinationReady />}
    <section className="published-profile-status__card" role="status" aria-busy={state?.busy}>
      <header><h1>{title}</h1></header>
      <div className="published-profile-status__body">
        <p>{message}</p><code>{state?.address}</code>
        <div className="published-profile-actions">
          {onReviewReplacement && <button type="button" onClick={onReviewReplacement}>Publish again from Studio</button>}
          {state?.status !== PUBLISHED_PROFILE_STATUS.LOADING && !NOTHING_TO_RETRY.includes(state?.status) && <RetryButton state={state} onRetry={onRetry} />}
        </div>
        {supportRequired && <AlphaSupportPanel
          code={state.status === PUBLISHED_PROFILE_STATUS.INVALID
            ? ALPHA_SUPPORT_CODES.PUBLISHED_DOCUMENT_FAILED
            : ALPHA_SUPPORT_CODES.PUBLICATION_RESOLUTION_FAILED}
          phase="PUBLISHED_PROFILE_RESOLUTION" providerCategory="RPC_OR_IPFS_GATEWAY"
          profileAddress={state.address} routeClass="PUBLISHED_VISITOR"  />}
      </div>
    </section>
  </main>;
}

// The owner's way from an empty Gallery to the Scapes room of Studio.
const ownerScapes = ownerDestinations => overviewRoomOpeners(ownerDestinations?.Studio)?.onScapes;

// Before anything is published, the owner gets the first steps (FirstStepsGuide);
// visitors see that nothing is here yet.
function unpublishedNotice(own, ownerDestinations) {
  if (own && ownerDestinations?.Studio) return null;
  return own ? 'You have no published work on Inscape yet.' : 'This artist has no published work on Inscape yet.';
}

function UnpublishedProfilePage({ address, account, state: resolution, entry, onRetry, onReviewReplacement, ...header }) {
  const identity = useProfileIdentity(address);
  // An address without a profile fails to load like a network that is down.
  const state = identity?.errorCode === 'NOT_UNIVERSAL_PROFILE' ? { status: 'NOT_A_PROFILE', address } : resolution;
  const own = address && account?.address?.toLowerCase() === address.toLowerCase();
  const name = identity?.name || (own && account.name);
  const avatarUrl = identity?.avatarUrl || (own && account.avatarUrl) || null;
  const model = address && {
    address,
    officialProfile: { name: name || shortProfileAddress(address), avatarUrl },
    authoredProfile: {},
    profile: { avatarUrl, description: identity?.description, tags: identity?.tags || [] },
    links: (identity?.links || []).map(link => ({ ...link, kind: 'AUTHORED' })),
  };
  const current = entry?.section || 'Profile';
  const unpublished = state?.status === PUBLISHED_PROFILE_STATUS.UNAVAILABLE && !entry?.target;
  return <div className={unpublished ? 'visitor-publication' : 'published-status-page'}>
    <PublicWorkspaceHeader model={model} account={account} current={current}
      emptyTabs={['Gallery', 'Writing']} {...header} />
    {unpublished ? <Suspense fallback={<p role="status">Opening {current}.</p>}>
      {current !== 'Profile' && <StartupDestinationReady />}
      {current === 'Profile' && <VisitorProfile model={model} identity={identity}
        notice={unpublishedNotice(own, header.ownerDestinations)} />}
      {current === 'Gallery' && <PublishedCanvasGallery entries={emptyEntries} snapshot={emptySnapshot}
        onCreate={own ? ownerScapes(header.ownerDestinations) : undefined} />}
      {current === 'Writing' && <PublishedWriting
        onCreate={own ? header.ownerDestinations?.StudioWriting : undefined} />}
    </Suspense> : <PublishedStatusSurface state={state} own={own} onRetry={onRetry}
      onReviewReplacement={onReviewReplacement} />}
    {unpublished && current === 'Profile' && <MadeWithInscape address={address} />}
  </div>;
}

// The browser tab names the profile that is open.
function useProfileTabTitle(address, displayName) {
  const identity = useProfileIdentity(address);
  const name = address ? plainName(displayName || identity?.name) || shortProfileAddress(address) : null;
  useEffect(() => {
    if (!name) return undefined;
    document.title = name;
    return () => { document.title = 'Inscape'; };
  }, [name]);
}

export default function PublishedProfileBoundary({
  address, resolution, onRetry, onReviewReplacement, connectedProfile, returnProfileAddress, ownerDestinations,
  onReturnToSpace,
  onVisitProfile, onConnect, onDisconnect,
  entry, onOpenOverview, onOpenCanvas, onOpenWriting, onOpenArticle, onOpenDoor,
}) {
  const visibleDocument = [PUBLISHED_PROFILE_STATUS.RESOLVED, PUBLISHED_PROFILE_STATUS.STALE].includes(resolution?.status) ? resolution.document : null;
  const section = entry?.section;
  useEffect(() => { if (address) loadPageAhead(section); }, [address, section]);
  useProfileTabTitle(address, visibleDocument?.identityPresentation?.brand?.displayName);
  const ownProfile = Boolean(returnProfileAddress && returnProfileAddress.toLowerCase() === String(address || '').toLowerCase());
  const returnToSpace = ownProfile ? onReturnToSpace : null;
  const returnHome = returnProfileAddress && !ownProfile ? () => onVisitProfile?.(returnProfileAddress, { returnToConnectedProfile: true }) : null;
  const navigation = {
    account: connectedProfile,
    ownerDestinations,
    onConnect,
    onDisconnect,
    onOpenWriting,
    onOpenArticle,
    onOpenOverview,
    onOpenDoor,
    onOpenCanvas,
    onReturnToSpace: returnToSpace,
  };
  const reviewReplacement = returnToSpace && canReplaceInvalidPublication(resolution, address) ? onReviewReplacement : undefined;
  const pageWithout = state => <UnpublishedProfilePage address={address} account={connectedProfile} entry={entry}
    state={state} onRetry={onRetry} onReviewReplacement={reviewReplacement}
    onProfile={onOpenOverview} onWorks={onOpenCanvas} onWriting={onOpenWriting}
    ownerDestinations={ownerDestinations} onConnect={onConnect} onDisconnect={onDisconnect} />;
  if (!visibleDocument) return pageWithout(resolution);
  return <><LinkedProfilesProvider address={address} onVisit={onVisitProfile}>
    <PublishedProfileDocumentPreview key={address} document={visibleDocument} entry={entry} {...navigation} onReturn={returnHome}
      fallback={pageWithout({ status: PUBLISHED_PROFILE_STATUS.LOADING, address })} />
  </LinkedProfilesProvider>
    {resolution.status === PUBLISHED_PROFILE_STATUS.STALE && <div className="published-profile-stale" role="status" aria-busy={resolution.busy}>Showing the last verified document while {resolution.busy ? 'checking the network.' : 'the network is unavailable.'} <RetryButton state={resolution} onRetry={onRetry} /></div>}
  </>;
}
