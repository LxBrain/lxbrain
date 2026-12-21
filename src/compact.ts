import type { MemorySource } from './project.js';

const itemLimit = 3;

type Block = { kind: 'text' | 'decision' | 'open' | 'done'; lines: string[] };

export interface Excerpt extends MemorySource {
  omittedItems: number;
}

// LxBrain writes top-level list items with indented continuation lines. Keep
// each item together, including its rationale, children and any code examples.
function blocks(content: string, decisions: boolean): Block[] {
  let block: Block = { kind: 'text', lines: [] };
  const result = [block];
  let fence: string | undefined;
  for (const line of content.split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) fence = undefined;
    } else {
      if (/^\S/.test(line)) {
        const bullet = /^(?:[-+*]|\d+[.)])[ \t]+/.exec(line);
        const box = bullet && /^\[([ xX])\](?:\s|$)/.exec(line.slice(bullet[0].length));
        let kind: Block['kind'] = 'text';
        if (bullet && decisions) kind = 'decision';
        else if (box) kind = box[1] === ' ' ? 'open' : 'done';
        if (kind !== 'text' || block.kind !== 'text') {
          block = { kind, lines: [] };
          result.push(block);
        }
      }
      fence = marker?.[1];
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
