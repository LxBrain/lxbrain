import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function temporaryDirectory(t) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'lxbrain-test-')));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
