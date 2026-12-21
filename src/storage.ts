import {
  closeSync,
  constants,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export function pathExists(path: string): boolean {
  // A dangling link is a boundary too. Never search past it for another project.
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

export function sameDirectory(left: string, right: string): boolean {
  if (left === right) return true;
  // Distinct spellings or a linked parent can still name the same workspace.
  const a = lstatSync(left, { throwIfNoEntry: false });
  if (!a?.isDirectory()) return false;
  const b = lstatSync(right, { throwIfNoEntry: false });
  return b !== undefined && a.dev === b.dev && a.ino === b.ino;
}

export function checkDirectory(directory: string): void {
  const stat = lstatSync(directory, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) {
    throw new Error(`Expected a directory, not a file or symbolic link: ${directory}`);
  }
}

export function requireFiles(directory: string, names: string[]): void {
  checkDirectory(directory);
  const invalid = names
    .map((name) => join(directory, name))
    .filter((path) => !lstatSync(path, { throwIfNoEntry: false })?.isFile());
  if (invalid.length) {
    throw new Error(`Incomplete workspace. Missing or invalid files: ${invalid.join(', ')}`);
  }
}

export function needsInitialization(directory: string, templates: Record<string, string>): boolean {
  checkDirectory(directory);
  const files = Object.keys(templates).map((name) => {
    const path = join(directory, name);
    return { path, stat: lstatSync(path, { throwIfNoEntry: false }) };
  });

  if (files.every(({ stat }) => stat?.isFile())) return false;

  const existing = files.filter(({ stat }) => stat).map(({ path }) => path);
  if (existing.length) {
    throw new Error(
      `Cannot initialize an incomplete or conflicting workspace. No files changed. Existing paths: ${existing.join(', ')}`,
    );
  }

  return true;
}

export function initializeFiles(directory: string, templates: Record<string, string>): boolean {
  if (!needsInitialization(directory, templates)) return false;
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  for (const [name, content] of Object.entries(templates)) {
    // A competing initialization may have created the file after the initial check.
    createText(join(directory, name), content);
  }
  return true;
}

export function createText(path: string, content: string): void {
  writeFileSync(path, content, { flag: 'wx', mode: 0o600 });
}

function openExisting(directory: string, name: string, flags: number): number {
  checkDirectory(directory);
  const path = join(directory, name);
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) {
    throw new Error(`Missing ${path}. Run "lxbrain init" in an empty workspace first.`);
  }
  if (!stat.isFile()) {
    throw new Error(`Expected a regular file, not a directory or symbolic link: ${path}`);
  }
  return openSync(path, flags | (constants.O_NOFOLLOW ?? 0));
}

export function readText(directory: string, name: string): string {
  const file = openExisting(directory, name, constants.O_RDONLY);
  try {
    return readFileSync(file, 'utf8');
  } finally {
    closeSync(file);
  }
}

export function appendText(directory: string, name: string, content: string): void {
  const file = openExisting(directory, name, constants.O_WRONLY | constants.O_APPEND);
  try {
    writeFileSync(file, content);
  } finally {
    closeSync(file);
  }
}
