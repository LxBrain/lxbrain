import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { delimiter, join } from 'node:path';
import process from 'node:process';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import {
  detectTools,
  detectionReport,
  discoverModels,
  listModels,
  modelNames,
} from '../../dist/detection.js';
import { temporaryDirectory } from '../workspace.js';

test(
  'PATH detection ignores relative and non-executable files without running tools',
  { skip: process.platform === 'win32' },
  (t) => {
    const root = temporaryDirectory(t);
    const marker = join(root, 'ran');
    const program = '#!/bin/sh\ntouch "' + marker + '"\n';
    for (const name of ['codex', 'cursor-agent', 'lms']) {
      writeFileSync(join(root, name), program, { mode: 0o700 });
    }
    writeFileSync(join(root, 'claude'), program, { mode: 0o600 });
    assert.deepEqual(
      [...detectTools(['', '.', root].join(delimiter))],
      [
        ['codex', 'codex'],
        ['cursor', 'cursor-agent'],
        ['lmstudio', 'lms'],
      ],
    );
    assert.equal(existsSync(marker), false);
    assert.equal(detectTools('').size, 0);
  },
);

test('model lists reject unsafe identifiers, duplicates and explicitly non-chat models', () => {
  assert.deepEqual(
    modelNames('ollama', {
      models: [
        { name: 'my-model:latest' },
        { name: 'my-model:latest' },
        { name: 'embedding', capabilities: ['embedding'] },
        { name: 'llama3.2:1b', capabilities: ['completion', 'tools'] },
        { name: '--help' },
        { name: 'chat\nbad' },
        { name: 'one;echo' },
        null,
        {},
      ],
    }),
    ['llama3.2:1b', 'my-model:latest'],
  );
  assert.deepEqual(
    modelNames('lmstudio', {
      models: [
        { type: 'embedding', key: 'emb' },
        { type: 'llm', key: 'publisher/model-2.5' },
        { type: 'llm', key: 'bad$(example)' },
        { key: 'unknown' },
        { type: 'llm', key: 123 },
      ],
    }),
    ['publisher/model-2.5'],
  );
  for (const invalid of [null, [], { models: 'invalid' }]) {
    assert.throws(() => modelNames('ollama', invalid), /Invalid model list/);
  }
});

// Keep the transport in-process so these tests never depend on installed tools
// or make requests to a developer's real model servers.
function localServer(t, respond) {
  return t.mock.method(http, 'get', (options, callback) => {
    const req = new PassThrough();
    const res = new PassThrough();
    const { statusCode, body } = respond(options);
    res.statusCode = statusCode;
    process.nextTick(() => {
      callback(res);
      res.end(body);
      req.destroy();
    });
    return req;
  });
}

test('model discovery is opt-in and requests only the two loopback lists', async (t) => {
  const get = localServer(t, ({ port }) => ({
    statusCode: 200,
    body: JSON.stringify({
      models: port === 11434 ? [{ name: 'example:1b' }] : [{ type: 'llm', key: 'local/example' }],
    }),
  }));
  await detectionReport(false);
  assert.equal(get.mock.callCount(), 0);
  const report = await detectionReport(true);
  assert.match(report, /Ollama models\s+example:1b/);
  assert.match(report, /LM Studio models\s+local\/example/);
  assert.deepEqual(
    get.mock.calls.map((call) => call.arguments[0]),
    [
      { hostname: '127.0.0.1', port: 11434, path: '/api/tags', agent: false },
      { hostname: '127.0.0.1', port: 1234, path: '/api/v1/models', agent: false },
    ],
  );
});

test('redirects, malformed payloads and oversized responses fail closed', async (t) => {
  const replies = [
    { statusCode: 302, body: '' },
    { statusCode: 200, body: 'invalid' },
    { statusCode: 200, body: 'x'.repeat(1024 * 1024 + 1) },
  ];
  const get = localServer(t, () => replies.shift());
  assert.equal(await discoverModels('ollama'), undefined);
  assert.equal(get.mock.callCount(), 1);
  assert.equal(await discoverModels('lmstudio'), undefined);
  await assert.rejects(listModels('ollama'), /too large/);
  assert.equal(get.mock.callCount(), 3);
});
