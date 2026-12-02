import test from 'node:test';
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';
import { resolve } from 'node:path';
import { lintReport } from './lintSource.mjs';

const root = resolve(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: root });
const filePath = resolve(root, 'src/lint-proof.jsx');
const lint = text => eslint.lintText(text, { filePath });

for (const [rule, source] of [
  ['no-undef', 'export const value = missingName;'],
  ['no-unreachable', 'export function value() { return 1; return 2; }'],
  ['no-unused-vars', 'import { useState } from "react"; export const value = 1;'],
  [
    'react-hooks/rules-of-hooks',
    'import { useState } from "react"; export function Probe({ enabled }) { if (enabled) useState(0); return null; }',
  ],
  [
    'react-hooks/exhaustive-deps',
    'import { useEffect } from "react"; export function Probe({ value }) { useEffect(() => console.log(value), []); return null; }',
  ],
])
  test(`normal lint configuration rejects an introduced ${rule} violation`, async () => {
    const results = await lint(source);
    assert.ok(results[0].messages.some(message => message.ruleId === rule));
    assert.ok(lintReport(results, root).failures.length);
  });

test('JSX references and explicit build constants are recognized without blanket undefined-name exclusions', async () => {
  const results = await lint(
    'import { Fragment } from "react"; export function Probe() { return <Fragment>{__INSCAPE_RELEASE_COMMIT__}{__DEVELOPMENT_DIAGNOSTICS__}</Fragment>; }'
  );
  assert.deepEqual(results[0].messages, []);
});

test('a hook diagnostic remains a failure until its lifecycle dependency is corrected', async () => {
  const source =
    'import { useEffect } from "react"; export function Probe({ value }) { useEffect(() => console.log(value), []); return null; }';
  const failures = lintReport(await lint(source), root).failures;
  assert.equal(failures.length, 1);
  assert.match(failures[0], /src\/lint-proof\.jsx:1:\d+ react-hooks\/exhaustive-deps/);
  assert.deepEqual(lintReport(await lint(source.replace(', []);', ', [value]);')), root).failures, []);
});

test('inline suppression cannot conceal an undefined-name violation', async () => {
  const report = lintReport(
    await lint('/* eslint-disable no-undef */\nexport const value = missingName;'),
    root
  );
  assert.ok(report.failures.some(message => message.includes('no-undef')));
});

test('the reported lint scope excludes tests and applies the correctness rules to production JSX', async () => {
  assert.equal(
    await eslint.isPathIgnored(resolve(root, 'src/systemWorkflow/workbenchCollection.test.js')),
    true
  );
  assert.equal(
    await eslint.isPathIgnored(resolve(root, 'src/public/ownerSystemWorkflow/OwnerWorkbenchModules.jsx')),
    false
  );
  const config = await eslint.calculateConfigForFile(filePath);
  for (const rule of [
    'no-undef',
    'no-unreachable',
    'no-unused-vars',
    'react-hooks/rules-of-hooks',
    'react-hooks/exhaustive-deps',
  ])
    assert.equal(config.rules[rule][0], 2, rule);
});
