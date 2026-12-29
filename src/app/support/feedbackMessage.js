// What a feedback message may hold. The form and the server both read it.
export const FEEDBACK_PATH = '/api/feedback';
export const FEEDBACK_LIMITS = Object.freeze({ message: 4000, contact: 120, details: 1200 });

const FIELDS = ['id', 'message', 'contact', 'details'];
const ID = /^[0-9a-f]{32}$/u;

export function readFeedbackMessage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (Object.keys(value).some(key => !FIELDS.includes(key))) return null;
  if (typeof value.id !== 'string' || !ID.test(value.id)) return null;
  const read = { id: value.id };
  for (const [field, limit] of Object.entries(FEEDBACK_LIMITS)) {
    const text = value[field] ?? '';
    if (typeof text !== 'string' || text.length > limit) return null;
    read[field] = text.trim();
  }
  return read.message ? read : null;
}
