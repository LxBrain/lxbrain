import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { platform } from 'node:process';
import { test } from 'node:test';
import { setup } from '../workspace.js';

function project(t) {
  const { home, run } = setup(t);
  const root = join(home, 'Project A');
  const nested = join(root, 'src', 'lib');
  mkdirSync(nested, { recursive: true });
  run(['project', 'init'], 0, root);
  return { home, root, nested, run };
}

test('context follows the nearest project and includes personal files only on request', (t) => {
  const { home, root, nested, run } = project(t);
  run(['init']);
  run(['memory', 'add', 'Private note']);
  writeFileSync(join(home, '.lxbrain', 'profile.md'), 'Private profile');
  run(['decision', 'add', 'Markdown', '--why', 'Read offline'], 0, root);
  run(['task', 'add', 'Test an export'], 0, nested);
  const handoff = run(['context', 'show'], 0, nested);
  assert.match(
    handoff,
    /context\.md[\s\S]*decisions\.md[\s\S]*Read offline[\s\S]*tasks\.md[\s\S]*Test an export/,
  );
  assert.doesNotMatch(handoff, /Private|profile\.md|memory\.md/);
  assert.ok(!handoff.includes(home));
  const combined = run(['context', 'show', '--with-global'], 0, root);
  assert.ok(combined.startsWith(handoff));
  assert.match(
    combined,
    /Global \/ profile\.md[\s\S]*Private profile[\s\S]*Global \/ memory\.md[\s\S]*Private note/,
  );
  run(['project', 'init'], 0, nested);
  assert.doesNotMatch(run(['context', 'show'], 0, nested), /Test an export/);
  assert.equal(run(['context', 'show', '--dir', join(root, '.lxbrain')], 0, nested), handoff);
});

for (const [agent, name] of [
  ['codex', 'AGENTS.md'],
  ['claude', 'CLAUDE.md'],
]) {
  test(`${name} is never installed in the agent's global configuration directory`, (t) => {
    const { home, run } = setup(t);
    const target = ['--dir', join(home, `${agent}-config`, '.lxbrain')];
    run(['project', 'init', ...target]);
    assert.match(run(['agent', 'init', agent, ...target], 1), /global agent configuration/);
    assert.equal(existsSync(join(home, `${agent}-config`, name)), false);
  });

  test(`${agent} preview matches the root guide and excludes personal and project data`, (t) => {
    const { home, root, nested, run } = project(t);
    run(['init']);
    run(['memory', 'add', 'Personal example']);
    run(['task', 'add', 'Local example'], 0, root);
    const init = ['agent', 'init', agent];
    const path = join(root, name);
    const preview = run([...init, '--dry-run'], 0, nested);
    assert.equal(existsSync(path), false);
    assert.match(preview, /lxbrain context show/);
    for (const file of ['context.md', 'decisions.md', 'tasks.md']) {
      assert.ok(preview.includes(`.lxbrain/${file}`));
    }
    assert.doesNotMatch(preview, /Personal example|Local example|--with-global/);
    assert.ok(!preview.includes(home));
    assert.match(run(init, 0, nested), /Initialized/);
    assert.equal(existsSync(join(nested, name)), false);
    assert.equal(readFileSync(path, 'utf8'), preview);
    run(['task', 'add', 'Later change'], 0, root);
    assert.match(run(['context', 'show'], 0, root), /Later change/);
    assert.match(run(init, 0, root), /No files changed/);
    assert.equal(readFileSync(path, 'utf8'), preview);
  });

  test(`${name} with human edits survives initialization and can still be previewed`, (t) => {
    const { root, run } = project(t);
    const path = join(root, name);
    const original = '# Team rules\r\n\r\nKeep this file.';
    writeFileSync(path, original);
    const command = ['agent', 'init', agent];
    const error = run(command, 1, root);
    assert.ok(error.includes(path));
    assert.match(error, /--dry-run/);
    assert.match(run([...command, '--dry-run'], 0, root), /LxBrain project memory/);
    assert.equal(readFileSync(path, 'utf8'), original);
  });
}

test('agent guides respect existing Codex overrides and Claude Code instructions', (t) => {
  const { root, run } = project(t);
  writeFileSync(join(root, 'AGENTS.override.md'), 'Override');
  assert.match(run(['agent', 'init', 'codex'], 1, root), /AGENTS\.override\.md/);
  assert.equal(existsSync(join(root, 'AGENTS.md')), false);
  mkdirSync(join(root, '.claude'));
  writeFileSync(join(root, '.claude', 'CLAUDE.md'), 'Team instructions');
  assert.match(run(['agent', 'init', 'claude'], 1, root), /CLAUDE\.md/);
  assert.equal(existsSync(join(root, 'CLAUDE.md')), false);
});

test('creating CLAUDE.md cannot silently displace a custom AGENTS.md', (t) => {
  const { root, run } = project(t);
  writeFileSync(join(root, 'AGENTS.md'), 'Shared rules');
  assert.match(run(['agent', 'init', 'claude'], 1, root), /AGENTS\.md/);
  assert.equal(existsSync(join(root, 'CLAUDE.md')), false);
});

test('context works for a custom workspace without guessing where to write agent guides', (t) => {
  const { home, run } = setup(t);
  const target = ['--dir', 'custom/notes'];
  run(['project', 'init', ...target]);
  assert.match(run(['context', 'show', ...target]), /Project \/ context\.md/);
  assert.match(run(['agent', 'init', 'claude', ...target], 1), /project-local/);
  assert.deepEqual(readdirSync(join(home, 'custom')), ['notes']);
});

test(
  'a project alias cannot redirect guide creation through a linked root',
  { skip: platform === 'win32' },
  (t) => {
    const { root, home, run } = project(t);
    symlinkSync(root, join(home, 'alias'));
    assert.match(run(['agent', 'init', 'claude', '--dir', 'alias/.lxbrain'], 1), /symbolic link/);
    assert.equal(existsSync(join(root, 'CLAUDE.md')), false);
  },
);

test('invalid requests and missing sources fail before writing or printing any notes', (t) => {
  const { root, run } = project(t);
  for (const args of [
    ['agent', 'init'],
    ['agent', 'init', 'unknown'],
    ['agent', 'init', 'codex', 'extra'],
    ['agent', 'init', 'claude', '--with-global'],
    ['agent', 'init', 'codex', '--why', 'reason'],
    ['project', 'init', '--dry-run'],
    ['context', 'show', '--dry-run'],
    ['context', 'show', '--with-global'],
    ['context', 'show', 'extra'],
  ])
    run(args, 1, root);
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'src']);
  const nested = join(root, 'src');
  mkdirSync(join(nested, '.lxbrain'));
  for (const args of [
    ['agent', 'init', 'codex'],
    ['context', 'show'],
  ]) {
    assert.match(run(args, 1, nested), /Incomplete workspace/);
  }
  assert.equal(existsSync(join(nested, 'AGENTS.md')), false);
});

test(
  'agent guides reject links to other files, including dangling links',
  { skip: platform === 'win32' },
  (t) => {
    const { root, home, run } = project(t);
    const target = join(home, 'external');
    writeFileSync(target, 'Keep me');
    symlinkSync(target, join(root, 'AGENTS.md'));
    symlinkSync(join(home, 'missing'), join(root, 'CLAUDE.md'));
    for (const agent of ['codex', 'claude']) {
      assert.match(run(['agent', 'init', agent], 1, root), /symbolic link/);
    }
    assert.equal(readFileSync(target, 'utf8'), 'Keep me');
    assert.equal(existsSync(join(home, 'missing')), false);
  },
);
