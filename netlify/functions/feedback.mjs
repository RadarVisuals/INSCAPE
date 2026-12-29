import { FUNCTION_RESPONSE_SECURITY_HEADERS } from '../../scripts/productionSecurityPolicy.js';
import { readFeedbackMessage } from '../../src/app/support/feedbackMessage.js';
import { FEEDBACK_INBOX_LIMIT, feedbackStore } from '../lib/feedbackStore.mjs';

const MAX_BYTES = 32 * 1024;

const answer = (body, status) => Response.json(body, {
  status, headers: { ...FUNCTION_RESPONSE_SECURITY_HEADERS, 'cache-control': 'no-store' },
});

// Stores what the form shows, plus the time. No IP address or browser string.
export function createFeedbackHandler({ getInbox = feedbackStore, now = Date.now } = {}) {
  return async function feedback(request) {
    if (request.method !== 'POST') return answer({ error: 'METHOD_NOT_ALLOWED' }, 405);
    if (request.headers.get('origin') !== new URL(request.url).origin) return answer({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
    if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
      return answer({ error: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
    }
    if (Number(request.headers.get('content-length')) > MAX_BYTES) return answer({ error: 'TOO_LARGE' }, 413);
    const text = await request.text();
    if (Buffer.byteLength(text) > MAX_BYTES) return answer({ error: 'TOO_LARGE' }, 413);
    let message = null;
    try { message = readFeedbackMessage(JSON.parse(text)); } catch { /* Refused below. */ }
    if (!message) return answer({ error: 'INVALID_MESSAGE' }, 422);
    try {
      const inbox = getInbox();
      const { blobs } = await inbox.list();
      const known = blobs.some(({ key }) => key === message.id);
      if (!known && blobs.length >= FEEDBACK_INBOX_LIMIT) return answer({ error: 'INBOX_FULL' }, 507);
      await inbox.setJSON(message.id, { ...message, receivedAt: now() });
    } catch {
      console.error('[feedback] The message could not be stored');
      return answer({ error: 'NOT_STORED' }, 503);
    }
    return answer({ received: message.id }, 201);
  };
}

export default createFeedbackHandler();
export const config = {
  path: '/api/feedback', method: 'POST',
  // The free Netlify plan allows two of these rules for the whole site. The
  // other one guards publishing, so the inbox relies on its password alone.
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 180, windowLimit: 6 },
};
