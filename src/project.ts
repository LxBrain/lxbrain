import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { entryText, readMemory, readProfile, resolveDirectory } from './core.js';
import {
  appendText,
  initializeFiles,
  pathExists,
  readText,
  requireFiles,
  sameDirectory,
} from './storage.js';
import { projectTemplates } from './templates.js';

function findProject(start: string): string {
  let root = resolve(start);
  while (root !== homedir() && root !== dirname(root)) {
    const candidate = join(root, '.lxbrain');
    if (pathExists(candidate)) return candidate;
    // Both a checkout and a linked worktree mark a repository boundary.
    if (pathExists(join(root, '.git'))) break;
    root = dirname(root);
  }
  throw new Error('No project found. Run "lxbrain project init" at the project root.');
}

export function resolveProjectDirectory(
  cwd: string,
  globalDirectory: string,
  option: string | undefined,
  initializing = false,
): string {
  let directory: string;
  if (option !== undefined) directory = resolveDirectory(option);
  else if (initializing) directory = resolve(cwd, '.lxbrain');
  else directory = findProject(cwd);

  if (sameDirectory(directory, globalDirectory) || sameDirectory(directory, resolveDirectory())) {
    throw new Error('Choose a project directory separate from your personal workspace.');
  }
  if (!initializing) requireFiles(directory, Object.keys(projectTemplates));
  return directory;
}

export function initializeProject(directory: string): boolean {
  return initializeFiles(directory, projectTemplates);
}

export function addDecision(
  directory: string,
  decision: string,
  why: string,
  now = new Date(),
): void {
  const choice = entryText(decision, 'A decision');
  const reason = entryText(why, 'The reason', '    ');
  appendText(
    directory,
    'decisions.md',
    `\n- ${now.toISOString()} — ${choice}\n  - **Why** ${reason}\n`,
  );
}

export function addTask(directory: string, text: string): void {
  appendText(directory, 'tasks.md', `\n- [ ] ${entryText(text, 'A task')}\n`);
}

export function readProjectFile(directory: string, kind: 'task' | 'decision'): string {
  return readText(directory, kind === 'task' ? 'tasks.md' : 'decisions.md');
}

export interface MemorySource {
  label: string;
  content: string;
}

export function readSources(directory: string, globalDirectory?: string): MemorySource[] {
  const sources = Object.keys(projectTemplates).map((name) => ({
    label: `Project / ${name}`,
    content: readText(directory, name),
  }));
  if (globalDirectory !== undefined) {
    sources.push(
      { label: 'Global / profile.md', content: readProfile(globalDirectory) },
      { label: 'Global / memory.md', content: readMemory(globalDirectory) },
    );
  }
  return sources;
}

export function readProject(directory: string, globalDirectory?: string): string {
  return readSources(directory, globalDirectory)
    .map(({ label, content }) => `--- ${label} ---\n${content}`)
    .join('\n');
}
