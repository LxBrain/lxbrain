import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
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
import { URL } from 'node:url';
import { setup } from '../workspace.js';

function project(t) {
  const mock = new URL('../fixtures/local-chat.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', mock.href]);
  const root = join(home, 'project');
  const dir = join(root, '.lxbrain');
  const nested = join(root, 'src');
  mkdirSync(nested, { recursive: true });
  run(['project', 'init', '--no-interactive'], 0, root);
  const cli = (args, status = 0) => run(args, status, nested);
  const json = (...args) => JSON.parse(cli([...args, '--json']));
  const note = (file, content) => writeFileSync(join(dir, file + '.md'), content);
  return { root, dir, nested, home, run, cli, json, note };
}

test('resume cites fresh project entries and their wrapped text by inclusive line number', (t) => {
  const { cli, json, note, run, dir, nested } = project(t);
  run(['init']);
  run(['memory', 'add', 'Never export this']);
  assert.deepEqual(json('resume'), {
    version: 1,
    goal: null,
    decision: null,
    reason: null,
    next: null,
  });
  note(
    'context',
    '# Demo\r\n\r\n## Goal\r\n\r\nDeliver labels\r\nthis week.\r\n\r\nMore prose.\r\n',
  );
  cli(['decision', 'add', 'Use labels\nin A6', '--why', 'Fits the pockets\nin all coats']);
  cli(['task', 'add', 'Print 🎨\nblue labels']);
  cli(['task', 'add', 'Send packages']);
  const before = cli(['project', 'show']);
  const result = json('resume');
  assert.deepEqual(result, {
    version: 1,
    goal: { text: 'Deliver labels\nthis week.', file: 'context.md', startLine: 5, endLine: 6 },
    decision: { text: 'Use labels\nin A6', file: 'decisions.md', startLine: 3, endLine: 4 },
    reason: {
      text: 'Fits the pockets\nin all coats',
      file: 'decisions.md',
      startLine: 5,
      endLine: 6,
    },
    next: { text: 'Print 🎨\nblue labels', file: 'tasks.md', startLine: 3, endLine: 4 },
  });
  assert.equal(
    cli(['resume']),
    [
      'Goal — Deliver labels this week. [context.md:5-6]',
      'Decision — Use labels in A6 [decisions.md:3-4]',
      'Reason — Fits the pockets in all coats [decisions.md:5-6]',
      'Next — Print 🎨 blue labels [tasks.md:3-4]\n',
    ].join('\n'),
  );
  assert.deepEqual(JSON.parse(run(['resume', '--dir', dir, '--json'])), result);
  assert.equal(cli(['project', 'show']), before);
  note('tasks', '- [X] Done\n- [ ] Send packages\n');
  assert.equal(json('resume').next.text, 'Send packages');
  assert.equal(existsSync(join(nested, 'requests.jsonl')), false);
});

test('resume skips fenced examples, completed parents and nested checkboxes', (t) => {
  const { note, json, cli } = project(t);
  note(
    'context',
    '~~~md\n## Goal\nsample\n~~~\n## Objectif\nRamener le livre\n## Contraintes\nTomorrow',
  );
  note(
    'decisions',
    '- Old\n  - **Why** Old reason\n2. Papier\n  - Motif — Lisible\n  - Child\n    - **Why** Child reason\n```\n- Sample\n```',
  );
  note(
    'tasks',
    '````\n```\n- [ ] Sample\n````\n* [X] Done\n  - [ ] Child\n4) [ ] \u001b[31mVerify\u001b[0m\n  - [ ] Part',
  );
  const result = json('resume');
  assert.equal(result.goal.text, 'Ramener le livre');
  assert.equal(result.decision.text, 'Papier');
  assert.equal(result.reason.text, 'Lisible');
  assert.equal(result.next.startLine, 7);
  assert.match(cli(['resume']), /Next — Verify \[tasks\.md:7\]/);
});

test('resume leaves absent or ambiguous facts unknown and keeps the reason with its decision', (t) => {
  const { note, json, cli } = project(t);
  note('context', '## Goal\nOne\n## Objectif\nTwo\n');
  note(
    'decisions',
    '- Old\n  - **Why** Expired\n- Current\n  - Child\n    - **Why** Child reason\n',
  );
  note('tasks', '- [x] Done\n');
  assert.equal(
    cli(['resume']),
    'Goal — unknown\nDecision — Current [decisions.md:3]\nReason — unknown\nNext — unknown\n',
  );
  note('decisions', '- New\n  - **Why** A\n  - **Why** B\n');
  assert.equal(json('resume').reason, null);
  note('decisions', '- New\n  - **Why** -15% waste\n');
  assert.equal(json('resume').reason.text, '-15% waste');
});

test('inspection measures the exact selected Markdown without disclosing note contents', (t) => {
  const { cli, json, note, run, home } = project(t);
  run(['init']);
  run(['memory', 'add', 'Private']);
  note(
    'tasks',
    '# Test\r\n- [x] Secret\r\n- [ ] Café ☕\r\n- [ ] Review\r\n- [ ] Pack\r\n- [ ] Ship\r\n',
  );
  const selection = ['--only', 'tasks,decisions,tasks', '--compact'];
  const report = json('context', 'inspect', ...selection);
  const { sources } = json('context', 'show', ...selection);
  const expected = sources.map(({ scope, file, content, omittedItems }) => ({
    scope,
    file,
    bytes: Buffer.byteLength(content),
    omittedItems,
  }));
  const total = expected.reduce((sum, row) => sum + row.bytes, 0);
  assert.deepEqual(report, { version: 1, compact: true, totalBytes: total, sources: expected });
  assert.equal(report.sources[1].omittedItems, 2);
  assert.ok(report.sources[1].bytes > sources[1].content.length);
  const display = cli(['context', 'inspect', ...selection]);
  assert.match(display, /Project \/ tasks\.md.*2 omitted/);
  assert.doesNotMatch(display, /Café|Review|Secret|Private/);
  assert.ok(!display.includes(home));
  assert.equal(json('context', 'inspect').sources.length, 3);
  assert.match(cli(['context', 'inspect', '--only', 'memory'], 1), /--with-global/);
  const personal = json('context', 'inspect', '--only', 'memory', '--with-global');
  assert.equal(personal.totalBytes, Buffer.byteLength(run(['memory', 'show'])));
  assert.equal(personal.sources[0].scope, 'global');
  assert.doesNotMatch(JSON.stringify(personal), /Private/);
  assert.deepEqual(
    json('context', 'show', ...selection, '--max-bytes', String(total)).sources,
    sources,
  );
  assert.match(
    cli(['context', 'show', ...selection, '--json', '--max-bytes', String(total - 1)], 1),
    /byte limit/,
  );
});

test('note limits stop exports, previews and live chat before even the model check', (t) => {
  const { cli, json, nested, note } = project(t);
  note('tasks', '- [x] Previous task\n- [ ] Déployer\n');
  const options = ['--only', 'tasks', '--compact'];
  const { totalBytes } = json('context', 'inspect', ...options);
  const chat = ['chat', 'Next?', '--provider', 'ollama', '--model', 'example:1b'];
  const log = join(nested, 'requests.jsonl');
  for (const command of [['context', 'show'], chat, [...chat, '--dry-run']]) {
    const error = cli([...command, ...options, '--max-bytes', String(totalBytes - 1)], 1);
    assert.match(error, /Selected notes use/);
    assert.doesNotMatch(error, /Déployer/);
  }
  assert.equal(existsSync(log), false);
  const budget = ['--max-bytes', String(totalBytes)];
  cli([...chat, '--only', 'tasks', ...budget], 1);
  assert.equal(existsSync(log), false);
  assert.match(cli([...chat, ...options, ...budget]), /Sample answer/);
  const requests = readFileSync(log, 'utf8');
  assert.match(requests, /Déployer/);
  assert.doesNotMatch(requests, /Previous task/);
});

test('agent status checks all shared targets and detects conflicts without installing anything', (t) => {
  const { root, cli, json } = project(t);
  const status = (id) => json('agent', 'status', id).guides[0];
  const before = readdirSync(root);
  const fresh = json('agent', 'status');
  assert.equal(fresh.version, 1);
  assert.equal(fresh.guides.length, 7);
  assert.ok(fresh.guides.every((g) => g.status === 'missing'));
  assert.deepEqual(readdirSync(root), before);
  cli(['agent', 'init', 'codex']);
  const path = join(root, 'AGENTS.md');
  const crlf = readFileSync(path, 'utf8').replaceAll('\n', '\r\n');
  writeFileSync(path, crlf);
  assert.equal(json('agent', 'status').guides.filter((g) => g.status === 'installed').length, 5);
  assert.deepEqual(status('cursor'), { agent: 'cursor', file: 'AGENTS.md', status: 'installed' });
  assert.equal(readFileSync(path, 'utf8'), crlf);
  writeFileSync(path, 'Secret custom rules');
  assert.equal(status('codex').status, 'custom');
  assert.equal(status('claude').conflict, 'AGENTS.md');
  writeFileSync(join(root, 'AGENTS.override.md'), 'Secret override');
  assert.deepEqual(status('codex'), {
    agent: 'codex',
    file: 'AGENTS.md',
    status: 'blocked',
    conflict: 'AGENTS.override.md',
  });
  const display = cli(['agent', 'status']);
  assert.match(display, /blocked \(AGENTS\.override\.md\)/);
  assert.doesNotMatch(display, /Secret/);
  assert.ok(!display.includes(root));
  assert.equal(readFileSync(path, 'utf8'), 'Secret custom rules');
});

test('guide inspection and installation agree on Claude and OpenCode precedence', (t) => {
  const { root, json, cli } = project(t);
  mkdirSync(join(root, '.claude'));
  writeFileSync(join(root, '.claude', 'CLAUDE.md'), 'Custom');
  assert.equal(json('agent', 'status', 'claude').guides[0].conflict, '.claude/CLAUDE.md');
  cli(['agent', 'init', 'claude'], 1);
  writeFileSync(join(root, 'CLAUDE.md'), 'Custom');
  const { guides } = json('agent', 'status', 'opencode');
  assert.deepEqual(guides, [
    { agent: 'opencode', file: 'AGENTS.md', status: 'blocked', conflict: 'CLAUDE.md' },
  ]);
  cli(['agent', 'init', 'opencode'], 1);
  assert.equal(existsSync(join(root, 'AGENTS.md')), false);
});

test('unreadable guide targets never count as installed', { skip: platform === 'win32' }, (t) => {
  const { home, root, json, cli } = project(t);
  const other = join(home, 'other.md');
  writeFileSync(other, cli(['agent', 'init', 'gemini', '--dry-run']));
  symlinkSync(other, join(root, 'GEMINI.md'));
  symlinkSync(home, join(root, '.claude'));
  const { guides } = json('agent', 'status');
  assert.deepEqual(
    guides.filter((g) => g.status === 'unavailable').map((g) => g.agent),
    ['claude', 'gemini'],
  );
  assert.equal(guides[0].status, 'missing');
  assert.match(cli(['agent', 'init', 'claude'], 1), /symbolic link/);
});

test('review commands reject unrelated flags, ambiguous limits and extra arguments', (t) => {
  const { cli, dir, nested } = project(t);
  for (const value of ['0', '01', '-1', '1.5', '2e3', '9007199254740992', '']) {
    cli(['context', 'show', '--max-bytes=' + value], 1);
  }
  for (const args of [
    ['context', 'show', '--max-bytes', '8', '--max-bytes', '9'],
    ['context', 'inspect', '--max-bytes', '100'],
    ['context', 'inspect', '--format', 'json'],
    ['context', 'inspect', 'extra'],
    ['agent', 'status', 'unknown'],
    ['agent', 'status', 'codex', 'extra'],
    ['agent', 'status', '--dry-run'],
    ['resume', 'extra'],
    ['resume', '--with-global'],
    ['resume', '--only', 'tasks'],
    ['task', 'add', 'Wrong', '--max-bytes', '33'],
  ])
    cli(args, 1);
  assert.equal(cli(['task', 'show']), '# Next actions\n');
  mkdirSync(join(nested, '.git'));
  for (const args of [['resume'], ['agent', 'status'], ['context', 'inspect']]) {
    assert.match(cli(args, 1), /No project found/);
    cli([...args, '--dir', dir]);
  }
});
