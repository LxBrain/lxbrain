import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { setup } from '../workspace.js';

function example(t) {
  const { home, run } = setup(t);
  const root = join(home, 'Project A');
  const dir = join(root, '.lxbrain');
  const personal = join(home, '.lxbrain');
  const nested = join(root, 'src');
  mkdirSync(nested, { recursive: true });
  run(['project', 'init'], 0, root);
  const context = '# Goal\r\nA small project 🌍\r\n```js\r\nexample()\r\n```';
  writeFileSync(join(dir, 'context.md'), context);
  writeFileSync(
    join(dir, 'decisions.md'),
    '# Decisions\n- Archive\n  - **Why** first\n- Beta\n- Gamma\n- Delta\n  - **Why** last\n',
  );
  writeFileSync(
    join(dir, 'tasks.md'),
    '# Next\n- [x] Old task\n- [ ] Current\n- [ ] Two\n- [ ] Three\n- [ ] Later\n',
  );
  function show(...args) {
    return run(['context', 'show', ...args], 0, nested);
  }
  function json(...args) {
    return JSON.parse(show('--json', ...args));
  }
  return { home, root, dir, personal, nested, run, context, show, json };
}

test('the default Markdown export stays complete and the JSON schema preserves source text', (t) => {
  const { dir, home, show, json } = example(t);
  const markdown = show();
  assert.equal(show('--format', 'markdown'), markdown);
  assert.match(markdown, /````markdown/);
  assert.match(markdown, /Archive[\s\S]*Old task[\s\S]*Later/);
  const output = show('--json');
  assert.equal(output, show('--format=json'));
  assert.equal(output, show('--json'));
  assert.ok(!output.includes(home));
  assert.deepEqual(json(), {
    version: 1,
    compact: false,
    sources: ['context.md', 'decisions.md', 'tasks.md'].map((file) => ({
      scope: 'project',
      file,
      content: readFileSync(join(dir, file), 'utf8'),
      omittedItems: 0,
    })),
  });
});

test('selection excludes other sources and uses stable file order in both formats', (t) => {
  const { show, json } = example(t);
  const selected = 'tasks, decisions,tasks';
  const markdown = show('--only', selected);
  assert.doesNotMatch(markdown, /context\.md|small project|Global \//);
  assert.match(markdown, /decisions\.md[\s\S]*Archive[\s\S]*tasks\.md[\s\S]*Later/);
  assert.deepEqual(
    json('--only', selected).sources.map((s) => s.file),
    ['decisions.md', 'tasks.md'],
  );
  assert.equal(show('--only=tasks'), show('--only', 'tasks', '--with-global'));
});

test('compact Markdown and JSON contain the same excerpts and leave the workspace intact', (t) => {
  const { show, json, context } = example(t);
  const before = show();
  const markdown = show('--compact');
  const output = json('--compact');
  assert.equal(output.compact, true);
  assert.deepEqual(
    output.sources.map((s) => s.omittedItems),
    [0, 1, 2],
  );
  assert.equal(output.sources[0].content, context);
  for (const source of output.sources) assert.ok(markdown.includes(source.content));
  assert.match(markdown, /decisions\.md \(1 item omitted\)/);
  assert.match(markdown, /tasks\.md \(2 items omitted\)/);
  assert.match(markdown, /Delta[\s\S]*\*\*Why\*\* last[\s\S]*Current/);
  assert.doesNotMatch(markdown, /Archive|Old task|Later/);
  assert.equal(show(), before);
  assert.deepEqual(json('--compact', '--only', 'tasks').sources, [output.sources[2]]);
});

test('personal sources need explicit permission and unselected files are never read', (t) => {
  const { run, nested, personal, show, json } = example(t);
  mkdirSync(personal);
  writeFileSync(join(personal, 'profile.md'), 'Personal example');
  writeFileSync(join(personal, 'config.json'), 'hidden-settings');
  for (const name of ['profile', 'tasks,memory', 'profile,memory']) {
    assert.match(run(['context', 'show', '--json', '--only', name], 1, nested), /--with-global/);
  }
  const picked = json('--compact', '--only', 'tasks,profile', '--with-global');
  assert.deepEqual(
    picked.sources.map((s) => s.file),
    ['tasks.md', 'profile.md'],
  );
  assert.deepEqual(picked.sources[1], {
    scope: 'global',
    file: 'profile.md',
    content: 'Personal example',
    omittedItems: 0,
  });
  run(['context', 'show', '--with-global', '--json'], 1, nested);
  writeFileSync(join(personal, 'memory.md'), 'Private journal\n- [x] example\n');
  const all = show('--json', '--with-global', '--compact');
  assert.match(all, /Personal example[\s\S]*Private journal/);
  assert.doesNotMatch(all, /hidden-settings|config\.json/);
  assert.doesNotMatch(show('--json', '--compact'), /Personal example|Private journal/);
  assert.doesNotMatch(show('--only', 'memory', '--with-global'), /Personal example|Project \//);
});

test('selection respects --dir, nested workspaces and incomplete workspace boundaries', (t) => {
  const { dir, run, nested, show } = example(t);
  const selected = show('--only', 'tasks', '--compact', '--json');
  run(['project', 'init'], 0, nested);
  assert.doesNotMatch(show('--only', 'tasks', '--json'), /Current/);
  assert.equal(show('--dir', dir, '--only', 'tasks', '--compact', '--json'), selected);
  const incomplete = join(nested, 'other');
  mkdirSync(join(incomplete, '.lxbrain'), { recursive: true });
  writeFileSync(join(incomplete, '.lxbrain', 'tasks.md'), '- [ ] Incomplete');
  assert.match(
    run(['context', 'show', '--only', 'tasks', '--json'], 1, incomplete),
    /Incomplete workspace/,
  );
});

test('invalid selectors, conflicting formats and unrelated commands fail without side effects', (t) => {
  const { run, nested, home, show } = example(t);
  const before = show();
  const command = ['context', 'show'];
  for (const item of [
    '',
    ',',
    'tasks,',
    'tasks,,context',
    'unknown',
    '__proto__',
    'config',
    '../memory',
    'tasks.md',
  ]) {
    run([...command, '--only', item, '--with-global', '--json'], 1, nested);
  }
  for (const args of [
    [...command, '--only', 'tasks', '--only', 'decisions'],
    [...command, '--format', 'yaml'],
    [...command, '--format', 'json', '--format', 'markdown'],
    [...command, '--format', 'markdown', '--json'],
    ['project', 'show', '--compact'],
    ['project', 'init', '--json'],
    ['config', 'show', '--json'],
    ['task', 'add', 'Wrong', '--only', 'tasks'],
    ['init', '--format', 'json'],
  ])
    run(args, 1, nested);
  assert.equal(show(), before);
  assert.deepEqual(readdirSync(home), ['Project A']);
});
