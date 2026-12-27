import assert from 'node:assert/strict';
import test from 'node:test';
import { leaveEndedAttempt, renewAppLink } from './standaloneWalletSession.js';

test('a QR code whose sign-in ended makes room for the buttons', () => {
  const modal = { open: true, modalView: 'qr_code' };
  leaveEndedAttempt(modal);
  assert.equal(modal.modalView, 'up_connection');
  const closed = { open: false, modalView: 'qr_code' };
  leaveEndedAttempt(closed);
  leaveEndedAttempt(null);
  assert.equal(closed.modalView, 'qr_code');
});

test('an expired link to the UP! App is made anew, but never during a sign-in', () => {
  const renewed = [];
  const modalWith = view => ({ open: true, shadowRoot: { querySelector: () => ({
    device: { isMobile: true }, isConnecting: false, prewarmConnectPromise: {}, prewarmedDeepLink: 'old',
    prewarmWalletConnectUri() { renewed.push(this.prewarmedDeepLink); }, ...view,
  }) } });
  renewAppLink(modalWith({ isConnecting: true }));
  renewAppLink(modalWith({ device: { isMobile: false } }));
  renewAppLink(modalWith({ prewarmConnectPromise: null }));
  renewAppLink(null);
  assert.deepEqual(renewed, []);
  renewAppLink(modalWith({}));
  assert.deepEqual(renewed, ['']);
});
