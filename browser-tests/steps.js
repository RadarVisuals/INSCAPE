import { INSCAPE_PROFILE_DOCUMENT_KEY } from '../src/publication/domain/inscapeProfileDocumentKey.js';
import { BROWSER, until } from './stage.js';
import { MAKER } from './world/world.js';

// How a person uses Inscape. The words on the buttons stand only here: when
// one changes in the app, this is the file to change.
const tile = (page, number) => page.getByRole('group', { name: new RegExp(`^(?:cell|tile) ${number}\\b`, 'iu') });
const placedWork = (page, name) => page.locator(`[data-artwork-context-title="${name}"]`);

const studioTab = page => page.getByRole('navigation', { name: /^profile navigation$/iu })
  .getByRole('button', { name: /^studio$/iu });

// While Inscape finds out who someone is, it shows a header that it soon
// replaces, along with any menu opened in it. The page itself comes after that.
async function ownProfileOpen(page) {
  await page.getByRole('main').waitFor();
  await studioTab(page).and(page.locator(':enabled')).waitFor();
}

// LUKSO's sign-in window first draws one button and then puts a second one
// above it, so wait for both before choosing.
export async function signIn(page) {
  await page.getByRole('button', { name: /^connect profile$/iu }).click();
  await page.locator('connect-modal up-modal-button').nth(1).waitFor();
  const extension = page.getByRole('button', { name: /extension/iu });
  if (BROWSER !== 'chrome') await switchOn(extension);
  await extension.click();
  await ownProfileOpen(page);
}

// LUKSO has no extension for Safari and Firefox, so its button is off there and
// people sign in with their phone. The tests have no phone, and use it anyway.
const switchOn = button => button.evaluate(element => { element.getRootNode().host.disabled = false; });

// Through Studio, as a new maker does: that is also what makes the first page.
export async function openOwnPage(page) {
  await openRoom(page, /^profile page/iu);
  await tile(page, 1).waitFor();
}

const libraryWork = (page, name) => page.getByRole('main', { name: /assets/iu }).getByRole('button', { name });

export async function placeWork(page, number, name) {
  await tile(page, number).getByRole('button', { name: /add a work/iu }).click();
  await libraryWork(page, name).click();
  await placedWork(page, name).waitFor();
}

export async function makeFolder(page, number, names) {
  await tile(page, number).getByRole('button', { name: /add a folder/iu }).click();
  for (const name of names) {
    // The Library opens on what is in it already, which is not every work.
    await page.getByRole('button', { name: /^on your profile/iu }).click();
    await libraryWork(page, name).click();
  }
  const make = page.getByRole('button', { name: /^make folder/iu });
  await make.click();
  await make.waitFor({ state: 'detached' });
}

async function openRoom(page, name) {
  await studioTab(page).click();
  await page.getByRole('main').getByRole('button', { name }).click();
}

// Leaves the new scape again, for the list with every scape.
export async function addScape(page, name) {
  await openRoom(page, /^scapes/iu);
  await page.getByRole('button', { name: /^new scape$/iu }).click();
  await page.getByRole('button', { name: /^\+ add a work$/iu }).click();
  await libraryWork(page, name).click();
  await placedWork(page, name).waitFor();
  await page.getByRole('button', { name: /^back to/iu }).click();
}

export async function writeArticle(page, { title, words }) {
  await openRoom(page, /^writing/iu);
  await page.getByRole('button', { name: /^new article$/iu }).click();
  await page.getByRole('textbox', { name: /^title$/iu }).fill(title);
  await page.getByRole('textbox', { name: /^article text$/iu }).pressSequentially(words);
}

export async function writeInTile(page, number, words) {
  await tile(page, number).click({ position: { x: 12, y: 12 } });
  await page.getByRole('button', { name: /^\+ text$/iu }).click();
  const field = page.locator('[contenteditable="true"]');
  await field.pressSequentially(words);
  await page.keyboard.press('Escape');
  await page.locator('[contenteditable="true"]:not(:focus)').waitFor();
}

// Asks Inscape whether leaving now would lose work, as the browser does. Work
// is saved once it says no twice: the first time may only start the saving.
async function everythingSaved(page) {
  const wouldWarn = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await until('all work is saved', async () => !await wouldWarn() && !await wouldWarn());
}

// Leaves and comes back, without a warning about unsaved work.
export async function reloadAfterSaving(page) {
  await everythingSaved(page);
  let warned = false;
  const answer = dialog => {
    warned = true;
    return dialog.accept();
  };
  page.on('dialog', answer);
  await page.reload();
  page.off('dialog', answer);
  if (warned) throw new Error('Inscape warned about losing work that it had saved');
}

export const hasWork = (page, name) => placedWork(page, name).waitFor();

export const hasNoWork = (page, name) => placedWork(page, name).waitFor({ state: 'detached' });

export const backToStudio = page => page.getByRole('button', { name: /^back to studio$/iu }).click();

// A new scape with one work on it, back in the list of scapes.
export async function makeScape(page, name) {
  await page.getByRole('main').getByRole('button', { name: /^scapes/iu }).click();
  await page.getByRole('button', { name: /^new scape$/iu }).click();
  await page.getByRole('button', { name: /add a work/iu }).click();
  await page.getByRole('main', { name: /assets/iu }).getByRole('button', { name }).click();
  await placedWork(page, name).waitFor();
  await page.getByRole('button', { name: /^back to all scapes$/iu }).click();
}

// Clicks the middle of the open scape, writes there and clicks beside it.
export async function writeNote(page, words) {
  await page.getByRole('button', { name: /^more actions for/iu }).click();
  await page.getByRole('menuitem', { name: /notes/iu }).click();
  await page.getByText(/click the work to place a note/iu).waitFor();
  const { width, height } = page.viewportSize();
  await page.mouse.click(width / 2, height / 2);
  await page.getByRole('textbox', { name: /^note at/iu }).pressSequentially(words);
  await page.mouse.click(width / 4, height / 4);
  await page.getByRole('textbox', { name: /^note at/iu }).waitFor({ state: 'detached' });
}

export async function readNote(page) {
  await page.getByRole('button', { name: /^edit point/iu }).click();
  return page.getByRole('textbox', { name: /^note at/iu }).inputValue();
}

export async function openPreview(page) {
  await page.getByRole('button', { name: /^preview$/iu }).click();
  const preview = page.getByRole('dialog');
  await preview.waitFor();
  return preview;
}

// Publishes what is open, with these other scapes along.
export async function publish(page, { world, scapes = [] }) {
  const online = () => world.chain.stored(MAKER.address, INSCAPE_PROFILE_DOCUMENT_KEY);
  const before = online();
  await page.getByRole('button', { name: /^publish$/iu }).click();
  const dialog = page.getByRole('dialog');
  for (const name of scapes) await dialog.getByRole('checkbox', { name }).check();
  await dialog.getByRole('button', { name: /^publish/iu }).click();
  await dialog.getByRole('button', { name: /wallet/iu }).click();
  await until('the profile points at the published page', () => online() !== before);
  await dialog.waitFor({ state: 'detached' });
}

// Takes the open Profile page offline. Answers with the words of the window that asks.
export async function unpublishPage(page, world) {
  const online = () => world.chain.stored(MAKER.address, INSCAPE_PROFILE_DOCUMENT_KEY);
  const before = online();
  await page.getByRole('button', { name: /^inscape/iu }).first().click();
  await page.getByRole('menuitem', { name: /^canvas/iu }).hover();
  await page.getByRole('menuitem', { name: /^unpublish profile page/iu }).click();
  const dialog = page.getByRole('dialog', { name: /^unpublish profile page$/iu }).last();
  const start = dialog.getByRole('button', { name: /^unpublish profile page$/iu });
  await start.waitFor();
  const asked = await dialog.innerText();
  await start.click();
  await dialog.getByRole('button', { name: /wallet/iu }).click();
  await until('the profile points at another version', () => online() !== before);
  await dialog.waitFor({ state: 'detached' });
  return asked;
}

// Studio warns that this computer holds an older version, and offers the newer one.
export async function takeOnlineVersion(page) {
  await studioTab(page).click();
  const warning = page.getByRole('status').filter({ hasText: /newer version online/iu });
  await warning.getByRole('button', { name: /^use the online version/iu }).click();
  await warning.waitFor({ state: 'detached' });
}

async function openBackup(page) {
  await ownProfileOpen(page);
  await page.getByRole('button', { name: /inscape menu/iu }).click();
  await page.getByRole('menuitem', { name: /backup/iu }).click();
  return page.getByRole('dialog');
}

export async function downloadBackup(page) {
  const backup = await openBackup(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    backup.getByRole('button', { name: /download/iu }).click(),
  ]);
  return download.path();
}

// The window that says what a backup would change, before anything changes.
export async function reviewBackup(page, file) {
  const backup = await openBackup(page);
  await backup.locator('input[type="file"]:enabled').setInputFiles(file);
  await backup.getByRole('button', { name: /^replace with/iu }).waitFor();
  return backup;
}

export async function restoreBackup(page, file) {
  const backup = await reviewBackup(page, file);
  await backup.getByRole('button', { name: /^replace with/iu }).click();
  await backup.getByRole('status').filter({ hasText: /restored/iu }).waitFor();
}
