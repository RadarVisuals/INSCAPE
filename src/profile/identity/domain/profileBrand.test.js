import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBrand, emptyBrand, isValidBrand, shownCard } from './profileBrand.js';

const image = { url: 'https://api.universalprofile.cloud/ipfs/QmLogo', width: 512, height: 512 };

test('profile details are trimmed, empty rows drop out, and links are checked', () => {
  const brand = cleanBrand({ ...emptyBrand(), displayName: '  Human   Underneath ', role: 'Artist · Founder', logo: image,
    aliases: [{ name: 'HU', url: 'https://x.com/hu' }, { name: '', url: '' }, { name: 'Radar', url: '' }],
    elsewhere: [{ name: 'Inscape', url: 'https://inscape.example', image }, { name: '', url: '', image: null }] });
  assert.equal(brand.displayName, 'Human Underneath');
  assert.deepEqual(brand.aliases, [{ name: 'HU', url: 'https://x.com/hu' }, { name: 'Radar', url: '' }]);
  assert.equal(brand.elsewhere.length, 1);
  assert.ok(isValidBrand(brand));
  assert.throws(() => cleanBrand({ ...emptyBrand(), aliases: [{ name: 'HU', url: 'javascript:alert(1)' }] }), /https/);
  assert.equal(cleanBrand({ ...emptyBrand(), aliases: [{ name: 'HU', url: 'hu.example' }] }).aliases[0].url, 'https://hu.example');
  assert.throws(() => cleanBrand({ ...emptyBrand(), elsewhere: [{ name: 'App', url: '', image: null }] }), /https/);
  assert.throws(() => cleanBrand({ ...emptyBrand(), aliases: [{ name: '', url: 'https://x.com' }] }), /name/);
  assert.equal(isValidBrand({ ...emptyBrand(), extra: 1 }), false);
});

test('a card has a gradient or stays still, in the colours of the picture or two of its own', () => {
  const withCard = card => ({ ...emptyBrand(), card });
  const own = { look: 'gradient', colour: '#7a2cff', second: '#0B0A14' };
  assert.equal(isValidBrand(withCard({ look: 'gradient', colour: 'picture' })), true);
  assert.equal(isValidBrand(withCard(own)), true);
  assert.deepEqual(cleanBrand(withCard(own)).card, own);
  assert.deepEqual(shownCard(own), own);
  assert.equal(isValidBrand(withCard({ ...own, second: 'black' })), false);
  assert.equal(isValidBrand(withCard({ ...own, colour: 'picture' })), false);
  assert.equal(isValidBrand(withCard({ look: 'still', colour: '#7a2cff' })), true);
  assert.equal(isValidBrand(withCard({ look: 'plasma', colour: 'picture' })), false);
  assert.equal(isValidBrand(withCard({ look: 'contours', colour: 'purple' })), false);
  assert.deepEqual(cleanBrand(withCard({ look: 'still', colour: 'picture' })).card, { look: 'still', colour: 'picture' });
  assert.equal(Object.hasOwn(cleanBrand(emptyBrand()), 'card'), false);
});

test('a card saved with contour lines still opens, and shows the gradient', () => {
  const lines = [{ look: 'contours', colour: 'picture' }, { look: 'contours', colour: '#7a2cff' }];
  for (const card of lines) {
    assert.equal(isValidBrand({ ...emptyBrand(), card }), true);
    assert.equal(isValidBrand({ ...emptyBrand(), card: shownCard(card) }), true);
    assert.equal(shownCard(card).look, 'gradient');
  }
  assert.match(shownCard(lines[1]).second, /^#[0-9a-f]{6}$/u);
  assert.equal(shownCard(undefined), undefined);
});

test('the index in the folders follows the card until it has a background of its own', () => {
  const withIndex = index => ({ ...emptyBrand(), index });
  const own = { founderLook: 'lava', founderStrength: 20, card: { look: 'still', colour: 'picture' } };
  assert.deepEqual(cleanBrand(withIndex(own)).index, own);
  assert.equal(isValidBrand(withIndex({})), true);
  assert.equal(Object.hasOwn(cleanBrand(withIndex(null)), 'index'), false);
  for (const index of [null, { founderLook: 'purple' }, { role: true }, { card: { look: 'lava', colour: 'picture' } }]) assert.equal(isValidBrand(withIndex(index)), false);
});

test('a page stands in one of Inscape’s palettes or in a hue', () => {
  const withColours = colours => ({ ...emptyBrand(), colours });
  assert.equal(isValidBrand(withColours('charcoal')), true);
  assert.deepEqual(cleanBrand(withColours('charcoal')), emptyBrand());
  for (const colours of ['storm-glass', 0, 359]) {
    assert.equal(isValidBrand(withColours(colours)), true);
    assert.equal(cleanBrand(withColours(colours)).colours, colours);
  }
  for (const colours of ['purple', '__proto__', '#7a2cff', -1, 360, 1.5, null]) assert.equal(isValidBrand(withColours(colours)), false);
  assert.equal(Object.hasOwn(cleanBrand(emptyBrand()), 'colours'), false);
});
