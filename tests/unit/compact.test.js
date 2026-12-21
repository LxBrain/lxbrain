import assert from 'node:assert/strict';
import test from 'node:test';
import { compactSource } from '../../dist/compact.js';

function compact(file, content) {
  return compactSource({ scope: 'project', file, content });
}

test('recent decisions preserve complete rationales and follow file order', () => {
  const full = [
    '# Decisions',
    '',
    '- 2030 — older by position',
    '  - **Why** old rationale',
    '- Use Markdown',
    '  with continuation',
    '  - **Why** offline',
    '    even on a train',
    '* Second decision',
    '  - Motif — mobilité',
    '+ Last decision',
    '  - **Why** simple',
    '',
    '## Notes',
    'Review annually.',
  ].join('\r\n');
  const result = compact('decisions.md', full);
  assert.equal(result.omittedItems, 1);
  assert.equal(
    result.content,
    [
      '# Decisions',
      '',
      '- Use Markdown',
      '  with continuation',
      '  - **Why** offline',
      '    even on a train',
      '* Second decision',
      '  - Motif — mobilité',
      '+ Last decision',
      '  - **Why** simple',
      '',
      '## Notes',
      'Review annually.',
    ].join('\n'),
  );
});

test('the first open tasks win even with checked, nested and numbered entries', () => {
  const result = compact(
    'tasks.md',
    [
      '# Next',
      '- [x] Done',
      '  completed details',
      '- [ ] First',
      '  first details',
      '  - [ ] child',
      '* [X] Also done',
      '1. [ ] Second',
      '+ [ ] Third',
      '- [ ] Later',
      '  related to later',
      '## Constraints',
      'Offline support.',
    ].join('\n'),
  );
  assert.equal(result.omittedItems, 3);
  assert.equal(
    result.content,
    [
      '# Next',
      '- [ ] First',
      '  first details',
      '  - [ ] child',
      '1. [ ] Second',
      '+ [ ] Third',
      '## Constraints',
      'Offline support.',
    ].join('\n'),
  );
});

test('fenced examples cannot consume slots or break up a decision and its reason', () => {
  const sample = '````md\n- [x] Example\n```\n- [ ] Still an example\n````\n~~~\n- [ ] Sample\n~~~';
  const tasks = compact('tasks.md', sample + '\n- [x] Old\n- [ ] A\n- [ ] B\n- [ ] C\n');
  assert.equal(tasks.content, sample + '\n- [ ] A\n- [ ] B\n- [ ] C');
  assert.equal(tasks.omittedItems, 1);
  const decisions = compact(
    'decisions.md',
    '- Old\n- New\n  ```\n- example\n  ```\n  - **Why** reasons\n- B\n- C',
  );
  assert.equal(decisions.content, '- New\n  ```\n- example\n  ```\n  - **Why** reasons\n- B\n- C');
  assert.equal(decisions.omittedItems, 1);
});

test('untouched sources preserve the original text, including line endings and blank lines', () => {
  for (const [file, content] of [
    ['context.md', '# Goal\r\n- [x] Keep\r\n\r\n'],
    ['tasks.md', 'No list here.\n\nAction pending.'],
    ['decisions.md', '- One\r\n- Two\r\n- Three\r\n'],
    ['tasks.md', ''],
    ['decisions.md', '```md\n- one\n- two\n- three\n- four'],
  ]) {
    assert.deepEqual(compact(file, content), { scope: 'project', file, content, omittedItems: 0 });
  }
});

test('all completed tasks produce no unchecked action and do not invent text', () => {
  const tasks = compact('tasks.md', '- [x] Closed\n- [X] Finished');
  assert.equal(tasks.content, '');
  assert.equal(tasks.omittedItems, 2);
});
