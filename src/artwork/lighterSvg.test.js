import assert from 'node:assert/strict';
import test from 'node:test';
import { lighterSvg } from './lighterSvg.js';

const url = body => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1025 1025">${body}</svg>`);
const pixel = '<rect id="p" x="-15" y="-15" width="15" height="15" rx="2"/>';

test('the pixels of a Burnt Pix become plain rectangles in the same place', () => {
  assert.equal(lighterSvg(url(`${pixel}<use href="#p" x="16" y="32" fill="#9c195a"/>`)),
    url(`${pixel}<rect x="1" y="17" width="15" height="15" rx="2" fill="#9c195a"/>`));
});

test('a full grid of 64 by 64 pixels stays within what the app accepts', () => {
  const uses = Array.from({ length: 4096 }, (_, i) => `<use href="#p" x="${16 + i % 64 * 16}" y="${16 + (i >> 6) * 16}" fill="#9c195a"/>`).join('');
  assert.ok(!atob(lighterSvg(url(pixel + uses)).split(',')[1]).includes('<use'));
});

test('any other picture stays as it is', () => {
  for (const picture of ['https://assets.example/work.png', null, url('<circle r="5"/>'), url(`${pixel}<use href="#other" x="1" y="1" fill="#fff"/>`),
    url(`<style>use{x:3px}</style>${pixel}<use href="#p" x="16" y="16" fill="#fff"/>`),
    url(`<rect id="p" x="0" y="0" width="${'1'.repeat(200)}" height="15"/><use href="#p" x="16" y="16" fill="#fff"/>`)]) assert.equal(lighterSvg(picture), picture);
});
