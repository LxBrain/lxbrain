import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { platform } from 'node:process';
import test from 'node:test';
import { URL } from 'node:url';
import { setup } from '../workspace.js';

const ollama = ['--provider', 'ollama', '--model', 'example:1b'];
const studio = ['--provider', 'lmstudio', '--model', 'org/local-model'];

function fixture(t) {
  const mock = new URL('../fixtures/local-chat.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', mock.href]);
  const root = join(home, 'real project');
  mkdirSync(root);
  run(['project', 'init', '--no-interactive'], 0, root);
  run(['task', 'add', 'private-task'], 0, root);
  run(['init', '--no-interactive']);
  run(['memory', 'add', 'private-memory']);
  // A read of the real preferences would fail.
  writeFileSync(join(home, '.lxbrain', 'config.json'), 'broken-config');
  const log = join(root, 'requests.jsonl');
  function calls() {
    return existsSync(log)
      ? readFileSync(log, 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];
  }
  function evaluate(args, status = 0, input) {
    return run(['eval', ...args], status, root, input);
  }
  function prepare(agent, scenario) {
    const data = JSON.parse(evaluate(['prepare', agent, scenario, '--json']));
    t.after(() => rmSync(data.directory, { recursive: true, force: true }));
    assert.equal(data.agent, agent);
    assert.equal(data.scenario, scenario);
    assert.notEqual(data.directory, root);
    return data;
  }
  return { evaluate, calls, root, home, run, prepare };
}

test('resume finds all four cited facts in the initial and updated fictional projects', (t) => {
  const { prepare, run, calls } = fixture(t);
  for (const [scenario, task, line] of [
    ['full', 'Print 7 ivory samples', 6],
    ['updated', 'Check batch NEFLE-82 with Nora', 7],
  ]) {
    const { directory } = prepare('codex', scenario);
    const result = run(['resume'], 0, directory);
    assert.equal(
      result,
      [
        'Goal — Deliver 43 notebooks to Dune Hall [context.md:5]',
        'Decision — Use ORME-27 in A6 [decisions.md:3]',
        'Reason — Pockets are 11 cm wide [decisions.md:4]',
        `Next — ${task} [tasks.md:${line}]\n`,
      ].join('\n'),
    );
  }
  assert.deepEqual(calls(), []);
});

test('evaluation previews are offline, isolated and use the exact five independent chat requests', (t) => {
  const { root, home, evaluate, calls, run } = fixture(t);
  const before = run(['project', 'show', '--with-global'], 0, root);
  const preview = JSON.parse(evaluate(['run', ...ollama, '--dry-run']));
  assert.deepEqual(calls(), []);
  assert.equal(preview.benchmark, 'saffron-v1');
  assert.equal(preview.version, 1);
  assert.deepEqual(
    preview.requests.map((r) => r.scenario),
    ['none', 'manual', 'full', 'compact', 'updated'],
  );
  const [none, manual, full, compact, updated] = preview.requests;
  const text = (request) => request.body.messages[1].content;
  assert.equal(none.noteBytes, 0);
  assert.doesNotMatch(text(none), /notebooks|ORME|ivory|NEFLE|\.md/);
  assert.match(text(manual), /\[brief\.md\]/);
  assert.doesNotMatch(text(manual), /\[decisions\.md\]/);
  for (const request of [manual, full, compact]) {
    assert.match(text(request), /43 notebooks[\s\S]*ORME-27[\s\S]*11 cm[\s\S]*\[ \] Print 7/);
    assert.doesNotMatch(text(request), /NEFLE/);
  }
  assert.match(text(full), /\[x\] Reserve/);
  assert.doesNotMatch(text(compact), /Reserve/);
  assert.ok(compact.noteBytes < full.noteBytes);
  assert.match(text(updated), /\[x\] Print 7[\s\S]*\[ \] Check batch NEFLE-82/);
  for (const item of preview.requests) {
    assert.equal(item.url, 'http://127.0.0.1:11434/api/chat');
    assert.equal(item.body.messages.length, 2);
    assert.equal(item.body.options.num_predict, 384);
    assert.ok(text(item).endsWith(text(none)));
  }
  const report = JSON.parse(evaluate(['run', ...ollama, '--json']));
  assert.equal(report.model, 'example:1b');
  assert.equal(report.question, text(none));
  assert.equal(report.results.length, 5);
  assert.ok(report.results.every((r) => r.answer === 'Sample answer.' && r.review === 5));
  const requests = calls();
  assert.equal(requests.length, 10);
  for (const [i, request] of preview.requests.entries()) {
    assert.equal(requests[2 * i].path, '/api/show');
    assert.deepEqual(requests[2 * i].body, { model: 'example:1b' });
    assert.equal(requests[2 * i + 1].path, '/api/chat');
    assert.deepEqual(requests[2 * i + 1].body, request.body);
  }
  const output = JSON.stringify({ preview, requests, report });
  assert.doesNotMatch(output, /private-task|private-memory|broken-config/);
  assert.ok(!output.includes(home));
  assert.equal(run(['project', 'show', '--with-global'], 0, root), before);
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'requests.jsonl']);
});

test('LM Studio uses language model checks and a readable table without raw responses', (t) => {
  const { evaluate, calls } = fixture(t);
  const output = evaluate(['run', ...studio]);
  assert.match(output, /lmstudio \/ org\/local-model/);
  assert.match(output, /Quotes\s+Facts\s+Sources/);
  assert.match(output, /none\s+-\s+-\s+-\s+0\/5[\s\S]*compact[\s\S]*updated/);
  assert.doesNotMatch(output, /LM Studio answer/);
  const requests = calls();
  assert.equal(requests.length, 10);
  for (let i = 0; i < requests.length; i += 2) {
    assert.equal(requests[i].path, '/api/v1/models');
    assert.equal(requests[i + 1].path, '/v1/chat/completions');
    assert.equal(requests[i + 1].body.temperature, 0);
    assert.equal(requests[i + 1].body.max_tokens, 384);
  }
});

test('a truncated reply is discarded without losing independent results', (t) => {
  const { evaluate, calls } = fixture(t);
  const args = ['run', '--provider', 'ollama', '--model', 'limited'];
  const output = evaluate([...args, '--json']);
  const { results } = JSON.parse(output);
  assert.deepEqual(results[0], { scenario: 'none', noteBytes: 0, status: 'limit' });
  assert.ok(results.slice(1).every((item) => item.status === 'complete'));
  assert.doesNotMatch(output, /untrusted partial answer/);
  assert.equal(calls().length, 10);
  assert.match(evaluate(args), /none\s+limit[\s\S]*unscored/);
});

test('invalid inputs never start an evaluation or fall back to a real workspace', (t) => {
  const { evaluate, calls, root } = fixture(t);
  for (const args of [
    [],
    ['run'],
    ['run', '--model', 'example'],
    ['run', '--provider', 'ollama'],
    ['run', ...ollama, '--dir', root],
    ['run', ...ollama, '--with-global'],
    ['run', ...ollama, '--only', 'context'],
    ['run', ...ollama, '--compact'],
    ['run', ...ollama, '--model', 'other'],
    ['run', ...ollama, '--interactive'],
    ['run', '--provider', 'ollama', '--model', 'test-cloud:latest'],
    ['prepare', 'codex', 'compact'],
    ['prepare', '__proto__', 'manual'],
    ['prepare', 'codex', 'full', '--dry-run'],
    ['prepare', 'claude', 'full', ...ollama],
    ['score', 'codex', 'unknown'],
    ['score', 'gemini', 'full', '--why', 'unused'],
  ])
    evaluate(args, 1);
  assert.deepEqual(calls(), []);
  assert.deepEqual(readdirSync(root), ['.lxbrain']);
  evaluate(['run', '--provider', 'ollama', '--model', 'forwarded'], 1);
  assert.deepEqual(
    calls().map((c) => c.path),
    ['/api/show'],
  );
  assert.doesNotMatch(
    evaluate(['run', '--provider', 'ollama', '--model', 'error', '--json'], 1),
    /private-error-body/,
  );
  assert.equal(calls().length, 3);
});

test('agent preparation creates fresh controls, real guides and an updated task in separate directories', (t) => {
  const { prepare, root, calls, run, evaluate } = fixture(t);
  const none = prepare('codex', 'none');
  assert.deepEqual(readdirSync(none.directory), []);
  const full = prepare('codex', 'full');
  const updated = prepare('codex', 'updated');
  assert.equal(full.question, none.question);
  assert.equal(full.question, updated.question);
  assert.notEqual(full.directory, updated.directory);
  assert.deepEqual(readdirSync(full.directory).sort(), ['.lxbrain', 'AGENTS.md']);
  assert.match(readFileSync(join(full.directory, 'AGENTS.md'), 'utf8'), /lxbrain context show/);
  const read = (dir, file) => readFileSync(join(dir, '.lxbrain', file), 'utf8');
  for (const name of ['context.md', 'decisions.md']) {
    assert.equal(read(full.directory, name), read(updated.directory, name));
  }
  assert.match(read(full.directory, 'tasks.md'), /\[ \] Print 7/);
  assert.match(read(updated.directory, 'tasks.md'), /\[x\] Print 7[\s\S]*\[ \] Check batch/);
  const requests = JSON.parse(evaluate(['run', ...ollama, '--dry-run'])).requests;
  for (const [i, directory] of [
    [2, full.directory],
    [3, full.directory],
    [4, updated.directory],
  ]) {
    const args = ['chat', full.question, ...ollama, '--dry-run'];
    if (i === 3) args.push('--compact');
    const preview = JSON.parse(run(args, 0, directory)).body;
    assert.equal(preview.options.num_predict, undefined);
    preview.options.num_predict = 384;
    assert.deepEqual(preview, requests[i].body);
  }
  for (const [agent, name] of [
    ['claude', 'CLAUDE.md'],
    ['generic', 'AGENTS.md'],
    ['gemini', 'GEMINI.md'],
  ]) {
    const { directory } = prepare(agent, 'manual');
    assert.deepEqual(readdirSync(directory), [name]);
    assert.match(
      readFileSync(join(directory, name), 'utf8'),
      /43 notebooks[\s\S]*ORME-27[\s\S]*Print 7/,
    );
    if (platform !== 'win32') {
      assert.equal(statSync(directory).mode & 0o077, 0);
      assert.equal(statSync(join(directory, name)).mode & 0o077, 0);
    }
  }
  assert.deepEqual(readdirSync(root), ['.lxbrain']);
  assert.deepEqual(calls(), []);
});

test('agent scoring is bounded, offline and never echoes piped answers', (t) => {
  const { evaluate, calls } = fixture(t);
  const args = ['score', 'claude', 'manual'];
  const answer =
    'goal | Deliver 43 notebooks to Dune Hall | CLAUDE.md\nbudget | unknown | -\nPrivate extra line';
  const json = evaluate([...args, '--json'], 0, answer);
  const { agent, result } = JSON.parse(json);
  assert.equal(agent, 'claude');
  assert.equal(result.matches, 1);
  assert.equal(result.citations, 1);
  assert.equal(result.extraLines, 1);
  const text = evaluate(args, 0, answer);
  assert.match(text, /goal\s+match/);
  assert.doesNotMatch(text + json, /Private extra line/);
  assert.match(evaluate(args, 1, '  '), /empty/);
  assert.match(evaluate(args, 1, 'é'.repeat(530000)), /1 MiB/);
  assert.deepEqual(calls(), []);
});
