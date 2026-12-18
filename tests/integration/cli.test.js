import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env, execPath } from 'node:process';
import { test } from 'node:test';
import { URL, fileURLToPath } from 'node:url';
import { temporaryDirectory } from '../workspace.js';

const cli = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

function setup(t, workspace) {
  const home = temporaryDirectory(t);
  function run(args, expected = 0) {
    const { status, stdout, stderr } = spawnSync(execPath, [cli, ...args], {
      cwd: home,
      encoding: 'utf8',
      env: { ...env, HOME: home, USERPROFILE: home, LXBRAIN_HOME: workspace },
    });
    assert.equal(status, expected, stderr);
    if (expected === 0) {
      assert.equal(stderr, '');
      return stdout;
    }
    assert.equal(stdout, '');
    assert.match(stderr, /^lxbrain: /);
    return stderr;
  }
  return { home, run };
}

test('help and version never initialize a workspace', (t) => {
  const { home, run } = setup(t);
  assert.match(run([]), /Usage: lxbrain/);
  assert.equal(run(['--help']), run(['-h']));
  assert.equal(run(['init', '--help']), run([]));
  assert.equal(run(['--version']).trim(), pkg.version);
  assert.equal(run(['-v']).trim(), pkg.version);
  assert.deepEqual(readdirSync(home), []);
});

test('independent processes preserve a decision, its reason, the next action and a manual profile', (t) => {
  const { home, run } = setup(t);
  const dir = join(home, '.lxbrain');
  assert.match(run(['init']), /Initialized/);
  writeFileSync(join(dir, 'profile.md'), 'Answer in French.\n');
  run(['memory', 'add', 'Use Markdown for offline reading.']);
  run(['memory', 'add', 'Next: test an export.']);
  const memory = run(['memory', 'show']);
  assert.match(memory, /Markdown for offline reading\.[\s\S]*Next: test an export\./);
  assert.match(run(['init']), /No files changed/);
  assert.equal(run(['profile', 'show']), 'Answer in French.\n');
  assert.equal(run(['memory', 'show']), memory);
  assert.equal(readFileSync(join(dir, 'memory.md'), 'utf8'), memory);
});

test('explicit directories with spaces stay separate from the configured home', (t) => {
  const { home, run } = setup(t, 'global');
  const project = ['--dir', 'projects/Project A'];
  run(['init']);
  run(['memory', 'add', 'Global note']);
  run(['init', ...project]);
  run([...project, 'memory', 'add', 'Project note']);
  assert.match(run(['memory', 'show', ...project]), /Project note/);
  assert.doesNotMatch(run(['memory', 'show', ...project]), /Global note/);
  assert.doesNotMatch(run(['memory', 'show']), /Project note/);
  assert.equal(existsSync(join(home, '.lxbrain')), false);
});

for (const name of ['profile.md', 'memory.md']) {
  test(`init stops before writing if only ${name} exists`, (t) => {
    const { home, run } = setup(t, '.');
    writeFileSync(join(home, name), 'Keep this file');
    assert.ok(run(['init'], 1).includes(join(home, name)));
    assert.deepEqual(readdirSync(home), [name]);
    assert.equal(readFileSync(join(home, name), 'utf8'), 'Keep this file');
  });
}

test('invalid inputs and missing files fail without creating anything', (t) => {
  const { home, run } = setup(t);
  for (const args of [
    ['init', '--unknown'],
    ['init', '--dir'],
    ['init', '--dir', ''],
    ['init', '--dir', 'a', '--dir', 'b'],
    ['init', 'extra'],
    ['profile', 'show'],
    ['memory', 'show'],
    ['memory', 'add'],
    ['memory', 'add', '  '],
    ['memory', 'add', 'two', 'values'],
    ['memory', 'add', 'Before init'],
    ['unknown'],
  ]) {
    run(args, 1);
  }
  assert.deepEqual(readdirSync(home), []);
});
