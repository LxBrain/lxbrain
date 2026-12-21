import { accessSync, constants, statSync } from 'node:fs';
import http from 'node:http';
import { delimiter, isAbsolute, join } from 'node:path';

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

export const providers = { ollama: 'Ollama', lmstudio: 'LM Studio' };
export type Provider = keyof typeof providers;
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
    if (!item || typeof item !== 'object') continue;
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

const endpoints = {
  ollama: { port: 11434, path: '/api/tags' },
  lmstudio: { port: 1234, path: '/api/v1/models' },
};

// Only an explicit request may list models. No prompts, credentials, proxy or redirects.
export function listModels(provider: Provider): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', ...endpoints[provider], agent: false }, (res) => {
      if (res.statusCode !== 200) {
        res.destroy();
        reject(new Error('Model service unavailable'));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 1024 * 1024) {
          res.destroy();
          reject(new Error('Model list too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        try {
          resolve(modelNames(provider, JSON.parse(Buffer.concat(chunks).toString('utf8'))));
        } catch (error) {
          reject(error);
        }
      });
    });
    const timer = setTimeout(() => req.destroy(new Error('Model lookup timed out')), 1500);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
  });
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
