import http from 'node:http';

export const providers = { ollama: 'Ollama', lmstudio: 'LM Studio' };
export type Provider = keyof typeof providers;

export const servers = {
  ollama: { port: 11434, list: '/api/tags', chat: '/api/chat' },
  lmstudio: { port: 1234, list: '/api/v1/models', chat: '/v1/chat/completions' },
} as const;

const hostname = '127.0.0.1';
const maxBytes = 1024 * 1024;
export class InferenceTimeoutError extends Error {}

export function chatURL(provider: Provider): string {
  const { port, chat } = servers[provider];
  return `http://${hostname}:${port}${chat}`;
}

// Model listings, metadata and chat share the same loopback-only transport.
// Never follow a redirect, echo a server error body or retry an inference.
export async function localJSON(
  provider: Provider,
  operation: 'list' | 'show' | 'chat',
  body?: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const name = providers[provider];
  const server = servers[provider];
  const timeout = operation === 'chat' ? 120000 : operation === 'show' ? 5000 : 1500;
  if (operation === 'show' && provider !== 'ollama') throw new Error('Unsupported model lookup.');
  const path = operation === 'show' ? '/api/show' : server[operation];
  if (body && Buffer.byteLength(body) > maxBytes) {
    throw new Error('Chat request too large. Try --compact, --only or /clear.');
  }
  return new Promise((resolve, reject) => {
    const unavailable = () =>
      reject(
        new Error(
          signal?.aborted
            ? 'Chat cancelled.'
            : `Cannot reach ${name} on ${hostname}:${server.port}. Check the local server.`,
        ),
      );
    const receive = (response: http.IncomingMessage) => {
      response.on('error', unavailable);
      if (response.statusCode !== 200) {
        response.destroy();
        reject(
          new Error(`${name} returned HTTP ${response.statusCode}. Check the server and model ID.`),
        );
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          reject(new Error(`${name} response too large.`));
          response.destroy();
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error(`Invalid JSON from ${name}.`));
        }
      });
    };
    const options = {
      hostname,
      port: server.port,
      path,
      agent: false,
      ...(signal ? { signal } : {}),
    };
    const request =
      body === undefined
        ? http.get(options, receive)
        : http.request(
            {
              ...options,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
              },
            },
            receive,
          );
    const timer = setTimeout(() => {
      const message = `${name} request timed out.`;
      reject(operation === 'chat' ? new InferenceTimeoutError(message) : new Error(message));
      request.destroy();
    }, timeout);
    request.on('close', () => clearTimeout(timer));
    request.on('error', unavailable);
    if (body !== undefined) request.end(body);
  });
}
