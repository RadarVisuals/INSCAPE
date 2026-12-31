import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity, ArrowLeft, ArrowUpRight, Check, ChevronDown, CircleHelp, Copy, ExternalLink, Gift, LogOut, Monitor, QrCode,
  Settings, UserRound,
} from 'lucide-react';
import { getOfficialProfileUrl, shortProfileAddress } from './identity/domain/profileIdentity.js';
import { linkLabel, plainName, universalProfileName } from './identity/domain/plainName.js';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import AccountAvatar from '../ui/AccountAvatar.jsx';
import useUpAppBrowser from '../wallet/useUpAppBrowser.js';
import { VisitorPortrait } from './VisitorProfile.jsx';
import StudioOnComputer from '../studio/StudioOnComputer.jsx';
import { profileCardName } from './ProfileCardContent.jsx';
import { inscapeAvatarUrl } from './profilePicture.js';
import { useLinkedPersonas } from './linkedProfiles/LinkedProfiles.jsx';
import { usePersona } from './linkedProfiles/usePersona.js';
import ProfileAvatar from './ProfileAvatar.jsx';
import './profileStrip.css';

function viewTitle(view, name) {
  if (view === 'qr') return 'Address QR';
  if (view === 'address') return 'UP address';
  if (view === 'studio') return 'Studio';
  return 'Tip ' + name;
}

function OtherProfile({ address, onVisit }) {
  const { name, avatarUrl, avatarCandidates } = usePersona(address);
  return <button type="button" onClick={() => onVisit(address)}>
    <span className="strip-other-picture"><ProfileAvatar candidates={avatarCandidates} url={avatarUrl} alt=""
      fallback={<UserRound size={13} aria-hidden="true" />} /></span>{name}</button>;
}

// With `onlyMenu`, the header has no Inscape menu, so this one holds every tool.
export default function ProfileStrip({ address, account, model, accountStrip, phone, onlyMenu, onStudio,
  onPanel, onDisconnect, onProfile }) {
  // The UP app already shows the address, the QR code and the connection.
  const appShowsAccount = useUpAppBrowser() && accountStrip;
  const id = useId(), trigger = useRef(null), drawer = useRef(null), back = useRef(null);
  const [open, setOpen] = useState(false), [view, setView] = useState('details');
  const [qr, setQr] = useState(null), [message, setMessage] = useState('');
  const [amount, setAmount] = useState(''), [sending, setSending] = useState(false);
  const pending = useRef(false), addressField = useRef(null);
  const own = account?.address?.toLowerCase() === address.toLowerCase();
  const canTip = Boolean(account?.address && !own);
  const matching = model?.address?.toLowerCase() === address.toLowerCase() ? model : null;
  const identity = useProfileIdentity(open || !matching && !account?.name ? address : null);
  const official = matching?.officialProfile || identity;
  const shortAddress = shortProfileAddress(address);
  // The same name as on the card of the page.
  const cardName = accountStrip ? '' : profileCardName(matching);
  const name = cardName || plainName(accountStrip && account.name || official?.name || matching?.profile?.displayName) || shortAddress;
  // A card can carry any name, so the name read from LUKSO always stands here.
  const nameKnown = !['IDLE', 'LOADING', undefined].includes(identity?.status);
  const upName = !accountStrip && nameKnown ? universalProfileName(address, identity.name) : null;
  const links = matching ? matching.links?.filter(link => link.kind === 'AUTHORED') : identity?.links;
  const profileUrl = getOfficialProfileUrl(address);
  // Also without a card on the page, the maker's other profiles are in reach.
  // On a phone the maker's own page has only this one picture for them.
  const linked = useLinkedPersonas(accountStrip && !(phone && matching) ? null : address);
  const close = () => drawer.current?.hidePopover();
  const openPanel = panel => {
    close();
    onPanel(panel, trigger.current);
  };
  useEffect(() => {
    const panel = drawer.current;
    const toggle = () => {
      const shown = panel.matches(':popover-open');
      setOpen(shown);
      if (!shown) { setView('details'); setMessage(''); }
    };
    panel.addEventListener('toggle', toggle);
    return () => panel.removeEventListener('toggle', toggle);
  }, []);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current.getBoundingClientRect(), panel = drawer.current;
      const { clientWidth, clientHeight } = document.documentElement;
      const left = accountStrip ? rect.right - panel.offsetWidth : rect.left;
      panel.style.left = Math.max(8, Math.min(left, clientWidth - panel.offsetWidth - 8)) + 'px';
      // From the pill at the bottom of a phone it opens upward.
      const upward = rect.top > clientHeight / 2;
      const room = upward ? rect.top : innerHeight - rect.bottom;
      panel.style.top = upward ? 'auto' : (rect.bottom + 4) + 'px';
      panel.style.bottom = upward ? (clientHeight - rect.top + 12) + 'px' : 'auto';
      panel.style.maxHeight = Math.max(40, room - (upward ? 20 : 16)) + 'px';
    };
    place(); window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, accountStrip]);
  useEffect(() => {
    if (view !== 'qr') return;
    let live = true;
    import('./identity/addressQr.js').then(({ createAddressQrImage }) => {
      if (live) setQr(createAddressQrImage(address));
    }).catch(() => { if (live) setMessage('Could not load QR code.'); });
    return () => { live = false; };
  }, [view, address]);
  useEffect(() => { if (view === 'address') { addressField.current?.focus(); addressField.current?.select(); }
    else if (view !== 'details') back.current?.focus(); }, [view]);
  const change = next => { setMessage(''); setView(next); };
  const returnToDetails = () => {
    const previous = view; change('details');
    requestAnimationFrame(() => drawer.current?.querySelector('[data-view="' + previous + '"]')?.focus());
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setMessage('Address copied.'); }
    catch { change('address'); setMessage('Select and copy this address.'); }
  };
  const tip = async event => {
    event.preventDefault();
    if (!canTip || pending.current) return;
    pending.current = true; setSending(true); setMessage('');
    try {
      const { requestProfileTip } = await import('./requestProfileTip.js');
      await requestProfileTip(account.address, address, amount.trim());
      setAmount(''); setMessage('Tip submitted to the network.');
    } catch (error) { setMessage(error.shortMessage || error.message || 'Wallet request failed.'); }
    finally { pending.current = false; setSending(false); }
  };
  return <div className="profile-strip" data-account={accountStrip || undefined}>
    <button className={'strip-trigger ' + (accountStrip ? 'strip-account' : 'visitor-breadcrumb')} ref={trigger} type="button"
      popovertarget={id} aria-expanded={open} aria-label={accountStrip ? name + ' account' : 'Profile of ' + name} title={name}>
      {accountStrip ? <span className="visitor-account-avatar">
        <AccountAvatar account={account} model={matching}><UserRound size={14} /></AccountAvatar></span>
        : <VisitorPortrait src={inscapeAvatarUrl(matching) || official?.avatarUrl} className="visitor-avatar" />}
      {!phone && !accountStrip && <span className="strip-name">{name}</span>}
      {!phone && <ChevronDown size={11} aria-hidden="true" />}
    </button>
    <section className="strip-drawer studio__token-scope" id={id} ref={drawer} popover="auto"
      data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor"
      aria-label={name + ' profile details'}>
      {view === 'details' ? <>
        {(accountStrip || phone) && <strong>{name}</strong>}
        {!appShowsAccount && <div className="strip-identity-row">
          <div>
            {upName && <><small>Universal Profile</small><span className="strip-up-name">{upName}</span></>}
            <small>UP address</small><code title={address}>{shortAddress}</code>
          </div>
          <button type="button" onClick={copy} data-view="address" aria-label="Copy address" title="Copy address">
            {message === 'Address copied.' ? <Check size={15} /> : <Copy size={15} />}</button>
          <button type="button" data-view="qr" onClick={() => change('qr')} aria-label="QR code" title="QR code">
            <QrCode size={16} /></button>
        </div>}
        <div className="strip-actions">
          {onProfile && <button type="button" onClick={() => { close(); onProfile(); }}>
            <UserRound size={15} />{accountStrip ? 'My profile' : 'View profile'}</button>}
          {!appShowsAccount && <a href={profileUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={15} />{own ? 'Universal Profile' : 'Follow on UP'}</a>}
          {canTip && <button type="button" data-view="tip" onClick={() => change('tip')}><Gift size={15} />Tip LYX</button>}
          {accountStrip && <>
            {onlyMenu && <button type="button" disabled={!onPanel} onClick={() => openPanel('activity')}>
              <Activity size={15} />Activity</button>}
            <button type="button" disabled={!onPanel} onClick={() => openPanel('settings')}>
              <Settings size={15} />Settings</button>
            {onlyMenu && <button type="button" disabled={!onPanel} onClick={() => openPanel('help')}>
              <CircleHelp size={15} />Help & feedback</button>}
            {phone && onStudio && <button type="button" data-view="studio" onClick={() => change('studio')}>
              <Monitor size={15} />Open Studio on your computer</button>}
            {onlyMenu && !phone && onStudio && <button type="button" onClick={() => { close(); onStudio(); }}>
              <Monitor size={15} />Studio</button>}
            {!appShowsAccount && <button type="button" disabled={!onDisconnect} onClick={() => { close(); onDisconnect(); }}>
              <LogOut size={15} />Disconnect</button>}
          </>}
        </div>
        {linked && <nav className="strip-actions strip-others" aria-label="This maker's other profiles">
          <small>Also {name}</small>
          {linked.personas.slice(1).map(other => <OtherProfile key={other} address={other}
            onVisit={next => { close(); linked.visit(next); }} />)}
        </nav>}
        {links?.length > 0 && <details className="strip-links">
          <summary>Links</summary>
          <nav aria-label="Official profile links">{links.map(link =>
            <a key={link.id} href={link.url} target="_blank" rel="noreferrer">
              {linkLabel(link.label, link.url)}<ArrowUpRight size={12} /></a>)}</nav>
        </details>}
      </> : <>
        <header>
          <button ref={back} type="button" onClick={returnToDetails}><ArrowLeft size={14} /> Back</button>
          <strong>{viewTitle(view, name)}</strong>
        </header>
        {view === 'studio' && <div className="strip-studio">
          <StudioOnComputer />
          <button type="button" onClick={() => { close(); onStudio(); }}>See work saved on this device</button>
        </div>}
        {view === 'qr' ? <div className="strip-qr">
          {qr ? <img src={qr} alt={'QR code for ' + name + '’s UP address'} /> : <span>Loading QR…</span>}
          <code title={address}>{shortAddress}</code>
        </div>
          : view === 'address' ? <input ref={addressField} readOnly aria-label="Full UP address" value={address} />
          : canTip && <form onSubmit={tip}>
            {upName && <span className="strip-up-name">{upName}</span>}
            <code>{address}</code>
            <label>Amount in LYX<input required inputMode="decimal" value={amount}
              onChange={event => setAmount(event.target.value)} /></label>
            <button disabled={sending}>{sending ? 'Waiting for wallet…' : 'Review in wallet'}</button>
          </form>}
      </>}
      {message && <p role="status">{message}</p>}
    </section>
  </div>;
}
