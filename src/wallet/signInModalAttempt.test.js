import assert from 'node:assert/strict';
import test from 'node:test';
import { leaveEndedAttempt } from './standaloneWalletSession.js';

test('a QR code whose sign-in ended makes room for the buttons', () => {
  const modal = { open: true, modalView: 'qr_code' };
  leaveEndedAttempt(modal);
  assert.equal(modal.modalView, 'up_connection');
  const closed = { open: false, modalView: 'qr_code' };
  leaveEndedAttempt(closed);
  leaveEndedAttempt(null);
  assert.equal(closed.modalView, 'qr_code');
});
