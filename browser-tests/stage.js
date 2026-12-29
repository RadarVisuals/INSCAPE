import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { connectWorld } from './world/network.js';
import { createWorld } from './world/world.js';
import { announceExtension } from './world/wallet.js';

const PATIENCE_MS = 15_000;
const LOOK_AGAIN_MS = 100;
const REPORTS = join(tmpdir(), 'inscape-browser-tests');
const COMPUTER = { viewport: { width: 1440, height: 900 } };
// Stylesheets that come in one by one, as on a slow connection.
const STYLES_EVERY_MS = 150;
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// Even a request the pretend world missed cannot leave this computer.
const NO_INTERNET = ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'];
const NOWHERE = { server: 'http://localhost:9', bypass: 'localhost' };

// BROWSER picks the browser. WebKit is the engine of Safari, but on Linux: an
// iPhone draws and scrolls in its own way, and needs a look by hand.
const BROWSERS = {
  chrome: () => chromium.launch({ channel: 'chrome', args: NO_INTERNET }),
  firefox: () => firefox.launch({ proxy: NOWHERE }),
  webkit: () => webkit.launch({ proxy: NOWHERE }),
};
export const BROWSER = process.env.BROWSER || 'chrome';

// The built site and one browser, shared by the tests of a file.
export async function openStage() {
  const server = await preview({ preview: { port: 0, host: 'localhost' }, logLevel: 'warn' });
  const origin = `http://localhost:${server.httpServer.address().port}`;
  const browser = await BROWSERS[BROWSER]();
  return {
    // Runs one test in a world of its own. Whatever goes wrong in a page counts,
    // also when the test itself did not look there.
    async play(name, story) {
      const world = createWorld();
      const problems = [];
      const people = [];
      const enter = async (who, device, wallet) => {
        const context = await browser.newContext({ ...device, reducedMotion: 'reduce' });
        const page = await openPage(context, { world, origin, wallet, report: problem => problems.push(`${who}: ${problem}`) });
        people.push({ who, page, context });
        return page;
      };
      try {
        await story({
          world, origin,
          maker: (who = 'maker') => enter(who, COMPUTER, true),
          visitor: () => enter('visitor', COMPUTER, false),
          phoneVisitor: () => enter('phone visitor', PHONE, false),
          slowVisitor: async () => {
            const page = await enter('slow visitor', PHONE, false);
            let line = Promise.resolve();
            await page.route('**/*.css', route => {
              line = line.then(() => new Promise(resolve => setTimeout(resolve, STYLES_EVERY_MS)));
              return line.then(() => route.fallback());
            });
            return page;
          },
        });
        if (problems.length) throw new Error(`Something went wrong in the page:\n${problems.join('\n')}`);
      } catch (error) {
        await keepReport(name, { people, problems, unanswered: [...world.chain.unanswered] });
        throw error;
      } finally {
        await Promise.all(people.map(({ context }) => context.close()));
      }
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

// WebKit calls these errors, but they are none: a request that stopped because
// the page was left, and a size that is measured one frame later.
const NO_PROBLEM = /due to access control checks\.$|^ResizeObserver loop/u;

async function openPage(context, { world, origin, wallet, report }) {
  await connectWorld(context, { world, origin, report });
  if (wallet) {
    const extension = world.newWallet();
    await context.exposeFunction('askTestWallet', request => extension.request(request));
    await context.addInitScript(announceExtension);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(PATIENCE_MS);
  page.on('pageerror', ({ message }) => {
    if (BROWSER !== 'webkit' || !NO_PROBLEM.test(message)) report(message);
  });
  page.on('console', message => {
    if (message.type() === 'error' && message.text().includes('Content Security Policy')) report(message.text());
  });
  return page;
}

// What the page looked like when a test failed, for whoever has to find out why.
async function keepReport(name, { people, problems, unanswered }) {
  await mkdir(REPORTS, { recursive: true });
  const file = part => join(REPORTS, `${name} ${part}`.replace(/[^a-z0-9]+/giu, '-'));
  for (const { who, page } of people) {
    await page.screenshot({ path: `${file(who)}.png` }).catch(() => {});
    const text = await page.locator('body').ariaSnapshot().catch(() => 'The page could not be read.');
    await writeFile(`${file(who)}.txt`, `${page.url()}\n\nProblems: ${problems.join('\n') || 'none'}\n`
      + `Unanswered by the pretend chain: ${unanswered.join(', ') || 'none'}\n\n${text}\n`);
  }
}

// Waits until something is so, and says what was missing if it never is.
export async function until(expected, check) {
  const end = Date.now() + PATIENCE_MS;
  for (;;) {
    if (await check()) return;
    if (Date.now() > end) throw new Error(`Never happened: ${expected}`);
    await new Promise(resolve => setTimeout(resolve, LOOK_AGAIN_MS));
  }
}
