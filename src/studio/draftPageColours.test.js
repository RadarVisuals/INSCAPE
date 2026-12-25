import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBrand } from '../profile/identity/domain/profileBrand.js';
import { draftPageColours } from './draftPageColours.js';

const storeWith = (id, brand) => ({ listCompositions: () => [{ id }], getSnapshot: () => ({ identityPresentation: { ...(brand && { brand }) } }) });

test('the draft of the Profile page gives the maker’s own colours; without it the published ones count', () => {
  assert.equal(draftPageColours(storeWith('composition:landing', { ...emptyBrand(), colours: 210 })), 210);
  assert.equal(draftPageColours(storeWith('composition:landing')), 'charcoal');
  assert.equal(draftPageColours(storeWith('composition:other', { ...emptyBrand(), colours: 210 })), null);
  assert.equal(draftPageColours({ listCompositions: () => [], getSnapshot: () => null }), null);
});
