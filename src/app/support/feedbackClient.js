import { FEEDBACK_PATH } from './feedbackMessage.js';

const DRAFT_KEY = 'inscape.feedback-draft';
const FAILED = 'Your message could not be sent. It is still here: try again, or copy it.';
const REASONS = {
  413: 'Your message is too long. Make it shorter and try again.',
  429: 'Too many messages in a short time. Yours is still here: try again in a few minutes.',
  507: 'The inbox is full. Your message is still here: copy it and send it to us yourself.',
};

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
const emptyDraft = () => ({ id: newId(), message: '', contact: '' });

// Words stay in this browser until they have arrived. The id stays the same
// too, so a second try never becomes a second message.
export function readFeedbackDraft(storage) {
  try {
    const { id, message, contact } = JSON.parse((storage ?? globalThis.localStorage).getItem(DRAFT_KEY));
    if ([id, message, contact].every(value => typeof value === 'string')) return { id, message, contact };
  } catch { /* No draft, or no storage: start empty. */ }
  return emptyDraft();
}

export function keepFeedbackDraft(draft, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    if (draft.message || draft.contact) target.setItem(DRAFT_KEY, JSON.stringify(draft));
    else target.removeItem(DRAFT_KEY);
  } catch { /* Without storage the words live as long as the window. */ }
}

// Resolves only once the server says the message is stored.
export async function sendFeedback(message, { fetchImpl = fetch, timeout = 20_000 } = {}) {
  let response, answer;
  try {
    response = await fetchImpl(FEEDBACK_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(timeout),
    });
    answer = await response.json();
  } catch { /* A page instead of an answer also means it did not arrive. */ }
  if (!response?.ok || answer?.received !== message.id) throw new Error(REASONS[response?.status] || FAILED);
}
