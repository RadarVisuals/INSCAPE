import { getStore } from '@netlify/blobs';

// Messages are small, but a flood of them must not fill the storage.
export const FEEDBACK_INBOX_LIMIT = 500;

export const feedbackStore = () => getStore({ name: 'inscape-feedback', consistency: 'strong' });

export async function readFeedbackInbox(store) {
  const { blobs } = await store.list();
  const messages = [];
  for (let start = 0; start < blobs.length; start += 25) {
    const batch = blobs.slice(start, start + 25);
    messages.push(...await Promise.all(batch.map(({ key }) => store.get(key, { type: 'json' }))));
  }
  return messages.filter(Boolean).sort((left, right) => right.receivedAt - left.receivedAt);
}
