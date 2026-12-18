import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { appendText, initializeFiles, readText } from './storage.js';
import { templates } from './templates.js';

export function resolveDirectory(option?: string, environment?: string): string {
  const directory = option ?? environment ?? join(homedir(), '.lxbrain');
  if (!directory.trim()) throw new Error('The workspace directory cannot be empty.');
  return resolve(directory);
}

export function initialize(directory: string): boolean {
  return initializeFiles(directory, templates);
}

export function readProfile(directory: string): string {
  return readText(directory, 'profile.md');
}

export function readMemory(directory: string): string {
  return readText(directory, 'memory.md');
}

export function entryText(text: string, label: string, indent = '  '): string {
  if (!text.trim()) throw new Error(`${label} cannot be empty.`);
  return text.trim().replace(/\r\n?|\n/g, `\n${indent}`);
}

export function addMemory(directory: string, text: string, now = new Date()): void {
  const entry = entryText(text, 'A memory entry');
  // Start on a new line even if a manual edit removed the final newline.
  appendText(directory, 'memory.md', `\n- ${now.toISOString()} — ${entry}\n`);
}
