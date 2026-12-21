import { stdin, stdout } from 'node:process';
import { markdownLines } from './compact.js';
import { decisionEntry, taskEntry } from './project.js';
import { confirm, withPrompts, type Ask } from './prompts.js';
import { appendReviewed, readText, type ReviewedAppend } from './storage.js';

interface Entries {
  decision?: string | undefined;
  why?: string | undefined;
  next?: string | undefined;
}

interface Options extends Entries {
  interactive: boolean;
  dryRun: boolean;
  yes: boolean;
}

function field(value: string | undefined, flag: string): string | undefined {
  if (value === undefined) return undefined;
  if (!value.trim() || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) {
    throw new Error(`Use one nonempty line for --${flag}.`);
  }
  return value.trim();
}

function plan(directory: string, entries: Entries) {
  const decision = field(entries.decision, 'decision');
  const why = field(entries.why, 'why');
  const next = field(entries.next, 'next');
  if (!!decision !== !!why) throw new Error('Provide --decision and --why together.');
  if (!decision && !next) throw new Error('Provide a decision with its reason or a next task.');

  const changes: ReviewedAppend[] = [];
  let earlier: number | undefined;
  function add(file: ReviewedAppend['file'], addition: string) {
    const original = readText(directory, file);
    // An unclosed example would hide the appended facts from resume.
    let insideFence = false;
    for (const row of markdownLines(original + '\n')) {
      insideFence = row.code;
      if (file === 'tasks.md' && row.task === 'open') earlier ??= row.number;
    }
    if (insideFence) throw new Error(`Close the unfinished code fence in ${file} before saving.`);
    const text = original.includes('\r\n') ? addition.replaceAll('\n', '\r\n') : addition;
    changes.push({ file, original, addition: text });
  }
  if (decision && why) add('decisions.md', decisionEntry(decision, why));
  if (next) add('tasks.md', taskEntry(next));
  const order = earlier
    ? `An earlier task remains first at tasks.md:${earlier}. Mark it [x] when complete.\n`
    : '';
  return { changes, order };
}

async function review(
  directory: string,
  entries: Entries,
  dryRun: boolean,
  ask?: Ask,
): Promise<string> {
  const { changes, order } = plan(directory, entries);
  if (dryRun || ask) {
    const preview = changes.map(({ file, addition }) => `Append to ${file}${addition}`).join('\n');
    if (dryRun) return preview + order + 'Preview only. No files changed.\n';
    stdout.write(preview + order);
    if (ask && !(await confirm(ask, 'Save these project notes?')))
      return 'Cancelled. No files changed.\n';
  }
  appendReviewed(directory, changes);
  const names = changes.map(({ file }) => file).join(' and ');
  return `Saved to ${names}. Run "lxbrain resume" to review.\n` + (ask ? '' : order);
}

export async function closeSession(directory: string, options: Options): Promise<string> {
  const { dryRun, yes, interactive, decision, why, next } = options;
  const supplied = decision !== undefined || why !== undefined || next !== undefined;
  if (yes && (dryRun || interactive || !supplied)) {
    throw new Error('Use --yes only with explicit entries and without --dry-run or --interactive.');
  }
  if (supplied && (dryRun || yes)) return review(directory, options, dryRun);
  if (!interactive && !(stdin.isTTY && stdout.isTTY && !process.env.CI)) {
    throw new Error(
      'Use --interactive for guided input or provide entries with --dry-run or --yes.',
    );
  }
  return withPrompts('Session cancelled before confirmation. No files changed.', async (ask) => {
    stdout.write(`LxBrain  /  Close session\n${directory}\n`);
    if (supplied) return review(directory, options, false, ask);
    const choice = await ask('Decision (Enter to skip)  ');
    const reason = choice ? await ask('Why?  ') : undefined;
    const task = await ask('Task to append (Enter to skip)  ');
    if (!choice && !task) return 'No entries. No files changed.\n';
    return review(
      directory,
      { decision: choice || undefined, why: reason, next: task || undefined },
      dryRun,
      ask,
    );
  });
}
