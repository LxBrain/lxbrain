import { randomUUID } from 'node:crypto';
import { renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { isAgent, type Agent } from './agents.js';
import { providers, validModel, type Provider } from './detection.js';
import { checkDirectory, createText, pathExists, readText } from './storage.js';

export const configFile = 'config.json';
export type Assistant = Agent | 'chatgpt' | 'other';
export interface Preferences {
  version: 1;
  agents: Assistant[];
  localModels: Partial<Record<Provider, string | null>>;
}

export function isAssistant(value: unknown): value is Assistant {
  return typeof value === 'string' && (isAgent(value) || value === 'chatgpt' || value === 'other');
}

export function parsePreferences(raw: string): Preferences {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON in config.json. Check the file before continuing.');
  }
  if (
    !data ||
    typeof data !== 'object' ||
    !('version' in data) ||
    data.version !== 1 ||
    !('agents' in data) ||
    !Array.isArray(data.agents) ||
    !data.agents.every(isAssistant) ||
    !('localModels' in data) ||
    !data.localModels ||
    typeof data.localModels !== 'object' ||
    Array.isArray(data.localModels) ||
    !Object.entries(data.localModels).every(
      ([key, value]) => Object.hasOwn(providers, key) && (value === null || validModel(value)),
    ) ||
    Object.keys(data).length !== 3
  ) {
    throw new Error(
      'Invalid or unsupported config.json. Expected version 1, agents and localModels.',
    );
  }
  return { version: 1, agents: [...new Set(data.agents)], localModels: data.localModels };
}

export function readPreferences(dir: string): { raw: string; value: Preferences } | undefined {
  checkDirectory(dir);
  if (!pathExists(join(dir, configFile))) return undefined;
  const raw = readText(dir, configFile);
  return { raw, value: parsePreferences(raw) };
}

export function formatPreferences(value: Preferences): string {
  return JSON.stringify(value, null, 2) + '\n';
}

// Only "configure" can replace a config, after an explicit review. Check for
// concurrent edits and rename a complete file rather than truncating in place.
export function savePreferences(dir: string, value: Preferences, original?: string): void {
  const path = join(dir, configFile);
  const text = formatPreferences(value);
  checkDirectory(dir);
  if (original === undefined) return createText(path, text);
  const temporary = join(dir, '.config-' + randomUUID() + '.tmp');
  createText(temporary, text);
  try {
    if (readText(dir, configFile) !== original)
      throw new Error('config.json changed during setup. Run lxbrain configure again.');
    renameSync(temporary, path);
  } catch (error) {
    unlinkSync(temporary);
    throw error;
  }
}
