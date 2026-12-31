// src/app/App.jsx
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceBrand } from './menus/WorkspaceHeader.jsx';
import OwnerRuntimeBoundary from '../studio/OwnerRuntimeBoundary.jsx';
import ProfileSignIn from '../signIn/ProfileSignIn.jsx';
import Welcome from '../signIn/Welcome.jsx';
import { isNewcomer, rememberSignIn } from '../signIn/newcomer.js';
import { Startveil } from '../signIn/index.js';
import { OptionalBoundary, StartupDestinationBoundary, StartupDestinationContext } from '../signIn/StartupDestinationContext.jsx';
import { getConnectedProfileAddress, useWalletStore } from '../wallet/useWalletStore.js';
import { PageTransition } from './navigation/pageTransition.js';
import { publicSection } from './navigation/applicationNavigation.js';
import useApplicationNavigation from './navigation/useApplicationNavigation.js';
import { usePublishedProfile } from '../publication/state/usePublishedProfile.js';
import { PUBLISHED_PROFILE_STATUS } from '../publication/storage/luksoPublishedProfileRepository.js';
import { useShownPageColours } from './theme/interfaceTheme.js';
import { useOwnPageColours } from '../profile/ownPageColours.js';
import { shownPageColours } from '../profile/identity/ownBranding.js';
import AlphaSupportPanel from './support/AlphaSupportPanel.jsx';
import { ALPHA_SUPPORT_CODES } from './support/alphaSupport.js';
import { hasPersistedStandaloneConnection } from '../wallet/standaloneWalletLoader.js';
import useProfileNotifications from './tabIcon/useProfileNotifications.js';
import useStandaloneWallet from './useStandaloneWallet.js';
import { normalizeProfileAddress } from '../library/config.js';
import useMediaQuery, { PHONE_WIDTH } from '../ui/useMediaQuery.js';

const CurationPage = lazy(() => import('../library/CurationPage.jsx'));
const WritingRoom = lazy(() => import('../writing/WritingRoom.jsx'));
const PublishedProfileBoundary = lazy(() => import('../profile/PublishedProfileBoundary.jsx'));
const FirstStepsGuide = lazy(() => import('../profile/firstSteps/FirstStepsGuide.jsx'));
const PublicationConfirmation = lazy(() => import('../publication/PublicationConfirmation.jsx'));

function App() {
  const phone = useMediaQuery(PHONE_WIDTH);
  const desktopContextMenuRef = useRef(null);
  const openingMenu = useRef(null);
  const [readyDestinationKey, setReadyDestinationKey] = useState(null);
  const interfaceRef = useRef(null);
  const [galleryActive, setGalleryActive] = useState(false);
  const [publicationConfirmation, setPublicationConfirmation] = useState(null);
  const visitorWalletConnected = useWalletStore((state) => state.isWalletConnected);
  const connectedProfileAddress = useWalletStore(getConnectedProfileAddress);
  useProfileNotifications(connectedProfileAddress);
  const walletProfileMetadata = useWalletStore((state) => state.profileMetadata);
  const ownershipVerified = useWalletStore((state) => state.isHostProfileOwner);
  const verifiedOwnerProfileAddress = useWalletStore((state) => state.hostProfileAddress);
  const authorityLifecycleStatus = useWalletStore((state) => state.authorityLifecycleStatus);
  const initializationError = useWalletStore((state) => state.initializationError);
  const [restoringSession] = useState(() => window.parent !== window || hasPersistedStandaloneConnection());
  const navigation = useApplicationNavigation({ restoringSession, status: authorityLifecycleStatus,
    profileAddress: verifiedOwnerProfileAddress, signedInAddress: connectedProfileAddress, ownershipVerified });
  const { destination } = navigation;
  const onEntry = destination.kind === 'entry';
  // Read on arrival at the entry only: signing in from there may not swap it halfway.
  const newcomer = useMemo(() => onEntry && isNewcomer(), [onEntry]);
  useEffect(() => { if (connectedProfileAddress) rememberSignIn(); }, [connectedProfileAddress]);
  const { standaloneSignInActive, signInShown, requestStandaloneSignIn, disconnectStandalone, signInFailed, landing } = useStandaloneWallet({
    beginDisconnect: navigation.beginDisconnect, onLanding: onEntry && !newcomer });
  const welcome = newcomer && !signInFailed && !(standaloneSignInActive && signInShown)
    ? <Welcome busy={standaloneSignInActive} onConnect={requestStandaloneSignIn} /> : null;
  const [revealStage, setRevealStage] = useState(() => navigation.route.kind === 'home'
    && !restoringSession ? 'sealed' : 'complete');
  const viewedProfileAddress = destination.address || null;
  const interfaceVisible = ['interface', 'complete'].includes(revealStage);
  const ownerAuthoringEnabled = destination.kind === 'studio';
  const connectedWorkspaceProfileAddress = ownerAuthoringEnabled ? viewedProfileAddress : null;
  const getWalletPublicationContext = useCallback(() => useWalletStore.getState(), []);
  const localOwnerRoute = ownerAuthoringEnabled;
  const showStartveilSignIn = destination.kind === 'entry' && revealStage !== 'complete';
  const canOpenStudio = Boolean(connectedProfileAddress && ownershipVerified && authorityLifecycleStatus === 'complete'
    && normalizeProfileAddress(connectedProfileAddress) === normalizeProfileAddress(verifiedOwnerProfileAddress));
  const ownViewedProfile = canOpenStudio && normalizeProfileAddress(viewedProfileAddress) === normalizeProfileAddress(connectedProfileAddress);
  const publicationAddress = ownViewedProfile ? viewedProfileAddress : null;
  const [publishedResolution, retryPublishedProfile, acceptConfirmedPublication] = usePublishedProfile(viewedProfileAddress);
  // A maker's page as published. The maker sees every tab, Studio included, in the
  // colours of the draft, so a new choice shows at once.
  const publishedDocument = publishedResolution.document;
  const ownColours = useOwnPageColours(normalizeProfileAddress(viewedProfileAddress) === normalizeProfileAddress(connectedProfileAddress)
    ? viewedProfileAddress : null);
  const pageBrand = ownColours !== null ? { colours: ownColours } : publishedDocument?.identityPresentation.brand;
  useShownPageColours(ownColours !== null || publishedDocument ? shownPageColours(viewedProfileAddress, pageBrand) : null);
  // A confirmed publication belongs to the application session: refreshing the
  // owner runtime must not dispose its receipt or success message.
  const publicationProfileRef = useRef(publicationAddress);
  publicationProfileRef.current = publicationAddress;
  useEffect(() => setPublicationConfirmation(null), [publicationAddress]);
  const onPublicationConfirmed = (result, context) => {
    const address = normalizeProfileAddress(result?.document?.profile?.address);
    if (result?.status !== PUBLISHED_PROFILE_STATUS.RESOLVED || !address
      || address !== publicationAddress || address !== publicationProfileRef.current || !acceptConfirmedPublication(result)) return;
    if (!context?.silent) setPublicationConfirmation({ profileAddress: address, transactionHash: result.transactionHash, ...context });
  };
  const accountMetadata = connectedProfileAddress?.toLowerCase() === verifiedOwnerProfileAddress?.toLowerCase() ? walletProfileMetadata : null;
  const connectedProfile = connectedProfileAddress ? {
    address: connectedProfileAddress,
    name: accountMetadata?.name || '',
    avatarUrl: accountMetadata?.avatarUrl || null,
  } : null;

  // Reveal a resolved destination or its recovery UI; optional artwork media
  // continues loading inside that destination. Sign-in is immediately available.
  const route = navigation.route;
  const section = destination.kind === 'public' ? publicSection(destination) : null;
  const surface = section ? (destination.target ? 'Composition' : section)
    : route.curation ? 'Curation' : route.studioWriting ? 'Writing' : route.canvas ? 'Scapes' : route.workId ? 'Editor' : route.editor ? 'Studio'
    : route.writing ? 'Writing' : route.gallery ? 'Gallery' : route.target ? 'Composition' : 'Profile';
  const destinationKey = `${destination.kind}:${destination.address || ''}:${surface}:${route.workId || route.target?.moduleId || ''}`;
  const { chrome } = navigation.transition;
  const onDestinationReady = useCallback((ready = true) => {
    if (!ready) {
      setReadyDestinationKey(current => current === destinationKey ? null : current);
      return;
    }
    setReadyDestinationKey(destinationKey);
    if (chrome.current?.route === route) chrome.current.ready();
  }, [chrome, destinationKey, route]);
  const entryDestinationReady = showStartveilSignIn || (destination.kind !== 'pending'
    && readyDestinationKey === destinationKey);
  const opening = revealStage === 'complete' && !standaloneSignInActive && destination.kind !== 'entry'
    && !entryDestinationReady;
  // Another maker's page opens under its own header, which names them from the
  // start; Inscape's name never stands above it.
  const visiting = destination.kind === 'public' && !ownViewedProfile;
  const openingProfile = useRef(false);
  useLayoutEffect(() => {
    const wasOpening = openingProfile.current;
    openingProfile.current = opening && surface === 'Profile';
    if (!wasOpening || opening || surface !== 'Profile' || !entryDestinationReady
      || chrome.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const page = interfaceRef.current;
    const parts = visiting ? page.querySelectorAll('.visitor-publication > :not(.visitor-header)') : [page];
    const fades = [...parts].map(part => part.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' }));
    return () => fades.forEach(fade => fade.cancel());
  }, [opening, visiting, surface, entryDestinationReady, chrome]);
  useEffect(() => {
    if (revealStage !== 'complete' || opening) return;
    const node = interfaceRef.current;
    if (!node) return;
    if (document.activeElement !== node && node.contains(document.activeElement)
      && !document.activeElement.closest('[inert]')) return;
    const focusTarget = [...node.querySelectorAll('[data-published-focus-fallback], .visitor-grid-world, .workspace-header .workspace-brand')]
      .find((target) => !target.closest('[inert]') && target.getClientRects().length && !target.disabled);
    (focusTarget || node).focus({ preventScroll: true });
  }, [revealStage, destinationKey, readyDestinationKey, opening]);

  const ownerDestinations = connectedProfileAddress ? {
    Profile: () => navigation.openOverview(connectedProfileAddress),
    Gallery: () => navigation.openCanvas(connectedProfileAddress),
    Writing: () => navigation.openWriting(connectedProfileAddress),
    Curation: canOpenStudio ? () => navigation.openCuration(connectedProfileAddress) : undefined,
    StudioWriting: canOpenStudio ? () => navigation.openStudioWriting(connectedProfileAddress) : undefined,
    Studio: canOpenStudio ? () => navigation.openStudio(connectedProfileAddress) : undefined,
  } : undefined;
  // Opens Publish in Studio, for the owner's own profile only.
  const reviewPublication = ownViewedProfile
    ? () => navigation.openStudio(viewedProfileAddress, { reviewPublication: true })
    : undefined;

  const registerDesktopContextMenu = useCallback((handler) => {
    desktopContextMenuRef.current = handler;
  }, []);

  const ownerWorkspace = localOwnerRoute ? <OwnerRuntimeBoundary
            requestedWorkId={destination.worksEditorId}
            departureGuard={navigation.departureGuard}
            onReturnToWorks={() => navigation.returnToWorks(viewedProfileAddress)}
            onOpenGallery={() => navigation.openCanvas(viewedProfileAddress)}
            onManageCompositions={() => navigation.manageCompositions(viewedProfileAddress)}
            onPublishScapes={ownViewedProfile
              ? () => navigation.manageCompositions(viewedProfileAddress, { reviewPublication: true })
              : undefined}
            initialPublicationReview={navigation.route.reviewPublication === true && navigation.route.address === publicationAddress}
            onPublicationReviewOpened={navigation.consumePublicationReview}
            returnLabel={navigation.studioReturnLabel}
            onOpenWriting={() => navigation.openWriting(viewedProfileAddress)}
            ownerDestinations={ownerDestinations}
            ownerAuthoringEnabled={ownerAuthoringEnabled}
            canvasOverviewRequested={destination.canvas === true}
            workspaceProfileAddress={connectedWorkspaceProfileAddress}
            getWalletPublicationContext={getWalletPublicationContext}
            visitorWalletConnected={visitorWalletConnected}
            viewedProfileAddress={viewedProfileAddress}
            onOpenProfile={() => navigation.openOverview(viewedProfileAddress)}
            onEditorDocumentChange={(id, options) => navigation.editWork(viewedProfileAddress, id, options)}
            connectedProfile={connectedProfile}
            onConnect={requestStandaloneSignIn}
            onDisconnect={disconnectStandalone}
            interfaceVisible={interfaceVisible}
            registerWorldContextMenu={registerDesktopContextMenu}
            onGalleryOpenChange={setGalleryActive}
            onRetryPublication={retryPublishedProfile}
            publishedResolution={publishedResolution}
            onPublicationConfirmed={onPublicationConfirmed}
          /> : null;

  return (
    <PageTransition.Provider value={navigation.transition}><div className="application-root" data-application-mode="public" data-startveil-stage={revealStage} data-gallery-active={galleryActive || undefined}>
      <div
        className="application-world"
        data-visible={interfaceVisible || undefined}
        onContextMenu={(event) => desktopContextMenuRef.current?.(event)}
      >
      </div>
      {opening && <div className="destination-opening" data-visiting={visiting || undefined}>
        {visiting ? <span role="status">Opening {surface}…</span>
          : <header className="workspace-header"><WorkspaceBrand current={surface}
            destinations={phone ? undefined : ownerDestinations} trigger={openingMenu} />
            <span role="status">Opening {surface}…</span></header>}
      </div>}
      <div
        className="application-interface"
        ref={interfaceRef} tabIndex={-1}
        data-visible={(interfaceVisible && (!opening || visiting)) || undefined}
        aria-hidden={!interfaceVisible || opening}
        inert={!opening && revealStage === 'complete' ? undefined : ''}
      >
      <StartupDestinationContext.Provider key={`${destination.kind}:${viewedProfileAddress || ''}`} value={onDestinationReady}>
      <StartupDestinationBoundary>
        {authorityLifecycleStatus === 'complete' && initializationError && destination.kind !== 'public' && <AlphaSupportPanel compact
          code={ALPHA_SUPPORT_CODES.AUTHORITY_INITIALIZATION_FAILED} phase="OWNER_AUTHORITY"
          providerCategory="UP_PROVIDER" profileAddress={viewedProfileAddress} routeClass="AUTHORITY_ENTRY"
           />}
        {showStartveilSignIn ? null : welcome ? welcome
            : standaloneSignInActive || signInFailed ? <ProfileSignIn failed={!standaloneSignInActive} /> : destination.kind === 'pending'
            ? <div className="mode-loading" role="status">Resolving profile...</div>
            : destination.kind === 'entry' ? <ProfileSignIn waits {...landing} />
            : destination.kind === 'curation' && canOpenStudio ? <Suspense fallback={<div className="mode-loading" role="status">Opening Curation...</div>}>
              <CurationPage key={destination.address} profileAddress={destination.address} destinations={ownerDestinations}
                account={connectedProfile} onDisconnect={disconnectStandalone} />
            </Suspense> : destination.kind === 'studio-writing' && canOpenStudio ? <Suspense fallback={<div className="mode-loading" role="status">Opening Writing…</div>}>
              <WritingRoom key={destination.address} profileAddress={destination.address} articleId={destination.articleId || null}
                onOpenArticle={id => navigation.openStudioWriting(destination.address, id)}
                destinations={ownerDestinations} account={connectedProfile} onDisconnect={disconnectStandalone}
                publishedResolution={publishedResolution} getWalletPublicationContext={getWalletPublicationContext}
                onPublicationConfirmed={onPublicationConfirmed} />
            </Suspense> : localOwnerRoute ? ownerWorkspace : <Suspense fallback={<div className="mode-loading" role="status">Opening profile…</div>}>
            <PublishedProfileBoundary address={viewedProfileAddress} resolution={publishedResolution}
            connectedProfile={connectedProfile} onConnect={requestStandaloneSignIn} ownerDestinations={ownerDestinations}
            onDisconnect={disconnectStandalone}
            onRetry={retryPublishedProfile}
            onReviewReplacement={reviewPublication}
            returnProfileAddress={connectedProfileAddress}
            onReturnToSpace={ownViewedProfile ? ownerDestinations.Studio : undefined}
            onVisitProfile={navigation.visitProfile}
            entry={{ section, target: destination.target, scape: destination.scape, articleId: destination.articleId }}
            onOpenDoor={scape => navigation.openDoor(viewedProfileAddress, scape)}
            onOpenWriting={() => navigation.openWriting(viewedProfileAddress)}
            onOpenArticle={id => navigation.openWriting(viewedProfileAddress, id)}
            onOpenCanvas={() => navigation.openCanvas(viewedProfileAddress)}
            onOpenOverview={() => navigation.openOverview(viewedProfileAddress)} /></Suspense>}
      </StartupDestinationBoundary>
      </StartupDestinationContext.Provider>
      {ownViewedProfile && !opening && <OptionalBoundary><Suspense fallback={null}>
        <FirstStepsGuide destination={destination} section={section} navigation={navigation}
          unpublished={publishedResolution?.status === PUBLISHED_PROFILE_STATUS.UNAVAILABLE}
          ownerDestinations={ownerDestinations} onPublish={reviewPublication} />
      </Suspense></OptionalBoundary>}
      {publicationConfirmation && publicationConfirmation.profileAddress === publicationAddress && <OptionalBoundary><Suspense fallback={null}>
        <PublicationConfirmation confirmation={publicationConfirmation} onClose={() => {
          setPublicationConfirmation(null);
          (interfaceRef.current?.querySelector('button[aria-label="Publish"], .visitor-tabs [aria-current="page"]') || interfaceRef.current)?.focus({ preventScroll: true });
        }} />
      </Suspense></OptionalBoundary>}
      </div>
      {revealStage !== 'complete' && <Startveil
        ready={entryDestinationReady}
        portal={showStartveilSignIn}
        landing={{ ...landing, failed: landing.failed || signInFailed }}
        welcome={showStartveilSignIn ? welcome : null}
        onRevealInterface={() => setRevealStage('interface')}
        onComplete={() => setRevealStage('complete')}
      />}
    </div></PageTransition.Provider>
  );
}

export default App;
