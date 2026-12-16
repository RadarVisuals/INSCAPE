import { useCallback, useContext, useEffect, useState } from 'react';
import { UserRound, X } from 'lucide-react';
import { useWalletStore } from '../wallet/useWalletStore.js';
import { useProfileIdentity } from '../profile/identity/index.js';
import { shortProfileAddress } from '../profile/identity/domain/profileIdentity.js';
import ProfileAvatar from '../profile/ProfileAvatar.jsx';
import { addLinkedProfile, LINK_STATUS, removeLinkedProfile } from '../profile/linkedProfiles/linkedProfiles.js';
import { linkedProfilesRepository } from '../profile/linkedProfiles/linkedProfilesRepository.js';
import { writeLinkedProfiles } from '../profile/linkedProfiles/linkedProfilesWriter.js';
import { invitationsFor, rememberInvitation } from '../profile/linkedProfiles/linkedProfileInvitations.js';
import { normalizeProfileAddress } from '../library/config.js';
import { ProfileSwitch, rememberLinkToConfirm, takeLinkToConfirm } from '../app/profileSwitch.js';

const STATUS_TEXT = {
  [LINK_STATUS.LINKED]: 'Linked from both sides.',
  [LINK_STATUS.WAITING]: 'Waiting for this profile to confirm.',
  [LINK_STATUS.INVITED]: 'Asks to be linked with this profile.',
};

const WALLET_TEXT = {
  AWAITING_WALLET: 'Confirm the transaction in your Universal Profile extension.',
  CONFIRMING: 'Waiting for the transaction to be confirmed…',
};

function LinkedProfileRow({ link, busy, onConfirm, onRemove, onSwitch }) {
  const identity = useProfileIdentity(link.address);
  const name = identity?.name || shortProfileAddress(link.address);
  return <li className="studio-linked-row" data-status={link.status}>
    <span className="studio-linked-avatar">
      <ProfileAvatar candidates={identity?.profileImageCandidates} url={identity?.avatarUrl || null} alt=""
        fallback={<UserRound aria-hidden="true" />} />
    </span>
    <span className="studio-linked-name"><strong>{name}</strong><small>{STATUS_TEXT[link.status]}</small></span>
    {link.status === LINK_STATUS.WAITING && onSwitch && <button type="button" className="studio-quiet-button" disabled={busy}
      onClick={() => onSwitch(link.address)}>Sign in as {name}</button>}
    {link.status === LINK_STATUS.INVITED
      ? <button type="button" className="studio-quiet-button" disabled={busy} onClick={() => onConfirm(link.address)}>Confirm</button>
      : <button type="button" className="studio-brand-remove" disabled={busy} onClick={() => onRemove(link.address)}
        aria-label={`Unlink ${name}`} title="Unlink"><X aria-hidden="true" /></button>}
  </li>;
}

// What each change means, in the other profile's own name.
const REVIEW_TEXT = {
  link: name => [`Link ${name}.`, `Then sign in as ${name} and confirm. Only then does the link show.`],
  confirm: name => [`Confirm the link with ${name}.`, 'Then both profiles show each other.'],
  unlink: name => [`Unlink ${name}.`, `It stops showing right away. ${name} doesn't need to agree.`],
};

// The wallet only shows data keys and codes, so say first in words what the
// transaction does and which address in it is which profile.
function ChangeReview({ change, onContinue, onCancel }) {
  const identity = useProfileIdentity(change.address);
  const name = identity?.name || shortProfileAddress(change.address);
  const [title, meaning] = REVIEW_TEXT[change.kind](name);
  return <div className="studio-linked-review" role="group" aria-label="Check before signing">
    <p><strong>{title}</strong></p>
    <p>{meaning}</p>
    <p className="studio-brand-note">One transaction. Your wallet shows it as codes; in it,
      {' '}<code>{change.address}</code> is {name}.</p>
    <div className="studio-linked-review-actions">
      <button type="button" className="studio-accent-button" onClick={() => onContinue(name)}>Continue to wallet</button>
      <button type="button" className="studio-quiet-button" onClick={onCancel}>Cancel</button>
    </div>
  </div>;
}

// Adding an address to this profile's own list: a new link, or the
// confirmation of one the other profile already made.
function linkChange(links, profileAddress, address) {
  const own = links.filter(link => link.status !== LINK_STATUS.INVITED).map(link => link.address);
  const next = addLinkedProfile(own, profileAddress, address);
  const added = next[next.length - 1];
  const confirming = links.some(item => item.address === added && item.status === LINK_STATUS.INVITED);
  return { kind: confirming ? 'confirm' : 'link', address: added, addresses: next, added,
    done: name => confirming ? `Linked with ${name}.` : `Done. Now sign in as ${name} and confirm.` };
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
  const switchProfile = useContext(ProfileSwitch);

  const load = useCallback(async signal => {
    const candidates = invitationsFor(profileAddress);
    const next = await linkedProfilesRepository.resolve(profileAddress, { candidates, signal });
    setLinks(next);
    // Signed in as this profile right after linking it: ask it straight away.
    const from = takeLinkToConfirm(profileAddress, normalizeProfileAddress);
    if (from && next.some(item => item.address === from && item.status === LINK_STATUS.INVITED)) {
      setReview(linkChange(next, profileAddress, from));
    }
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

  const save = async ({ addresses, done, added = null }) => {
    setReview(null); setBusy(true); setError(''); setStatus('');
    try {
      await writeLinkedProfiles({
        getWallet: useWalletStore.getState,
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
    try { setReview(linkChange(links || [], profileAddress, address)); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  const switchTo = switchProfile && (address => {
    rememberLinkToConfirm(profileAddress, address);
    switchProfile(address);
  });
  const waiting = links?.some(item => item.status === LINK_STATUS.WAITING);
  const unlink = address => setReview({ kind: 'unlink', address,
    addresses: removeLinkedProfile(ownList, address), done: name => `Unlinked ${name}.` });

  return <section className="studio-brand studio-linked" aria-labelledby="studio-linked-heading">
    <h3 id="studio-linked-heading">Your other profiles</h3>
    <p>Want to show your other profile(s) from this one? Link them.</p>
    <p className="studio-brand-note">Each profile confirms once. Either one can unlink on its own.
      Links are public on the blockchain.</p>
    {links === null && !error && <p className="studio-brand-note" role="status">Reading your links…</p>}
    {links?.length > 0 && <ul className="studio-linked-list">{links.map(item =>
      <LinkedProfileRow key={item.address} link={item} busy={busy || Boolean(review)} onConfirm={link} onRemove={unlink}
        onSwitch={switchTo} />)}</ul>}
    {waiting && switchTo && <p className="studio-brand-note">Signing in as the other profile works with your browser
      extension, or with the code for the Universal Profile app on your phone. Inscape then asks it to confirm.</p>}
    <form className="studio-linked-add" onSubmit={event => { event.preventDefault(); link(typed); }}>
      <label className="studio-brand-field"><span>Profile address</span>
        <input value={typed} placeholder="0x…" spellCheck={false} autoComplete="off" disabled={busy || Boolean(review)}
          onChange={event => setTyped(event.target.value.trim())} /></label>
      <button type="submit" className="studio-quiet-button" disabled={busy || Boolean(review) || !typed || links === null}>Link</button>
    </form>
    {review && <ChangeReview change={review} onCancel={() => setReview(null)}
      onContinue={name => save({ ...review, done: review.done(name) })} />}
    {status && <p className="studio-brand-note" role="status">{status}</p>}
    {error && <p className="studio-brand-error" role="alert">{error}</p>}
  </section>;
}
