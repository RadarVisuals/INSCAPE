import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { INSCAPE_PROFILE_DOCUMENT_KEY } from '../src/publication/domain/inscapeProfileDocumentKey.js';
import { seesWork, shareOfColour } from './sight.js';
import { openStage } from './stage.js';
import { openOwnPage, placeWork, publish, signIn, writeInTile } from './steps.js';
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
  await publish(page, { world, address: MAKER.address, key: INSCAPE_PROFILE_DOCUMENT_KEY });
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
  await phone.getByText(MAKER.name).first().waitFor();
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
