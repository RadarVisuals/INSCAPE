import { useEffect, useState } from 'react';
import { ChevronDown, Contrast } from 'lucide-react';
import { changeInterfaceMode, useInterfaceTheme } from '../theme/interfaceTheme.js';
import RackMenu from './RackMenu.jsx';
import '../../studio/editor/workflowTokens.css';
import '../../studio/editor/workflowTactile.css';
import '../../studio/editor/workflowFlat.css';
import './workspaceHeader.css';
import InscapeWordmark from './InscapeWordmark.jsx';
import { workspaceMenu } from './workspaceMenu.js';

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

export function WorkspaceBrand({ trigger, onOpen, onError, ...items }) {
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => { setMenu(null); trigger.current?.focus({ preventScroll: true }); };
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [menu, trigger]);
  const logo = <InscapeWordmark className="workspace-wordmark" />;
  if (!items.destinations) return <a className="workspace-brand" href="/" aria-label="Inscape home">{logo}</a>;
  const open = focusLast => {
    onOpen?.();
    const rect = trigger.current.getBoundingClientRect();
    setMenu({ anchor: { x: rect.left, y: rect.bottom }, focusLast });
  };
  const { commands, sections } = workspaceMenu(items);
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
