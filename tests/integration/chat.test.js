import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { URL } from 'node:url';
import { setup } from '../workspace.js';

function example(t) {
  const mock = new URL('../fixtures/local-chat.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', mock.href]);
  const root = join(home, 'A project');
  const dir = join(root, '.lxbrain');
  const globalDir = join(home, '.lxbrain');
  mkdirSync(root);
  run(['project', 'init'], 0, root);
  writeFileSync(join(dir, 'context.md'), '# Goal\n\nCompare trains 🌍\n');
  writeFileSync(join(dir, 'decisions.md'), '# Decisions\n- Choose rail\n  - **Why** lower cost\n');
  writeFileSync(join(dir, 'tasks.md'), '- [x] Expired\n- [ ] Check times\n');
  const path = join(root, 'requests.jsonl');
  function calls() {
    return existsSync(path)
      ? readFileSync(path, 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];
  }
  function ask(args, status = 0, input) {
    return run(['chat', ...args], status, root, input);
  }
  function configure(localModels) {
    mkdirSync(globalDir, { recursive: true });
    writeFileSync(
      join(globalDir, 'config.json'),
      JSON.stringify({ version: 1, agents: ['codex'], localModels }),
    );
    writeFileSync(join(globalDir, 'profile.md'), 'Personal example');
    writeFileSync(join(globalDir, 'memory.md'), 'Private journal');
  }
  return { root, dir, home, run, ask, calls, configure };
}

const target = ['--provider', 'ollama', '--model', 'example:1b'];

test('/sources shows the selected snapshot without contacting the model', (t) => {
  const { ask, calls } = example(t);
  const output = ask([...target, '-i', '--compact', '--only', 'tasks'], 0, '/sources\n/exit\n');
  assert.match(output, /\[tasks\.md\] \(1 omitted\)[\s\S]*Check times/);
  assert.doesNotMatch(output, /Expired|lower cost|Private/);
  assert.deepEqual(calls(), []);
});

test('a preview works offline, reads only the selected notes and matches the actual request', (t) => {
  const { home, root, dir, ask, calls, configure } = example(t);
  configure({ ollama: 'example:1b' });
  const args = ['What next?', '--only', 'tasks', '--compact'];
  const preview = JSON.parse(ask([...args, '--dry-run']));
  assert.equal(preview.url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(preview.body.stream, false);
  assert.equal(preview.body.model, 'example:1b');
  assert.match(JSON.stringify(preview), /Check times/);
  assert.doesNotMatch(
    JSON.stringify(preview),
    /Expired|Choose rail|Compare trains|Personal example|Private journal|codex|config\.json/,
  );
  assert.ok(!JSON.stringify(preview).includes(home));
  assert.deepEqual(calls(), []);
  const before = readdirSync(dir).map((name) => readFileSync(join(dir, name), 'utf8'));
  assert.equal(ask(args), 'Sample answer.\n');
  const [lookup, chat] = calls();
  assert.equal(lookup.path, '/api/show');
  assert.deepEqual(lookup.body, { model: 'example:1b' });
  assert.equal(chat.hostname, '127.0.0.1');
  assert.equal(chat.port, 11434);
  assert.equal(chat.agent, false);
  assert.equal(chat.method, 'POST');
  assert.equal(chat.path, '/api/chat');
  assert.deepEqual(chat.body, preview.body);
  assert.deepEqual(Object.keys(chat.headers).sort(), ['Content-Length', 'Content-Type']);
  assert.deepEqual(
    readdirSync(dir).map((name) => readFileSync(join(dir, name), 'utf8')),
    before,
  );
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'requests.jsonl']);
});

test('LM Studio checks the selected language model and excludes unrequested global files', (t) => {
  const { ask, calls, configure } = example(t);
  configure({ ollama: 'other-provider', lmstudio: 'org/local-model' });
  assert.match(ask(['Question'], 1), /--provider/);
  assert.match(
    ask(['Question', '--provider', 'lmstudio', '--only', 'profile'], 1),
    /--with-global/,
  );
  assert.deepEqual(calls(), []);
  assert.equal(
    ask(['Question', '--provider', 'lmstudio', '--with-global', '--only', 'context,profile']),
    'LM Studio answer.\n',
  );
  const [lookup, chat] = calls();
  assert.equal(lookup.path, '/api/v1/models');
  assert.equal(lookup.method, 'GET');
  assert.equal(lookup.body, undefined);
  assert.equal(chat.port, 1234);
  assert.equal(chat.path, '/v1/chat/completions');
  assert.equal(chat.body.model, 'org/local-model');
  assert.match(JSON.stringify(chat.body), /Compare trains 🌍[\s\S]*Personal example/);
  assert.doesNotMatch(JSON.stringify(chat.body), /Private journal|lower cost|other-provider/);
  assert.match(
    ask(['Question', '--provider', 'lmstudio', '--model', 'embedding'], 1),
    /unavailable/,
  );
  assert.equal(calls().length, 3);
});

test('interactive turns keep session history only, /clear removes it and /exit stops all requests', (t) => {
  const { ask, calls } = example(t);
  const output = ask(
    [...target, '-i', '--only', 'decisions'],
    0,
    'One\nTwo\n/clear\nThree\n/exit\nFour\n',
  );
  assert.equal(output, 'Sample answer.\n'.repeat(3));
  assert.equal(calls().length, 6);
  const turns = calls()
    .filter((call) => call.path === '/api/chat')
    .map((call) => call.body.messages);
  assert.deepEqual(
    turns.map((turn) => turn.length),
    [2, 4, 2],
  );
  assert.deepEqual(turns[1].slice(0, 2), turns[0]);
  assert.deepEqual(turns[1][2], { role: 'assistant', content: 'Sample answer.' });
  assert.equal(turns[1][3].content, 'Two');
  assert.match(JSON.stringify(turns[2]), /lower cost[\s\S]*Three/);
  assert.doesNotMatch(JSON.stringify(turns[2]), /One|Two|Four/);
  ask(['Separate', ...target]);
  assert.doesNotMatch(JSON.stringify(calls().at(-1)), /Three|Sample answer/);
});

test('unsafe, missing and malformed inputs never send a question or read another project', (t) => {
  const { ask, calls, root, run, configure } = example(t);
  configure({ ollama: null });
  const question = 'private-question';
  for (const args of [
    [question],
    [' ', ...target],
    [question, ...target, '--model', 'another'],
    ['one', 'two', ...target],
    [question, ...target, '--provider', 'lmstudio'],
    [question, ...target, '--json'],
    [question, ...target, '--only', 'config'],
    [question, ...target, '--interactive'],
    [...target, '--dry-run'],
    [...target],
    [question, '--model', 'remote:cloud'],
    [question, '--model', 'test-cloud:latest'],
    [question, '--model', '--host=x'],
    [question, '--provider', '__proto__', '--model', 'name'],
  ])
    assert.doesNotMatch(ask(args, 1), /private-question/);
  run(['context', 'show', '--provider', 'ollama'], 1, root);
  run(['project', 'init', '--model', 'foo'], 1, root);
  assert.deepEqual(calls(), []);
  for (const model of ['forwarded', 'embedding', 'redirect', 'offline']) {
    assert.doesNotMatch(
      ask([question, '--model', model], 1),
      /private-error-body|private-question/,
    );
  }
  assert.deepEqual(
    calls().map((c) => c.path),
    Array(4).fill('/api/show'),
  );
  assert.doesNotMatch(JSON.stringify(calls()), /private-question|Choose rail/);
});

test('server errors and malformed answers fail without printing partial or untrusted output', (t) => {
  const { ask, configure } = example(t);
  configure({ ollama: 'example:1b' });
  for (const model of ['error', 'partial', 'broken', 'tool']) {
    const error = ask(['Question', '--model', model], 1);
    assert.doesNotMatch(error, /private-error-body|Sample answer|unrequested/);
    assert.match(error, /HTTP 500|Invalid JSON|complete text answer/);
  }
});
