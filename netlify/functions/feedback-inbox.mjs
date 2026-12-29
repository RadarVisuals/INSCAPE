import { createHash, timingSafeEqual } from 'node:crypto';
import { FUNCTION_RESPONSE_SECURITY_HEADERS } from '../../scripts/productionSecurityPolicy.js';
import { FEEDBACK_INBOX_LIMIT, feedbackStore, readFeedbackInbox } from '../lib/feedbackStore.mjs';

const MIN_PASSWORD_LENGTH = 16;
const STYLE = `
:root { color-scheme: light dark; }
body { max-width: 720px; margin: 40px auto; padding: 0 20px 80px; font: 16px/1.5 system-ui, sans-serif; }
article { padding: 20px 0; border-top: 1px solid #8886; }
article p, article pre { margin: 8px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
label, summary { cursor: pointer; }
time, summary, pre { font-size: 13px; opacity: .75; }
button { position: sticky; bottom: 20px; padding: 10px 18px; font: inherit; cursor: pointer; }
`;
const HEADERS = {
  ...FUNCTION_RESPONSE_SECURITY_HEADERS,
  'content-security-policy': `default-src 'none'; style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'; `
    + "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  // Deleting checks the origin, and a browser hides that under no-referrer.
  'referrer-policy': 'same-origin',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
};
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = text => String(text).replace(/[&<>"']/gu, character => ENTITIES[character]);
const time = at => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Brussels' });

function page(content, status = 200, headers = {}) {
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Inscape feedback</title>'
    + `<meta name="viewport" content="width=device-width"><style>${STYLE}</style></head>`
    + `<body><h1>Feedback</h1>${content}</body></html>`;
  return new Response(html, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', ...headers } });
}

function messageHtml({ id, message, contact, details, receivedAt }) {
  return `<article><label><input type="checkbox" name="id" value="${escape(id)}"> `
    + `<strong>${escape(contact || 'No name')}</strong> <time>${escape(time(receivedAt))}</time></label>`
    + `<p>${escape(message)}</p>`
    + (details ? `<details><summary>Details</summary><pre>${escape(details)}</pre></details>` : '') + '</article>';
}

function inboxPage(messages) {
  if (!messages.length) return page('<p>No messages yet.</p>');
  const full = messages.length >= FEEDBACK_INBOX_LIMIT ? '<p><strong>The inbox is full. Delete messages to receive new ones.</strong></p>' : '';
  return page(`<p>${messages.length} of at most ${FEEDBACK_INBOX_LIMIT}, newest first.</p>${full}`
    + `<form method="post">${messages.map(messageHtml).join('')}<button>Delete ticked messages</button></form>`);
}

const digest = text => createHash('sha256').update(text).digest();
function knowsPassword(request, password) {
  const [scheme, value = ''] = (request.headers.get('authorization') || '').split(' ');
  if (scheme.toLowerCase() !== 'basic') return false;
  const given = Buffer.from(value, 'base64').toString('utf8');
  return timingSafeEqual(digest(given.slice(given.indexOf(':') + 1)), digest(password));
}

// The owner's page with every message. The browser itself asks for the password.
export function createFeedbackInboxHandler({
  getInbox = feedbackStore, getPassword = () => process.env.INSCAPE_FEEDBACK_PASSWORD,
} = {}) {
  return async function feedbackInbox(request) {
    const password = getPassword() || '';
    if (password.length < MIN_PASSWORD_LENGTH) {
      return page(`<p>Set INSCAPE_FEEDBACK_PASSWORD in Netlify, at least ${MIN_PASSWORD_LENGTH} characters, and deploy again. Messages are kept meanwhile.</p>`, 503);
    }
    if (!knowsPassword(request, password)) {
      return page('<p>This page needs the feedback password.</p>', 401,
        { 'www-authenticate': 'Basic realm="Inscape feedback", charset="UTF-8"' });
    }
    try {
      const inbox = getInbox();
      if (request.method === 'GET') return inboxPage(await readFeedbackInbox(inbox));
      if (request.method !== 'POST') return page('<p>Not supported.</p>', 405);
      const url = new URL(request.url);
      if (request.headers.get('origin') !== url.origin) return page('<p>Delete messages from this page only.</p>', 403);
      const ids = new URLSearchParams(await request.text()).getAll('id');
      await Promise.all(ids.map(id => inbox.delete(id)));
      return new Response(null, { status: 303, headers: { ...HEADERS, location: url.pathname } });
    } catch {
      console.error('[feedback-inbox] The inbox is unavailable');
      return page('<p>The inbox could not be read. Reload the page to try again.</p>', 503);
    }
  };
}

export default createFeedbackInboxHandler();
export const config = { path: '/api/feedback/inbox', method: ['GET', 'POST'] };
