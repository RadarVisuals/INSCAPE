import { useEffect, useState } from 'react';
import { ChevronDown, Contrast } from 'lucide-react';
import { changeInterfaceMode, useInterfaceTheme } from '../theme/interfaceTheme.js';
import RackMenu from './RackMenu.jsx';
import { overviewRoomOpeners } from '../../studio/StudioRooms.jsx';
import '../../studio/editor/workflowTokens.css';
import '../../studio/editor/workflowTactile.css';
import '../../studio/editor/workflowFlat.css';
import './workspaceHeader.css';
import InscapeWordmark from './InscapeWordmark.jsx';

export const profileTabs = ['Profile', 'Gallery', 'Writing'];

export function HeaderThemeButton() {
  const { mode, error } = useInterfaceTheme();
  const dark = mode === 'dark';
  return <><button type="button" className="workspace-theme-button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    title={dark ? 'Light mode' : 'Dark mode'} onClick={() => changeInterfaceMode(dark ? 'light' : 'dark')}><Contrast size={17} aria-hidden="true" /></button>
    {error && <span className="workspace-header-error" role="alert">{error}</span>}</>;
}

export function StudioHeaderTools({ onStudio, studioMenu, children }) {
  return <div className="studio-header-tools">
    {studioMenu || (onStudio ? <button type="button" className="studio-header-label" onClick={onStudio}>Studio</button>
      : <span className="studio-header-label" aria-current="page">Studio</span>)}
    <HeaderThemeButton />
    {children}
  </div>;
}

export function WorkspaceBrand({ trigger, current, destinations, groups, editorActions = [], onPanel, onSearch, blocked,
  onOpen, onError }) {
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => { setMenu(null); trigger.current?.focus({ preventScroll: true }); };
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [menu, trigger]);
  const logo = <InscapeWordmark className="workspace-wordmark" />;
  if (!destinations) return <a className="workspace-brand" href="/" aria-label="Inscape home">{logo}</a>;
  const open = focusLast => {
    onOpen?.();
    const rect = trigger.current.getBoundingClientRect();
    setMenu({ anchor: { x: rect.left, y: rect.bottom }, focusLast });
  };
  const sections = {};
  function registerGroup(id, entries) {
    sections[id] = entries.map(({ children, ...entry }) => {
      const childId = id + ':' + entry.id;
      if (children?.length) registerGroup(childId, children);
      return { ...entry, id: childId };
    });
  }
  for (const [label, entries] of Object.entries(groups || {})) registerGroup(label, entries);
  // Studio opens a small submenu with its rooms.
  const studioRooms = overviewRoomOpeners(destinations.Studio);
  if (destinations.Studio && destinations.Curation) registerGroup('destination:Studio', [
    { id: 'start', label: 'Start', run: studioRooms.onStart, disabled: blocked },
    { id: 'profile', label: 'Profile page', run: studioRooms.onProfile, disabled: blocked },
    { id: 'scapes', label: 'Scapes', run: studioRooms.onScapes, disabled: blocked },
    { id: 'library', label: 'Library', run: destinations.Curation, disabled: blocked },
    ...(destinations.StudioWriting ? [{ id: 'writing', label: 'Writing', run: destinations.StudioWriting, disabled: blocked }] : []),
  ]);
  const commands = [
    ...(groups ? [{ id: 'search', label: 'Search commands...', disabled: !onSearch, run: onSearch }] : []),
    ...[...profileTabs, 'Studio'].map(label => ({ id: 'destination:' + label, label,
      checkable: true, selected: label === current, disabled: !destinations[label] || blocked, run: destinations[label] })),
    ...Object.keys(groups || {}).map((label, index) => ({ id: label, label, section: index === 0 ? 'Editor' : undefined })),
    ...editorActions,
    ...Object.entries({ activity: 'Activity', settings: 'Settings', ...(groups && { backup: 'Backup' }),
      help: 'Help & feedback' })
      .map(([id, label], index) => ({ id, label, section: index === 0 ? 'More' : undefined,
        disabled: !onPanel, run: source => onPanel(id, source) })),
  ];
  return <><button type="button" ref={trigger} className="workspace-brand" aria-label="Inscape menu" title="Inscape menu"
    aria-haspopup="menu" aria-expanded={Boolean(menu)} data-studio-panel-trigger
    onClick={() => menu ? setMenu(null) : open(false)}
    onKeyDown={event => {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); open(event.key === 'ArrowUp'); }
    }}>{logo}<ChevronDown size={12} aria-hidden="true" /></button>
    {menu && <RackMenu label="Inscape menu" className="workspace-command-menu studio__token-scope" palette="editor"
      studioOverlay viewportSubmenus {...menu} commands={commands} menuBarRef={trigger} returnFocus={trigger.current}
      onClose={() => setMenu(null)} getSubmenuCommands={id => sections[id]}
      onCommand={id => {
        const entry = [...commands, ...Object.values(sections).flat()].find(command => command.id === id);
        setMenu(null); trigger.current?.focus({ preventScroll: true });
        try { entry?.run?.(trigger.current); }
        catch (error) { if (onError) onError(error.message); else throw error; }
      }} />}</>;
}
