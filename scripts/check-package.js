import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, execPath, platform, stdout } from 'node:process';

const root = join(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const temp = mkdtempSync(join(tmpdir(), 'lxbrain-package-'));

function npm(cwd, args) {
  return execFileSync(execPath, [env.npm_execpath, ...args], { cwd, encoding: 'utf8' });
}

function runCli(args, input) {
  return execFileSync(join(temp, 'node_modules', '.bin', 'lxbrain'), args, {
    cwd: temp,
    input,
    encoding: 'utf8',
    env: { ...env, LXBRAIN_HOME: join(temp, 'test workspace') },
    shell: platform === 'win32',
  });
}

function cli(...args) {
  return runCli(args);
}

try {
  const [archive] = JSON.parse(npm(root, ['pack', '--json', '--pack-destination', temp]));
  assert.equal(archive.id, `lxbrain@${pkg.version}`);
  assert.deepEqual(archive.files.map(({ path }) => path).sort(), [
    'LICENSE',
    'README.md',
    'dist/agents.js',
    'dist/benchmark.js',
    'dist/chat.js',
    'dist/cli.js',
    'dist/compact.js',
    'dist/context.js',
    'dist/core.js',
    'dist/detection.js',
    'dist/evaluation.js',
    'dist/local.js',
    'dist/onboarding.js',
    'dist/preferences.js',
    'dist/project.js',
    'dist/prompts.js',
    'dist/resume.js',
    'dist/session.js',
    'dist/storage.js',
    'dist/templates.js',
    'package.json',
  ]);
  assert.deepEqual(pkg.dependencies ?? {}, {});

  npm(temp, [
    'install',
    '--prefix',
    temp,
    '--no-save',
    '--offline',
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    join(temp, archive.filename),
  ]);
  assert.equal(cli('--version').trim(), pkg.version);
  assert.match(cli('init'), /Initialized/);
  assert.match(cli('profile', 'show'), /^# User Profile/);
  cli('memory', 'add', 'offline-test');
  assert.match(cli('init'), /No files changed/);
  assert.match(cli('memory', 'show'), /offline-test/);
  assert.match(cli('project', 'init'), /Initialized/);
  cli('decision', 'add', 'Markdown', '--why', 'offline-reading');
  cli('task', 'add', 'test-export');
  const resume = JSON.parse(cli('resume', '--json'));
  assert.equal(resume.goal, null);
  assert.equal(resume.decision.text, 'Markdown');
  assert.equal(resume.reason.text, 'offline-reading');
  assert.equal(resume.next.text, 'test-export');
  const selection = JSON.parse(cli('context', 'inspect', '--only', 'tasks', '--json'));
  assert.equal(selection.sources.length, 1);
  assert.equal(selection.sources[0].file, 'tasks.md');
  assert.equal(
    cli('context', 'show', '--only', 'tasks', '--max-bytes', String(selection.totalBytes)),
    cli('context', 'show', '--only', 'tasks'),
  );
  const project = cli('project', 'show');
  assert.match(project, /Markdown[\s\S]*offline-reading[\s\S]*test-export/);
  assert.doesNotMatch(project, /offline-test/);
  assert.match(cli('project', 'show', '--with-global'), /offline-test/);
  const handoff = cli('context', 'show');
  assert.match(handoff, /decisions\.md[\s\S]*offline-reading[\s\S]*tasks\.md[\s\S]*test-export/);
  assert.doesNotMatch(handoff, /offline-test/);
  const config = runCli(['configure'], 'codex,claude,gemini\nollama\nn\nexample:1b\nyes\n');
  assert.match(config, /Preferences saved/);
  assert.equal(JSON.parse(cli('config', 'show')).localModels.ollama, 'example:1b');
  const previewChat = JSON.parse(cli('chat', 'Next?', '--only', 'tasks', '--dry-run'));
  assert.equal(previewChat.url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(previewChat.body.model, 'example:1b');
  assert.match(previewChat.body.messages[1].content, /test-export/);
  assert.doesNotMatch(JSON.stringify(previewChat), /offline-test|offline-reading|config\.json/);
  const evaluation = JSON.parse(
    cli('eval', 'run', '--provider', 'ollama', '--model', 'test-model', '--dry-run'),
  );
  assert.equal(evaluation.requests.length, 5);
  assert.equal(evaluation.requests[0].noteBytes, 0);
  assert.doesNotMatch(JSON.stringify(evaluation), /offline-test|test-export|example:1b/);
  const report = JSON.parse(
    runCli(
      ['eval', 'score', 'codex', 'full', '--json'],
      'decision | Use ORME-27 in A6 | decisions.md\nbudget | unknown | -\n',
    ),
  );
  assert.equal(report.result.citations, 1);
  assert.equal(report.result.unknowns, 1);
  assert.doesNotMatch(cli('context', 'show', '--with-global'), /example:1b/);
  for (const task of ['check-sources', 'check-privacy', 'later-task']) cli('task', 'add', task);
  const compact = cli('context', 'show', '--only', 'tasks', '--compact');
  assert.match(compact, /tasks\.md \(1 item omitted\)[\s\S]*test-export/);
  assert.doesNotMatch(compact, /later-task|offline-test|offline-reading|example:1b/);
  const data = JSON.parse(cli('context', 'show', '--json', '--only', 'tasks', '--compact'));
  assert.equal(data.version, 1);
  assert.equal(data.compact, true);
  assert.equal(data.sources.length, 1);
  assert.equal(data.sources[0].omittedItems, 1);
  assert.ok(compact.includes(data.sources[0].content));
  assert.doesNotMatch(cli('context', 'show', '--format', 'json', '--with-global'), /example:1b/);
  for (const [agent, name] of [
    ['codex', 'AGENTS.md'],
    ['claude', 'CLAUDE.md'],
    ['gemini', 'GEMINI.md'],
  ]) {
    const preview = cli('agent', 'init', agent, '--dry-run');
    assert.match(cli('agent', 'init', agent), /Initialized/);
    assert.equal(readFileSync(join(temp, name), 'utf8'), preview);
    assert.doesNotMatch(preview, /offline-test|offline-reading|test-export/);
  }
  assert.match(cli('agent', 'init', 'generic'), /No files changed/);
  const guides = JSON.parse(cli('agent', 'status', '--json')).guides;
  assert.equal(guides.length, 7);
  assert.ok(guides.every((guide) => guide.status === 'installed'));
  const session = [
    'session',
    'close',
    '--decision',
    'Use A6',
    '--why',
    'Fits a pocket',
    '--next',
    'Check labels',
  ];
  assert.match(cli(...session, '--dry-run'), /Preview only/);
  assert.doesNotMatch(cli('task', 'show'), /Check labels/);
  assert.match(cli(...session, '--yes'), /earlier task/);
  assert.equal(JSON.parse(cli('resume', '--json')).decision.text, 'Use A6');
  assert.match(cli('task', 'show'), /Check labels/);
  writeFileSync(join(temp, '.lxbrain', 'context.md'), '# Project\n\n## Goal\n\nPrint labels\n');
  const check = JSON.parse(cli('session', 'check', '--json'));
  assert.equal(check.ready, true);
  assert.equal(check.fields.length, 4);
  assert.doesNotMatch(JSON.stringify(check), /Print labels|Fits a pocket|offline-test/);
  const brief = cli('session', 'handoff');
  assert.ok(brief.includes(cli('resume')));
  assert.match(brief, /Print labels \[context\.md:5\]/);
  assert.doesNotMatch(brief, /offline-test|offline-reading|Check labels|example:1b/);
  stdout.write(
    `Verified ${archive.id}: ${archive.files.length} files, offline installation and CLI passed.\n`,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
