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

test('a fresh process finds the project from a subdirectory and cites only its own files', (t) => {
  const { home, run } = setup(t);
  const project = join(home, 'Project A');
  const nested = join(project, 'src', 'lib');
  mkdirSync(nested, { recursive: true });
  mkdirSync(join(project, '.git'));
  run(['init'], 0, project);
  run(['memory', 'add', 'Private note'], 0, nested);
  writeFileSync(join(home, '.lxbrain', 'profile.md'), 'Private profile');
  run(['project', 'init'], 0, project);
  writeFileSync(join(project, '.lxbrain', 'context.md'), 'Goal — portable notes');
  run(['decision', 'add', 'Use Markdown', '--why', 'Read offline'], 0, nested);
  run(['task', 'add', 'Test an export'], 0, project);

  const view = run(['project', 'show'], 0, nested);
  assert.match(view, /context\.md[\s\S]*portable notes/);
  assert.match(view, /decisions\.md[\s\S]*Use Markdown[\s\S]*Read offline/);
  assert.match(view, /tasks\.md[\s\S]*- \[ \] Test an export/);
  assert.doesNotMatch(view, /Private|profile\.md|memory\.md/);
  const combined = run(['project', 'show', '--with-global'], 0, nested);
  assert.ok(combined.startsWith(view));
  assert.match(combined, /profile\.md[\s\S]*Private profile[\s\S]*memory\.md[\s\S]*Private note/);
  assert.doesNotMatch(run(['memory', 'show'], 0, nested), /Use Markdown|Test an export/);
  assert.match(run(['project', 'init'], 0, project), /No files changed/);
  assert.equal(run(['project', 'show'], 0, project), view);
});

test('a nested project takes precedence and an explicit workspace bypasses discovery', (t) => {
  const { home, run } = setup(t);
  const outer = join(home, 'outer');
  const inner = join(outer, 'inner');
  mkdirSync(inner, { recursive: true });
  run(['project', 'init'], 0, outer);
  run(['task', 'add', 'Outer task'], 0, outer);
  run(['project', 'init'], 0, inner);
  run(['task', 'add', 'Inner task'], 0, inner);
  assert.doesNotMatch(run(['task', 'show'], 0, inner), /Outer task/);
  assert.doesNotMatch(run(['project', 'show'], 0, outer), /Inner task/);
  assert.match(run(['task', 'show', '--dir', '../.lxbrain'], 0, inner), /Outer task/);
  assert.equal(existsSync(join(home, '.lxbrain')), false);
  assert.match(run(['project', 'show', '--with-global'], 1, outer), /profile\.md/);
});

test('a nested Git checkout or worktree never falls back to the parent project', (t) => {
  const { home, run } = setup(t);
  const outer = join(home, 'parent');
  mkdirSync(outer);
  run(['project', 'init'], 0, outer);
  for (const kind of ['checkout', 'worktree']) {
    const root = join(outer, kind);
    mkdirSync(root);
    if (kind === 'checkout') mkdirSync(join(root, '.git'));
    else writeFileSync(join(root, '.git'), 'gitdir: ../other');
    assert.match(run(['task', 'add', 'Wrong workspace'], 1, root), /No project found/);
    assert.equal(existsSync(join(root, '.lxbrain')), false);
  }
  assert.doesNotMatch(run(['task', 'show'], 0, outer), /Wrong workspace/);
});

test('a partial project blocks initialization and writes, including fallback to a parent', (t) => {
  const { home, run } = setup(t);
  const outer = join(home, 'outer');
  const inner = join(outer, 'inner');
  const workspace = join(inner, '.lxbrain');
  mkdirSync(workspace, { recursive: true });
  run(['project', 'init'], 0, outer);
  writeFileSync(join(workspace, 'tasks.md'), 'My edits');
  assert.match(run(['project', 'init'], 1, inner), /tasks\.md/);
  assert.match(run(['task', 'add', 'No write'], 1, inner), /context\.md.*decisions\.md/);
  assert.deepEqual(readdirSync(workspace), ['tasks.md']);
  assert.equal(readFileSync(join(workspace, 'tasks.md'), 'utf8'), 'My edits');
  assert.doesNotMatch(run(['task', 'show'], 0, outer), /No write/);
});

test('an explicit 0.1 workspace keeps its profile and notes separate from new project files', (t) => {
  const { home, run } = setup(t, 'personal');
  const target = ['--dir', 'Old project/.lxbrain'];
  run(['init']);
  run(['memory', 'add', 'Personal note']);
  run(['init', ...target]);
  run(['memory', 'add', 'Legacy note', ...target]);
  const original = run(['memory', 'show', ...target]);
  run(['project', 'init', ...target]);
  run(['decision', 'add', 'Keep files', '--why', 'Compatibility', ...target]);
  assert.match(run(['decision', 'show', ...target]), /Compatibility/);
  assert.equal(run(['memory', 'show', ...target]), original);
  const combined = run(['project', 'show', '--with-global', ...target]);
  assert.match(combined, /Personal note/);
  assert.doesNotMatch(combined, /Legacy note/);
  assert.match(run(['project', 'init', '--dir', 'personal'], 1), /personal workspace/);
  assert.match(run(['project', 'init'], 1), /personal workspace/);
  assert.equal(existsSync(join(home, '.lxbrain')), false);
});

test(
  'a linked parent cannot redirect project initialization to personal memory',
  { skip: platform === 'win32' },
  (t) => {
    const { home, run } = setup(t);
    run(['init']);
    symlinkSync(home, join(home, 'alias'));
    assert.match(run(['project', 'init', '--dir', 'alias/.lxbrain'], 1), /personal workspace/);
    assert.deepEqual(readdirSync(join(home, '.lxbrain')).sort(), ['memory.md', 'profile.md']);
  },
);

test('incompatible arguments and empty entries never mutate any workspace', (t) => {
  const { home, run } = setup(t);
  const root = join(home, 'project');
  mkdirSync(root);
  run(['project', 'init'], 0, root);
  const before = run(['project', 'show'], 0, root);
  for (const args of [
    ['project', 'init', 'extra'],
    ['project', 'init', '--dir', ''],
    ['project', 'add', 'invalid'],
    ['decision', 'add', 'No reason'],
    ['decision', 'add', '  ', '--why', 'Reason'],
    ['decision', 'add', 'Choice', '--why', ' '],
    ['decision', 'add', 'Choice', '--why', 'One', '--why', 'Two'],
    ['task', 'add', ' '],
    ['task', 'add', 'Extra', 'text'],
    ['task', 'add', 'Bad option', '--why', 'Reason'],
    ['task', 'add', 'Bad option', '--with-global'],
    ['init', '--with-global'],
    ['init', '--why', 'Reason'],
  ]) {
    run(args, 1, root);
  }
  assert.equal(run(['project', 'show'], 0, root), before);
  assert.equal(existsSync(join(home, '.lxbrain')), false);
});

test(
  'a linked project directory or file blocks discovery and writes',
  { skip: platform === 'win32' },
  (t) => {
    const { home, run } = setup(t);
    const outer = join(home, 'outer');
    const inner = join(outer, 'inner');
    mkdirSync(inner, { recursive: true });
    run(['project', 'init'], 0, outer);
    symlinkSync(join(outer, '.lxbrain'), join(inner, '.lxbrain'));
    assert.match(run(['task', 'add', 'No write'], 1, inner), /symbolic link/);
    const workspace = join(outer, 'other', '.lxbrain');
    mkdirSync(workspace, { recursive: true });
    writeFileSync(join(workspace, 'context.md'), 'Context');
    writeFileSync(join(workspace, 'decisions.md'), 'Decisions');
    symlinkSync(join(outer, '.lxbrain', 'tasks.md'), join(workspace, 'tasks.md'));
    assert.match(run(['task', 'add', 'No write'], 1, join(outer, 'other')), /tasks\.md/);
    assert.doesNotMatch(run(['task', 'show'], 0, outer), /No write/);
  },
);
