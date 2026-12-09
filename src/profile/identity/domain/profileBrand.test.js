import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBrand, emptyBrand, isValidBrand } from './profileBrand.js';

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
