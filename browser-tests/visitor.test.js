import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seesWork, shareOfColour } from './sight.js';
import { openStage } from './stage.js';
import { makeFolder, openOwnPage, placeWork, publish, signIn, unpublishPage, writeInTile } from './steps.js';
import { MAKER, WORKS } from './world/world.js';

const WORDS = 'Written by a test';

let stage;
before(async () => { stage = await openStage(); });
after(() => stage?.close());

async function publishPage(page, { world, origin }) {
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  for (const [index, work] of WORKS.entries()) await placeWork(page, index + 1, work.name);
  await writeInTile(page, 4, WORDS);
  await publish(page, { world });
}

// Opens the work the way a visitor does, and goes back to the page.
async function openAndClose(page, work, press) {
  const small = await shareOfColour(page, work.colour);
  await press(page.locator('[data-enterable="true"]').first());
  const viewer = page.getByRole('dialog', { name: work.name });
  await viewer.waitFor();
  await seesWork(page, work, Math.max(small * 2, 0.1));
  await page.goBack();
  await viewer.waitFor({ state: 'detached' });
}

test('visitors see a published page, on a computer and on a phone', () => stage.play('visit a page', async ({ maker, visitor, phoneVisitor, world, origin }) => {
  await publishPage(await maker(), { world, origin });
  const link = `${origin}/?view=${MAKER.address}`;

  const computer = await visitor();
  await computer.goto(link);
  for (const work of WORKS) await seesWork(computer, work);
  await computer.getByText(WORDS).waitFor();
  await openAndClose(computer, WORKS[0], work => work.click());

  const phone = await phoneVisitor();
  await phone.goto(link);
  await phone.getByRole('button', { name: `Profile of ${MAKER.name}` }).waitFor();
  for (const [index, work] of WORKS.entries()) {
    await phone.locator('[data-enterable="true"]').nth(index).scrollIntoViewIfNeeded();
    await seesWork(phone, work);
  }
  await phone.getByText(WORDS).scrollIntoViewIfNeeded();
  const sideways = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(sideways <= 0, `the page is ${sideways} pixels wider than the phone`);
  await openAndClose(phone, WORKS[0], work => work.tap());
}));

test('a profile without a page shows who it is', () => stage.play('no page yet', async ({ phoneVisitor, origin }) => {
  const phone = await phoneVisitor();
  await phone.goto(`${origin}/?view=${MAKER.address}`);
  await phone.getByRole('heading', { name: MAKER.name }).first().waitFor();
}));

test('a Profile page goes offline with its folders', () => stage.play('unpublish a page', async ({ maker, visitor, world, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  await makeFolder(page, 1, [WORKS[0].name]);
  await publish(page, { world });
  const guest = await visitor();
  const gallery = guest.getByRole('button', { name: /^gallery$/iu }).first();
  await guest.goto(`${origin}/?view=${MAKER.address}`);
  await guest.getByRole('button', { name: /^go to folder 1/iu }).waitFor();
  assert.equal(await gallery.count(), 0, 'a folder is only on the Profile page');

  await page.goto(origin);
  await openOwnPage(page);
  assert.match(await unpublishPage(page, world), /with its folder\.[\s\S]*Folder 1/u);
  await guest.goto(`${origin}/?view=${MAKER.address}`);
  await guest.getByRole('heading', { name: MAKER.name }).first().waitFor();
  assert.equal(await gallery.count(), 0, 'there is no Gallery without work in it');
}));
