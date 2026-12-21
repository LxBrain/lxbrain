import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { assistantText, chooseTarget } from '../../dist/chat.js';
import { localJSON } from '../../dist/local.js';
import { temporaryDirectory } from '../workspace.js';

test('model selection does not guess a provider or rewrite saved choices', (t) => {
  const dir = temporaryDirectory(t);
  const model = 'example:1b';
  assert.throws(() => chooseTarget(dir), /--provider/);
  assert.throws(() => chooseTarget(dir, 'ollama'), /--model/);
  writeFileSync(
    join(dir, 'config.json'),
    JSON.stringify({ version: 1, agents: [], localModels: { ollama: model } }),
  );
  assert.deepEqual(chooseTarget(dir, undefined, 'override'), {
    provider: 'ollama',
    model: 'override',
  });
  assert.deepEqual(chooseTarget(dir), { provider: 'ollama', model });
  assert.throws(() => chooseTarget(dir, 'lmstudio'), /--model/);
  writeFileSync(join(dir, 'config.json'), 'invalid');
  assert.deepEqual(chooseTarget(dir, 'lmstudio', 'studio/model'), {
    provider: 'lmstudio',
    model: 'studio/model',
  });
  assert.throws(() => chooseTarget(dir), /Invalid JSON/);
});

test('only final assistant text is printed and terminal control codes are removed', () => {
  const message = {
    role: 'assistant',
    content: ' \u001b[31m Résumé\u001b[0m\nsecond line\u0007 ',
    thinking: 'private reasoning',
  };
  assert.equal(assistantText('ollama', { message, done: true }), 'Résumé\nsecond line');
  assert.equal(
    assistantText('lmstudio', { choices: [{ message, finish_reason: 'stop' }] }),
    'Résumé\nsecond line',
  );
  for (const payload of [
    null,
    {},
    { done: true, message: { role: 'user', content: 'no' } },
    { done: true, message: { role: 'assistant', content: '  ' } },
    { done: true, message, done_reason: 'length' },
    { done: true, message, error: 'bad' },
  ])
    assert.throws(() => assistantText('ollama', payload), /complete text answer/);
  for (const payload of [
    null,
    {},
    { choices: [] },
    { choices: [{ message, finish_reason: 'length' }] },
    { choices: [{ message, finish_reason: 'tool_calls' }] },
  ]) {
    assert.throws(() => assistantText('lmstudio', payload), /complete text answer/);
  }
});

test('oversized UTF-8 prompts are refused before posting', async (t) => {
  const send = t.mock.method(http, 'request', () => {
    throw new Error('unexpected network');
  });
  await assert.rejects(localJSON('ollama', 'chat', 'é'.repeat(600000)), /request too large/);
  assert.equal(send.mock.callCount(), 0);
});

test('an inference has a deadline and is never retried', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = new PassThrough();
  const send = t.mock.method(http, 'request', () => pending);
  const response = localJSON('lmstudio', 'chat', '{}');
  t.mock.timers.tick(120000);
  await assert.rejects(response, /timed out/);
  assert.equal(send.mock.callCount(), 1);
  assert.ok(pending.destroyed);
});
