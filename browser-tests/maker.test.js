import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seesWork } from './sight.js';
import { openStage } from './stage.js';
import { downloadBackup, hasWork, openOwnPage, openPreview, placeWork, reloadAfterSaving, restoreBackup, signIn,
  writeInTile } from './steps.js';
import { WORKS } from './world/world.js';

const [red, green] = WORKS;
const WORDS = 'Written by a test';

let stage;
before(async () => { stage = await openStage(); });
after(() => stage?.close());

async function makePage(page, origin) {
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  await placeWork(page, 1, red.name);
  await placeWork(page, 2, green.name);
  await writeInTile(page, 4, WORDS);
}

// Everything is in the editor, and in Preview as visitors would see it.
async function pageIsWhole(page) {
  await hasWork(page, red.name);
  await hasWork(page, green.name);
  const preview = await openPreview(page);
  await preview.getByText(WORDS).waitFor();
  await seesWork(page, red);
  await seesWork(page, green);
}

test('a page is still there after a reload, and Preview shows it', () => stage.play('make a page', async ({ maker, origin, world }) => {
  const page = await maker();
  await makePage(page, origin);
  await reloadAfterSaving(page);
  await pageIsWhole(page);
  const consequences = world.wallet.asked.filter(method => /sign|send/iu.test(method));
  assert.deepEqual(consequences, [], 'making a page never asks the wallet for a signature or a transaction');
}));

test('a backup brings the page back on another computer', () => stage.play('backup', async ({ maker, origin }) => {
  const first = await maker('first computer');
  await makePage(first, origin);
  await reloadAfterSaving(first);
  await first.goto(origin);
  const file = await downloadBackup(first);

  const second = await maker('second computer');
  await second.goto(origin);
  await signIn(second);
  await restoreBackup(second, file);
  await second.goto(origin);
  await openOwnPage(second);
  await pageIsWhole(second);
}));
