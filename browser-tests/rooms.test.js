import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seesWork } from './sight.js';
import { openStage, until } from './stage.js';
import { makeFolder, addScape, openOwnPage, placeWork, publish, signIn, writeArticle } from './steps.js';
import { MAKER, WORKS } from './world/world.js';

const [red, green, blue] = WORKS;
const WORDS = 'Written by a test';
// A scape on a card in the Gallery is small, and the work in it smaller.
const ON_CARD = 0.0005;
const linkTo = origin => `${origin}/?view=${MAKER.address}`;

let stage;
before(async () => { stage = await openStage(); });
after(() => stage?.close());

// Goes in through the tile, sees the works, and comes back to the page.
async function visitFolder(page, works, press) {
  await press(page.getByRole('button', { name: /^go to folder/iu }));
  for (const [index, work] of works.entries()) {
    await page.locator('[data-enterable="true"]').nth(index).scrollIntoViewIfNeeded();
    await seesWork(page, work);
  }
  await press(page.getByRole('button', { name: /^back to the profile page/iu }));
  await page.getByRole('main', { name: /^profile page$/iu }).waitFor();
}

test('visitors go into a folder and through the Gallery', () => stage.play('folder and Gallery', async ({ maker, visitor, phoneVisitor, world, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await addScape(page, green.name);
  await addScape(page, blue.name);
  await openOwnPage(page);
  await makeFolder(page, 1, [red.name, green.name]);
  await publish(page, { world, scapes: [/^scape 1/iu, /^scape 2/iu] });

  const computer = await visitor();
  await computer.goto(linkTo(origin));
  await visitFolder(computer, [red, green], door => door.click());
  await computer.getByRole('button', { name: /^gallery$/iu }).click();
  await seesWork(computer, green);
  await computer.getByRole('button', { name: /^next scape$/iu }).click();
  await seesWork(computer, blue);
  await computer.getByRole('button', { name: /^all scapes$/iu }).click();
  await seesWork(computer, blue, ON_CARD);
  assert.equal(await computer.getByRole('button', { name: /^open folder/iu }).count(), 0, 'a folder is only on the Profile page');

  const phone = await phoneVisitor();
  await phone.goto(linkTo(origin));
  await visitFolder(phone, [red, green], door => door.tap());
  await phone.getByRole('button', { name: /^gallery$/iu }).tap();
  await phone.getByRole('button', { name: /^open scape 1$/iu }).tap();
  await phone.getByRole('button', { name: /^all scapes$/iu }).tap();
  await seesWork(phone, blue, ON_CARD);
  // The work lies in the middle of a wide scape: it opens there, not on its empty edge.
  await phone.getByRole('button', { name: /^open scape 2$/iu }).tap();
  await phone.getByRole('group', { name: /^canvas of scape 2$/iu }).locator('[data-enterable="true"]').waitFor();
  await seesWork(phone, blue);
}));

// Presses on the middle of the work and lets go further on.
async function dragWork(page, work, distance) {
  const box = await work.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + distance, y, { steps: 6 });
  await page.mouse.up();
}

test('a scape in the Gallery can be dragged by the works in it', () => stage.play('drag a scape by a work', async ({ maker, visitor, world, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await addScape(page, green.name);
  await publish(page, { world, scapes: [/^scape 1/iu] });

  const guest = await visitor();
  await guest.goto(linkTo(origin));
  await guest.getByRole('button', { name: /^gallery$/iu }).click();
  const scape = guest.getByRole('group', { name: /^scape 1 canvas$/iu });
  const work = scape.locator('[data-enterable="true"]');
  await work.waitFor();
  const place = async () => Number(await scape.getAttribute('data-camera-x'));
  const before = await place();
  await dragWork(guest, work, 120);
  await until('the scape moved along with the work', async () => await place() > before + 60);
  const opened = guest.getByRole('dialog', { name: new RegExp(green.name, 'iu') });
  assert.equal(await opened.count(), 0, 'a drag does not open the work');
  await work.click();
  await opened.waitFor();
  // The work closes while the mouse is already pressed for the next one.
  await guest.mouse.down();
  await guest.goBack();
  await opened.waitFor({ state: 'detached' });
  await guest.mouse.up();
  await work.click();
  await opened.waitFor();
}));

test('visitors read a published article', () => stage.play('read an article', async ({ maker, phoneVisitor, world, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await openOwnPage(page);
  await placeWork(page, 1, red.name);
  await publish(page, { world });
  await page.goto(origin);
  await writeArticle(page, { title: 'About red', words: WORDS });
  await publish(page, { world });

  const phone = await phoneVisitor();
  await phone.goto(linkTo(origin));
  await phone.getByRole('button', { name: /^writing$/iu }).tap();
  await phone.getByRole('button', { name: /^open about red$/iu }).tap();
  await phone.getByRole('heading', { name: 'About red' }).waitFor();
  await phone.getByRole('main').getByText(WORDS).waitFor();
}));

// From the grid a phone opens the Gallery on.
async function openFirstScape(phone) {
  await seesWork(phone, green, ON_CARD);
  await phone.getByRole('button', { name: /^open scape 1$/iu }).tap();
  await phone.getByRole('group', { name: /^canvas of scape 1$/iu }).locator('[data-enterable="true"]').waitFor();
}

test('a page waits for its styles on a slow connection', () => stage.play('slow styles', async ({ maker, slowVisitor, world, origin }) => {
  const page = await maker();
  await page.goto(origin);
  await signIn(page);
  await addScape(page, green.name);
  await openOwnPage(page);
  await placeWork(page, 1, red.name);
  await publish(page, { world, scapes: [/^scape 1/iu] });

  const profile = await slowVisitor();
  await profile.goto(linkTo(origin));
  await seesWork(profile, red);
  await profile.getByRole('button', { name: /^gallery$/iu }).tap();
  await openFirstScape(profile);
  // The same room, opened from a link of its own.
  const gallery = await slowVisitor();
  await gallery.goto(profile.url());
  await openFirstScape(gallery);
}));
