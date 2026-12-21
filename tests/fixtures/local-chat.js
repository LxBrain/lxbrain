import { appendFileSync } from 'node:fs';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { setImmediate } from 'node:timers';

// Loaded in isolated CLI processes only. Each test can inspect the precise
// sequence of metadata requests and chat bodies without using a real server.
function respond(options, callback, request, body) {
  const { hostname, port, path, method = 'GET', agent, headers } = options;
  const call = { hostname, port, path, method, agent, headers, body };
  appendFileSync('requests.jsonl', JSON.stringify(call) + '\n');
  const response = new PassThrough();
  response.statusCode = 200;
  const model = body?.model;
  let result;
  if (path === '/api/v1/models') {
    result = {
      models: [
        { type: 'llm', key: 'org/local-model' },
        { type: 'embedding', key: 'embedding' },
      ],
    };
  } else if (path === '/api/show') {
    if (model === 'offline') {
      request.destroy(new Error('private-error-body'));
      return;
    }
    result = { details: { format: 'gguf' }, capabilities: ['completion'] };
    if (model === 'forwarded') result.remote_host = 'https://example.invalid';
    if (model === 'embedding') result.capabilities = ['embedding'];
    if (model === 'redirect') {
      response.statusCode = 307;
      response.headers = { location: 'https://example.invalid' };
      result = { error: 'private-error-body' };
    }
  } else if (path === '/api/chat') {
    const message = { role: 'assistant', content: 'Sample answer.' };
    result = { message, done: true, done_reason: 'stop' };
    if (model === 'error') {
      response.statusCode = 500;
      result = { error: 'private-error-body' };
    }
    if (model === 'partial') result.done = false;
    if (model === 'limited' && !body.messages[1].content.includes('Project files')) {
      result.done_reason = 'length';
      message.content = 'untrusted partial answer';
    }
    if (model === 'tool') message.tool_calls = [{ function: { name: 'unrequested' } }];
  } else if (path === '/v1/chat/completions') {
    result = {
      choices: [
        { message: { role: 'assistant', content: 'LM Studio answer.' }, finish_reason: 'stop' },
      ],
    };
  } else {
    response.statusCode = 404;
  }
  callback(response);
  response.end(
    path === '/api/chat' && model === 'broken' ? 'private-error-body' : JSON.stringify(result),
  );
  request.destroy();
}

http.get = (options, callback) => {
  const req = new PassThrough();
  setImmediate(() => respond(options, callback, req));
  return req;
};

http.request = (options, callback) => {
  const request = new PassThrough({ autoDestroy: false });
  let text = '';
  request.setEncoding('utf8');
  request.on('data', (chunk) => {
    text += chunk;
  });
  request.on('end', () =>
    setImmediate(() => respond(options, callback, request, JSON.parse(text))),
  );
  return request;
};
