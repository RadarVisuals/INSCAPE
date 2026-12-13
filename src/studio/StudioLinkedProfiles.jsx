import { useCallback, useEffect, useState } from 'react';
import { UserRound, X } from 'lucide-react';
import { useWalletStore } from '../wallet/useWalletStore.js';
import { useProfileIdentity } from '../profile/identity/index.js';
import { shortProfileAddress } from '../profile/identity/domain/profileIdentity.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';
import { addLinkedProfile, LINK_STATUS, removeLinkedProfile } from '../profile/linkedProfiles/linkedProfiles.js';
import { linkedProfilesRepository } from '../profile/linkedProfiles/linkedProfilesRepository.js';
import { writeLinkedProfiles } from '../profile/linkedProfiles/linkedProfilesWriter.js';
import { invitationsFor, rememberInvitation } from '../profile/linkedProfiles/linkedProfileInvitations.js';

const STATUS_TEXT = {
  [LINK_STATUS.LINKED]: 'Linked from both sides.',
  [LINK_STATUS.WAITING]: 'Waiting: sign in with that profile and confirm.',
  [LINK_STATUS.INVITED]: 'Asks to be linked with this profile.',
};

const WALLET_TEXT = {
  AWAITING_WALLET: 'Confirm the transaction in your Universal Profile extension.',
  CONFIRMING: 'Waiting for the transaction to be confirmed…',
};

function LinkedProfileRow({ link, busy, onConfirm, onRemove }) {
  const identity = useProfileIdentity(link.address);
  const name = identity?.name || shortProfileAddress(link.address);
  return <li className="studio-linked-row" data-status={link.status}>
    <span className="studio-linked-avatar">
      <ProfileAvatar candidates={identity?.profileImageCandidates} url={identity?.avatarUrl || null} alt=""
        fallback={<UserRound aria-hidden="true" />} />
    </span>
    <span className="studio-linked-name"><strong>{name}</strong><small>{STATUS_TEXT[link.status]}</small></span>
    {link.status === LINK_STATUS.INVITED
      ? <button type="button" className="studio-quiet-button" disabled={busy} onClick={() => onConfirm(link.address)}>Confirm</button>
      : <button type="button" className="studio-brand-remove" disabled={busy} onClick={() => onRemove(link.address)}
        aria-label={`Unlink ${name}`} title="Unlink"><X aria-hidden="true" /></button>}
  </li>;
}

// The owner's other Universal Profiles. A link is one transaction on each
// profile: this profile names the other, then the other confirms.
export default function StudioLinkedProfiles({ profileAddress }) {
  const [links, setLinks] = useState(null);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  const save = async (addresses, done, added = null) => {
    setBusy(true); setError(''); setStatus('');
    try {
      await writeLinkedProfiles({
        wallet: useWalletStore.getState(),
        repository: linkedProfilesRepository,
        profileAddress,
        addresses,
        onStatus: step => setStatus(WALLET_TEXT[step] || ''),
      });
      if (added) rememberInvitation(profileAddress, added);
      await load();
      setStatus(done);
      setTyped('');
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
    save(next, confirming ? 'Linked. Both profiles now confirm each other.'
      : 'Done. Now sign in with that profile and confirm the link there.', added);
  };
  const unlink = address => save(removeLinkedProfile(ownList, address), 'Unlinked.');

  return <section className="studio-brand studio-linked" aria-labelledby="studio-linked-heading">
    <h3 id="studio-linked-heading">Your other profiles</h3>
    <p className="studio-brand-note">Link the other Universal Profiles you make work with. A link shows only once both
      profiles have confirmed it, each with one transaction. Links are public on the blockchain.</p>
    {links === null && !error && <p className="studio-brand-note" role="status">Reading your links…</p>}
    {links?.length > 0 && <ul className="studio-linked-list">{links.map(item =>
      <LinkedProfileRow key={item.address} link={item} busy={busy} onConfirm={link} onRemove={unlink} />)}</ul>}
    <form className="studio-linked-add" onSubmit={event => { event.preventDefault(); link(typed); }}>
      <label className="studio-brand-field"><span>Profile address</span>
        <input value={typed} placeholder="0x…" spellCheck={false} autoComplete="off" disabled={busy}
          onChange={event => setTyped(event.target.value.trim())} /></label>
      <button type="submit" className="studio-quiet-button" disabled={busy || !typed || links === null}>Link</button>
    </form>
    {status && <p className="studio-brand-note" role="status">{status}</p>}
    {error && <p className="studio-brand-error" role="alert">{error}</p>}
  </section>;
}
