import http from 'node:http';
import { PassThrough } from 'node:stream';
import { setTimeout } from 'node:timers';

// Preloaded in a dedicated CLI process. Let piped stdin reach EOF before
// returning the model lists, without contacting any real services.
http.get = ({ port }, callback) => {
  const request = new PassThrough();
  const response = new PassThrough();
  response.statusCode = 200;
  const models =
    port === 11434
      ? [{ name: 'example:1b' }]
      : [
          { type: 'llm', key: 'publisher/model-a' },
          { type: 'llm', key: 'publisher/model-b' },
        ];
  setTimeout(() => {
    callback(response);
    response.end(JSON.stringify({ models }));
    request.destroy();
  }, 30);
  return request;
};
