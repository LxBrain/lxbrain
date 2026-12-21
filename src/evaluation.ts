import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stdin } from 'node:process';
import { guideFiles, legacyInstructions, isAgent, type Agent } from './agents.js';
import {
  agentCases,
  benchmark,
  manualBrief,
  modelCases,
  modelNotes,
  projectNotes,
  question,
  scoreAnswer,
} from './benchmark.js';
import { AnswerLimitError, chatRequest, localTarget, sendChat, type Target } from './chat.js';
import { InferenceTimeoutError } from './local.js';
import { createText } from './storage.js';

type AgentCase = (typeof agentCases)[number];
type Score = ReturnType<typeof scoreAnswer>;
const maxTokens = 384;
type Incomplete = { scenario: Score['scenario']; noteBytes: number; status: 'limit' | 'timeout' };
type ModelResult = (Score & { status: 'complete'; answer: string; noteBytes: number }) | Incomplete;
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

function summary(results: ((Score & { noteBytes?: number }) | Incomplete)[]): string {
  const ratio = (value: number, total: number) => (total ? `${value}/${total}` : '-');
  const lines = [
    ['Case', 'Quotes', 'Facts', 'Sources', 'Unknown', 'Mismatch', 'Review', 'Extra', 'Bytes'],
    ...results.map((r) =>
      !('matches' in r)
        ? [r.scenario, r.status, '-', '-', '-', '-', '-', '-', r.noteBytes]
        : [
            r.scenario,
            ratio(r.quotes, r.expectedFacts),
            ratio(r.matches, r.expectedFacts),
            ratio(r.citations, r.expectedFacts),
            ratio(r.unknowns, r.expectedUnknowns),
            r.mismatches,
            r.review,
            r.extraLines,
            r.noteBytes ?? '-',
          ],
    ),
  ];
  return (
    lines
      .map((row) =>
        row
          .map((cell) => String(cell).padEnd(9))
          .join('')
          .trimEnd(),
      )
      .join('\n') +
    '\nQuotes can appear anywhere. Facts require an exact match in the right field.\n' +
    'Review counts unreadable or missing fields. Check extra lines manually.\n'
  );
}

async function runModels(target: Target, dryRun: boolean, asJSON: boolean): Promise<string> {
  const header = { version: 1, benchmark, ...target, maxTokens };
  const requests = modelCases.map((scenario) => {
    const notes = modelNotes(scenario);
    const { url, body } = chatRequest(target, notes, question, [], maxTokens);
    return { scenario, noteBytes: Buffer.byteLength(notes), url, body };
  });
  if (dryRun) return json({ ...header, requests });
  const results: ModelResult[] = [];
  for (const { scenario, noteBytes, body } of requests) {
    // Separate one-turn calls avoid giving later cases the previous answers.
    let answer: string;
    try {
      answer = await sendChat(target.provider, body);
    } catch (error) {
      if (error instanceof AnswerLimitError || error instanceof InferenceTimeoutError) {
        const status = error instanceof AnswerLimitError ? 'limit' : 'timeout';
        results.push({ scenario, noteBytes, status });
        continue;
      }
      const message = error instanceof Error ? error.message : 'Local request failed.';
      throw new Error(`Evaluation stopped during "${scenario}". ${message}`, { cause: error });
    }
    results.push({ ...scoreAnswer(scenario, answer), status: 'complete', noteBytes, answer });
  }
  if (asJSON) return json({ ...header, question, results });
  return (
    `${benchmark}   ${target.provider} / ${target.model}\n\n` +
    summary(results) +
    (results.some((r) => r.status !== 'complete')
      ? 'Cases that reach a generation limit or time out are unscored.\n'
      : '') +
    'Use --json to include individual answers and field checks.\n'
  );
}

function prepare(agent: Agent, scenario: AgentCase, asJSON: boolean): string {
  // One new directory per case keeps the control separate from the answers.
  const directory = mkdtempSync(join(tmpdir(), 'lxbrain-eval-'));
  if (scenario === 'manual') {
    createText(join(directory, guideFiles[agent]), manualBrief());
  } else if (scenario !== 'none') {
    const notes = join(directory, '.lxbrain');
    mkdirSync(notes, { mode: 0o700 });
    for (const { file, content } of projectNotes(scenario === 'updated')) {
      createText(join(notes, file), content);
    }
    createText(join(directory, guideFiles[agent]), legacyInstructions);
  }
  if (asJSON) return json({ version: 1, benchmark, agent, scenario, directory, question });
  return `${benchmark}   ${agent} / ${scenario}

Open a fresh session in ${directory}
Use this question

${question}

Save only the answer outside the project. Score it with
lxbrain eval score ${agent} ${scenario} < answer.txt
Remove the temporary directory after the test.
`;
}

async function readAnswer(): Promise<string> {
  if (stdin.isTTY) throw new Error('Pipe an agent answer to "eval score" on standard input.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Agent answer exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const answer = Buffer.concat(chunks).toString('utf8');
  if (!answer.trim()) throw new Error('An agent answer cannot be empty.');
  return answer;
}

export async function evaluate(
  args: string[],
  provider: string | undefined,
  model: string | undefined,
  dryRun: boolean,
  asJSON: boolean,
): Promise<string> {
  const [action, agent, name] = args;
  if (action === 'run' && args.length === 1) {
    if (!provider || !model) throw new Error('Use "eval run" with --provider and --model.');
    return runModels(localTarget(provider, model), dryRun, asJSON);
  }
  if (provider !== undefined || model !== undefined || dryRun) {
    throw new Error('Only "eval run" accepts --provider, --model and --dry-run during evaluation.');
  }
  const scenario = agentCases.find((item) => item === name);
  if (
    !agent ||
    !isAgent(agent) ||
    !scenario ||
    args.length !== 3 ||
    (action !== 'prepare' && action !== 'score')
  ) {
    throw new Error(
      'Usage: lxbrain eval run | eval <prepare|score> <agent> <none|manual|full|updated>',
    );
  }
  if (action === 'prepare') return prepare(agent, scenario, asJSON);
  const result = scoreAnswer(scenario, await readAnswer(), agent);
  if (asJSON) return json({ version: 1, benchmark, agent, result });
  return (
    `${benchmark}   ${agent}\n\n` +
    summary([result]) +
    result.details
      .map(
        (item) =>
          `${item.field.padEnd(10)}${item.result}${item.result === 'match' && !item.cited ? ' (check citation)' : ''}`,
      )
      .join('\n') +
    '\n'
  );
}
