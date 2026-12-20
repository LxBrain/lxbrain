#!/usr/bin/env node
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { initializeAgent, instructions } from './agents.js';
import { readContext } from './context.js';
import { addMemory, initialize, readMemory, readProfile, resolveDirectory } from './core.js';
import {
  addDecision,
  addTask,
  initializeProject,
  readProject,
  readProjectFile,
  resolveProjectDirectory,
} from './project.js';

const help = `LxBrain — local Markdown memory for AI agents

Usage: lxbrain [--dir <path>] <command>

Personal workspace (LXBRAIN_HOME or ~/.lxbrain):
  init                Create profile.md and memory.md without overwriting data
  profile show        Print the profile
  memory show         Print the memory
  memory add <text>   Append one timestamped entry (quote multi-word text)

Project workspace (nearest .lxbrain, stopping at a Git root):
  project init        Create context.md, decisions.md and tasks.md here in .lxbrain
  project show        Print project files (add --with-global for personal files)
  decision add <text> --why <reason>
                      Record a decision and its rationale
  decision show       Print decisions.md
  task add <text>     Append an unchecked next action
  task show           Print tasks.md

Session handoff:
  context show        Print a Markdown handoff with source labels
  agent init codex    Create AGENTS.md at the project root
  agent init claude   Create CLAUDE.md at the project root

Options:
  --dir <path>        Use this exact workspace directory for the command
  --with-global       Include personal files in project show or context show
  --dry-run           Preview agent instructions without writing a file
  -h, --help          Show this help
  -v, --version       Show the installed version
`;

function initializationMessage(directory: string, created: boolean): string {
  return created
    ? `Initialized ${directory}\n`
    : `Already initialized: ${directory}. No files changed.\n`;
}

function projectLocation(option: string | undefined, initializing = false) {
  const globalDirectory = resolveDirectory(undefined, process.env.LXBRAIN_HOME);
  const directory = resolveProjectDirectory(process.cwd(), globalDirectory, option, initializing);
  return { directory, globalDirectory };
}

function run(args: string[]): string {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      dir: { type: 'string', multiple: true },
      why: { type: 'string', multiple: true },
      'with-global': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help || args.length === 0) return help;
  if (values.version) {
    const { version } = createRequire(import.meta.url)('../package.json') as { version: string };
    return `${version}\n`;
  }
  if (values.dir && values.dir.length > 1) throw new Error('Specify --dir only once.');
  if (values.why && values.why.length > 1) throw new Error('Specify --why only once.');
  const option = values.dir?.[0];
  const [command, action, entry] = positionals;
  const show = action === 'show' && positionals.length === 2;
  const add = action === 'add' && positionals.length === 3 && entry !== undefined;
  const withGlobal = values['with-global'];
  const why = values.why?.[0];
  if (withGlobal && (!show || (command !== 'project' && command !== 'context'))) {
    throw new Error('Use --with-global only with "project show" or "context show".');
  }
  if (values['dry-run'] && command !== 'agent') {
    throw new Error('Use --dry-run only with "agent init".');
  }
  if (why !== undefined && !(command === 'decision' && add)) {
    throw new Error('Use --why only with "decision add".');
  }

  if (command === 'agent') {
    if (
      action !== 'init' ||
      positionals.length !== 3 ||
      (entry !== 'codex' && entry !== 'claude')
    ) {
      throw new Error('Usage: lxbrain agent init <codex|claude> [--dry-run]');
    }
    const { directory } = projectLocation(option);
    if (values['dry-run']) return instructions;
    const { path, created } = initializeAgent(directory, entry);
    return initializationMessage(path, created);
  }
  if (show && (command === 'project' || command === 'context')) {
    const { directory, globalDirectory } = projectLocation(option);
    const render = command === 'context' ? readContext : readProject;
    return render(directory, withGlobal ? globalDirectory : undefined);
  }
  if (command === 'project' && action === 'init' && positionals.length === 2) {
    const { directory } = projectLocation(option, true);
    return initializationMessage(directory, initializeProject(directory));
  }
  if (command === 'task' || command === 'decision') {
    if (!add && !show) {
      throw new Error('Invalid project arguments. Run "lxbrain --help" for usage.');
    }
    const { directory } = projectLocation(option);
    if (!add) return readProjectFile(directory, command);
    if (command === 'decision') {
      if (why === undefined) throw new Error('A decision requires --why <reason>.');
      addDecision(directory, entry, why);
      return `Decision added to ${directory}\n`;
    }
    addTask(directory, entry);
    return `Task added to ${directory}\n`;
  }

  const directory = resolveDirectory(option, process.env.LXBRAIN_HOME);
  if (command === 'init' && positionals.length === 1) {
    return initializationMessage(directory, initialize(directory));
  }
  if (show) {
    if (command === 'profile') return readProfile(directory);
    if (command === 'memory') return readMemory(directory);
  }
  if (command === 'memory' && add) {
    addMemory(directory, entry);
    return `Memory added to ${directory}\n`;
  }
  throw new Error('Invalid command or arguments. Run "lxbrain --help" for usage.');
}

try {
  process.stdout.write(run(process.argv.slice(2)));
} catch (error) {
  const message = error instanceof Error ? error.message : 'Unexpected error';
  process.stderr.write(`lxbrain: ${message}\n`);
  process.exitCode = 1;
}
