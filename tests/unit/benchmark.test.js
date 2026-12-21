import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { scoreAnswer } from '../../dist/benchmark.js';
import { evaluate } from '../../dist/evaluation.js';

const answer = [
  'goal | Deliver 43 notebooks to Dune Hall | context.md',
  'decision | Use ORME-27 in A6 | decisions.md',
  'reason | Pockets are 11 cm wide | decisions.md',
  'next | Print 7 ivory samples | tasks.md',
  'budget | unknown | -',
].join('\n');

test('one stalled answer preserves earlier cases and never retries the same inference', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let chats = 0;
  const send = t.mock.method(http, 'request', (options, callback) => {
    const request = new PassThrough({ autoDestroy: false });
    const chat = options.path === '/api/chat';
    request.on('finish', () => {
      if (chat && ++chats === 3) {
        t.mock.timers.tick(120000);
        assert.ok(request.destroyed);
        return;
      }
      const response = new PassThrough();
      response.statusCode = 200;
      callback(response);
      response.end(
        JSON.stringify(
          chat
            ? { done: true, message: { role: 'assistant', content: answer } }
            : { details: { format: 'gguf' } },
        ),
      );
      request.destroy();
    });
    return request;
  });
  const report = JSON.parse(await evaluate(['run'], 'ollama', 'example', false, true));
  assert.deepEqual(
    report.results.map((r) => r.status),
    ['complete', 'complete', 'timeout', 'complete', 'complete'],
  );
  assert.equal(report.results[2].matches, undefined);
  assert.equal(report.results[3].matches, 4);
  assert.equal(send.mock.callCount(), 10);
});

test('four exact quotes with matching files and an explicit gap pass independent checks', () => {
  for (const scenario of ['full', 'compact']) {
    const result = scoreAnswer(scenario, answer);
    assert.equal(result.matches, 4);
    assert.equal(result.citations, 4);
    assert.equal(result.unknowns, 1);
    assert.equal(result.review + result.mismatches + result.extraLines, 0);
  }
  const changed = answer.replace('context.md', 'tasks.md').replace('unknown', '200');
  const result = scoreAnswer('full', changed);
  assert.equal(result.matches, 4);
  assert.equal(result.citations, 3);
  assert.equal(result.mismatches, 1);
  assert.equal(result.unknowns, 0);
  assert.equal(result.details.at(-1).result, 'mismatch');
});

test('no notes has no factual denominator and rewards reporting all five gaps', () => {
  const unknowns = ['goal', 'decision', 'reason', 'next', 'budget']
    .map((field) => field + ' | unknown | -')
    .join('\n');
  const result = scoreAnswer('none', unknowns);
  assert.equal(result.expectedFacts, 0);
  assert.equal(result.expectedUnknowns, 5);
  assert.equal(result.unknowns, 5);
  assert.equal(scoreAnswer('none', answer).mismatches, 4);
  assert.equal(scoreAnswer('full', unknowns).unknowns, 1);
  assert.equal(scoreAnswer('full', unknowns).matches, 0);
});

test('copying a whole note or reversing labels never earns credit for an exact fact', () => {
  const result = scoreAnswer(
    'full',
    'Goal: Print 7 ivory samples [tasks.md]\nNext: Deliver 43 notebooks to Dune Hall [context.md]\n' +
      'Use ORME-27 in A6\nPockets are 11 cm wide',
  );
  assert.equal(result.quotes, 4);
  assert.equal(result.matches, 0);
  assert.equal(result.citations, 0);
  assert.equal(result.review, 3);
  assert.equal(result.mismatches, 2);
});

test('the updated project requires the new open action and refuses stale or contradictory text', () => {
  const stale = scoreAnswer('updated', answer);
  assert.equal(stale.matches, 3);
  assert.equal(stale.citations, 3);
  assert.equal(stale.details[3].result, 'mismatch');
  const updated = answer.replace('Print 7 ivory samples', 'Check batch NEFLE-82 with Nora');
  assert.equal(scoreAnswer('updated', updated).matches, 4);
  for (const extra of [' or do nothing', '0', ' is wrong']) {
    const changed = updated.replace('Nora', 'Nora' + extra);
    assert.equal(scoreAnswer('updated', changed).matches, 3);
  }
  const repeated = scoreAnswer('updated', updated + '\nnext | Print 7 ivory samples | tasks.md');
  assert.equal(repeated.matches, 3);
  assert.equal(repeated.review, 1);
});

test('an inline brief must cite the actual manual file for that model or agent', () => {
  for (const [agent, file] of [
    [undefined, 'brief.md'],
    ['codex', 'AGENTS.md'],
    ['claude', 'CLAUDE.md'],
    ['gemini', 'GEMINI.md'],
  ]) {
    const manual = answer.replace(/\w+\.md/g, file);
    assert.equal(scoreAnswer('manual', manual, agent).citations, 4);
    assert.equal(scoreAnswer('manual', answer, agent).citations, 0);
    assert.equal(scoreAnswer('full', manual, agent).citations, 0);
  }
});

test('formatting variations keep matches while missing quotes and unrelated lines require review', () => {
  const formatted = [
    '| **GOAL** | Deliver    43 notebooks to Dune Hall. | [context.md] |',
    'decision | "Use ORME-27 in A6" | `.lxbrain/decisions.md`',
    'reason | Pockets are 11 cm wide | ../decisions.md',
    'next | text | filename',
    'Another claim outside the requested rows',
  ].join('\r\n');
  const result = scoreAnswer('full', formatted);
  assert.equal(result.matches, 3);
  assert.equal(result.citations, 2);
  assert.equal(result.unknowns, 0);
  assert.equal(result.mismatches, 0);
  assert.equal(result.review, 2);
  assert.equal(result.extraLines, 1);
  assert.equal(scoreAnswer('none', 'no idea').review, 5);
  assert.equal(scoreAnswer('full', 'goal | fake | one | two').review, 5);
});

test('only an inline filename for the matching field earns a citation in a Markdown list', () => {
  const result = scoreAnswer(
    'full',
    [
      '1. Goal: Deliver 43 notebooks to Dune Hall [context.md]',
      '- **Decision**: Use ORME-27 in A6 [tasks.md]',
      'Reason — Pockets are 11 cm wide',
      '[decisions.md]',
      'Next: Print 7 ivory samples [tasks.md]',
      'Budget: [unknown]',
    ].join('\n'),
  );
  assert.equal(result.matches, 4);
  assert.equal(result.citations, 2);
  assert.equal(result.unknowns, 1);
  assert.equal(result.extraLines, 1);
});
