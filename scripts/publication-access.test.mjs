import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { config, createPublicationAccessHandler } from '../netlify/functions/publication-access.mjs';
import { readAllowedProfiles } from '../netlify/lib/publicationUploadAuth.mjs';
import { PUBLICATION_ACCESS_PATH } from '../src/publication/domain/uploadAuthorization.js';

const INVITED = `0x${'3'.repeat(40)}`, OTHER = `0x${'4'.repeat(40)}`;
const ask = (profile, env) => createPublicationAccessHandler({ getAllowed: () => readAllowedProfiles(env) })(
  new Request(`https://inscape.example/api/profile-publications/access?profile=${profile}`));

test('a maker hears before they start whether their profile can publish', async () => {
  const env = { INSCAPE_UPLOAD_PROFILES: ` ${INVITED.toUpperCase().replace('0X', '0x')} , ` };
  assert.deepEqual(await (await ask(INVITED, env)).json(), { invited: true });
  assert.deepEqual(await (await ask(OTHER, env)).json(), { invited: false });
  assert.deepEqual(await (await ask(OTHER, {})).json(), { invited: true }, 'without a list everyone can');
});

test('it answers nothing else', async () => {
  assert.equal((await ask('radar', {})).status, 422);
  assert.equal((await ask(INVITED, { INSCAPE_UPLOAD_PROFILES: 'radar' })).status, 503);
});

test('Netlify can find every function at its address', () => {
  assert.equal(config.path, PUBLICATION_ACCESS_PATH);
  const folder = new URL('../netlify/functions/', import.meta.url);
  // An address that comes from an import stays unknown to Netlify, and the site
  // answers with its own page instead.
  for (const name of readdirSync(folder).filter(file => file.endsWith('.mjs')))
    assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /\bpath: \[?[^'[]/u, name);
});
