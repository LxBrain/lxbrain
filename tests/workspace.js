import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, execPath } from 'node:process';

const cli = join(import.meta.dirname, '..', 'dist', 'cli.js');

export function temporaryDirectory(t) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'lxbrain-test-')));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

export function setup(t, workspace, nodeArgs = []) {
  const home = temporaryDirectory(t);
  function run(args, expected = 0, cwd = home, input) {
    const { status, stdout, stderr } = spawnSync(execPath, [...nodeArgs, cli, ...args], {
      cwd,
      input,
      encoding: 'utf8',
      env: {
        ...env,
        HOME: home,
        USERPROFILE: home,
        LXBRAIN_HOME: workspace,
        CODEX_HOME: join(home, 'codex-config'),
        CLAUDE_CONFIG_DIR: join(home, 'claude-config'),
      },
    });
    assert.equal(status, expected, stderr || stdout);
    if (expected === 0) {
      assert.equal(stderr, '');
      return stdout;
    }
    if (input === undefined) assert.equal(stdout, '');
    assert.match(stderr, /^lxbrain: /);
    return stderr;
  }
  return { home, run };
}
