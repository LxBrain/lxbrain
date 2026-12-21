import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';

export type Ask = (label: string) => Promise<string>;

export async function confirm(ask: Ask, label: string): Promise<boolean> {
  for (;;) {
    const answer = (await ask(label + ' [y/N] ')).toLowerCase();
    if (['y', 'yes'].includes(answer)) return true;
    if (['n', 'no', ''].includes(answer)) return false;
    stdout.write('Please enter y or n.\n');
  }
}

export async function withPrompts(
  cancelled: string,
  run: (ask: Ask) => Promise<string>,
): Promise<string> {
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
    return await run(ask);
  } finally {
    lines.close();
  }
}
