import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { entryText, resolveDirectory } from './core.js';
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

export function decisionEntry(decision: string, why: string, now = new Date()): string {
  const choice = entryText(decision, 'A decision');
  const reason = entryText(why, 'The reason', '    ');
  return `\n- ${now.toISOString()} — ${choice}\n  - **Why** ${reason}\n`;
}

export function taskEntry(text: string): string {
  return `\n- [ ] ${entryText(text, 'A task')}\n`;
}

export function addDecision(
  directory: string,
  decision: string,
  why: string,
  now = new Date(),
): void {
  appendText(directory, 'decisions.md', decisionEntry(decision, why, now));
}

export function addTask(directory: string, text: string): void {
  appendText(directory, 'tasks.md', taskEntry(text));
}

export function readProjectFile(directory: string, kind: 'task' | 'decision'): string {
  return readText(directory, kind === 'task' ? 'tasks.md' : 'decisions.md');
}

// Only these files can be handed to an assistant. Keep this order for every format.
const sources = [
  { id: 'context', scope: 'project' },
  { id: 'decisions', scope: 'project' },
  { id: 'tasks', scope: 'project' },
  { id: 'profile', scope: 'global' },
  { id: 'memory', scope: 'global' },
] as const;

export interface MemorySource {
  scope: 'project' | 'global';
  file: `${(typeof sources)[number]['id']}.md`;
  content: string;
}

export function sourceLabel({ scope, file }: Pick<MemorySource, 'scope' | 'file'>): string {
  return (scope === 'project' ? 'Project' : 'Global') + ' / ' + file;
}

export function readSources(
  directory: string,
  globalDirectory?: string,
  only?: string,
): MemorySource[] {
  const selected = only?.split(',').map((name) => name.trim());
  if (selected?.some((name) => !sources.some(({ id }) => name === id))) {
    throw new Error(
      'Use --only with a comma-separated list of context, decisions, tasks, profile or memory.',
    );
  }
  const requested = sources.filter(({ id, scope }) =>
    selected ? selected.includes(id) : scope === 'project' || globalDirectory !== undefined,
  );
  const files = requested.map(({ id, scope }) => {
    const file = `${id}.md` as const;
    const dir = scope === 'global' ? globalDirectory : directory;
    if (dir === undefined) throw new Error('Personal sources require --with-global.');
    return { scope, file, dir };
  });
  return files.map(({ scope, file, dir }) => ({ scope, file, content: readText(dir, file) }));
}

export function readProject(directory: string, globalDirectory?: string): string {
  return readSources(directory, globalDirectory)
    .map((source) => `--- ${sourceLabel(source)} ---\n${source.content}`)
    .join('\n');
}
