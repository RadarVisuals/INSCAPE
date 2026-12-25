import assert from 'node:assert/strict';
import test from 'node:test';
import { HELP_ANSWERS, searchHelp } from './helpAnswers.js';

const first = query => searchHelp(query)[0]?.id;

test('without a search every answer is there', () => {
  assert.deepEqual(searchHelp(''), HELP_ANSWERS);
  assert.deepEqual(searchHelp('  ?'), HELP_ANSWERS);
});

test('makers find an answer in their own words', () => {
  assert.equal(first('swipe'), 'slides');
  assert.equal(first('swipe tiles together'), 'link-slides');
  assert.equal(first('how do I add text'), 'text');
  assert.equal(first('delete a cell'), 'tiles');
  assert.equal(first('preview'), 'visitor');
  assert.equal(first('copy the link of my page to share'), 'share');
  assert.equal(first('other laptop'), 'backup');
  assert.equal(first('what is a scape'), 'words');
  assert.equal(first('writing'), 'writing');
  assert.equal(first('publish my article'), 'writing');
  assert.equal(first('publish my page'), 'share');
});

test('a search without an answer finds nothing', () => {
  assert.deepEqual(searchHelp('xylophone'), []);
});
