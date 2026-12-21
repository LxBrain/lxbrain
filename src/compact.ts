import type { MemorySource } from './project.js';

const itemLimit = 3;

type Block = { kind: 'text' | 'decision' | 'open' | 'done'; lines: string[] };

export interface Excerpt extends MemorySource {
  omittedItems: number;
}

// Both compact exports and line references use the same top-level list rules.
export function* markdownLines(content: string) {
  let fence: string | undefined;
  let number = 0;
  for (const line of content.split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const top = !fence && /^\S/.test(line);
    const code = !!fence || !!marker;
    if (fence) {
      if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) fence = undefined;
    } else fence = marker?.[1];
    const bullet = top ? /^(?:[-+*]|\d+[.)])[ \t]+/.exec(line) : null;
    const item = bullet ? line.slice(bullet[0].length) : undefined;
    const box = item === undefined ? null : /^\[([ xX])\](?:\s|$)/.exec(item);
    const task = box ? (box[1] === ' ' ? 'open' : 'done') : undefined;
    yield { line, number: ++number, code, top, item, task } as const;
  }
}

// Keep each item together, including its rationale, children and code examples.
function blocks(content: string, decisions: boolean): Block[] {
  let block: Block = { kind: 'text', lines: [] };
  const result = [block];
  for (const { line, top, item, task } of markdownLines(content)) {
    if (top) {
      const kind = decisions && item !== undefined ? 'decision' : (task ?? 'text');
      if (kind !== 'text' || block.kind !== 'text') {
        block = { kind, lines: [] };
        result.push(block);
      }
    }
    block.lines.push(line);
  }
  return result;
}

export function compactSource(source: MemorySource): Excerpt {
  const full = { ...source, omittedItems: 0 };
  if (source.file !== 'decisions.md' && source.file !== 'tasks.md') return full;
  const parts = blocks(source.content, source.file === 'decisions.md');
  let decisions = parts.filter((part) => part.kind === 'decision').length;
  let open = 0;
  const kept = parts.filter(({ kind }) => {
    if (kind === 'decision') return decisions-- <= itemLimit;
    if (kind === 'open') return ++open <= itemLimit;
    return kind === 'text';
  });
  const omittedItems = parts.length - kept.length;
  if (!omittedItems) return full;
  return {
    ...source,
    omittedItems,
    content: kept
      .flatMap((part) => part.lines)
      .join('\n')
      .trimEnd(),
  };
}
