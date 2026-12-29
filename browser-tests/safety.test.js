import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openStage } from './stage.js';
import { backToStudio, downloadBackup, hasNoWork, hasWork, makeScape, openOwnPage, placeWork, readNote, reloadAfterSaving,
  reviewBackup, signIn, writeInTile, writeNote } from './steps.js';
import { WORKS } from './world/world.js';

const [red] = WORKS;

let stage;
before(async () => { stage = await openStage(); });
after(() => stage?.close());

async function startPage(page, origin) {
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  await placeWork(page, 1, red.name);
}

// Puts Writing on the device that this version of Inscape cannot read.
const spoilWriting = page => page.evaluate(() => new Promise((resolve, reject) => {
  const request = indexedDB.open('inscape-workspaces');
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    const work = request.result.transaction('records', 'readwrite');
    const records = work.objectStore('records');
    records.getAllKeys().onsuccess = ({ target }) => {
      const [chain, profile] = target.result[0];
      records.put('{"documentType":"inscape-local-writing","version":99,"articles":[]}', [chain, profile, 'writing']);
    };
    work.oncomplete = () => { request.result.close(); resolve(); };
    work.onabort = () => reject(work.error);
  };
}));

test('Undo still works after a visit to Studio', () => stage.play('undo after studio', async ({ maker, origin }) => {
  const page = await maker();
  await startPage(page, origin);
  await backToStudio(page);
  await openOwnPage(page);
  await hasWork(page, red.name);
  await page.keyboard.press('Control+z');
  await hasNoWork(page, red.name);
}));

test('a note is written on the work instead of opening it', () => stage.play('note on a work', async ({ maker, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  await backToStudio(page);
  await makeScape(page, red.name);
  await writeNote(page, 'Look here');
  assert.equal(await readNote(page), 'Look here');
}));

test('an old backup says what it would remove', () => stage.play('old backup', async ({ maker, origin }) => {
  const page = await maker();
  await startPage(page, origin);
  await reloadAfterSaving(page);
  await page.goto(origin);
  const file = await downloadBackup(page);
  await page.goto(origin);
  assert.equal(await (await reviewBackup(page, file)).getByRole('alert').count(), 0, 'nothing changed since this backup');

  await page.goto(origin);
  await openOwnPage(page);
  await writeInTile(page, 4, 'Newer words');
  await reloadAfterSaving(page);
  await page.goto(origin);
  await (await reviewBackup(page, file)).getByRole('alert').filter({ hasText: /profile page/iu }).waitFor();
}));

test('Writing that cannot be read leaves Studio and Backup open', () => stage.play('unreadable writing', async ({ maker, origin }) => {
  const page = await maker();
  await startPage(page, origin);
  await reloadAfterSaving(page);
  await spoilWriting(page);
  await page.goto(origin);
  await downloadBackup(page);
  await page.getByRole('dialog').getByText(/writing could not be read/iu).waitFor();

  await page.goto(origin);
  await openOwnPage(page);
  await hasWork(page, red.name);
  await backToStudio(page);
  await page.getByRole('main').getByRole('button', { name: /^writing/iu }).click();
  await page.getByRole('alert').filter({ hasText: /could not be read/iu }).waitFor();
  await page.getByRole('button', { name: /download your saved work/iu }).waitFor();
}));
