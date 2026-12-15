import { useCallback, useEffect, useState } from 'react';
import { publicationJournal } from '../storage/publicationJournal.js';
import { createPublicationRecovery } from '../storage/publicationRecovery.js';

const recover = createPublicationRecovery();
const unreadable =
  'Local publication recovery could not be read. Publishing is paused to preserve the existing record.';

export function usePublicationRecovery(profileAddress, publicationStatus, busy) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(null);
  // These transitions request a fresh journal read. Results belong to that
  // attempt, so changing profile/status or retrying hides the previous result.
  const context = JSON.stringify([profileAddress, publicationStatus, busy, attempt]);
  useEffect(() => {
    let current = true;
    let record;
    try {
      record = publicationJournal.read(profileAddress);
    } catch {
      setState({ context, record: null, error: unreadable, value: null });
      return;
    }
    const snapshot = { context, record, error: null, value: null };
    setState(snapshot);
    if (!busy && record) {
      recover(record).then(value => {
        if (current) setState({ ...snapshot, value });
      });
    }
    return () => {
      current = false;
    };
  }, [profileAddress, busy, context]);

  const check = useCallback(() => setAttempt(value => value + 1), []);
  const snapshot = state?.context === context ? state : null;
  const value = snapshot?.value;
  // A result that stays unknown can be set aside once the owner has checked
  // their wallet; without that, publishing would stay paused for good.
  const acknowledge = useCallback(() => {
    if (!snapshot?.record || !['PUBLISHED', 'FAILED', 'UNKNOWN'].includes(value?.status)) return null;
    try {
      publicationJournal.remove(snapshot.record);
      check();
      return { result: value.result || null };
    } catch {
      check();
      return null;
    }
  }, [snapshot, value, check]);

  useEffect(() => {
    globalThis.addEventListener('storage', check);
    return () => globalThis.removeEventListener('storage', check);
  }, [check]);

  return {
    record: snapshot?.record || null,
    blocked: !snapshot || Boolean(snapshot.record || snapshot.error),
    status: snapshot?.error ? 'UNAVAILABLE' : value?.status || 'CHECKING',
    message:
      snapshot?.error ||
      value?.message ||
      'Checking the previous publication. No wallet request will be sent.',
    check,
    acknowledge,
  };
}
