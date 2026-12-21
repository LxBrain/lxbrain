// Optional local check. Render Codex's input without running a model or exposing real notes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, execPath, stdout } from 'node:process';

const cli = join(import.meta.dirname, '..', 'dist', 'cli.js');
const temp = mkdtempSync(join(tmpdir(), 'lxbrain-codex-'));
const root = join(temp, 'project');
const cwd = join(root, 'src');
const isolated = {
  PATH: env.PATH,
  TMPDIR: temp,
  TEMP: temp,
  TMP: temp,
  HOME: temp,
  USERPROFILE: temp,
  CODEX_HOME: join(temp, 'codex-home'),
  LXBRAIN_HOME: join(temp, 'personal'),
};

function run(command, args, directory = cwd) {
  return execFileSync(command, args, { cwd: directory, env: isolated, encoding: 'utf8' });
}

try {
  mkdirSync(cwd, { recursive: true });
  mkdirSync(isolated.CODEX_HOME);
  run('git', ['init', '-q', root]);
  run(execPath, [cli, 'project', 'init', '--dir', join(root, '.lxbrain')]);
  run(execPath, [cli, 'task', 'add', 'fictional-project-note']);
  run(execPath, [cli, 'agent', 'init', 'codex']);
  const prompt = JSON.stringify(JSON.parse(run('codex', ['debug', 'prompt-input'])));
  assert.ok(prompt.includes('lxbrain resume'), 'Codex did not discover the cited resume step.');
  assert.ok(prompt.includes('lxbrain context show'), 'Codex did not discover the project guide.');
  assert.ok(
    !prompt.includes('fictional-project-note'),
    'The guide included a private project note.',
  );
  stdout.write('Codex discovered AGENTS.md from a subdirectory without embedding project notes.\n');
  for (const scenario of ['none', 'manual', 'full', 'updated']) {
    const { directory } = JSON.parse(
      run(execPath, [cli, 'eval', 'prepare', 'codex', scenario, '--json']),
    );
    run('git', ['init', '-q'], directory);
    const rendered = run('codex', ['debug', 'prompt-input'], directory);
    assert.equal(rendered.includes('lxbrain resume'), false);
    assert.equal(
      rendered.includes('lxbrain context show'),
      scenario === 'full' || scenario === 'updated',
    );
    assert.equal(rendered.includes('ORME-27'), scenario === 'manual');
    assert.equal(rendered.includes('NEFLE-82'), false);
  }
  stdout.write('Verified the four evaluation inputs in Codex without calling a model.\n');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
