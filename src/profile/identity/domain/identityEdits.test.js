import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_TEXTS, withAbout, withAvatar, withBrand } from './identityEdits.js';

const presentation = {
  avatar: { mode: 'official', stableAssetId: null, shape: 'square' },
  bio: { mode: 'official', customText: '' },
  tags: { includeOfficial: true, additional: [] },
};

test('each text typed on the card is read back as it was typed', () => {
  const words = { name: 'Nomad', role: 'Artist', title: 'Terrain', about: 'Slow rooms.', tags: 'sound, code' };
  let next = presentation;
  for (const [field, typed] of Object.entries(words)) next = CARD_TEXTS[field].save(next, typed);
  for (const [field, typed] of Object.entries(words)) assert.equal(CARD_TEXTS[field].typed(next), typed, field);
});

test('an emptied text brings back the one of the Universal Profile', () => {
  const typed = CARD_TEXTS.tags.save(withAbout(presentation, 'Slow rooms.'), 'sound');
  assert.deepEqual(CARD_TEXTS.about.save(typed, ' ').bio, presentation.bio);
  assert.deepEqual(CARD_TEXTS.tags.save(typed, ' , ').tags, presentation.tags);
});

test('one changed detail leaves the others as they were', () => {
  const named = withBrand(presentation, { displayName: 'Nomad', aliases: [{ name: 'N', url: '' }] });
  const next = withBrand(named, { role: 'Artist' });
  assert.deepEqual(next.brand, { ...named.brand, role: 'Artist' });
  assert.throws(() => withBrand(named, { elsewhere: [{ name: 'Shop', url: '' }] }), /link/);
});

test('the profile picture keeps its shape, and none is the Universal Profile’s own', () => {
  const media = { url: 'https://example.com/a.png', width: 10, height: 10 };
  const chosen = withAvatar(presentation, { stableAssetId: 'a', media });
  assert.deepEqual(chosen.avatar, { mode: 'inscape', stableAssetId: 'a', shape: 'square', selectedMedia: media });
  assert.deepEqual(withAvatar(chosen, null).avatar, presentation.avatar);
});
