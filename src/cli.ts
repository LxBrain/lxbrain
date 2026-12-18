#!/usr/bin/env node
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { addMemory, initialize, readMemory, readProfile, resolveDirectory } from './core.js';

const help = `LxBrain — local Markdown memory for AI agents

Usage: lxbrain [--dir <path>] <command>

Commands:
  init                Create profile.md and memory.md without overwriting data
  profile show        Print the profile
  memory show         Print the memory
  memory add <text>   Append one timestamped entry (quote multi-word text)

Options:
  --dir <path>        Choose a workspace (default: LXBRAIN_HOME or ~/.lxbrain)
  -h, --help          Show this help
  -v, --version       Show the installed version
`;

function run(args: string[]): string {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      dir: { type: 'string', multiple: true },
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
  const directory = resolveDirectory(values.dir?.[0], process.env.LXBRAIN_HOME);
  const [command, action, entry] = positionals;
  if (command === 'init' && positionals.length === 1) {
    return initialize(directory)
      ? `Initialized ${directory}\n`
      : `Already initialized: ${directory}. No files changed.\n`;
  }
  if (positionals.length === 2 && action === 'show') {
    if (command === 'profile') return readProfile(directory);
    if (command === 'memory') return readMemory(directory);
  }
  if (command === 'memory' && action === 'add' && entry !== undefined && positionals.length === 3) {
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
