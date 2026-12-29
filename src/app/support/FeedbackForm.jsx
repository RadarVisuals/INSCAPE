import { useState } from 'react';
import { ALPHA_SUPPORT_CODES, createAlphaSupportEvidence, formatAlphaSupportEvidence } from './alphaSupport.js';
import { keepFeedbackDraft, readFeedbackDraft, sendFeedback } from './feedbackClient.js';
import { FEEDBACK_LIMITS, FEEDBACK_PATH } from './feedbackMessage.js';
import './feedbackForm.css';

export default function FeedbackForm({ profileAddress }) {
  const [draft, setDraft] = useState(() => readFeedbackDraft());
  const [withDetails, setWithDetails] = useState(true);
  const [state, setState] = useState('writing');
  const [problem, setProblem] = useState('');
  const details = formatAlphaSupportEvidence(createAlphaSupportEvidence({
    code: ALPHA_SUPPORT_CODES.ALPHA_SUPPORT_REQUEST, phase: 'HELP', profileAddress,
  }));
  const sending = state === 'sending';

  const change = patch => {
    const next = { ...draft, ...patch };
    keepFeedbackDraft(next);
    setDraft(next);
    setState('writing');
  };
  const send = async event => {
    event.preventDefault();
    setState('sending');
    try {
      await sendFeedback({ ...draft, details: withDetails ? details : '' });
      keepFeedbackDraft({ message: '', contact: '' });
      setDraft(readFeedbackDraft());
      setState('sent');
    } catch (error) {
      setProblem(error.message);
      setState('failed');
    }
  };
  const copy = async () => {
    const text = [draft.message, draft.contact, withDetails && details].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setProblem('Copied. Send it to us where you received your invitation.');
    } catch {
      setProblem('Copying failed. Select your message above and copy it yourself.');
    }
  };

  if (state === 'sent') return (
    <div className="feedback-form">
      <p role="status">Thank you. Your message has arrived.</p>
      <button type="button" className="studio-window-link" onClick={() => setState('writing')}>Write another message</button>
    </div>
  );
  return (
    <form className="feedback-form" onSubmit={send}>
      <label>
        Your message
        <textarea required rows={5} maxLength={FEEDBACK_LIMITS.message} disabled={sending}
          placeholder="A question, an idea or something that does not work"
          value={draft.message} onChange={event => change({ message: event.target.value })} />
      </label>
      <label>
        Your name, and where we can answer you (optional)
        <input type="text" maxLength={FEEDBACK_LIMITS.contact} disabled={sending}
          value={draft.contact} onChange={event => change({ contact: event.target.value })} />
      </label>
      <label className="feedback-details-choice">
        <input type="checkbox" checked={withDetails} disabled={sending}
          onChange={event => setWithDetails(event.target.checked)} />
        Send these details along
      </label>
      {withDetails && <pre>{details}</pre>}
      <p className="studio-window-hint">
        Only what you see here is sent, and only the maker of Inscape reads it. Never send a seed phrase or a password.
        {import.meta.env.DEV && ` On localhost it goes to ${FEEDBACK_PATH}/inbox on this computer, until the server restarts.`}
      </p>
      {state === 'failed' && <p role="alert">{problem}</p>}
      <div className="studio-window-actions">
        <button type="submit" className="studio-window-primary" disabled={sending || !draft.message.trim()}>
          {sending ? 'Sending…' : state === 'failed' ? 'Try again' : 'Send'}
        </button>
        {state === 'failed' && <button type="button" className="studio-window-button" onClick={copy}>Copy message</button>}
      </div>
    </form>
  );
}
