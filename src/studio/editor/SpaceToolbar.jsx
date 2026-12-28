import { createElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Hand, Image, MousePointer2, Search, Square, Type } from 'lucide-react';
import { searchActions } from './editorActions.js';
import './workflowTactile.css';
import './workflowFlat.css';
import './spaceToolbar.css';

const EMPTY_COMMANDS = [];
export const POINTERS = [
  { id: 'select', label: 'Select', icon: MousePointer2, shortcut: 'V' },
  { id: 'hand', label: 'Hand', icon: Hand, shortcut: 'H' },
];
const POPUP_LABELS = { commands: 'Search commands', pointer: 'Pointer tools', shapes: 'Shapes' };

function CommandIcon({ icon }) {
  return isValidElement(icon) ? icon : icon ? createElement(icon, { 'aria-hidden': true }) : null;
}

// This view owns only its popup and keyboard focus. Space supplies current
// tool/selection state and commands; module actions retain their existing owners.
export default function SpaceToolbar({
  activeTool = 'select', onToolChange, onOpenCommandSearch, onToggleLibrary, libraryOpen = false,
  getActions, addCommands = EMPTY_COMMANDS, shapeCommands = EMPTY_COMMANDS, shapePreference,
  hidden = false, searchRequest = null, searchScopeRef, searchEnabled = true,
}) {
  const rootRef = useRef(null), barRef = useRef(null), popupRef = useRef(null), searchRef = useRef(null);
  const triggerRef = useRef(null), requestRef = useRef(searchRequest);
  const [popup, setPopup] = useState(null), [query, setQuery] = useState('');
  const popupId = useId();
  const [lastShape, setLastShape] = useState(() => shapePreference?.getSnapshot());
  const [lastPointer, setLastPointer] = useState('select');
  const activeShape = shapeCommands.find(item => item.id === activeTool);
  const activeShapeId = activeShape?.id;
  const shape = activeShape || shapeCommands.find(item => item.id === lastShape) || shapeCommands[0];
  const pointerCommands = POINTERS.map(item => ({ ...item, selected: item.id === activeTool, onSelect: () => onToolChange?.(item.id) }));
  const pointer = pointerCommands.find(item => item.selected) || pointerCommands.find(item => item.id === lastPointer);
  const cellTool = addCommands.find(item => item.id === 'cell');
  const textTool = addCommands.find(item => item.id === 'text');
  useEffect(() => {
    if (activeShapeId) {
      setLastShape(activeShapeId);
      if (shapePreference && shapePreference.getSnapshot() !== activeShapeId) shapePreference.update(activeShapeId);
    }
    if (activeTool === 'select' || activeTool === 'hand') setLastPointer(activeTool);
  }, [activeTool, activeShapeId, shapePreference]);
  const searching = popup === 'commands' && Boolean(query.trim());
  const visibleCommands = !popup ? EMPTY_COMMANDS : popup === 'pointer' ? pointerCommands
    : popup === 'shapes' ? shapeCommands.map(item => ({ ...item, selected: item.id === shape?.id }))
      : searching ? searchActions(getActions().all, query) : getActions().short;
  // What Enter runs, so it stands out while typing.
  const first = searching ? visibleCommands.find(command => !command.disabled) : null;

  const close = (restoreFocus = false) => {
    setPopup(null); setQuery('');
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };
  const open = useCallback((name, trigger) => {
    if (name === 'commands') onOpenCommandSearch?.();
    triggerRef.current = trigger;
    setPopup(name); setQuery('');
  }, [onOpenCommandSearch]);
  const toggle = (name, event) => popup === name ? close() : open(name, event.currentTarget);

  useLayoutEffect(() => {
    if (hidden) return;
    const bar = rootRef.current;
    if (!bar) return;
    // Popup clearance belongs to this toolbar. Writing inherited geometry on
    // the entire Space invalidates every article when its geometry changes.
    const previous = bar.style.getPropertyValue('--space-toolbar-clearance');
    const measure = () => {
      const rectangle = bar.getBoundingClientRect();
      const clearance = `${Math.ceil(rectangle.height)}px`;
      if (bar.style.getPropertyValue('--space-toolbar-clearance') !== clearance)
        bar.style.setProperty('--space-toolbar-clearance', clearance);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      if (previous) bar.style.setProperty('--space-toolbar-clearance', previous);
      else bar.style.removeProperty('--space-toolbar-clearance');
    };
  }, [hidden]);

  useEffect(() => {
    if (searchRequest === requestRef.current) return;
    requestRef.current = searchRequest;
    if (searchEnabled && searchRequest) open('commands', searchRequest.trigger);
  }, [searchRequest, searchEnabled, open]);
  useEffect(() => {
    if (hidden) { setPopup(current => current === 'commands' ? current : null); setQuery(''); }
  }, [hidden]);
  useEffect(() => {
    if (!searchEnabled) { setPopup(null); setQuery(''); }
  }, [searchEnabled]);
  useEffect(() => {
    if (!searchEnabled) return;
    const key = event => {
      const scope = searchScopeRef?.current || rootRef.current?.closest('main') || rootRef.current?.parentElement;
      if (!scope?.contains(event.target) || event.defaultPrevented || event.isComposing || event.altKey
        || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k'
        || event.target.closest('input,textarea,select,[contenteditable=true],[role=textbox],iframe,[data-immersive]')) return;
      event.preventDefault(); event.stopPropagation();
      open('commands', event.target);
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [searchEnabled, searchScopeRef, open]);
  useLayoutEffect(() => {
    if (!popup) return;
    if (popup === 'commands') searchRef.current?.focus({ preventScroll: true });
    else popupRef.current?.querySelector('[data-toolbar-command]:not(:disabled)')?.focus({ preventScroll: true });
  }, [popup]);

  useEffect(() => {
    if (!popup) return;
    const outside = event => {
      if (!rootRef.current?.contains(event.target)) { setPopup(null); setQuery(''); }
    };
    const escape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); event.stopPropagation();
      setPopup(null); setQuery('');
      triggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [popup]);

  const choose = command => {
    if (command.disabled) return;
    if (shapeCommands.some(item => item.id === command.id)) setLastShape(command.id);
    close(true);
    (command.run || command.onSelect)?.(triggerRef.current);
  };
  const navigatePopup = event => {
    if (event.defaultPrevented) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (event.target.tagName === 'INPUT' && ['Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const buttons = [...popupRef.current.querySelectorAll('[data-toolbar-command]:not(:disabled)')];
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : current < 0 ? event.key === 'ArrowUp' ? buttons.length - 1 : 0
        : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus({ preventScroll: true });
    buttons[next]?.scrollIntoView({ block: 'nearest' });
  };
  const navigateToolbar = event => {
    if (!event.target.closest('button')) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const buttons = [...barRef.current.querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus({ preventScroll: true });
  };
  const toolButton = (label, icon, action, props) => <button type="button"
    className="space-toolbar__button workflow-tactile-control workflow-tactile-control--quiet"
    aria-label={label} title={label} onClick={event => { close(); action?.(event.currentTarget); }} {...props}>
    <CommandIcon icon={icon} />
  </button>;
  const menuButton = (name, icon, label, props) => <button type="button"
    className={`space-toolbar__button workflow-tactile-control workflow-tactile-control--quiet${name === 'commands' ? '' : ' space-toolbar__arrow'}`}
    aria-label={label} title={label} aria-expanded={popup === name} aria-haspopup="dialog"
    aria-controls={popup === name ? popupId : undefined} onClick={event => toggle(name, event)} {...props}><CommandIcon icon={icon} /></button>;

  if (hidden && popup !== 'commands') return null;
  return <div ref={rootRef} className="space-toolbar" data-space-toolbar data-studio-overlay
    data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor">
    {popup && <section ref={popupRef} id={popupId} className="space-toolbar__popup" data-popup={popup} role="dialog" aria-label={POPUP_LABELS[popup]} onKeyDown={navigatePopup}
      tabIndex={-1} /* pressing the scrollbar keeps focus here, so the popup stays open */>
      {popup === 'commands' && <div className="space-toolbar__search">
        <Search aria-hidden="true" /><input ref={searchRef} aria-label="Search commands" placeholder="Search commands…" value={query}
          autoComplete="off" spellCheck={false} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && first) { event.preventDefault(); choose(first); } }} />
      </div>}
      <div className="space-toolbar__commands">
        {visibleCommands.map((command, index) => <div key={command.id}>
          {!searching && command.group && command.group !== visibleCommands[index - 1]?.group && <div className="space-toolbar__group">{command.group}</div>}
          <button type="button" data-toolbar-command data-first={command === first || undefined} className="space-toolbar__command workflow-tactile-control workflow-tactile-control--quiet" disabled={command.disabled}
            title={command.reason || undefined} aria-pressed={typeof command.selected === 'boolean' ? command.selected : undefined}
            onClick={() => choose(command)}>
            <span className="space-toolbar__command-icon"><CommandIcon icon={command.icon} /></span>
            <span className="space-toolbar__command-copy"><span>{command.label}</span>{command.disabled && command.reason && <small>{command.reason}</small>}</span>
            {command.selected && <Check aria-hidden="true" />}
            {searching && command.group && <small>{command.group}</small>}
            {command.shortcut && <kbd>{command.shortcut}</kbd>}
          </button>
        </div>)}
        {!visibleCommands.length && <p className="space-toolbar__empty">No matching commands.</p>}
      </div>
    </section>}
    <div hidden={hidden} ref={barRef} className="space-toolbar__bar" role="toolbar" aria-label="Creation tools" onKeyDown={navigateToolbar}>
      <div className="space-toolbar__split">
        {toolButton(`${pointer.label} tool`, pointer.icon, pointer.onSelect, { 'aria-pressed': pointer.selected, 'aria-keyshortcuts': pointer.shortcut })}
        {menuButton('pointer', ChevronDown, 'Pointer tools')}
      </div>
      {cellTool && toolButton('Cell tool', cellTool.icon, cellTool.onSelect, { disabled: cellTool.disabled, 'aria-pressed': activeTool === 'cell', 'aria-keyshortcuts': 'C' })}
      <div className="space-toolbar__split">
        {toolButton(`${shape?.label || 'Rectangle'} tool`, shape?.icon || Square, shape?.onSelect,
          { disabled: !shape || shape.disabled, 'aria-pressed': Boolean(activeShape), 'aria-keyshortcuts': shape?.shortcut })}
        {menuButton('shapes', ChevronDown, 'Shapes')}
      </div>
      {toolButton('Text tool', Type, () => onToolChange?.('text'), { 'aria-keyshortcuts': 'T', 'aria-pressed': activeTool === 'text', disabled: textTool?.disabled })}
      {toolButton('Artwork library', Image, onToggleLibrary, { 'aria-expanded': libraryOpen })}
      <span className="space-toolbar__divider" aria-hidden="true" />
      {menuButton('commands', Search, 'Search commands', { 'aria-keyshortcuts': 'Control+k Meta+k', disabled: !searchEnabled })}
    </div>
  </div>;
}
