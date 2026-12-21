import { stripVTControlCharacters } from 'node:util';
import { markdownLines } from './compact.js';
import { readText } from './storage.js';

interface Citation {
  text: string;
  file: 'context.md' | 'decisions.md' | 'tasks.md';
  startLine: number;
  endLine: number;
}

function lines(markdown: string) {
  return Array.from(markdownLines(markdown));
}

type Lines = ReturnType<typeof lines>;

function cite(file: Citation['file'], startLine: number, parts: string[]): Citation | null {
  const text = parts.join('\n').trim();
  return text ? { text, file, startLine, endLine: startLine + parts.length - 1 } : null;
}

function goal(rows: Lines): Citation | null {
  const headings = rows.filter(
    ({ line, code }) => !code && /^ {0,3}#{1,6}\s+(?:goal|objectif)(?:\s+#+)?\s*$/i.test(line),
  );
  const heading = headings[0];
  if (!heading || headings.length !== 1) return null;
  let start = heading.number;
  while (start < rows.length && !rows[start]?.line.trim()) start++;
  const paragraph: string[] = [];
  for (const { line, code } of rows.slice(start)) {
    if (code || !line.trim() || /^ {0,3}#{1,6}(?:\s|$)/.test(line)) break;
    paragraph.push(line.trim());
  }
  return cite('context.md', start + 1, paragraph);
}

// Keep wrapped prose with the entry. Stop before child lists and examples.
function entry(file: Citation['file'], rows: Lines, startLine: number, text: string) {
  const parts = [text.trim()];
  for (let i = startLine; i < rows.length; i++) {
    const row = rows[i];
    if (
      !row ||
      row.code ||
      row.top ||
      !row.line.trim() ||
      /^\s+(?:[-*+]|\d+[.)]|#{1,6})\s/.test(row.line)
    )
      break;
    parts.push(row.line.trim());
  }
  return cite(file, startLine, parts);
}

function latest(rows: Lines) {
  const last = rows.findLast((row) => row.item !== undefined);
  if (!last?.item) return { decision: null, reason: null };
  const text = last.item.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z — /, '');
  const decision = entry('decisions.md', rows, last.number, text);
  if (!decision) return { decision: null, reason: null };
  let reason: Citation | null = null;
  let childIndent: number | undefined;
  for (const { line, number, top, code } of rows.slice(last.number)) {
    if (top) break;
    if (code) continue;
    const child = /^(\s+)(?:[-*+]|\d+[.)])\s+/.exec(line);
    if (!child?.[1]) continue;
    childIndent ??= child[1].length;
    if (child[1].length !== childIndent) continue;
    const match = /^(?:\*\*(?:Why|Motif)\*\*\s+|(?:Why|Motif)(?:\s*[:—-]\s*|\s+))(.+)$/i.exec(
      line.slice(child[0].length),
    );
    if (!match?.[1]) continue;
    if (reason) return { decision, reason: null };
    reason = entry('decisions.md', rows, number, match[1]);
  }
  return { decision, reason };
}

function nextTask(rows: Lines): Citation | null {
  const next = rows.find((row) => row.task === 'open');
  return next?.item ? entry('tasks.md', rows, next.number, next.item.slice(3)) : null;
}

export function resume(directory: string, json: boolean): string {
  const fields = {
    goal: goal(lines(readText(directory, 'context.md'))),
    ...latest(lines(readText(directory, 'decisions.md'))),
    next: nextTask(lines(readText(directory, 'tasks.md'))),
  };
  if (json) return JSON.stringify({ version: 1, ...fields }, null, 2) + '\n';
  const labels = { goal: 'Goal', decision: 'Decision', reason: 'Reason', next: 'Next' };
  const output = [];
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    const label = labels[key];
    const value = fields[key];
    if (!value) {
      output.push(`${label} — unknown`);
      continue;
    }
    const { file, startLine, endLine } = value;
    const range = startLine === endLine ? String(startLine) : `${startLine}-${endLine}`;
    const text = stripVTControlCharacters(value.text).replace(/\p{Cc}/gu, ' ');
    output.push(`${label} — ${text} [${file}:${range}]`);
  }
  return output.join('\n') + '\n';
}
