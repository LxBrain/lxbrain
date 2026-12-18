import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { platform } from 'node:process';
import { test } from 'node:test';
import {
  addMemory,
  initialize,
  readMemory,
  readProfile,
  resolveDirectory,
} from '../../dist/core.js';
import { temporaryDirectory } from '../workspace.js';

test('workspace selection prefers an explicit path, then the environment, then the home directory', () => {
  assert.equal(resolveDirectory('my directory', 'global'), resolve('my directory'));
  assert.equal(resolveDirectory(undefined, 'global'), resolve('global'));
  assert.equal(resolveDirectory(), join(homedir(), '.lxbrain'));
  assert.throws(() => resolveDirectory('  ', 'global'), /empty/);
  assert.throws(() => resolveDirectory(undefined, ''), /empty/);
});

test('initialization creates only two templates and preserves unrelated files', (t) => {
  const dir = temporaryDirectory(t);
  writeFileSync(join(dir, 'notes.txt'), 'Keep me');
  assert.equal(initialize(dir), true);
  assert.deepEqual(readdirSync(dir).sort(), ['memory.md', 'notes.txt', 'profile.md']);
  assert.match(readProfile(dir), /^# User Profile/);
  assert.match(readMemory(dir), /^# Memory/);
  assert.equal(initialize(dir), false);
});

test(
  'new directories and files exclude group and other users on POSIX',
  { skip: platform === 'win32' },
  (t) => {
    const dir = join(temporaryDirectory(t), 'new');
    initialize(dir);
    for (const path of [dir, join(dir, 'memory.md'), join(dir, 'profile.md')]) {
      assert.equal(statSync(path).mode & 0o077, 0);
    }
  },
);

test('appending preserves a manual edit without a final newline and indents multiline text', (t) => {
  const dir = temporaryDirectory(t);
  initialize(dir);
  writeFileSync(join(dir, 'memory.md'), '# Décisions');
  const now = new Date('2026-01-02T03:04:05Z');
  addMemory(dir, '  Keep Markdown.\r\nTester un export.  ', now);
  assert.equal(
    readMemory(dir),
    '# Décisions\n- 2026-01-02T03:04:05.000Z — Keep Markdown.\n  Tester un export.\n',
  );
  const before = readMemory(dir);
  assert.throws(() => addMemory(dir, ' \n '), /empty/);
  assert.equal(readMemory(dir), before);
});

test('a directory in place of a file prevents all initialization writes', (t) => {
  const dir = temporaryDirectory(t);
  mkdirSync(join(dir, 'memory.md'));
  assert.throws(() => initialize(dir), /memory\.md/);
  assert.equal(existsSync(join(dir, 'profile.md')), false);
});

test(
  'workspace and file symlinks are rejected, including dangling links',
  { skip: platform === 'win32' },
  (t) => {
    const dir = temporaryDirectory(t);
    const target = join(dir, 'real');
    const alias = join(dir, 'alias');
    initialize(target);
    const before = readMemory(target);
    symlinkSync(target, alias);
    assert.throws(() => initialize(alias), /symbolic link/);
    assert.throws(() => readProfile(alias), /symbolic link/);
    symlinkSync(join(target, 'memory.md'), join(dir, 'memory.md'));
    symlinkSync(join(dir, 'missing'), join(dir, 'profile.md'));
    assert.throws(() => initialize(dir), /profile\.md.*memory\.md/);
    assert.throws(() => readMemory(dir), /symbolic link/);
    assert.throws(() => addMemory(dir, 'Do not write'), /symbolic link/);
    assert.equal(readMemory(target), before);
    assert.equal(existsSync(join(dir, 'missing')), false);
  },
);
