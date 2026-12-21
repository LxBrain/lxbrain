import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { localJSON, providers, type Provider } from './local.js';

export const commands = {
  codex: ['codex'],
  claude: ['claude'],
  cursor: ['cursor-agent', 'cursor'],
  copilot: ['copilot'],
  opencode: ['opencode'],
  gemini: ['gemini'],
  ollama: ['ollama'],
  lmstudio: ['lms'],
};

export { providers, type Provider };
export const providerIds = Object.keys(providers) as Provider[];

function executable(file: string): boolean {
  try {
    if (!statSync(file).isFile()) return false;
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// Never run a tool discovered on PATH or persist its location.
export function detectTools(path = process.env.PATH ?? ''): Map<string, string> {
  const directories = path.split(delimiter).filter(isAbsolute);
  const suffixes = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', '.com'] : [''];
  const found = new Map<string, string>();
  for (const [id, names] of Object.entries(commands)) {
    const name = names.find((name) =>
      directories.some((dir) => suffixes.some((ext) => executable(join(dir, name + ext)))),
    );
    if (name) found.set(id, name);
  }
  return found;
}

export function validModel(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}._:/@+-]{0,255}$/u.test(value);
}

export function modelNames(provider: Provider, response: unknown): string[] {
  if (
    !response ||
    typeof response !== 'object' ||
    !('models' in response) ||
    !Array.isArray(response.models)
  ) {
    throw new Error('Invalid model list');
  }
  const names = new Set<string>();
  for (const item of response.models) {
    if (!item || typeof item !== 'object' || item.remote_host || item.remote_model) continue;
    if (provider === 'lmstudio' && item.type !== 'llm') continue;
    if (
      provider === 'ollama' &&
      Array.isArray(item.capabilities) &&
      !item.capabilities.includes('completion')
    )
      continue;
    const name: unknown = provider === 'ollama' ? item.name : item.key;
    if (validModel(name)) names.add(name);
  }
  return [...names].sort();
}

export async function listModels(provider: Provider, signal?: AbortSignal): Promise<string[]> {
  return modelNames(provider, await localJSON(provider, 'list', undefined, signal));
}

export async function discoverModels(provider: Provider): Promise<string[] | undefined> {
  try {
    return await listModels(provider);
  } catch {
    return undefined;
  }
}

export async function detectionReport(withModels: boolean): Promise<string> {
  const found = detectTools();
  const lines = [
    'CLI tools on PATH',
    ...Object.keys(commands).map(
      (id) => '  ' + id.padEnd(12) + (found.has(id) ? `found (${found.get(id)})` : 'not found'),
    ),
  ];
  if (withModels) {
    for (const id of providerIds) {
      const models = await discoverModels(id);
      lines.push(
        providers[id] + ' models  ' + (models ? models.join(', ') || 'none listed' : 'unavailable'),
      );
    }
  }
  return lines.join('\n') + '\n';
}
