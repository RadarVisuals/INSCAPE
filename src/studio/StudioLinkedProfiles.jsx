import { useCallback, useEffect, useState } from 'react';
import { Plus, UserRound, X } from 'lucide-react';
import { useWalletStore } from '../wallet/useWalletStore.js';
import { usePersona } from '../profile/linkedProfiles/usePersona.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';
import { addLinkedProfile, LINK_STATUS, removeLinkedProfile } from '../profile/linkedProfiles/linkedProfiles.js';
import { linkedProfilesRepository } from '../profile/linkedProfiles/linkedProfilesRepository.js';
import { writeLinkedProfiles } from '../profile/linkedProfiles/linkedProfilesWriter.js';
import { invitationsFor, rememberInvitation } from '../profile/linkedProfiles/linkedProfileInvitations.js';

const STATUS_TEXT = {
  [LINK_STATUS.LINKED]: 'Also you',
  [LINK_STATUS.WAITING]: 'Not confirmed yet: sign in with this profile and confirm.',
  [LINK_STATUS.INVITED]: 'Says it is also you. Confirm to link them.',
};

const WALLET_TEXT = {
  AWAITING_WALLET: 'Confirm the transaction in your Universal Profile extension.',
  CONFIRMING: 'Waiting for the transaction to be confirmed…',
};

function PersonaLine({ address, note }) {
  const { name, avatarUrl, avatarCandidates } = usePersona(address);
  return <>
    <span className="studio-linked-avatar">
      <ProfileAvatar candidates={avatarCandidates} url={avatarUrl} alt="" fallback={<UserRound aria-hidden="true" />} />
    </span>
    <span className="studio-linked-name"><strong>{name}</strong><small>{note}</small></span>
  </>;
}

function LinkedProfileRow({ link, busy, onConfirm, onRemove }) {
  const { name } = usePersona(link.address);
  return <li className="studio-linked-row" data-status={link.status}>
    <PersonaLine address={link.address} note={STATUS_TEXT[link.status]} />
    {link.status === LINK_STATUS.INVITED
      ? <button type="button" className="studio-quiet-button" disabled={busy} onClick={() => onConfirm(link.address)}>Confirm</button>
      : <button type="button" className="studio-brand-remove" disabled={busy} onClick={() => onRemove(link.address)}
        aria-label={`Unlink ${name}`} title="Unlink"><X aria-hidden="true" /></button>}
  </li>;
}

const REVIEW_TEXT = {
  link: 'Link this profile to',
  confirm: 'Confirm the link with',
  unlink: 'Unlink this profile from',
};

// The wallet only shows data keys and codes, so say first in words what the
// transaction does and which address in it is which profile.
function ChangeReview({ change, onContinue, onCancel }) {
  const { name } = usePersona(change.address);
  return <div className="studio-linked-review" role="group" aria-label="Check before signing">
    <p><strong>{REVIEW_TEXT[change.kind]} {name}.</strong></p>
    <p className="studio-brand-note">Your Universal Profile window will show this as data keys and long codes:
      that is the list of linked profiles. In it, <code>{change.address}</code> is {name}. One transaction, nothing else changes.</p>
    <div className="studio-linked-review-actions">
      <button type="button" className="studio-accent-button" onClick={onContinue}>Continue to wallet</button>
      <button type="button" className="studio-quiet-button" onClick={onCancel}>Cancel</button>
    </div>
  </div>;
}

// The owner's other Universal Profiles. A link is one transaction on each
// profile: this profile names the other, then the other confirms.
export default function StudioLinkedProfiles({ profileAddress }) {
  const [links, setLinks] = useState(null);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async signal => {
    const candidates = invitationsFor(profileAddress);
    const next = await linkedProfilesRepository.resolve(profileAddress, { candidates, signal });
    setLinks(next);
    return next;
  }, [profileAddress]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message || 'Your linked profiles could not be read.');
    });
    return () => controller.abort();
  }, [load]);

  const ownList = (links || []).filter(link => link.status !== LINK_STATUS.INVITED).map(link => link.address);

  const save = async ({ change, done, added = null }) => {
    setReview(null); setBusy(true); setError(''); setStatus('');
    try {
      await writeLinkedProfiles({
        getWallet: useWalletStore.getState,
        repository: linkedProfilesRepository,
        profileAddress,
        change,
        onStatus: step => setStatus(WALLET_TEXT[step] || ''),
      });
      if (added) rememberInvitation(profileAddress, added);
      await load();
      setStatus(done);
      setTyped('');
      setAdding(false);
    } catch (failure) {
      setStatus('');
      setError(failure.shortMessage || failure.message || 'Nothing changed.');
    } finally { setBusy(false); }
  };

  const link = address => {
    let next;
    try { next = addLinkedProfile(ownList, profileAddress, address); }
    catch (failure) { setError(failure.message); return; }
    const added = next[next.length - 1];
    const confirming = links?.some(item => item.address === added && item.status === LINK_STATUS.INVITED);
    setError('');
    setReview({ kind: confirming ? 'confirm' : 'link', address: added, added,
      change: list => addLinkedProfile(list, profileAddress, added),
      done: confirming ? 'Linked. Both profiles now confirm each other.'
        : 'Done. Now sign in with that profile and confirm the link there.' });
  };
  const unlink = address => setReview({ kind: 'unlink', address,
    change: list => removeLinkedProfile(list, address), done: 'Unlinked.' });

  return <section className="studio-brand studio-linked" aria-labelledby="studio-linked-heading">
    <h3 id="studio-linked-heading">You, under another name</h3>
    <p className="studio-brand-note">Do you also make work with another Universal Profile? Link them, and visitors see
      that both are you and slide from one page to the other. It shows once both profiles have confirmed it, each with one
      transaction. Links are public on the blockchain.</p>
    {links === null && !error && <p className="studio-brand-note" role="status">Reading your links…</p>}
    {links && <ul className="studio-linked-list" data-chain={links.length > 0 || undefined}>
      <li className="studio-linked-row"><PersonaLine address={profileAddress} note="This profile" /></li>
      {links.map(item => <LinkedProfileRow key={item.address} link={item} busy={busy || Boolean(review)}
        onConfirm={link} onRemove={unlink} />)}
    </ul>}
    {links && !adding && <button type="button" className="studio-quiet-button studio-linked-new" onClick={() => setAdding(true)}>
      <Plus size={14} aria-hidden="true" />Add another name</button>}
    {adding && <form className="studio-linked-add" onSubmit={event => { event.preventDefault(); link(typed); }}>
      <label className="studio-brand-field"><span>Address of your other Universal Profile</span>
        <input value={typed} placeholder="0x…" spellCheck={false} autoComplete="off" disabled={busy || Boolean(review)}
          onChange={event => setTyped(event.target.value.trim())} /></label>
      <button type="submit" className="studio-quiet-button" disabled={busy || Boolean(review) || !typed || links === null}>Link</button>
    </form>}
    {review && <ChangeReview change={review} onContinue={() => save(review)} onCancel={() => setReview(null)} />}
    {status && <p className="studio-brand-note" role="status">{status}</p>}
    {error && <p className="studio-brand-error" role="alert">{error}</p>}
  </section>;
}
