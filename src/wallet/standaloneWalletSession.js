import { disconnect as disconnectWagmi, getConnection, reconnect, watchConnection } from '@wagmi/core';
import { setupLuksoConnector } from '@lukso/up-modal/auto-setup';
import { resolveStandaloneUniversalProfile } from './universalProfileValidation.js';
import { ensureUniversalProfileExtensionConnector } from './universalProfileExtensionReadiness.js';
import { holdSignInModal } from './signInModalFocus.js';
import { addSignInNote, noteSignIn } from './signInModalNote.js';
import { styleSignInModal } from './signInModalStyle.js';
import { nameSignInButtons } from './signInModalText.js';
import { STANDALONE_WALLET_STORAGE_KEY } from './standaloneWalletLoader.js';

export const isEmbeddedApplication = () => typeof window !== 'undefined' && window.parent !== window;

styleSignInModal();
nameSignInButtons();
addSignInNote();

const signInModal = () => document.querySelector('connect-modal');

let sharedSessionPromise = null;
let sharedConsumers = 0;
let pendingRelease = null;

// Closing the sign-in modal while a wallet (for example WalletConnect) is still
// connecting abandons that attempt. Without this the connection stays
// "connecting" and Inscape waits on it forever.
export async function cancelAbandonedSignIn(config, {
  readConnection = getConnection,
  disconnect = disconnectWagmi,
} = {}) {
  if (readConnection(config)?.status !== 'connecting') return false;
  await disconnect(config);
  return true;
}

// A code that was declined or has expired is of no use: LUKSO keeps showing it,
// so go back to the buttons and say why.
export function leaveEndedAttempt(modal) {
  if (!modal?.open || modal.modalView !== 'qr_code') return;
  modal.modalView = 'up_connection';
  noteSignIn(modal, new Error('The sign-in ended.'));
}

// On a phone LUKSO readies the link to the UP! App while the buttons show, and it
// expires after five minutes. The landing can stand open longer, so ready a new
// one. A link that fails at once, as without a connection, is left alone.
const LINK_WAS_GOOD_MS = 60_000;
export function renewAppLink(modal) {
  const view = modal?.open && modal.shadowRoot?.querySelector('connection-view');
  if (!view?.device?.isMobile || view.isConnecting || !view.prewarmConnectPromise) return;
  view.prewarmedDeepLink = '';
  void Promise.resolve(view.prewarmWalletConnectUri?.()).catch(() => {});
}

export async function createStandaloneWalletSession({ initializeWallet, disposeWallet, beginWalletTransition, onError, onSignInClose, onSignInGone }) {
  const connector = await setupLuksoConnector({
    theme: 'dark',
    chains: { defaultChainId: 42 },
    connectors: { eoa: false },
    storage: { key: STANDALONE_WALLET_STORAGE_KEY },
    onClose: () => {
      cancelAbandonedSignIn(connector.wagmiConfig).catch((error) => onError?.(error));
      onSignInClose?.();
    },
    onError: (event) => {
      const error = event?.detail?.error || new Error('Universal Profile connection failed.');
      noteSignIn(signInModal(), error);
      onError?.(error);
    }
  });

  // An existing modal keeps the theme it was made with, so say it again.
  connector.setTheme('dark');

  let syncGeneration = 0;
  let disposed = false;
  let showSignInPromise = null;
  let releasePage = null;

  const syncConnection = async (connection) => {
    const generation = ++syncGeneration;
    if (disposed) return false;

    if (connection?.status === 'connecting' || connection?.status === 'reconnecting') {
      beginWalletTransition?.();
      return false;
    }

    if (connection?.status !== 'connected' || connection.chainId !== 42 || !connection.connector) {
      disposeWallet();
      return false;
    }

    try {
      const provider = await connection.connector.getProvider();
      if (disposed || generation !== syncGeneration || !provider) return false;
      return initializeWallet({
        provider,
        resolveContextAccounts: context => resolveStandaloneUniversalProfile(context).catch((error) => {
          noteSignIn(signInModal(), error);
          throw error;
        })
      });
    } catch (error) {
      if (!disposed && generation === syncGeneration) {
        disposeWallet();
        noteSignIn(signInModal(), error);
        onError?.(error);
      }
      return false;
    }
  };

  // `setupLuksoConnector` restores Wagmi's persisted connector metadata, but
  // does not activate that connection by itself. Reconnect before subscribing
  // so a standalone page refresh keeps the verified Universal Profile session.
  // A stale or revoked authorization must remain a normal disconnected state:
  // the sign-in modal is still available for an explicit reconnect.
  try {
    const config = connector.wagmiConfig;
    let recent;
    try { recent = await config.storage?.getItem('recentConnectorId'); } catch { /* Storage is only a loading hint. */ }
    const mobileWasChosen = recent === 'walletConnect'
      || [...config.state.connections.values()].some(connection => connection.connector.id === 'walletConnect');
    const candidates = config.connectors.filter(candidate => candidate.id !== 'walletConnect' || mobileWasChosen);
    if (candidates.length) await reconnect(config, { connectors: candidates });
  } catch (error) {
    onError?.(error);
  }

  let connectingSince = 0;
  const stopWatching = watchConnection(connector.wagmiConfig, {
    onChange: (connection) => {
      if (connection.status === 'connecting') connectingSince = Date.now();
      if (connection.status === 'disconnected') {
        leaveEndedAttempt(signInModal());
        if (Date.now() - connectingSince > LINK_WAS_GOOD_MS) renewAppLink(signInModal());
      }
      void syncConnection(connection);
    }
  });
  await syncConnection(getConnection(connector.wagmiConfig));

  return {
    showSignIn: ({ landing = false } = {}) => {
      if (showSignInPromise) return showSignInPromise;
      showSignInPromise = (async () => {
        await ensureUniversalProfileExtensionConnector({
          wagmiConfig: connector.wagmiConfig
        });
        // An account that was turned down is still connected, and would close the
        // modal the moment it opens.
        if (landing && getConnection(connector.wagmiConfig).status === 'connected') await disconnectWagmi(connector.wagmiConfig);
        if (disposed) return;
        if (!landing) noteSignIn(signInModal());
        connector.showSignInModal();
        signInModal().toggleAttribute('data-landing', landing);
        releasePage = holdSignInModal(signInModal(), { landing, onGone: onSignInGone }) || releasePage;
      })().finally(() => {
        showSignInPromise = null;
      });
      return showSignInPromise;
    },
    async disconnect() {
      if (disposed) return false;
      await disconnectWagmi(connector.wagmiConfig);
      if (!disposed) disposeWallet();
      return true;
    },
    dispose() {
      disposed = true;
      syncGeneration += 1;
      stopWatching?.();
      connector.destroyModal();
      releasePage?.();
      disposeWallet();
    }
  };
}

export function acquireStandaloneWalletSession(options) {
  sharedConsumers += 1;
  if (pendingRelease) {
    pendingRelease.cancelled = true;
    pendingRelease = null;
  }
  if (!sharedSessionPromise) sharedSessionPromise = createStandaloneWalletSession(options);

  let released = false;
  return {
    session: sharedSessionPromise,
    release() {
      if (released) return;
      released = true;
      sharedConsumers = Math.max(0, sharedConsumers - 1);
      if (sharedConsumers > 0 || pendingRelease) return;
      const release = { cancelled: false };
      pendingRelease = release;
      queueMicrotask(async () => {
        if (release.cancelled || pendingRelease !== release || sharedConsumers > 0) return;
        pendingRelease = null;
        const sessionPromise = sharedSessionPromise;
        sharedSessionPromise = null;
        const session = await sessionPromise.catch(() => null);
        session?.dispose();
      });
    }
  };
}
