import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { addDecision, addTask, initializeProject } from '../../dist/project.js';
import { temporaryDirectory } from '../workspace.js';

test('a project has three editable files and repeated init preserves all of them', (t) => {
  const dir = temporaryDirectory(t);
  assert.equal(initializeProject(dir), true);
  const names = ['context.md', 'decisions.md', 'tasks.md'];
  assert.deepEqual(readdirSync(dir).sort(), names);
  for (const name of names) writeFileSync(join(dir, name), `Edited ${name}`);
  assert.equal(initializeProject(dir), false);
  for (const name of names) assert.equal(readFileSync(join(dir, name), 'utf8'), `Edited ${name}`);
});

test('a decision keeps its UTC timestamp and multiline rationale under the same bullet', (t) => {
  const dir = temporaryDirectory(t);
  initializeProject(dir);
  const path = join(dir, 'decisions.md');
  writeFileSync(path, '# Décisions');
  addDecision(
    dir,
    ' Markdown\r\nonly ',
    'Works offline.\nPortable.',
    new Date('2026-01-02T03:04:05Z'),
  );
  assert.equal(
    readFileSync(path, 'utf8'),
    '# Décisions\n- 2026-01-02T03:04:05.000Z — Markdown\n  only\n  - **Why** Works offline.\n    Portable.\n',
  );
});

test('new actions preserve manually checked tasks and append an unchecked Markdown item', (t) => {
  const dir = temporaryDirectory(t);
  initializeProject(dir);
  const path = join(dir, 'tasks.md');
  writeFileSync(path, '- [x] Previous task');
  addTask(dir, '  Test an export\nwith Unicode  ');
  assert.equal(
    readFileSync(path, 'utf8'),
    '- [x] Previous task\n- [ ] Test an export\n  with Unicode\n',
  );
});
