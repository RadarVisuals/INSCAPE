import { createFeedbackHandler } from '../netlify/functions/feedback.mjs';
import { createFeedbackInboxHandler } from '../netlify/functions/feedback-inbox.mjs';
import { FEEDBACK_PATH } from '../src/app/support/feedbackMessage.js';

export const LOCAL_FEEDBACK_PASSWORD = 'inscape-localhost';

// What the two functions use of Netlify Blobs, in memory.
export function memoryFeedbackStore() {
  const entries = new Map();
  return {
    list: async () => ({ blobs: [...entries.keys()].map(key => ({ key })) }),
    get: async key => (entries.has(key) ? JSON.parse(entries.get(key)) : null),
    setJSON: async (key, value) => { entries.set(key, JSON.stringify(value)); },
    delete: async key => { entries.delete(key); },
  };
}

// The hosted functions on localhost, with an inbox that lasts until the server
// restarts. Nothing goes to Netlify.
export function localFeedbackPlugin() {
  const store = memoryFeedbackStore();
  const handlers = {
    [FEEDBACK_PATH]: createFeedbackHandler({ getInbox: () => store }),
    [`${FEEDBACK_PATH}/inbox`]: createFeedbackInboxHandler({ getInbox: () => store, getPassword: () => LOCAL_FEEDBACK_PASSWORD }),
  };
  const install = server => {
    server.middlewares.use(async (request, response, next) => {
      const handler = handlers[request.url?.split('?')[0]];
      if (!handler) return next();
      try {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const answer = await handler(new Request(new URL(request.url, `http://${request.headers.host}`), {
          method: request.method,
          headers: Object.entries(request.headers).filter(([, value]) => typeof value === 'string'),
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        }));
        response.writeHead(answer.status, Object.fromEntries(answer.headers));
        response.end(Buffer.from(await answer.arrayBuffer()));
      } catch (error) { next(error); }
    });
  };
  return { name: 'local-feedback', configureServer: install, configurePreviewServer: install };
}
