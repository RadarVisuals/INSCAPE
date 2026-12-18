import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Menu, Settings } from 'lucide-react';
import { changeInterfaceMode, useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import { HeaderThemeButton, profileTabs, WorkspaceBrand } from '../app/menus/WorkspaceHeader.jsx';
import ProfileStrip from './ProfileStrip.jsx';
import './visitorProfile.css';

export default function VisitorHeader({ model, account, works, current = works ? 'Gallery' : 'Profile',
  emptyTabs = [], toolbarRef, onProfile, onWorks, onWriting, ownerDestinations, onPanel, onDisconnect, onConnect }) {
  const trigger = useRef(null);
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
  // The owner sees one more room: the Studio.
  const studio = own && ownerDestinations?.Studio;
  const tabs = { Profile: onProfile, Gallery: onWorks, Writing: onWriting, ...(studio && { Studio: ownerDestinations.Studio }) };
  const tabLabels = studio ? [...profileTabs, 'Studio'] : profileTabs;
  // A visitor never meets a room with nothing in it; the owner keeps every
  // room, because an empty one is where making starts.
  const shownTabs = own ? tabLabels : tabLabels.filter(label => label === current || !emptyTabs.includes(label));
  const destinations = account && { ...(own && tabs), ...ownerDestinations };
  const accountMenu = account?.address && <ProfileStrip key={account.address} address={account.address}
    accountStrip onProfile={ownerDestinations?.Profile} {...{ account, model, onPanel, onDisconnect }} />;
  return <header className="workspace-header visitor-header">
    <div className="visitor-navigation">
    <div className="visitor-signature">
      <WorkspaceBrand trigger={trigger} current={own ? current : null}
        destinations={destinations} onPanel={onPanel} />
      {!own && model?.address && <ProfileStrip key={model.address} address={model.address} {...{ account, model, onProfile }} />}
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
    {toolbarRef && <div className="visitor-toolbar-slot" ref={toolbarRef} />}
    <div className="visitor-tools">
      <HeaderThemeButton />
      {!account?.address && onPanel && <button className="workspace-theme-button" type="button" aria-label="Settings" title="Settings"
        onClick={event => onPanel('settings', event.currentTarget)}><Settings size={16} aria-hidden="true" /></button>}
      {accountMenu || (onConnect && <button className="visitor-connect" type="button" onClick={onConnect}>Connect profile</button>)}
      <VisitorMenu onSettings={!account?.address && onPanel ? trigger => onPanel('settings', trigger) : null}
        onConnect={!account?.address ? onConnect : null} />
    </div>
  </header>;
}

// On a phone the theme, settings and sign-in buttons live in this one menu.
function VisitorMenu({ onSettings, onConnect }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const { mode } = useInterfaceTheme();
  const dark = mode === 'dark';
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
    <button ref={button} type="button" aria-label="Menu" aria-haspopup="menu" aria-expanded={open}
      onClick={() => setOpen(value => !value)}><Menu size={19} aria-hidden="true" /></button>
    {open && <div className="visitor-popover" role="menu">
      <button type="button" role="menuitem" onClick={choose(() => changeInterfaceMode(dark ? 'light' : 'dark'))}>
        {dark ? 'Light mode' : 'Dark mode'}</button>
      {onSettings && <button type="button" role="menuitem" onClick={choose(() => onSettings(button.current))}>Settings</button>}
      {onConnect && <button type="button" role="menuitem" onClick={choose(onConnect)}>Connect profile</button>}
    </div>}
  </div>;
}
