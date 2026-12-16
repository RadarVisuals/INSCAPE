import { useCallback, useEffect, useRef, useState } from 'react';
import { useWalletStore } from '../wallet/useWalletStore.js';
import { createStandaloneWalletLoader, hasPersistedStandaloneConnection } from '../wallet/standaloneWalletLoader.js';
import { reportControlledError } from './diagnostics.js';

// The wallet session of the standalone site: embedded in a LUKSO host it uses
// the host's provider, otherwise the connector loads only when it is needed.
export default function useStandaloneWallet({ beginDisconnect }) {
  const standaloneWalletSessionRef = useRef(null);
  const [standaloneSignInActive, setStandaloneSignInActive] = useState(false);
  const visitorWalletConnected = useWalletStore((state) => state.isWalletConnected);
  const authorityLifecycleStatus = useWalletStore((state) => state.authorityLifecycleStatus);
  const initWallet = useWalletStore((state) => state.initWallet);
  const beginWalletTransition = useWalletStore((state) => state.beginWalletTransition);
  const scheduleWalletRelease = useWalletStore((state) => state.scheduleWalletRelease);

  useEffect(() => {
    if (window.parent !== window) {
      initWallet();
      return () => scheduleWalletRelease();
    }
    const loader = createStandaloneWalletLoader({
      initializeWallet: initWallet,
      disposeWallet: () => useWalletStore.getState().disposeWallet(),
      beginWalletTransition,
      onSignInClose: () => setStandaloneSignInActive(false),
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
    setStandaloneSignInActive(true);
    void loader.getSession().then((session) => {
      if (!session) { setStandaloneSignInActive(false); return null; }
      return session.showSignIn();
    }).catch((error) => {
      setStandaloneSignInActive(false);
      reportControlledError('standalone-wallet-sign-in', error);
    });
  }, []);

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

  // Sign out and open the sign-in again at once, so the owner can choose
  // another of their profiles (in the extension, or with the phone app's code).
  const switchStandaloneProfile = useCallback(() => {
    if (window.parent !== window) return;
    const loader = standaloneWalletSessionRef.current;
    if (!loader) return;
    setStandaloneSignInActive(true);
    void loader.getSession().then(async (session) => {
      if (!session) { setStandaloneSignInActive(false); return; }
      await session.disconnect();
      await session.showSignIn();
    }).catch((error) => {
      setStandaloneSignInActive(false);
      reportControlledError('standalone-wallet-switch', error);
    });
  }, []);

  return { standaloneSignInActive, requestStandaloneSignIn, disconnectStandalone, switchStandaloneProfile };
}
