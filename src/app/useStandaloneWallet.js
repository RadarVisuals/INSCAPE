import { useCallback, useEffect, useRef, useState } from 'react';
import { loadHostProvider, useWalletStore } from '../wallet/useWalletStore.js';
import { createStandaloneWalletLoader, hasPersistedStandaloneConnection } from '../wallet/standaloneWalletLoader.js';
import { returnToSignInButton } from '../wallet/signInModalFocus.js';
import { reportControlledError } from './diagnostics.js';

// The wallet session of the standalone site: embedded in a LUKSO host it uses
// the host's provider, otherwise the connector loads only when it is needed.
export default function useStandaloneWallet({ beginDisconnect, onLanding = false }) {
  const standaloneWalletSessionRef = useRef(null);
  const [standaloneSignInActive, setStandaloneSignInActive] = useState(false);
  // The modal is there, whole, over whatever asked for it.
  const [signInShown, setSignInShown] = useState(false);
  // On the landing the modal opens by itself: 'closed', 'open' or 'failed' to load.
  const [landingModal, setLandingModal] = useState('closed');
  const loadingSignIn = useRef(null);
  const [signInFailed, setSignInFailed] = useState(false);
  const visitorWalletConnected = useWalletStore((state) => state.isWalletConnected);
  const authorityLifecycleStatus = useWalletStore((state) => state.authorityLifecycleStatus);
  const initWallet = useWalletStore((state) => state.initWallet);
  const beginWalletTransition = useWalletStore((state) => state.beginWalletTransition);
  const scheduleWalletRelease = useWalletStore((state) => state.scheduleWalletRelease);

  useEffect(() => {
    if (window.parent !== window) {
      let left = false;
      loadHostProvider().then(() => { if (!left) initWallet(); }, (error) => {
        if (left) return;
        useWalletStore.getState().disposeWallet();
        reportControlledError('host-wallet-setup', error);
      });
      return () => { left = true; scheduleWalletRelease(); };
    }
    const loader = createStandaloneWalletLoader({
      initializeWallet: initWallet,
      disposeWallet: () => useWalletStore.getState().disposeWallet(),
      beginWalletTransition,
      onSignInClose: () => setStandaloneSignInActive(false),
      onSignInGone: () => setLandingModal('closed'),
      onError: (error) => reportControlledError('standalone-wallet-connect', error),
    });
    standaloneWalletSessionRef.current = loader;
    if (hasPersistedStandaloneConnection()) {
      void loader.getSession().catch((error) => {
        if (standaloneWalletSessionRef.current !== loader) return;
        useWalletStore.getState().disposeWallet();
        reportControlledError('standalone-wallet-setup', error);
      });
    } else {
      // Fresh visitors can enter without downloading a connector runtime.
      useWalletStore.getState().disposeWallet();
    }
    return () => {
      if (standaloneWalletSessionRef.current === loader) standaloneWalletSessionRef.current = null;
      loader.release();
    };
  }, [beginWalletTransition, initWallet, scheduleWalletRelease]);

  useEffect(() => {
    if (standaloneSignInActive && visitorWalletConnected && authorityLifecycleStatus === 'complete') {
      setStandaloneSignInActive(false);
    }
  }, [authorityLifecycleStatus, standaloneSignInActive, visitorWalletConnected]);

  const requestStandaloneSignIn = useCallback(() => {
    if (window.parent !== window) return;
    const loader = standaloneWalletSessionRef.current;
    if (!loader) return;
    // Until the modal is there to listen itself, Escape and the browser's Back
    // call the sign-in off, and what still loads then opens nothing.
    loadingSignIn.current?.abort();
    const loading = new AbortController();
    loadingSignIn.current = loading;
    const { signal } = loading;
    const wanted = () => !signal.aborted;
    const callOff = () => { loading.abort(); setStandaloneSignInActive(false); };
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      callOff();
      returnToSignInButton();
    }, { signal });
    window.addEventListener('popstate', callOff, { signal });
    setSignInShown(false);
    setStandaloneSignInActive(true);
    void loader.getSession().then((session) => {
      if (!wanted()) return null;
      if (!session) { callOff(); return null; }
      return session.showSignIn({ wanted });
    }).then(() => { if (wanted()) setSignInShown(true); loading.abort(); }).catch((error) => {
      if (!wanted()) return;
      loading.abort();
      setStandaloneSignInActive(false);
      setSignInFailed(true);
      reportControlledError('standalone-wallet-sign-in', error);
    });
  }, []);

  useEffect(() => {
    const loader = standaloneWalletSessionRef.current;
    if (!onLanding || landingModal !== 'closed' || !loader) return;
    setLandingModal('open');
    void loader.getSession().then(session => (session
      ? session.showSignIn({ landing: true }) : setLandingModal('closed'))).catch((error) => {
      setLandingModal('failed');
      reportControlledError('standalone-wallet-sign-in', error);
    });
  }, [landingModal, onLanding]);

  const disconnectStandalone = useCallback(() => {
    const finish = beginDisconnect();
    if (!finish) return;
    if (window.parent !== window) {
      useWalletStore.getState().disposeWallet();
      finish(true);
      return;
    }
    const loader = standaloneWalletSessionRef.current;
    if (!loader) { finish(false); return; }
    void loader.getSession().then(async (session) => {
      if (!session) { finish(false); return; }
      await session.disconnect();
      finish(true);
    }).catch((error) => {
      finish(false);
      reportControlledError('standalone-wallet-disconnect', error);
    });
  }, [beginDisconnect]);

  const embedded = window.parent !== window;
  return { standaloneSignInActive, signInShown, requestStandaloneSignIn, disconnectStandalone, signInFailed,
    landing: { failed: landingModal === 'failed', embedded } };
}
