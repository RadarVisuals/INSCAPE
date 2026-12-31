import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';
import { waitForEveryStylesheet, waitForStylesheetsPlugin } from './waitForStylesheets.js';

// The loader as Vite writes it into a build, from an app of two lines.
async function loaderOf(plugins) {
  let code = null;
  const files = { '/entry.js': 'import("/part.js");', '/part.js': 'export default 1;' };
  await build({
    configFile: false, logLevel: 'silent', build: { write: false, rollupOptions: { input: '/entry.js' } },
    plugins: [{ name: 'files', enforce: 'pre', resolveId: id => files[id] ? id : null, load: id => files[id] ?? null }, ...plugins,
      { name: 'read-loader', enforce: 'post', transform(source, id) { if (id === '\0vite/preload-helper.js') code = source; } }],
  });
  return code;
}

// Runs the loader on a page where the test decides when a stylesheet arrives.
function openPage(code) {
  const links = [];
  const document = {
    getElementsByTagName: () => links, querySelector: () => null,
    head: { appendChild: link => links.push(link) },
    createElement: () => ({ on: {}, setAttribute() {}, addEventListener(type, listener) { this.on[type] = listener; } }),
  };
  const window = { dispatchEvent() {} };
  const source = code.replaceAll('__VITE_IS_MODERN__', 'true').replace(/export const (\w+) = /u, 'return ');
  const load = new Function('document', 'window', source)(document, window);
  return { links, load: part => load(async () => part, ['assets/page.css']) };
}
const soon = () => new Promise(resolve => setTimeout(resolve, 10));

test('a part waits for a stylesheet that another part already asked for', async () => {
  const { links, load } = openPage(await loaderOf([waitForStylesheetsPlugin()]));
  const shown = [];
  load('first').then(part => shown.push(part));
  load('second').then(part => shown.push(part));
  await soon();
  assert.equal(links.length, 1);
  assert.deepEqual(shown, []);
  links[0].on.load();
  await soon();
  assert.deepEqual(shown, ['first', 'second']);
  assert.equal(await load('third'), 'third');
});

test('a stylesheet that does not come fails once and can be asked past', async () => {
  const { links, load } = openPage(await loaderOf([waitForStylesheetsPlugin()]));
  const first = load('first'), second = load('second');
  links[0].on.error();
  await assert.rejects(first, /Unable to preload CSS/u);
  assert.equal(await second, 'second');
  assert.equal(await load('third'), 'third');
});

test('another version of the loader is not changed unseen', () => {
  assert.throws(() => waitForEveryStylesheet('export const load = () => {};'), /Vite loads parts/u);
});
