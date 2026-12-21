#!/usr/bin/env node
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { agentStatus, initializeAgent, instructions, isAgent } from './agents.js';
import { chat } from './chat.js';
import { inspectContext, readContext } from './context.js';
import { detectionReport } from './detection.js';
import { evaluate } from './evaluation.js';
import { onboard } from './onboarding.js';
import { formatPreferences, readPreferences } from './preferences.js';
import { checkSession, resume, sessionHandoff } from './resume.js';
import { closeSession } from './session.js';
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
  init                Set up personal memory and optional agent preferences
  configure           Review or change agent and local model preferences
  config show         Show saved preferences as JSON
  profile show        Print the profile
  memory show         Print the memory
  memory add <text>   Append one timestamped entry (quote multi-word text)

Project workspace (nearest .lxbrain, stopping at a Git root):
  project init        Create project notes and optionally install agent guides
  project show        Print project files (add --with-global for personal files)
  decision add <text> --why <reason>
                      Record a decision and its rationale
  decision show       Print decisions.md
  task add <text>     Append an unchecked next action
  task show           Print tasks.md

Session handoff:
  session close       Review and append a decision with its reason or a task
    --decision <text> Pair with --why <reason>
    --next <text>     Append a task after earlier open actions
    --yes             Save explicit entries without a prompt (preview with --dry-run)
  resume              Read goal, last decision, reason and next task with lines
  session check       Check for missing or ambiguous facts without printing notes
                      Exit 0 for complete, 2 for gaps, 1 for errors. Supports --json
  session handoff     Print just the four cited facts and instructions for an agent
  context inspect     List selected files, UTF-8 bytes and omitted item counts
  context show        Print a handoff with source labels (Markdown by default)
    --only <sources>  Select context,decisions,tasks or personal profile,memory
    --compact         Keep the last 3 decisions and first 3 open tasks
    --max-bytes <n>   Stop before export or chat if selected notes exceed n bytes
    --json            Output JSON for resume, context or agent status
    --format <type>   Choose markdown or json
  agent detect        Find CLIs on PATH (add --models to query loopback services)
  agent status [id]   Check local project guides without starting any agent
  agent init <agent>  Install a project guide without replacing custom rules
                      generic, codex, cursor, copilot, opencode → AGENTS.md
                      claude → CLAUDE.md, gemini → GEMINI.md

Local chat:
  chat [question]     Ask a quoted question or start a conversation in a terminal
                      /sources shows notes, /clear resets history, /exit quits
    --provider <id>   Select ollama or lmstudio
    --model <id>      Override the saved model for this session
    --dry-run         Preview a question and selected notes offline
  Chat also accepts --only, --compact, --max-bytes, --dir and --with-global.

Evaluation (fictional notes only, add --json for details):
  eval run --provider <id> --model <id>
                      Compare five local requests, or preview with --dry-run
  eval prepare <agent> <case>
                      Create a fresh temporary directory and show the question
  eval score <agent> <case>
                      Check an answer from standard input offline
  Agent cases are none, manual, full and updated.

Options:
  --dir <path>        Use this exact workspace directory for the command
  --with-global       Allow personal notes in project show, context or chat
  --dry-run           Preview a session, guide, local chat or evaluation
  -i, --interactive   Force guided setup, session review or chat with piped input
  --no-interactive    Skip prompts on init or project init
  --models            List model IDs from local Ollama and LM Studio servers
  -h, --help          Show this help
  -v, --version       Show the installed version

New workspaces use guided setup in a terminal outside CI.
Saving requires confirmation. Scripts create only the Markdown templates.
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

function byteLimit(values: string[] | undefined): number | undefined {
  if (!values) return undefined;
  const [raw] = values;
  if (
    values.length !== 1 ||
    !raw ||
    !/^[1-9]\d*$/.test(raw) ||
    !Number.isSafeInteger(Number(raw))
  ) {
    throw new Error('Specify --max-bytes once with a positive whole number of bytes.');
  }
  return Number(raw);
}

async function run(args: string[]): Promise<string> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      dir: { type: 'string', multiple: true },
      why: { type: 'string', multiple: true },
      decision: { type: 'string', multiple: true },
      next: { type: 'string', multiple: true },
      yes: { type: 'boolean' },
      'with-global': { type: 'boolean' },
      only: { type: 'string', multiple: true },
      'max-bytes': { type: 'string', multiple: true },
      format: { type: 'string', multiple: true },
      compact: { type: 'boolean' },
      json: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      interactive: { type: 'boolean', short: 'i' },
      'no-interactive': { type: 'boolean' },
      models: { type: 'boolean' },
      provider: { type: 'string', multiple: true },
      model: { type: 'string', multiple: true },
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
  if (command === 'session' && (action === 'check' || action === 'handoff')) {
    const allowed = action === 'check' ? ['dir', 'json'] : ['dir'];
    if (positionals.length !== 2 || Object.keys(values).some((key) => !allowed.includes(key))) {
      throw new Error('Usage: lxbrain session check [--json] | lxbrain session handoff');
    }
    const { directory } = projectLocation(option);
    if (action === 'handoff') return sessionHandoff(directory);
    const result = checkSession(directory, !!values.json);
    if (!result.ready) process.exitCode = 2;
    return result.output;
  }
  if (command === 'session' && action === 'close') {
    const allowed = ['dir', 'decision', 'why', 'next', 'yes', 'dry-run', 'interactive'];
    if (positionals.length !== 2 || Object.keys(values).some((key) => !allowed.includes(key))) {
      throw new Error(
        'Usage: lxbrain session close [--decision <text> --why <reason>] [--next <task>] [--dry-run | --yes]',
      );
    }
    if ((values.decision?.length ?? 0) > 1 || (values.next?.length ?? 0) > 1) {
      throw new Error('Specify --decision and --next at most once.');
    }
    return closeSession(projectLocation(option).directory, {
      decision: values.decision?.[0],
      why,
      next: values.next?.[0],
      interactive: !!values.interactive,
      dryRun: !!values['dry-run'],
      yes: !!values.yes,
    });
  }
  if (values.decision || values.next || values.yes) {
    throw new Error('Use --decision, --next and --yes only with "session close".');
  }
  const chatting = command === 'chat' && positionals.length <= 2;
  const inspect = command === 'context' && action === 'inspect' && positionals.length === 2;
  const context = (command === 'context' && show) || inspect;
  if ((values.provider?.length ?? 0) > 1 || (values.model?.length ?? 0) > 1) {
    throw new Error('Specify --provider and --model at most once.');
  }
  if (command === 'eval') {
    if (
      Object.keys(values).some((key) => !['provider', 'model', 'json', 'dry-run'].includes(key))
    ) {
      throw new Error('Evaluation uses fictional notes only. Run "lxbrain --help" for options.');
    }
    return evaluate(
      positionals.slice(1),
      values.provider?.[0],
      values.model?.[0],
      !!values['dry-run'],
      !!values.json,
    );
  }
  if (command === 'resume' || (command === 'agent' && action === 'status')) {
    if (Object.keys(values).some((key) => key !== 'dir' && key !== 'json')) {
      throw new Error('Only --dir and --json are available for this command.');
    }
    if (command === 'resume') {
      if (positionals.length !== 1) throw new Error('Usage: lxbrain resume [--json]');
      return resume(projectLocation(option).directory, !!values.json);
    }
    if (positionals.length > 3 || (entry !== undefined && !isAgent(entry))) {
      throw new Error(
        'Usage: lxbrain agent status [generic|codex|claude|cursor|copilot|opencode|gemini] [--json]',
      );
    }
    return agentStatus(projectLocation(option).directory, entry, !!values.json);
  }
  if (values['max-bytes'] && !chatting && !(context && show)) {
    throw new Error('Use --max-bytes only with "context show" or "chat".');
  }
  const selection = {
    compact: !!values.compact,
    only: values.only?.[0],
    maxBytes: byteLimit(values['max-bytes']),
  };
  if ((values.provider || values.model) && !chatting)
    throw new Error('Use --provider and --model only with "chat" or "eval run".');
  if ((values.only || values.compact) && !context && !chatting) {
    throw new Error(
      'Use --only and --compact only with "context show", "context inspect" or "chat".',
    );
  }
  if ((values.format && !(context && show)) || (values.json && !context))
    throw new Error('Unsupported output format. Run "lxbrain --help" for options.');
  if (values.only && values.only.length > 1)
    throw new Error('Specify --only once with a comma-separated list.');
  if (values.format && (values.format.length > 1 || values.json)) {
    throw new Error('Specify a single output format with --format or --json.');
  }
  const format = values.format?.[0] ?? (values.json ? 'json' : 'markdown');
  if (format !== 'markdown' && format !== 'json')
    throw new Error('Choose --format markdown or --format json.');
  if (withGlobal && !(chatting || context || (show && command === 'project'))) {
    throw new Error(
      'Use --with-global only with "project show", "context show", "context inspect" or "chat".',
    );
  }
  if (values['dry-run'] && !chatting && !(command === 'agent' && action === 'init')) {
    throw new Error('Use --dry-run only with "agent init", "chat" or "eval run".');
  }
  if (why !== undefined && !(command === 'decision' && add)) {
    throw new Error('Use --why only with "decision add".');
  }

  const personalInit = command === 'init' && positionals.length === 1;
  const projectInit = command === 'project' && action === 'init' && positionals.length === 2;
  const detect = command === 'agent' && action === 'detect' && positionals.length === 2;
  if (values.models && !detect) throw new Error('Use --models only with "agent detect".');
  if (values.interactive && values['no-interactive'])
    throw new Error('Choose one interactive mode.');
  if (chatting) {
    if (values['no-interactive'] || (values.interactive && action !== undefined)) {
      throw new Error('Use "chat" for a conversation or "chat <question>" for a single reply.');
    }
    if (
      action === undefined &&
      (values['dry-run'] || (!values.interactive && !process.stdin.isTTY))
    ) {
      throw new Error(
        'Provide a quoted question. For multiple input lines use "chat -i" without --dry-run.',
      );
    }
    const { directory, globalDirectory } = projectLocation(option);
    return chat(directory, globalDirectory, action, {
      provider: values.provider?.[0],
      model: values.model?.[0],
      ...selection,
      withGlobal: !!withGlobal,
      dryRun: !!values['dry-run'],
    });
  }
  if ((values.interactive || values['no-interactive']) && !personalInit && !projectInit) {
    throw new Error('Interactive options require "init" or "project init".');
  }
  if (detect) {
    if (option !== undefined) throw new Error('"agent detect" does not use a workspace.');
    return detectionReport(!!values.models);
  }
  const guided =
    values.interactive ||
    (!values['no-interactive'] && !process.env.CI && process.stdin.isTTY && process.stdout.isTTY);
  if (projectInit) {
    const { directory, globalDirectory } = projectLocation(option, true);
    if (guided) return onboard(directory, globalDirectory, 'project', !!values.interactive);
    return initializationMessage(directory, initializeProject(directory));
  }

  if (command === 'agent') {
    if (action !== 'init' || positionals.length !== 3 || entry === undefined || !isAgent(entry)) {
      throw new Error(
        'Usage: lxbrain agent init <generic|codex|claude|cursor|copilot|opencode|gemini> [--dry-run]',
      );
    }
    const { directory } = projectLocation(option);
    if (values['dry-run']) return instructions;
    const { path, created } = initializeAgent(directory, entry);
    return initializationMessage(path, created);
  }
  if ((show && command === 'project') || context) {
    const { directory, globalDirectory } = projectLocation(option);
    const personal = withGlobal ? globalDirectory : undefined;
    if (command === 'project') return readProject(directory, personal);
    if (inspect) return inspectContext(directory, personal, selection, !!values.json);
    return readContext(directory, personal, { format, ...selection });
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
  if (personalInit) {
    if (guided) return onboard(directory, directory, 'personal', !!values.interactive);
    return initializationMessage(directory, initialize(directory));
  }
  if (command === 'configure' && positionals.length === 1)
    return onboard(directory, directory, 'configure', true);
  if (command === 'config' && show) {
    const settings = readPreferences(directory);
    if (!settings)
      throw new Error('No preferences yet. Use "lxbrain init --interactive" to set them up.');
    return formatPreferences(settings.value);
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
  process.stdout.write(await run(process.argv.slice(2)));
} catch (error) {
  const message = error instanceof Error ? error.message : 'Unexpected error';
  process.stderr.write(`lxbrain: ${message}\n`);
  process.exitCode = 1;
}
