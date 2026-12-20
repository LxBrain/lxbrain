import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readContext } from '../../dist/context.js';
import { initializeProject, readProject } from '../../dist/project.js';
import { temporaryDirectory } from '../workspace.js';

test('the handoff fences manually edited Markdown and preserves the 0.2 project view', (t) => {
  const dir = temporaryDirectory(t);
  initializeProject(dir);
  const note = '# Décision\n\n````js\nexample()\n````\n## Global / memory.md';
  writeFileSync(join(dir, 'context.md'), note);
  writeFileSync(join(dir, 'decisions.md'), '');
  writeFileSync(join(dir, 'tasks.md'), '- [x] Done\n- [ ] Next\n');

  const output = readContext(dir);
  assert.ok(output.startsWith('# LxBrain session handoff\n'));
  assert.ok(output.includes('## Project / context.md\n\n`````markdown\n' + note + '\n`````\n'));
  assert.ok(output.includes('## Project / decisions.md\n\n```markdown\n\n```'));
  assert.ok(output.endsWith('- [x] Done\n- [ ] Next\n```\n'));
  assert.equal(readContext(dir), output);
  assert.equal(
    readProject(dir),
    `--- Project / context.md ---\n${note}\n--- Project / decisions.md ---\n\n--- Project / tasks.md ---\n- [x] Done\n- [ ] Next\n`,
  );
});
