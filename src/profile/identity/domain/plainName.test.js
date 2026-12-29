import assert from 'node:assert/strict';
import test from 'node:test';
import { linkLabel, plainName, universalProfileName } from './plainName.js';

test('a name reads in the order it is written', () => {
  assert.equal(plainName('ra\u202edar\u2066'), 'radar');
  assert.equal(plainName('مرحبا'), 'مرحبا');
  assert.equal(plainName(undefined), '');
});

test('a Universal Profile is named with the digits of its address', () => {
  const address = `0xAB12${'0'.repeat(36)}`;
  assert.equal(universalProfileName(address, 'radar'), 'radar#ab12');
  assert.equal(universalProfileName(address, null), 'Unknown name#ab12');
});

test('a link that names another site than it opens says where it goes', () => {
  assert.equal(linkLabel('universalprofile.cloud', 'https://other.example/x'), 'universalprofile.cloud (other.example)');
  assert.equal(linkLabel('universalprofile.cloud.other.example', 'https://other.example'),
    'universalprofile.cloud.other.example (other.example)');
  for (const [label, url] of [['My shop', 'https://shop.example'], ['shop.example', 'https://www.shop.example/a'],
    ['www.shop.example', 'https://shop.example'], ['shop.example', 'https://eu.shop.example'], ['Vol. 2', 'https://shop.example']])
    assert.equal(linkLabel(label, url), label);
});
