import { basename } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';
import { guideFiles, initializeAgent, isAgent, planAgent, type Agent } from './agents.js';
import { detectTools, discoverModels, providers, validModel, type Provider } from './detection.js';
import {
  configFile,
  formatPreferences,
  readPreferences,
  savePreferences,
  type Assistant,
  type Preferences,
} from './preferences.js';
import { initializeFiles, needsInitialization, requireFiles } from './storage.js';
import { profileTemplate, projectContext, projectTemplates, templates } from './templates.js';

const assistants: Record<Assistant, string> = {
  codex: 'Codex',
  claude: 'Claude Code',
  cursor: 'Cursor',
  copilot: 'GitHub Copilot',
  opencode: 'OpenCode',
  gemini: 'Gemini CLI',
  generic: 'Other AGENTS.md tools',
  chatgpt: 'ChatGPT (manual)',
  other: 'Other (manual)',
};

type Ask = (label: string) => Promise<string>;

async function confirm(ask: Ask, label: string): Promise<boolean> {
  for (;;) {
    const answer = (await ask(label + ' [y/N] ')).toLowerCase();
    if (['y', 'yes'].includes(answer)) return true;
    if (['n', 'no', ''].includes(answer)) return false;
    stdout.write('Please enter y or n.\n');
  }
}

async function select<T extends string>(
  ask: Ask,
  label: string,
  choices: Record<T, string>,
  defaults: T[],
): Promise<T[]> {
  const ids = Object.keys(choices) as T[];
  const found = detectTools();
  stdout.write('\n' + label + '\n');
  ids.forEach((id, index) => {
    const hint = found.has(id) ? '  (on PATH)' : '';
    stdout.write(`  ${index + 1}. ${choices[id]}  [${id}]${hint}\n`);
  });
  stdout.write('Enter numbers or IDs separated by commas, or none.\n');
  for (;;) {
    const input = (await ask('Selection [' + (defaults.join(', ') || 'none') + '] ')).toLowerCase();
    if (!input) return defaults;
    if (input === 'none') return [];
    const selected = input
      .split(/[,\s]+/)
      .map((part) => ids.find((id, i) => part === id || part === String(i + 1)));
    if (selected.every((id) => id !== undefined)) return [...new Set(selected)];
    stdout.write('Unknown choice. Select from the list above.\n');
  }
}

async function chooseModels(
  ask: Ask,
  previous: Preferences['localModels'],
): Promise<Preferences['localModels']> {
  const ids = await select(
    ask,
    'Which local model tools do you use?',
    providers,
    Object.keys(previous) as Provider[],
  );
  const models: Preferences['localModels'] = {};
  if (!ids.length) return models;
  const scan = await confirm(
    ask,
    'List models from the selected servers on 127.0.0.1? No notes will be sent.',
  );
  for (const id of ids) {
    const choices = scan ? await discoverModels(id) : [];
    if (!choices)
      stdout.write(`${providers[id]} unavailable. You can enter a model ID manually.\n`);
    else if (scan && !choices.length) stdout.write(`No models listed by ${providers[id]}.\n`);
    choices?.forEach((name, index) => stdout.write(`  ${index + 1}. ${name}\n`));
    const fallback = previous[id] ?? null;
    for (;;) {
      const input = await ask(
        `${providers[id]} model ID${choices?.length ? ' or list number' : ''}, or - to skip [${fallback ?? 'later'}] `,
      );
      if (!input || input === '-') {
        models[id] = input ? null : fallback;
        break;
      }
      const numbered = choices?.length && /^\d+$/.test(input);
      const model = numbered ? choices[Number(input) - 1] : input;
      if (validModel(model)) {
        models[id] = model;
        break;
      }
      stdout.write(
        choices?.length
          ? 'Enter a valid model ID or a number from the list.\n'
          : 'Enter a valid model ID.\n',
      );
    }
  }
  return models;
}

async function profile(ask: Ask): Promise<string> {
  stdout.write('Profile fields are optional. Press Enter to skip any field.\n');
  const name = await ask('Name or alias  ');
  const language = await ask('Preferred language  ');
  const role = await ask('Work, studies or interests  ');
  const goals = await ask('Main goals  ');
  const style = await ask('Preferred response style  ');
  return profileTemplate({ name, language, role, goals, style });
}

async function personal(
  ask: Ask,
  dir: string,
  create: boolean,
  configure: boolean,
): Promise<string> {
  const existing = readPreferences(dir);
  if (existing && create)
    throw new Error('Found config.json without a complete personal workspace.');
  if (existing && !configure)
    return 'Already configured. No files changed. Run "lxbrain configure" to change preferences.';
  stdout.write('LxBrain  /  Personal setup\n' + dir + '\n');
  if (!create) stdout.write('Keeping your existing profile.md and memory.md.\n');
  const notes = create ? await profile(ask) : undefined;
  const agents = await select(
    ask,
    'Which assistants do you use?',
    assistants,
    existing?.value.agents ?? [],
  );
  const localModels = await chooseModels(ask, existing?.value.localModels ?? {});
  const settings: Preferences = { version: 1, agents, localModels };
  const action = existing ? 'Update' : 'Create';
  stdout.write(`\n${action} ${configFile}\n`);
  stdout.write(
    '  Assistants    ' + (agents.map((id) => assistants[id]).join(', ') || 'none') + '\n',
  );
  for (const id of Object.keys(localModels) as Provider[]) {
    stdout.write(`  ${providers[id]}    ${localModels[id] ?? 'choose a model later'}\n`);
  }
  if (notes) stdout.write('Create profile.md and memory.md.\n');
  if (!(await confirm(ask, 'Save personal setup?'))) return 'Cancelled. No files changed.';
  if (notes) {
    const created = initializeFiles(dir, {
      ...templates,
      'profile.md': notes,
      [configFile]: formatPreferences(settings),
    });
    if (!created) return 'Already initialized. No files changed.';
  } else {
    requireFiles(dir, Object.keys(templates));
    savePreferences(dir, settings, existing?.raw);
  }
  const next = ['Preferences saved. Run "lxbrain project init" at a project root.'];
  if (agents.some((id) => !isAgent(id))) {
    next.push(
      'For manual assistants, review "lxbrain context show" and paste it into a new session.',
    );
  }
  if (localModels.ollama || localModels.lmstudio) {
    const preferred = localModels.ollama ? 'ollama' : 'lmstudio';
    next.push('Preview your first local question before sending it.');
    next.push(`  lxbrain chat "What should I do next?" --provider ${preferred} --dry-run`);
    next.push('Remove --dry-run to ask the model. You can also pipe notes to an external CLI.');
    if (localModels.ollama) next.push(`  lxbrain context show | ollama run ${localModels.ollama}`);
    if (localModels.lmstudio)
      next.push(
        `  lxbrain context show | lms chat ${localModels.lmstudio} -p "What should I do next?"`,
      );
  }
  return next.join('\n');
}

async function project(ask: Ask, dir: string, globalDir: string, create: boolean): Promise<string> {
  stdout.write('LxBrain  /  Project setup\n' + dir + '\n');
  const standard = basename(dir) === '.lxbrain';
  const saved = standard ? (readPreferences(globalDir)?.value.agents.filter(isAgent) ?? []) : [];
  const goal = create ? await ask('Project goal (optional)  ') : '';
  const guides = new Map<string, ReturnType<typeof planAgent>>();
  let selected: Agent[] = [];
  if (standard) {
    const options: Record<Agent, string> = { ...guideFiles };
    for (const id of Object.keys(guideFiles) as Agent[]) {
      options[id] = assistants[id] + ' → ' + guideFiles[id];
    }
    selected = await select(
      ask,
      'Which project guides should be installed? Choose none to keep your own rules.',
      options,
      saved,
    );
    for (const id of selected) {
      const planned = planAgent(dir, id);
      if (!guides.has(planned.path)) guides.set(planned.path, planned);
    }
  } else stdout.write('Custom workspace. Guide installation requires a .lxbrain folder.\n');
  stdout.write(
    create
      ? '\nCreate context.md, decisions.md and tasks.md.\n'
      : '\nKeep existing project notes.\n',
  );
  for (const guide of guides.values())
    stdout.write((guide.existing ? 'Keep ' : 'Create ') + guide.path + '\n');
  if (!(await confirm(ask, 'Apply project setup?'))) return 'Cancelled. No files changed.';
  // Recheck every selection after the user has reviewed the plan, including
  // agents with different precedence rules that share a single file.
  for (const id of selected) planAgent(dir, id);
  if (create) {
    initializeFiles(dir, { ...projectTemplates, 'context.md': projectContext(goal) });
  }
  requireFiles(dir, Object.keys(projectTemplates));
  for (const guide of guides.values()) initializeAgent(dir, guide.agent);
  const command = standard ? 'lxbrain context show' : 'lxbrain context show --dir <path>';
  return `Project ready. Run "${command}" to review the handoff.`;
}

export async function onboard(
  dir: string,
  globalDir: string,
  mode: 'personal' | 'configure' | 'project',
  force: boolean,
): Promise<string> {
  const isProject = mode === 'project';
  const create = needsInitialization(dir, isProject ? projectTemplates : templates);
  if (!create && !force) {
    const next = isProject ? 'project init --interactive' : 'configure';
    return `Already initialized: ${dir}. No files changed. Run "lxbrain ${next}" to review setup.\n`;
  }
  if (mode === 'configure' && create)
    throw new Error('Run "lxbrain init" before configuring preferences.');

  // A single iterator keeps pasted lines in order, even while a lookup is pending.
  const terminal = !!(stdin.isTTY && stdout.isTTY);
  const lines = createInterface({ input: stdin, output: stdout, crlfDelay: Infinity, terminal });
  const iterator = lines[Symbol.asyncIterator]();
  let closed = false;
  lines.on('close', () => {
    closed = true;
  });
  lines.on('SIGINT', () => lines.close());
  const ask: Ask = async (label) => {
    const cancelled = 'Setup cancelled before confirmation. No files changed.';
    if (terminal) {
      if (closed) throw new Error(cancelled);
      lines.setPrompt(label);
      lines.prompt();
    } else {
      // The pipe may already be closed while the iterator still has answers.
      stdout.write(label + '\n');
    }
    const line = await iterator.next();
    if (line.done) throw new Error(cancelled);
    const answer = line.value.trim();
    if (/\p{Cc}/u.test(answer)) throw new Error('Control characters are not allowed.');
    return answer;
  };
  try {
    const result = isProject
      ? await project(ask, dir, globalDir, create)
      : await personal(ask, dir, create, mode === 'configure');
    return result + '\n';
  } finally {
    lines.close();
  }
}
