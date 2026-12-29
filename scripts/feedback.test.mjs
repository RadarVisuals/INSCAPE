import assert from 'node:assert/strict';
import test from 'node:test';
import { createFeedbackHandler } from '../netlify/functions/feedback.mjs';
import { createFeedbackInboxHandler } from '../netlify/functions/feedback-inbox.mjs';
import { FEEDBACK_INBOX_LIMIT } from '../netlify/lib/feedbackStore.mjs';
import { FEEDBACK_LIMITS } from '../src/app/support/feedbackMessage.js';
import { keepFeedbackDraft, readFeedbackDraft, sendFeedback } from '../src/app/support/feedbackClient.js';
import { memoryFeedbackStore } from './localFeedback.js';

const SITE = 'https://inscape.example';
const PASSWORD = 'a-long-test-password';
const id = number => String(number).padStart(32, '0');
const message = (patch = {}) => ({ id: id(1), message: 'The button does nothing', contact: 'Ana', details: 'browser: CHROME/140', ...patch });
const post = (body, headers = {}) => new Request(`${SITE}/api/feedback`, {
  method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const inboxRequest = ({ password = PASSWORD, ...init } = {}) => new Request(`${SITE}/api/feedback/inbox`, {
  ...init, headers: { ...(password && { authorization: `Basic ${btoa(`kevin:${password}`)}` }), ...init.headers },
});
function service(store = memoryFeedbackStore()) {
  return {
    store,
    send: createFeedbackHandler({ getInbox: () => store, now: () => Date.UTC(2026, 11, 29, 12) }),
    inbox: createFeedbackInboxHandler({ getInbox: () => store, getPassword: () => PASSWORD }),
  };
}

test('a message arrives in the inbox, once, with only what was sent', async () => {
  const { send, inbox, store } = service();
  assert.equal((await send(post(message()))).status, 201);
  assert.equal((await send(post(message()))).status, 201);
  assert.equal((await store.list()).blobs.length, 1);
  assert.deepEqual(Object.keys(await store.get(id(1))), ['id', 'message', 'contact', 'details', 'receivedAt']);
  const html = await (await inbox(inboxRequest())).text();
  assert.match(html, /The button does nothing/u);
  assert.match(html, /Ana/u);
});

test('only the password opens the inbox, and no password keeps it closed', async () => {
  const { send, inbox, store } = service();
  await send(post(message()));
  for (const password of ['', 'wrong', `${PASSWORD}x`]) {
    for (const method of ['GET', 'POST']) {
      const answer = await inbox(inboxRequest({ password, method }));
      assert.equal(answer.status, 401);
      assert.doesNotMatch(await answer.text(), /The button/u);
    }
  }
  for (const unset of [undefined, '', 'short']) {
    const closed = createFeedbackInboxHandler({ getInbox: () => store, getPassword: () => unset });
    assert.equal((await closed(inboxRequest({ password: unset }))).status, 503);
  }
});

test('a message cannot put code in the inbox', async () => {
  const { send, inbox } = service();
  const attack = '<script>alert(1)</script>"><img src=x>';
  await send(post(message({ message: attack, contact: attack, details: attack })));
  const answer = await inbox(inboxRequest());
  assert.doesNotMatch(await answer.text(), /<script|<img/u);
  assert.match(answer.headers.get('content-security-policy'), /default-src 'none'/u);
});

test('the owner deletes messages from the inbox page only', async () => {
  const { send, inbox, store } = service();
  await send(post(message()));
  await send(post(message({ id: id(2) })));
  const remove = origin => inbox(inboxRequest({ method: 'POST', body: new URLSearchParams({ id: id(1) }), headers: { origin } }));
  assert.equal((await remove('https://elsewhere.example')).status, 403);
  assert.equal((await store.list()).blobs.length, 2);
  assert.equal((await remove(SITE)).status, 303);
  assert.deepEqual((await store.list()).blobs, [{ key: id(2) }]);
});

test('foreign, oversized, malformed and overflowing messages are refused', async () => {
  const { send, store } = service();
  const status = async request => (await send(request)).status;
  assert.equal(await status(post(message(), { origin: 'https://elsewhere.example' })), 403);
  assert.equal(await status(post(message(), { 'content-type': 'text/plain' })), 415);
  assert.equal(await status(post('x'.repeat(40_000))), 413);
  for (const wrong of ['nonsense', message({ message: ' ' }), message({ id: '../x' }), message({ ip: '1.2.3.4' }),
    message({ message: 'x'.repeat(FEEDBACK_LIMITS.message + 1) })]) assert.equal(await status(post(wrong)), 422);
  // The longest message in the widest letters still fits.
  assert.equal(await status(post(message({ message: '語'.repeat(FEEDBACK_LIMITS.message) }))), 201);
  for (let number = 1; number <= FEEDBACK_INBOX_LIMIT; number += 1) await store.setJSON(id(number), message({ id: id(number) }));
  assert.equal(await status(post(message({ id: id(9999) }))), 507);
  const broken = createFeedbackHandler({ getInbox: () => { throw new Error('offline'); } });
  assert.equal((await broken(post(message()))).status, 503);
});

test('the form says sent only when the server confirms this message', async () => {
  const via = answer => sendFeedback(message(), { fetchImpl: async () => answer });
  await via(Response.json({ received: id(1) }, { status: 201 }));
  await assert.rejects(via(new Response('<!doctype html>', { status: 200 })), /still here/u);
  await assert.rejects(via(Response.json({ received: id(2) })), /still here/u);
  await assert.rejects(via(new Response('', { status: 429 })), /few minutes/u);
  await assert.rejects(sendFeedback(message(), { fetchImpl: async () => { throw new TypeError('offline'); } }), /still here/u);
});

test('a draft survives closing the window and keeps its id', () => {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  const draft = { ...readFeedbackDraft(storage), message: 'Half a sentence' };
  keepFeedbackDraft(draft, storage);
  assert.deepEqual(readFeedbackDraft(storage), draft);
  keepFeedbackDraft({ message: '', contact: '' }, storage);
  assert.notEqual(readFeedbackDraft(storage).id, draft.id);
  assert.equal(readFeedbackDraft(null).message, '');
});
