import assert from 'node:assert/strict';
import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { platform } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { appendReviewed } from '../../dist/storage.js';
import { setup } from '../workspace.js';

const both = ['--decision', 'Use A6', '--why', 'Fits a pocket', '--next', 'Print samples'];

function project(t) {
  const mock = new URL('../fixtures/local-chat.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', mock.href]);
  const root = join(home, 'fictional project');
  const dir = join(root, '.lxbrain');
  const nested = join(root, 'src');
  mkdirSync(nested, { recursive: true });
  run(['project', 'init', '--no-interactive'], 0, root);
  const close = (args = [], status = 0, input) =>
    run(['session', 'close', ...args], status, nested, input);
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  const snapshot = () =>
    readdirSync(dir)
      .sort()
      .map((file) => [file, read(file)]);
  const resume = () => JSON.parse(run(['resume', '--json'], 0, nested));
  return { home, run, root, dir, nested, close, read, snapshot, resume };
}

test('explicit previews are private, offline and never write project or personal files', (t) => {
  const { home, run, root, nested, close, snapshot } = project(t);
  run(['init']);
  run(['memory', 'add', 'Personal secret']);
  run(['decision', 'add', 'Project secret', '--why', 'Old reason'], 0, root);
  writeFileSync(join(home, '.lxbrain', 'config.json'), 'invalid config');
  const before = snapshot();
  const output = close([...both, '--dry-run']);
  assert.match(output, /Append to decisions\.md\n- .* — Use A6\n {2}- \*\*Why\*\* Fits a pocket/);
  assert.match(output, /Append to tasks\.md\n- \[ \] Print samples/);
  assert.doesNotMatch(output, /secret|Old reason|invalid config/);
  assert.ok(!output.includes(home));
  assert.deepEqual(snapshot(), before);
  assert.equal(existsSync(join(nested, 'requests.jsonl')), false);
  assert.match(run(['memory', 'show']), /Personal secret/);
});

test('one confirmed close appends compatible notes and a new process finds both citations', (t) => {
  const { close, dir, read, resume } = project(t);
  writeFileSync(join(dir, 'decisions.md'), '# History\r\n\r\nManually edited.');
  writeFileSync(join(dir, 'tasks.md'), '# Todo\r\n\r\n- [X] Done');
  const before = read('context.md');
  const output = close([...both, '--yes']);
  assert.doesNotMatch(output, /Use A6|Fits a pocket|Print samples/);
  assert.match(
    read('decisions.md'),
    /^# History\r\n\r\nManually edited\.\r\n- \d{4}-.*Z — Use A6\r\n {2}- \*\*Why\*\* Fits a pocket\r\n$/,
  );
  assert.equal(read('tasks.md'), '# Todo\r\n\r\n- [X] Done\r\n- [ ] Print samples\r\n');
  assert.equal(read('context.md'), before);
  const result = resume();
  assert.equal(result.goal, null);
  assert.deepEqual(result.decision, {
    text: 'Use A6',
    file: 'decisions.md',
    startLine: 4,
    endLine: 4,
  });
  assert.equal(result.reason.text, 'Fits a pocket');
  assert.equal(result.next.text, 'Print samples');
  assert.equal(result.next.startLine, 4);
});

test('guided close confirms only the requested entries and preserves task order', (t) => {
  const { close, read, resume } = project(t);
  const saved = close(['-i'], 0, 'Use cards\nRecall by topic\nRead chapter 2\nyes\n');
  assert.match(saved, /Save these project notes\?/);
  const first = read('decisions.md');
  assert.match(close(['-i'], 0, '\nStudy maps\ny\n'), /earlier task remains first at tasks\.md:3/);
  assert.equal(read('decisions.md'), first);
  assert.equal(resume().next.text, 'Read chapter 2');
  const tasks = read('tasks.md');
  assert.match(tasks, /Study maps/);
  close(['--interactive'], 0, 'Use examples\nKeep it concrete\n\ny\n');
  assert.equal(read('tasks.md'), tasks);
  assert.equal(resume().reason.text, 'Keep it concrete');
});

test('cancellation, EOF, blank answers and interactive previews never append', (t) => {
  const { close, snapshot } = project(t);
  const before = snapshot();
  assert.match(close(['-i'], 0, 'Choice\nReason\nAction\nmaybe\nn\n'), /Cancelled/);
  assert.match(close(['-i', ...both], 0, '\n'), /Cancelled/);
  assert.match(close(['-i'], 0, '\n\n'), /No entries/);
  assert.match(close(['-i'], 1, 'Choice\nReason\nAction\n'), /before confirmation/);
  assert.match(close(['-i', '--dry-run'], 0, 'Choice\nReason\nAction\ny\n'), /Preview only/);
  assert.deepEqual(snapshot(), before);
});

test('scripted writes require explicit entries, paired reasons and unambiguous consent', (t) => {
  const { close, nested, run, snapshot } = project(t);
  const before = snapshot();
  for (const args of [
    [],
    both,
    ['--yes'],
    ['--next', 'Task'],
    ['--why', 'Only', '--yes'],
    ['--decision', 'Alone', '--next', 'Task', '--yes'],
    [...both, '--yes', '--dry-run'],
    [...both, '-i', '--yes'],
    [...both, '--yes', '--with-global'],
    [...both, '--yes', 'extra'],
    [...both, '--next', 'More', '--yes'],
    [...both, '--why', 'Duplicate', '--yes'],
    [...both, '--decision', 'Duplicate', '--yes'],
    ['--next', '  ', '--yes'],
    ['--next', 'Actions\n- [ ] Extra', '--yes'],
    ['--next', '\u001b[0m', '--dry-run'],
    ['--decision', 'Choice', '--why', ' \t', '--yes'],
    ['--next', 'Task', '--json'],
  ])
    close(args, 1);
  for (const args of [
    ['task', 'add', 'no', '--yes'],
    ['resume', '--next', 'no'],
    ['init', '--decision', 'no'],
    ['session', 'open'],
  ]) {
    run(args, 1, nested);
  }
  assert.deepEqual(snapshot(), before);
});

test('an unfinished example or missing second file prevents either entry being saved', (t) => {
  const { dir, close, read } = project(t);
  const old = read('decisions.md');
  writeFileSync(join(dir, 'tasks.md'), '~~~markdown\n- [ ] Example\n');
  assert.match(close([...both, '--yes'], 1), /code fence/);
  assert.equal(read('decisions.md'), old);
  writeFileSync(join(dir, 'tasks.md'), '~~~markdown\n- [ ] Example\n~~~');
  assert.doesNotMatch(close([...both, '--dry-run']), /earlier/);
  renameSync(join(dir, 'tasks.md'), join(dir, 'saved.md'));
  close([...both, '--yes'], 1);
  assert.equal(read('decisions.md'), old);
});

test('a concurrent edit to the second target aborts before the first append', (t) => {
  const { dir, read } = project(t);
  const original = read('decisions.md');
  const changes = [
    { file: 'decisions.md', original, addition: '\n- Session entry\n' },
    { file: 'tasks.md', original: read('tasks.md'), addition: '\n- [ ] Session task\n' },
  ];
  writeFileSync(join(dir, 'tasks.md'), 'Another editor');
  assert.throws(() => appendReviewed(dir, changes), /tasks\.md changed during review/);
  assert.equal(read('decisions.md'), original);
  assert.equal(read('tasks.md'), 'Another editor');
});

test(
  'symbolic and hard links cannot redirect a session write',
  { skip: platform === 'win32' },
  (t) => {
    const { dir, home, close, read } = project(t);
    const original = read('decisions.md');
    const file = join(dir, 'tasks.md');
    const other = join(home, 'other.md');
    renameSync(file, other);
    symlinkSync(other, file);
    close([...both, '--yes'], 1);
    renameSync(file, join(dir, 'saved-link'));
    linkSync(other, file);
    assert.match(close([...both, '--yes'], 1), /hard links/);
    assert.equal(read('decisions.md'), original);
    assert.equal(readFileSync(other, 'utf8'), '# Next actions\n');
  },
);

test('close respects project boundaries and accepts a deliberate custom location', (t) => {
  const { nested, home, snapshot, close, run } = project(t);
  const before = snapshot();
  mkdirSync(join(nested, '.git'));
  assert.match(close([...both, '--yes'], 1), /No project found/);
  const custom = ['--dir', join(home, 'custom')];
  run(['project', 'init', ...custom]);
  close([...both, ...custom, '--yes']);
  assert.match(run(['resume', ...custom]), /Use A6/);
  assert.deepEqual(snapshot(), before);
});
