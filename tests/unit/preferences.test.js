import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parsePreferences, readPreferences, savePreferences } from '../../dist/preferences.js';
import { temporaryDirectory } from '../workspace.js';

const defaults = { version: 1, agents: ['codex'], localModels: { ollama: null } };

test('only known assistant, model and configuration fields are accepted', () => {
  assert.throws(() => parsePreferences('{'), /Invalid JSON/);
  for (const change of [
    { version: 2 },
    { agents: 'claude' },
    { agents: ['constructor'] },
    { agents: ['__proto__'] },
    { localModels: [] },
    { localModels: { other: 'test' } },
    { localModels: { ollama: '-x' } },
    { localModels: { lmstudio: 'host model' } },
    { language: 'French' },
  ])
    assert.throws(
      () => parsePreferences(JSON.stringify({ ...defaults, ...change })),
      /unsupported/,
    );
  assert.deepEqual(
    parsePreferences(JSON.stringify({ ...defaults, agents: ['codex', 'codex'] })),
    defaults,
  );
});

test('saving preferences preserves concurrent edits and removes the temporary file', (t) => {
  const dir = temporaryDirectory(t);
  const path = join(dir, 'config.json');
  savePreferences(dir, defaults);
  const snapshot = readPreferences(dir);
  const edit = '{"version":1,"agents":[],"localModels":{}}\n';
  writeFileSync(path, edit);
  assert.throws(() => savePreferences(dir, defaults, snapshot.raw), /changed during setup/);
  assert.throws(() => savePreferences(dir, defaults), { code: 'EEXIST' });
  assert.equal(readFileSync(path, 'utf8'), edit);
  assert.deepEqual(readdirSync(dir), ['config.json']);
});
