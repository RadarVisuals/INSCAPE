import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gitIdentity } from './releaseEvidence.mjs';

test('verification retains Git identity through a directory alias and rejects a repository subdirectory', async t => {
  const temporary = await mkdtemp(resolve(tmpdir(), 'inscape-git-identity-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const repository = resolve(temporary, 'repository'), alias = resolve(temporary, 'alias');
  const hooks = resolve(temporary, 'hooks'), config = resolve(temporary, 'gitconfig');
  await mkdir(repository); await mkdir(hooks); await writeFile(config, '');
  const git = args => {
    const result = spawnSync('git', ['-C', repository, '-c', `core.hooksPath=${hooks}`, ...args], {
      encoding: 'utf8', windowsHide: true,
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: config },
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git(['init', '--quiet']);
  await writeFile(resolve(repository, 'example.js'), 'export const value = 1;\n');
  git(['add', '--', 'example.js']);
  git(['-c', 'user.name=Verification fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'Fixture']);
  const commit = git(['rev-parse', 'HEAD']);
  await symlink(repository, alias, process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual(gitIdentity(alias), { commit, dirty: false });
  await writeFile(resolve(repository, 'example.js'), 'export const value = 2;\n');
  assert.deepEqual(gitIdentity(alias), { commit, dirty: true });
  assert.deepEqual(gitIdentity(alias), gitIdentity(repository));
  await mkdir(resolve(repository, 'nested'));
  assert.deepEqual(gitIdentity(resolve(alias, 'nested')), { commit: null, dirty: null });
});
