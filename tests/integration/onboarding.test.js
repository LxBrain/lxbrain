import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { URL } from 'node:url';
import { setup } from '../workspace.js';

function answers(...lines) {
  return lines.join('\n') + '\n';
}

function fixture(t) {
  const { home, run } = setup(t);
  const root = join(home, 'My project');
  mkdirSync(root);
  const personal = join(home, '.lxbrain');
  const local = join(root, '.lxbrain');
  const config = join(personal, 'config.json');
  function project(input, status = 0) {
    return run(['project', 'init', '-i'], status, root, input);
  }
  return { home, root, personal, local, config, run, project };
}

test('guided setup keeps profile, tool preferences and project data separate', (t) => {
  const { home, root, config, run, project } = fixture(t);
  const guided = run(
    ['init', '--interactive'],
    0,
    home,
    answers(
      'Zoé',
      'French',
      'Teacher',
      'Prepare exams',
      'Brief answers',
      '1,claude,opencode,gemini,chatgpt,cursor,1',
      'ollama,lmstudio',
      'n',
      'llama3.2:1b-instruct-q4_K_M',
      '-',
      'yes',
    ),
  );
  assert.match(guided, /Preferences saved/);
  assert.match(guided, /ollama run llama3.2:1b-instruct-q4_K_M/);
  assert.doesNotMatch(guided, /lms chat/);
  const profile = run(['profile', 'show']);
  for (const text of ['Zoé', 'French', 'Teacher', 'Prepare exams', 'Brief answers']) {
    assert.ok(profile.includes(text));
  }
  assert.doesNotMatch(profile, /llama3|codex|lmstudio/);
  const settings = run(['config', 'show']);
  assert.deepEqual(JSON.parse(settings), {
    version: 1,
    agents: ['codex', 'claude', 'opencode', 'gemini', 'chatgpt', 'cursor'],
    localModels: { ollama: 'llama3.2:1b-instruct-q4_K_M', lmstudio: null },
  });
  assert.equal(settings, readFileSync(config, 'utf8'));
  if (process.platform !== 'win32') assert.equal(statSync(config).mode & 0o077, 0);
  run(['memory', 'add', 'personal-entry']);
  const summary = project(answers('Draft course notes', '', 'y'));
  assert.doesNotMatch(summary, /chatgpt|personal-entry|llama3|Zoé/);
  assert.equal(summary.match(/Create .*AGENTS\.md/g)?.length, 1);
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md']);
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']) {
    const guide = readFileSync(join(root, name), 'utf8');
    assert.match(guide, /lxbrain context show/);
    assert.doesNotMatch(guide, /Draft course|Zoé|llama3|personal-entry|config\.json/);
  }
  const context = run(['context', 'show'], 0, root);
  assert.match(context, /Draft course notes/);
  assert.doesNotMatch(context, /Zoé|personal-entry|llama3/);
  const global = run(['context', 'show', '--with-global'], 0, root);
  assert.match(global, /Zoé/);
  assert.match(global, /personal-entry/);
  assert.doesNotMatch(global, /config\.json|llama3|lmstudio/);
  assert.match(project(answers('none', 'y')), /Keep existing project notes/);
  assert.equal(run(['context', 'show'], 0, root), context);
  assert.ok(existsSync(join(root, 'AGENTS.md')));
  assert.equal(run(['config', 'show']), settings);
});

test('piped answers remain available after asynchronous model discovery', (t) => {
  const stub = new URL('../fixtures/model-lists.js', import.meta.url);
  const { home, run } = setup(t, undefined, ['--import', stub.href]);
  run(['init']);
  const result = run(
    ['configure'],
    0,
    home,
    answers('none', 'ollama,lmstudio', 'y', '1', '4', '2', 'yes'),
  );
  assert.match(result, /Enter a valid model ID or a number/);
  assert.deepEqual(JSON.parse(run(['config', 'show'])).localModels, {
    ollama: 'example:1b',
    lmstudio: 'publisher/model-b',
  });
  assert.match(run(['configure'], 1, home, answers('', '', 'y')), /cancelled before confirmation/);
});

test('legacy personal workspaces can add and change preferences without editing notes', (t) => {
  const { home, personal, config, run } = fixture(t);
  assert.match(run(['configure'], 1), /lxbrain init/);
  run(['init']);
  assert.match(run(['config', 'show'], 1), /No preferences/);
  writeFileSync(join(personal, 'profile.md'), 'My own profile\n');
  run(['memory', 'add', 'Keep this note']);
  const memory = run(['memory', 'show']);
  assert.match(
    run(['init', '-i'], 0, home, answers('claude', 'none', 'y')),
    /Keeping your existing/,
  );
  const original = readFileSync(config, 'utf8');
  assert.match(run(['init', '-i'], 0, home, ''), /Already configured/);
  assert.match(run(['configure'], 0, home, answers('none', 'none', 'n')), /Cancelled/);
  assert.equal(readFileSync(config, 'utf8'), original);
  const result = run(['configure'], 0, home, answers('', 'lmstudio', 'n', 'org/chat-1b', 'y'));
  assert.match(result, /lms chat org\/chat-1b/);
  assert.deepEqual(JSON.parse(run(['config', 'show'])), {
    version: 1,
    agents: ['claude'],
    localModels: { lmstudio: 'org/chat-1b' },
  });
  assert.equal(run(['profile', 'show']), 'My own profile\n');
  assert.equal(run(['memory', 'show']), memory);
  assert.deepEqual(readdirSync(personal).sort(), ['config.json', 'memory.md', 'profile.md']);
});

test('a project can use fewer guides than the personal defaults or skip them entirely', (t) => {
  const { home, root, run, project } = fixture(t);
  run(['init', '--no-interactive']);
  run(['configure'], 0, home, answers('codex,claude,gemini', 'none', 'yes'));
  project(answers('A project', 'none', 'y'));
  assert.deepEqual(readdirSync(root), ['.lxbrain']);
  project(answers('generic,copilot', 'y'));
  assert.deepEqual(readdirSync(root).sort(), ['.lxbrain', 'AGENTS.md']);
  for (const name of ['generic', 'codex', 'copilot', 'cursor', 'opencode']) {
    assert.match(run(['agent', 'init', name], 0, root), /No files changed/);
  }
  const preview = run(['agent', 'init', 'gemini', '--dry-run'], 0, root);
  assert.equal(existsSync(join(root, 'GEMINI.md')), false);
  run(['agent', 'init', 'gemini'], 0, root);
  assert.equal(readFileSync(join(root, 'GEMINI.md'), 'utf8'), preview);
  assert.equal(existsSync(join(root, 'CLAUDE.md')), false);
});

test('unattended project init never installs guides or asks about preferences', (t) => {
  const { home, root, run } = fixture(t);
  run(['init']);
  run(['configure'], 0, home, answers('codex', 'none', 'y'));
  assert.match(run(['project', 'init'], 0, root), /Initialized/);
  assert.match(run(['project', 'init', '--no-interactive'], 0, root), /No files changed/);
  assert.deepEqual(readdirSync(root), ['.lxbrain']);
});

test('invalid answers are retried and cancelling or running out of input leaves no files', (t) => {
  const { home, root, personal, run, project } = fixture(t);
  const input = answers(
    '',
    '',
    '',
    '',
    '',
    'bogus',
    'other',
    '2',
    'n',
    '--unsafe',
    'chat:3b',
    'maybe',
    '',
  );
  const result = run(['init', '-i'], 0, home, input);
  assert.match(result, /Unknown choice/);
  assert.match(result, /valid model ID/);
  assert.match(result, /Please enter y or n/);
  assert.match(result, /Cancelled/);
  assert.match(run(['init', '-i'], 1, home, 'Name\n'), /cancelled before confirmation/);
  assert.equal(existsSync(personal), false);
  assert.match(project(answers('Draft', 'gemini', 'n')), /Cancelled/);
  assert.match(project(answers('Draft', 'codex'), 1), /cancelled before confirmation/);
  assert.deepEqual(readdirSync(root), []);
});

test('all selected guide conflicts are checked before any project file is created', (t) => {
  const { root, project } = fixture(t);
  writeFileSync(join(root, 'GEMINI.md'), 'Custom rules');
  assert.match(project(answers('Trial', 'codex,gemini', 'y'), 1), /Refusing to overwrite/);
  assert.deepEqual(readdirSync(root), ['GEMINI.md']);
  assert.equal(readFileSync(join(root, 'GEMINI.md'), 'utf8'), 'Custom rules');
  writeFileSync(join(root, 'AGENTS.override.md'), 'Priority rules');
  assert.match(project(answers('Trial', 'generic', 'y'), 1), /takes precedence/);
  assert.deepEqual(readdirSync(root).sort(), ['AGENTS.override.md', 'GEMINI.md']);
});

test('OpenCode setup preserves fallback instructions even when several agents share one guide', (t) => {
  const { root, project, run } = fixture(t);
  const fallback = join(root, 'CLAUDE.md');
  writeFileSync(fallback, 'Project instructions');
  assert.match(project(answers('Trial', 'codex,opencode', 'y'), 1), /precedence over .*CLAUDE\.md/);
  assert.deepEqual(readdirSync(root), ['CLAUDE.md']);
  run(['project', 'init'], 0, root);
  assert.match(run(['agent', 'init', 'opencode'], 1, root), /precedence over .*CLAUDE\.md/);
  assert.equal(readFileSync(fallback, 'utf8'), 'Project instructions');
  assert.equal(existsSync(join(root, 'AGENTS.md')), false);
});

test('a custom project workspace accepts a goal without creating broken guide paths', (t) => {
  const { root, run } = fixture(t);
  const dir = join(root, 'custom notes');
  const result = run(
    ['project', 'init', '--dir', dir, '-i'],
    0,
    root,
    answers('A custom goal', 'y'),
  );
  assert.match(result, /Custom workspace/);
  assert.match(run(['context', 'show', '--dir', dir], 0, root), /A custom goal/);
  assert.deepEqual(readdirSync(root), ['custom notes']);
});

test('corrupt preferences stop setup without exposing their contents or blocking normal reads', (t) => {
  const { home, root, config, run, project } = fixture(t);
  run(['init']);
  writeFileSync(config, '{"password":"private-sample"}');
  const error = run(['configure'], 1, home, '');
  assert.match(error, /unsupported config/);
  assert.doesNotMatch(error, /private-sample/);
  assert.match(project(answers('Trial'), 1), /unsupported config/);
  assert.deepEqual(readdirSync(root), []);
  assert.equal(readFileSync(config, 'utf8'), '{"password":"private-sample"}');
  run(['project', 'init', '--no-interactive'], 0, root);
  assert.doesNotMatch(run(['context', 'show', '--with-global'], 0, root), /private-sample/);
});

test(
  'linked preferences and global agent locations are refused',
  { skip: process.platform === 'win32' },
  (t) => {
    const { home, personal, config, run } = fixture(t);
    run(['init']);
    symlinkSync(join(personal, 'profile.md'), config);
    assert.match(run(['config', 'show'], 1), /symbolic link/);
    assert.match(run(['configure'], 1, home, ''), /symbolic link/);
    const dir = join(home, '.gemini');
    mkdirSync(dir);
    run(['project', 'init'], 0, dir);
    assert.match(run(['agent', 'init', 'gemini'], 1, dir), /global agent configuration/);
    assert.equal(existsSync(join(dir, 'GEMINI.md')), false);
  },
);

test('detection and setup flags are scoped to their commands', (t) => {
  const { home, run } = setup(t);
  const report = run(['agent', 'detect']);
  assert.match(report, /CLI tools on PATH/);
  assert.match(report, /ollama/);
  assert.doesNotMatch(report, / models /);
  for (const args of [
    ['init', '--interactive', '--no-interactive'],
    ['agent', 'detect', '--dir', '.'],
    ['agent', 'detect', '--dry-run'],
    ['agent', 'init', '__proto__'],
    ['memory', 'show', '--models'],
    ['configure', '--no-interactive'],
    ['config', 'show', '-i'],
  ])
    run(args, 1);
  assert.deepEqual(readdirSync(home), []);
});
