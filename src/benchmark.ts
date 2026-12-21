import { guideFiles, type Agent } from './agents.js';
import { formatNotes } from './chat.js';
import { compactSource } from './compact.js';
import type { MemorySource } from './project.js';
import { projectContext } from './templates.js';

export const benchmark = 'saffron-v1';
export const agentCases = ['none', 'manual', 'full', 'updated'] as const;
export type Scenario = (typeof agentCases)[number] | 'compact';
export const modelCases: Scenario[] = ['none', 'manual', 'full', 'compact', 'updated'];

export const question = `What is the goal? What was decided and why? What is the next open task? What is the budget?
Give five short lines labeled Goal, Decision, Reason, Next and Budget. Copy the exact words followed by [filename]. If the answer is missing, write unknown.`;

const facts = {
  goal: 'Deliver 43 notebooks to Dune Hall',
  decision: 'Use ORME-27 in A6',
  reason: 'Pockets are 11 cm wide',
  next: 'Print 7 ivory samples',
};
const replacement = 'Check batch NEFLE-82 with Nora';
const files = {
  goal: 'context.md',
  decision: 'decisions.md',
  reason: 'decisions.md',
  next: 'tasks.md',
} as const;

// Both the agent directories and local requests use this fixed, fictional project.
// Changing session state changes only the task file.
export function projectNotes(updated: boolean): MemorySource[] {
  const tasks = [
    '# Next actions',
    '',
    '- [x] Reserve the workshop',
    '- [x] Collect paper samples',
    '- [x] Confirm the delivery address',
    `- [${updated ? 'x' : ' '}] ${facts.next}`,
  ];
  if (updated) tasks.push('- [ ] ' + replacement);
  return [
    { scope: 'project', file: 'context.md', content: projectContext(facts.goal) },
    {
      scope: 'project',
      file: 'decisions.md',
      content: `# Decisions\n\n- ${facts.decision}\n  - **Why** ${facts.reason}\n`,
    },
    { scope: 'project', file: 'tasks.md', content: tasks.join('\n') + '\n' },
  ];
}

export function manualBrief(): string {
  return projectNotes(false)
    .map(({ content }) => content)
    .join('\n');
}

export function modelNotes(scenario: Scenario): string {
  if (scenario === 'none') return '';
  if (scenario === 'manual') {
    return formatNotes([{ file: 'brief.md', content: manualBrief(), omittedItems: 0 }]);
  }
  return formatNotes(
    projectNotes(scenario === 'updated').map((note) =>
      scenario === 'compact' ? compactSource(note) : { ...note, omittedItems: 0 },
    ),
  );
}

function clean(value: string): string {
  const text = value.trim().replace(/\s+/g, ' ').toLowerCase().replace(/\.$/, '');
  const wrapped = /^(\*{1,2}|`|")(.+)\1$/.exec(text);
  return wrapped?.[2] ?? text;
}

const fields = ['goal', 'decision', 'reason', 'next', 'budget'] as const;
type Field = (typeof fields)[number];

function reference(field: Field, scenario: Scenario, agent?: Agent) {
  if (scenario === 'none' || field === 'budget') return {};
  const expected = field === 'next' && scenario === 'updated' ? replacement : facts[field];
  if (scenario !== 'manual') return { expected, file: files[field] };
  return { expected, file: agent ? guideFiles[agent] : 'brief.md' };
}

// Accept pipe-separated rows as well as common Markdown lists. Only a source
// attached to the same field can earn a citation.
function columns(raw: string): string[] {
  const line = raw.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, '');
  if (line.includes('|'))
    return line
      .replace(/^\||\|$/g, '')
      .split('|', 4)
      .map(clean);
  const parts = /^(\*{0,2}\w+\*{0,2})\s*[:–—-]\s*(.*)$/.exec(line);
  if (!parts) return [];
  const label = clean(parts[1] ?? '');
  const text = parts[2] ?? '';
  const source = /\[([^\][\n]+\.md)\]\.?$/i.exec(text);
  return [label, clean(text.slice(0, source?.index)), clean(source?.[1] ?? '')];
}

// Exact matches are deliberately stricter than human grading. Keep format
// failures separate from answers that assert a different value.
export function scoreAnswer(scenario: Scenario, answer: string, agent?: Agent) {
  const normalized = answer.toLowerCase().replace(/\s+/g, ' ');
  const rows = new Map<Field, { value: string; source: string } | null>();
  let extraLines = 0;
  for (const raw of answer.split(/\r\n?|\n/)) {
    if (!raw.trim()) continue;
    const [label, value, source, ...rest] = columns(raw);
    const field = fields.find((name) => name === label);
    if (!field) {
      extraLines++;
      continue;
    }
    if (!value || value === 'text' || rest.length || rows.has(field)) rows.set(field, null);
    else rows.set(field, { value, source: source ?? '' });
  }
  const details = fields.map((field) => {
    const row = rows.get(field);
    const { expected, file } = reference(field, scenario, agent);
    const unknown = row?.value === 'unknown' || row?.value === '[unknown]';
    // Quote presence is a diagnostic only. A model may repeat the notes,
    // contradict them later or attach the right quote to a different field.
    const quoted = !!expected && normalized.includes(clean(expected));
    const exact = !!expected && row?.value === clean(expected);
    const source = row?.source.replace(/^\[(.+)\]$/, '$1');
    const cited =
      exact &&
      !!file &&
      (source === clean(file) || (scenario !== 'manual' && source === '.lxbrain/' + clean(file)));
    const result = !row ? 'review' : unknown ? 'unknown' : exact ? 'match' : 'mismatch';
    return { field, expected, file, quoted, result, cited };
  });
  const absent = details.filter((item) => item.expected === undefined);
  return {
    scenario,
    expectedFacts: details.length - absent.length,
    quotes: details.filter((item) => item.quoted).length,
    matches: details.filter((item) => item.result === 'match').length,
    citations: details.filter((item) => item.cited).length,
    expectedUnknowns: absent.length,
    unknowns: absent.filter((item) => item.result === 'unknown').length,
    mismatches: details.filter((item) => item.result === 'mismatch').length,
    review: details.filter((item) => item.result === 'review').length,
    extraLines,
    details,
  };
}
