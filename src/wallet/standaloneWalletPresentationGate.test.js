import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sessionSource = readFileSync(new URL('./standaloneWalletSession.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../app/App.jsx', import.meta.url), 'utf8');
const walletSource = readFileSync(new URL('../app/useStandaloneWallet.js', import.meta.url), 'utf8');

test('standalone sign-in reports an explicit modal close signal', () => {
  assert.match(sessionSource, /onClose: \(\) => \{\r?\n\s*cancelAbandonedSignIn\(connector\.wagmiConfig\)/);
  assert.match(sessionSource, /onClose: \(\) => \{[^}]*onSignInClose\?\.\(\);/);
  assert.doesNotMatch(sessionSource, /onConnect: .*onSignInClose/);
});

test('the sign-in modal gates provisional public status surfaces during Startveil handoff', () => {
  const activateIndex = walletSource.indexOf('setStandaloneSignInActive(true)');
  const showIndex = walletSource.indexOf('return session.showSignIn({ wanted })');
  assert.ok(activateIndex >= 0 && activateIndex < showIndex);
  assert.match(appSource, /showStartveilSignIn \? null : welcome \? welcome\s*: standaloneSignInActive \|\| signInFailed \? <ProfileSignIn/);
  assert.match(walletSource, /onSignInClose: \(\) => setStandaloneSignInActive\(false\)/);
  assert.match(walletSource, /visitorWalletConnected && authorityLifecycleStatus === 'complete'/);
  assert.doesNotMatch(appSource, /standaloneSignInActive \? <PublishedProfileBoundary/);
});
