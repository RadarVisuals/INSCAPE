import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sessionSource = readFileSync(new URL('./standaloneWalletSession.js', import.meta.url), 'utf8');

test('standalone wallet sessions restore persisted UP connections before initial synchronization', () => {
  const reconnectIndex = sessionSource.indexOf('await reconnect(config, { connectors: candidates })');
  const watchIndex = sessionSource.indexOf('const stopWatching = watchConnection');
  const initialSyncIndex = sessionSource.indexOf('await syncConnection(getConnection(connector.wagmiConfig))');

  assert.ok(reconnectIndex >= 0, 'persisted Wagmi connections must be reconnected after refresh');
  assert.ok(watchIndex > reconnectIndex, 'connection watching must start after the reconnect attempt');
  assert.ok(initialSyncIndex > watchIndex, 'the restored connection must be synchronized into the wallet store');
});

test('connecting and reconnecting remain pending instead of flashing a settled context error', () => {
  assert.match(sessionSource, /connection\?\.status === 'connecting' \|\| connection\?\.status === 'reconnecting'/);
  const transitionIndex = sessionSource.indexOf('beginWalletTransition?.()');
  const disconnectedIndex = sessionSource.indexOf("connection?.status !== 'connected'");
  assert.ok(transitionIndex >= 0 && transitionIndex < disconnectedIndex,
    'transitional connector states must be handled before settled disconnection');
});

test('standalone sign-in repairs Universal Profile extension readiness before opening the modal', () => {
  const readinessIndex = sessionSource.indexOf('await ensureUniversalProfileExtensionConnector');
  const modalIndex = sessionSource.indexOf('connector.showSignInModal()');

  assert.ok(readinessIndex >= 0, 'sign-in must check the EIP-6963 connector before opening');
  assert.ok(modalIndex > readinessIndex, 'the modal must read the repaired Wagmi connector list');
  assert.match(sessionSource, /if \(showSignInPromise\) return showSignInPromise/,
    'rapid repeated sign-in clicks must share one readiness operation');
});

test('standalone disconnect uses the active Wagmi configuration before clearing local wallet state', () => {
  const disconnectIndex = sessionSource.indexOf('await disconnectWagmi(connector.wagmiConfig)');
  const disposeIndex = sessionSource.indexOf('if (!disposed) disposeWallet()', disconnectIndex);
  assert.ok(disconnectIndex >= 0);
  assert.ok(disposeIndex > disconnectIndex);
});

test('closing the sign-in modal abandons a connection that is still connecting', async () => {
  const { cancelAbandonedSignIn } = await import('./standaloneWalletSession.js');
  const disconnected = [];
  const disconnect = async (config) => { disconnected.push(config); };
  const config = { id: 'wagmi' };

  const connecting = await cancelAbandonedSignIn(config, { readConnection: () => ({ status: 'connecting' }), disconnect });
  assert.equal(connecting, true);
  assert.deepEqual(disconnected, [config]);

  for (const status of ['connected', 'disconnected', 'reconnecting']) {
    const cancelled = await cancelAbandonedSignIn(config, { readConnection: () => ({ status }), disconnect });
    assert.equal(cancelled, false, `a ${status} session is left alone`);
  }
  assert.equal(disconnected.length, 1);
});
