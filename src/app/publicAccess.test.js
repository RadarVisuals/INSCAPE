import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOwnerAuthoringEnabled } from './publicAccess.js';

const PROFILE_A = '0x1111111111111111111111111111111111111111';
const PROFILE_B = '0x2222222222222222222222222222222222222222';

test('URL equality is insufficient and verified owner authoring remains functional', () => {
  const input = { verifiedOwnerProfileAddress: PROFILE_A, workspaceProfileAddress: PROFILE_A, viewedProfileAddress: PROFILE_A };
  assert.equal(resolveOwnerAuthoringEnabled({ ...input, ownershipVerified: false }), false);
  assert.equal(resolveOwnerAuthoringEnabled({ ...input, ownershipVerified: true }), true);
  assert.equal(resolveOwnerAuthoringEnabled({ ...input, ownershipVerified: true, viewedProfileAddress: PROFILE_B }), false);
  assert.equal(resolveOwnerAuthoringEnabled({ ...input, ownershipVerified: true, verifiedOwnerProfileAddress: PROFILE_B }), false);
});
