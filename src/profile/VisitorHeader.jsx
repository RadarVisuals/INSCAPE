import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Menu, Settings } from 'lucide-react';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import { HeaderThemeButton, WorkspaceBrand } from '../app/menus/WorkspaceHeader.jsx';
import { profileTabs } from '../app/menus/workspaceMenu.js';
import { overviewRoomOpeners } from '../studio/studioRoom.js';
import useMediaQuery, { PHONE_WIDTH } from '../ui/useMediaQuery.js';
import { shortProfileAddress } from './identity/domain/profileIdentity.js';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import ProfileStrip from './ProfileStrip.jsx';
import { profileCardName } from './ProfileCardContent.jsx';
import useRestingHeader from './useRestingHeader.js';
import './visitorProfile.css';

// On a phone the browser's own bars and the page behind the edges take the
// colour of the top bar, so no lighter seam shows around it.
function useBrowserColour(header, active) {
  const { mode, colours } = useInterfaceTheme();
  useLayoutEffect(() => {
    if (!active || !header.current) return undefined;
    const colour = getComputedStyle(header.current, '::before').backgroundColor;
    const meta = document.querySelector('meta[name="theme-color"]');
    const surfaces = [document.documentElement, document.body];
    const before = meta?.content;
    meta?.setAttribute('content', colour);
    for (const surface of surfaces) surface.style.backgroundColor = colour;
    return () => {
      if (before) meta.setAttribute('content', before);
      for (const surface of surfaces) surface.style.removeProperty('background-color');
    };
  }, [header, active, mode, colours]);
}

// On a phone the top bar names whose page this is.
function PageName({ model }) {
  const cardName = profileCardName(model);
  const identity = useProfileIdentity(cardName ? null : model.address);
  const name = cardName || identity?.name || shortProfileAddress(model.address);
  return <span className="visitor-page-name" title={name}>{name}</span>;
}

// The name appears once it is known, not first as an address. On a slow
// network the address stands in after a moment. The wait is counted per profile,
// because the header mounts again when the page replaces its opening screen.
const NAME_WAIT = 2000;
const waitingSince = new Map();
function useNameKnown(model) {
  const address = model?.address;
  const identity = useProfileIdentity(address);
  const known = Boolean(model?.brand?.displayName) || !['IDLE', 'LOADING'].includes(identity?.status);
  const [lateFor, setLateFor] = useState(null);
  useLayoutEffect(() => {
    if (known) { waitingSince.delete(address); return undefined; }
    if (!waitingSince.has(address)) waitingSince.set(address, Date.now());
    const left = waitingSince.get(address) + NAME_WAIT - Date.now();
    if (left <= 0) { setLateFor(address); return undefined; }
    const timer = setTimeout(() => setLateFor(address), left);
    return () => clearTimeout(timer);
  }, [address, known]);
  return known || lateFor === address;
}

export default function VisitorHeader({ model, account, works, current = works ? 'Gallery' : 'Profile',
  emptyTabs = [], onProfile, onWorks, onWriting, ownerDestinations, onPanel, onDisconnect, onConnect }) {
  const trigger = useRef(null);
  const phone = useMediaQuery(PHONE_WIDTH);
  const header = useRef(null);
  useBrowserColour(header, phone);
  // In the maker's own rooms the bar always stays.
  useRestingHeader(header, current !== 'Studio');
  const tabList = useRef(null);
  const hasProfile = Boolean(model);
  useLayoutEffect(() => {
    const list = tabList.current, active = list?.querySelector('[aria-current="page"]');
    if (!active) return;
    const revealActiveTab = () => {
      const tab = active.getBoundingClientRect(), bounds = list.getBoundingClientRect();
      if (tab.left < bounds.left) list.scrollLeft += tab.left - bounds.left;
      else if (tab.right > bounds.right) list.scrollLeft += tab.right - bounds.right;
    };
    revealActiveTab();
    const resize = new ResizeObserver(revealActiveTab);
    resize.observe(list);
    return () => resize.disconnect();
  }, [current, hasProfile]);

  const own = Boolean(account?.address && account.address.toLowerCase() === model?.address?.toLowerCase());
  // The owner sees one more room, where there is space to work: the Studio.
  const openStudio = overviewRoomOpeners(ownerDestinations?.Studio)?.onStart;
  const studio = !phone && own && openStudio;
  const tabs = { Profile: onProfile, Gallery: onWorks, Writing: onWriting, ...(studio && { Studio: openStudio }) };
  const tabLabels = studio ? [...profileTabs, 'Studio'] : profileTabs;
  // A visitor never meets a room with nothing in it; the owner keeps every
  // room, because an empty one is where making starts.
  const shownTabs = own ? tabLabels : tabLabels.filter(label => label === current || !emptyTabs.includes(label));
  const destinations = account && { ...(own && tabs), ...ownerDestinations };
  const accountMenu = account?.address && <ProfileStrip key={account.address} address={account.address}
    accountStrip phone={phone} onlyMenu={phone || !own} onStudio={openStudio}
    onProfile={ownerDestinations?.Profile} {...{ account, model, onPanel, onDisconnect }} />;
  const visited = !own && model?.address && <ProfileStrip key={model.address} address={model.address}
    {...{ account, model, phone, onProfile }} />;
  const named = useNameKnown(own ? null : model);
  return <header ref={header} className="workspace-header visitor-header">
    <div className="visitor-navigation">
    {/* Whose page it is comes first: the visited maker, or Inscape in the
        maker's own rooms. It has one width, so the tabs never move. */}
    <div className="visitor-signature">
      {visited ? named && visited : (phone && own ? <PageName model={model} />
        : <WorkspaceBrand trigger={trigger} current={own ? current : null}
          destinations={phone ? undefined : destinations} onPanel={onPanel} />)}
    </div>
    {/* One room alone needs no tabs. */}
    {model && shownTabs.length > 1 ? <nav ref={tabList} aria-label="Profile navigation" className="visitor-tabs">
      {shownTabs.map(label => <button type="button" key={label} disabled={label !== current && !tabs[label]}
        aria-current={label === current ? 'page' : undefined} onClick={tabs[label]}>
        {label}
        {label === current && <span aria-hidden="true" className="visitor-tab-line" />}
      </button>)}
    </nav> : null}
    </div>
    <div className="visitor-tools">
      <HeaderThemeButton />
      {!account?.address && onPanel && <button className="workspace-theme-button" type="button" aria-label="Settings" title="Settings"
        onClick={event => onPanel('settings', event.currentTarget)}><Settings size={16} aria-hidden="true" /></button>}
      {!account?.address && onPanel && <button className="workspace-theme-button" type="button" aria-label="Help & feedback"
        title="Help & feedback" onClick={event => onPanel('help', event.currentTarget)}><CircleHelp size={16} aria-hidden="true" /></button>}
      {accountMenu || (onConnect && <button className="visitor-connect" type="button" data-sign-in-return onClick={onConnect}>Connect profile</button>)}
      {!account?.address && <VisitorMenu onPanel={onPanel} onConnect={onConnect} />}
    </div>
  </header>;
}

// On a phone this is the one menu until a profile is connected; then the
// avatar opens it (ProfileStrip).
function VisitorMenu({ onPanel, onConnect }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);
  const choose = action => () => {
    setOpen(false);
    action();
  };
  return <div className="visitor-menu visitor-more" ref={root}>
    <button ref={button} type="button" data-sign-in-return={onConnect ? '' : undefined} aria-label="Menu" aria-haspopup="menu" aria-expanded={open}
      onClick={() => setOpen(value => !value)}><Menu size={19} aria-hidden="true" /></button>
    {open && <div className="visitor-popover" role="menu">
      {onPanel && <>
        <button type="button" role="menuitem" onClick={choose(() => onPanel('settings', button.current))}>Settings</button>
        <button type="button" role="menuitem" onClick={choose(() => onPanel('help', button.current))}>Help & feedback</button>
      </>}
      {onConnect && <button type="button" role="menuitem" onClick={choose(onConnect)}>Connect profile</button>}
    </div>}
  </div>;
}
