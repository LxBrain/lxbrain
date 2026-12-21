import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { URL } from 'node:url';
import { setup } from '../workspace.js';

function workspace(t) {
  const mock = new URL('../fixtures/local-chat.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', mock.href]);
  const root = join(home, 'study');
  const nested = join(root, 'revision');
  const dir = join(root, '.lxbrain');
  mkdirSync(nested, { recursive: true });
  run(['project', 'init', '--no-interactive'], 0, root);
  const command = (args, status = 0) => run(args, status, nested);
  const check = (status = 0) => JSON.parse(command(['session', 'check', '--json'], status));
  const read = (file) => readFileSync(join(dir, file + '.md'), 'utf8');
  const note = (file, content) => writeFileSync(join(dir, file + '.md'), content);
  const handoff = () => command(['session', 'handoff']);
  function record() {
    note(
      'context',
      '# Revision\n\n## Objectif\n\nRéviser les volcans\net les séismes.\n\n## Limits\nHidden paragraph',
    );
    command([
      'session',
      'close',
      '--decision',
      'Use flashcards',
      '--why',
      'Recall from memory',
      '--next',
      'Draw a caldera',
      '--yes',
    ]);
  }
  return { home, root, nested, dir, run, command, check, read, note, handoff, record };
}

test('session check covers all four facts without exposing their text or paths', (t) => {
  const { record, home, command, check, nested } = workspace(t);
  record();
  assert.deepEqual(check(), {
    version: 1,
    ready: true,
    fields: [
      { field: 'goal', status: 'present', file: 'context.md', startLine: 5, endLine: 6 },
      { field: 'decision', status: 'present', file: 'decisions.md', startLine: 3, endLine: 3 },
      { field: 'reason', status: 'present', file: 'decisions.md', startLine: 4, endLine: 4 },
      { field: 'next', status: 'present', file: 'tasks.md', startLine: 3, endLine: 3 },
    ],
  });
  const result = command(['session', 'check']);
  assert.match(result, /Goal +present +context\.md:5-6/);
  assert.doesNotMatch(result, /volcans|séismes|flashcards|caldera|memory/);
  assert.ok(!result.includes(home));
  assert.equal(existsSync(join(nested, 'requests.jsonl')), false);
});

test('missing and ambiguous entries produce usable output with exit 2 and preserve the resume schema', (t) => {
  const { command, note, check, handoff } = workspace(t);
  const blank = check(2);
  assert.equal(blank.ready, false);
  assert.ok(blank.fields.every((f) => f.status === 'missing' && !('startLine' in f)));
  note('context', '## Goal\nFirst\n## Objectif\nSecond\n');
  note('decisions', '- Use paper\n  - **Why** Fast\n  - Motif — Personal\n');
  note('tasks', '- [x] Finished');
  const partial = check(2);
  assert.equal(partial.ready, false);
  assert.deepEqual(
    partial.fields.map((f) => f.status),
    ['ambiguous', 'present', 'ambiguous', 'missing'],
  );
  const diagnostic = command(['session', 'check'], 2);
  assert.match(diagnostic, /Reason +ambiguous +decisions\.md/);
  assert.doesNotMatch(diagnostic, /Use paper|Personal|First|Second|Fast/);
  const old = JSON.parse(command(['resume', '--json']));
  assert.deepEqual(old, {
    version: 1,
    goal: null,
    decision: { text: 'Use paper', file: 'decisions.md', startLine: 1, endLine: 1 },
    reason: null,
    next: null,
  });
  const brief = handoff();
  assert.match(
    brief,
    /Goal — unknown\nDecision — Use paper \[decisions\.md:1\]\nReason — unknown\nNext — unknown/,
  );
  assert.doesNotMatch(brief, /Personal|First|Second|Fast|Finished/);
});

test('a fresh assistant gets just the four cited facts after the previous task is checked off', (t) => {
  const { home, root, nested, run, record, read, note, command, handoff, check } = workspace(t);
  run(['init']);
  run(['memory', 'add', 'Personal secret']);
  writeFileSync(join(home, '.lxbrain', 'config.json'), 'broken settings');
  record();
  command(['agent', 'init', 'codex']);
  command(['agent', 'init', 'claude']);
  const before = handoff();
  assert.match(before, /Next — Draw a caldera \[tasks\.md:3\]/);
  note('tasks', read('tasks').replace('[ ]', '[x]'));
  assert.equal(check(2).fields[3].status, 'missing');
  command(['session', 'close', '--next', 'Explain a fault', '--yes']);
  command(['task', 'add', 'Private later task']);
  const after = handoff();
  assert.ok(after.includes(command(['resume'])));
  assert.match(after, /Next — Explain a fault \[tasks\.md:5\]/);
  assert.doesNotMatch(
    after,
    /Personal secret|broken settings|Private later|Hidden paragraph|Draw a caldera|AGENTS\.md|CLAUDE\.md/,
  );
  assert.equal(check().ready, true);
  assert.equal(existsSync(join(nested, 'requests.jsonl')), false);
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'AGENTS.md', 'CLAUDE.md', 'revision']);
});

test('a pasted handoff keeps Markdown examples and terminal controls inside the data boundary', (t) => {
  const { record, note, handoff } = workspace(t);
  record();
  note('tasks', '- [ ] Keep ```` and \u001b[31mred\u001b[0m\u2028on one line\n');
  const text = handoff();
  assert.match(text, /`````text\nGoal — /);
  assert.match(text, /Next — Keep ```` and red on one line \[tasks\.md:1\]\n`````\n$/);
  assert.ok(!text.includes('\u001b'));
  assert.match(text, /reference material/);
});

test('session reports always use the nearest valid project or the exact directory requested', (t) => {
  const { dir, nested, record, command, check, note, run, handoff } = workspace(t);
  record();
  mkdirSync(join(nested, '.git'));
  for (const action of ['check', 'handoff']) {
    assert.match(command(['session', action], 1), /No project found/);
    command(['session', action, '--dir', dir]);
  }
  run(['project', 'init', '--no-interactive'], 0, nested);
  assert.equal(check(2).ready, false);
  note('context', '## Goal\nParent secret');
  assert.doesNotMatch(handoff(), /Parent secret|flashcards|caldera/);
  rmSync(join(nested, '.lxbrain', 'tasks.md'));
  for (const action of ['check', 'handoff']) {
    assert.match(command(['session', action], 1), /Incomplete workspace/);
  }
});

test('new guides prefer cited facts, allow a fallback and never embed the current notes', (t) => {
  const { record, root, command } = workspace(t);
  record();
  for (const [agent, file] of [
    ['codex', 'AGENTS.md'],
    ['claude', 'CLAUDE.md'],
    ['gemini', 'GEMINI.md'],
  ]) {
    const preview = command(['agent', 'init', agent, '--dry-run']);
    assert.match(preview, /lxbrain resume[\s\S]+lxbrain context show/);
    assert.doesNotMatch(preview, /--with-global|session close|volcans|caldera|flashcards/);
    command(['agent', 'init', agent]);
    assert.equal(readFileSync(join(root, file), 'utf8'), preview);
  }
});

test('0.x guides remain recognized, the benchmark stays fixed and human edits are preserved', (t) => {
  const { run } = workspace(t);
  for (const agent of ['codex', 'claude', 'gemini']) {
    const { directory } = JSON.parse(run(['eval', 'prepare', agent, 'updated', '--json']));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const status = () =>
      JSON.parse(run(['agent', 'status', agent, '--json'], 0, directory)).guides[0];
    const info = status();
    assert.equal(info.status, 'installed');
    const file = join(directory, info.file);
    const original = readFileSync(file, 'utf8');
    assert.match(original, /lxbrain context show/);
    assert.doesNotMatch(original, /lxbrain resume/);
    assert.match(run(['agent', 'init', agent], 0, directory), /No files changed/);
    assert.equal(readFileSync(file, 'utf8'), original);
    writeFileSync(file, original + 'Keep this edit.\n');
    assert.equal(status().status, 'custom');
    run(['agent', 'init', agent], 1, directory);
    assert.equal(readFileSync(file, 'utf8'), original + 'Keep this edit.\n');
  }
});

test('read-only session commands reject write flags, personal sources and stray arguments', (t) => {
  const { command, record, read } = workspace(t);
  record();
  const before = read('tasks');
  for (const action of ['check', 'handoff']) {
    for (const flags of [
      ['--with-global'],
      ['--only', 'tasks'],
      ['--next', 'Wrong', '--yes'],
      ['--dry-run'],
      ['extra'],
      ['-i'],
      ['--format', 'json'],
    ]) {
      command(['session', action, ...flags], 1);
    }
  }
  command(['session', 'handoff', '--json'], 1);
  assert.equal(read('tasks'), before);
});
