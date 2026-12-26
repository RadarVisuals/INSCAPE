import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { WorkspaceBrand } from '../../app/menus/WorkspaceHeader.jsx';
import { workspaceMenu, workspaceMenuCommands } from '../../app/menus/workspaceMenu.js';
import { changeInterfaceMode, useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import useUpAppBrowser from '../../wallet/useUpAppBrowser.js';
import { withCtrl, withCtrlShift } from './editorActions.js';
import CompositionStartTemplate, { isForProfilePage } from '../../ui/CompositionStartTemplate.jsx';
import { ArrowLeft } from 'lucide-react';
import { firstStepsSlot } from '../../profile/firstSteps/firstStepsSlot.js';
import EditorHeaderActions from './EditorHeaderActions.jsx';
import { LANDING_ID, MAX_COMPOSITIONS } from '../saving/domain/compositionCollection.js';
import { folderIds } from '../../profile/doors.js';
import { EditorCellEditingNotice, useEditorCells } from '../composition/EditorCellsContext.jsx';
import { toolIsVisible } from './spaceToolDockState.js';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import './editorMenuBar.css';


// The bar owns its screen boundary and name form. The document session saves
// composition changes and guards every transition.
export default function OwnerEditorMenuBar({ busy, hidden, preserveHeaderSpace, documentNavigation, onManageCompositions, onPublish, onUnpublishPage, onDisconnect,
  navigationRef, hostRef, navigation, focusOnMount, onPreview, onOpenPanel, onLibrary, onReturnToWorks, workspaceDestinations, returnLabel = 'Gallery', saveState, publicationState, dirty, history, onHistory, historyBlocked,
  preferences, onPreferencesChange, editorPreferences, artworkLayersOpen, onToggleLayers, creationBarVisible, onCreationBarChange, onSearchCommands, openPanels, commandSource }) {
  const cells = useEditorCells();
  const { mode } = useInterfaceTheme();
  // The UP app already shows the connection.
  const appShowsAccount = useUpAppBrowser();
  const camera = useSpaceCamera(), canvas = useCanvasArea();
  const docks = editorPreferences.tools;
  const layout = useSyncExternalStore(docks.subscribe, docks.getSnapshot);
  const navigatorPreference = editorPreferences.section('navigator');
  const navigatorOpen = useSyncExternalStore(navigatorPreference.subscribe, navigatorPreference.getSnapshot) === true;
  const bar = useRef(null), trigger = useRef(null), input = useRef(null);
  const measuredTop = useRef(0);
  const { setNavigationTop } = useSpaceView();
  useLayoutEffect(() => {
    const host = bar.current.closest('main') || hostRef.current;
    const measure = () => {
      if (!hidden) measuredTop.current = bar.current.getBoundingClientRect().bottom;
      const top = !hidden || preserveHeaderSpace ? measuredTop.current : 0;
      setNavigationTop(top);
      host?.style.setProperty('--workspace-navigation-top', `${top}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(bar.current); measure();
    return () => { observer.disconnect(); setNavigationTop(0); host?.style.removeProperty('--workspace-navigation-top'); };
  }, [hidden, preserveHeaderSpace, hostRef, setNavigationTop]);
  const [form, setForm] = useState(null), [name, setName] = useState('');
  const [start, setStart] = useState('empty'), [place, setPlace] = useState(null);
  const [error, setError] = useState('');
  const { items, activeId } = documentNavigation;
  // One way back. A folder is on the Profile page; for a scape opened in Studio it
  // is all scapes, and the Profile page has a room of its own there.
  const fromStudio = returnLabel === 'Studio' || returnLabel === 'Scapes';
  const back = cells?.inFolder ? { label: 'Profile page', open: () => documentNavigation.select(LANDING_ID) }
    : fromStudio && onManageCompositions && activeId !== LANDING_ID
    ? { label: 'All scapes', open: onManageCompositions }
    : { label: fromStudio ? 'Studio' : returnLabel, open: onReturnToWorks };
  const profilePage = activeId === LANDING_ID, inFolder = Boolean(cells?.inFolder);
  // A folder is reached from its tile on the Profile page.
  const folders = folderIds(cells?.store.readComposition(LANDING_ID)?.draft), scapes = items.filter(item => !folders.includes(item.id));
  // On the Profile page itself a new grid can only be a scape.
  const asksPlace = !profilePage;
  const forProfilePage = asksPlace && isForProfilePage(start, place);
  const documentName = profilePage ? 'Profile page' : items.find(item => item.id === activeId)?.name || 'Untitled';
  const blocked = Boolean(busy || historyBlocked || camera.locked);
  const reason = historyBlocked || (busy ? 'The preview is opening.' : camera.locked ? 'Close the work you are viewing first.' : undefined);
  useLayoutEffect(() => { if (focusOnMount) trigger.current?.focus({ preventScroll: true }); }, [focusOnMount]);
  useLayoutEffect(() => { if (form) { input.current?.focus(); input.current?.select?.(); } }, [form]);
  useLayoutEffect(() => { setForm(null); setError(''); }, [hidden, activeId]);
  const formTrigger = useRef(null);
  const closeForm = () => { setForm(null); setError(''); (formTrigger.current || trigger.current)?.focus(); formTrigger.current = null; };
  const perform = action => { try { action(); setError(''); return true; } catch (failure) { setError(failure.message); return false; } };
  const startForm = (kind, source = trigger.current) => {
    formTrigger.current = source;
    setName('Scape ' + (items.length + 1));
    setStart('empty'); setPlace(null); setForm(kind);
  };
  const command = (id, label, run, state = {}) => ({ id, label, run, ...state });
  const check = (id, label, selected, run, state = {}) => command(id, label, run, { checkable: true, selected, ...state });
  const change = patch => onPreferencesChange(current => ({ ...current, ...patch }));
  const historyCommands = ['undo', 'redo'].map(id => command(id, id === 'undo' ? 'Undo' : 'Redo',
    () => onHistory(id), { disabled: blocked || !history[id], reason: reason || (history[id] ? undefined : `Nothing to ${id}.`),
      shortcut: id === 'undo' ? withCtrl('Z') : withCtrlShift('Z') }));
  const zoomCommands = [
    command('zoom-in', 'Zoom in', () => navigation.navigatorZoom(Math.min(300, camera.getCamera().scale * 125)), { disabled: camera.locked }),
    command('zoom-out', 'Zoom out', () => navigation.navigatorZoom(Math.max(10, camera.getCamera().scale * 80)), { disabled: camera.locked }),
    command('fit-canvas', 'Fit canvas in view', navigation.navigatorHome, { disabled: camera.locked }),
    command('actual-size', 'Actual size · 100%', navigation.resetZoom, { disabled: camera.locked, shortcut: withCtrl('0') }),
  ];
  const newScape = command('new', '+ New scape', source => startForm('new', source), { disabled: blocked || items.length >= MAX_COMPOSITIONS,
    reason: reason || (items.length >= MAX_COMPOSITIONS ? `You have ${MAX_COMPOSITIONS} scapes, the most there can be.` : undefined) });
  const commands = {
    Canvas: [
      newScape,
      { id: 'compositions', label: 'Scapes', children: scapes.length
        ? scapes.map(item => check(item.id, item.name, activeId === item.id, () => documentNavigation.select(item.id)))
        : [command('empty', 'Create your first scape with + New scape.', undefined, { disabled: true })] },
      ...(inFolder ? [] : [command('delete', 'Delete this draft…', () => setForm('delete'), { disabled: blocked })]),
      ...(profilePage && onUnpublishPage ? [command('unpublish', 'Unpublish Profile page…', onUnpublishPage, { disabled: blocked })] : []),
      command('settings', profilePage ? 'Profile page settings' : inFolder ? 'Folder settings' : 'Scape settings', () => {
        cells?.openSettings();
        docks.change({ type: 'open', tab: 'Inspector' });
      }, { disabled: blocked }),
      command('preview', 'Preview', () => onPreview(trigger.current), { disabled: blocked }),
    ],
    Edit: historyCommands,
    View: [
      ...zoomCommands,
      command('focus', 'Focus selection', navigation.focusSelection, { disabled: camera.locked || !navigation.canFocusSelection, shortcut: 'F', reason: navigation.canFocusSelection ? undefined : 'Select something first.' }),
      command('back', 'Previous view', navigation.goBack, { disabled: camera.locked || !navigation.canGoBack, reason: navigation.canGoBack ? undefined : 'There is no earlier view.' }),
      check('snap', 'Snap', preferences.snap, () => change({ snap: !preferences.snap })),
      check('grid', 'Guides', preferences.gridMode !== 'NONE', () => change({ gridMode: preferences.gridMode === 'NONE' ? 'DOTS' : 'NONE' })),
      check('outside', 'Show outside canvas', canvas.showOutside, () => canvas.setShowOutside(value => !value)),
    ],
    Tools: [
      check('library', 'Library', openPanels.includes('library'), () => onLibrary(trigger.current)),
      ...(navigation.openGroups ? [command('groups', 'Groups', navigation.openGroups, { disabled: camera.locked })] : []),
      check('drawing', 'Drawing toolbar', creationBarVisible, () => onCreationBarChange(!creationBarVisible)),
      check('Layers', 'Layers', artworkLayersOpen, onToggleLayers),
      check('Inspector', 'Inspector', toolIsVisible(layout, 'Inspector'),
        () => docks.change({ type: toolIsVisible(layout, 'Inspector') ? 'close' : 'open', tab: 'Inspector' })),
      check('navigator', 'Navigator', navigatorOpen, () => navigatorPreference.update(!navigatorOpen)),
    ],
  };
  const menu = { current: 'Studio', groups: commands, destinations: workspaceDestinations, blocked, onPanel: onOpenPanel,
    onDisconnect: appShowsAccount ? undefined : onDisconnect,
    onSearch: !camera.locked && onSearchCommands,
    editorActions: onManageCompositions ? [command('manage', 'All scapes', onManageCompositions, { disabled: blocked })] : [] };
  // The Actions popup searches this same menu, and the buttons beside it.
  useLayoutEffect(() => {
    commandSource.current = () => [
      ...workspaceMenuCommands(workspaceMenu(menu)),
      ...(onPublish ? [command('publish', 'Publish…', onPublish, { disabled: blocked, group: 'Page' })] : []),
      command('theme', mode === 'dark' ? 'Light mode' : 'Dark mode', () => changeInterfaceMode(mode === 'dark' ? 'light' : 'dark'),
        { group: 'View', keywords: 'theme' }),
    ].map(item => ({ ...item, reason: item.disabled ? item.reason || reason : undefined, run: source => perform(() => item.run(source)) }));
    return () => { commandSource.current = null; };
  });
  return <><div hidden={hidden} inert={hidden ? '' : undefined} className="editor-menu-shell" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor" data-studio-overlay data-space-selection-tools>
    <header className="workspace-header editor-menu-bar" data-document={activeId} ref={node => { bar.current = node; navigationRef.current = node; }}>
      <div className="editor-menu-start">
        {!hidden && <WorkspaceBrand key={activeId} {...menu} trigger={trigger} onError={setError}
          onOpen={() => { setForm(null); setError(''); }} />}
        {back.open && <button className="editor-return-link" type="button" aria-label={'Back to ' + back.label}
          disabled={blocked} onClick={() => perform(back.open)}><ArrowLeft size={16} aria-hidden="true" /><span>{back.label}</span></button>}
        {profilePage || inFolder ? <span className="editor-page-name" title={documentName}>{inFolder && <i aria-hidden="true">/</i>}{documentName}</span>
          : <span className="editor-workspace-context" title={documentName}>Scape · <span className="editor-workspace-name">{documentName}</span></span>}
      </div>
      <div ref={firstStepsSlot} className="first-steps-slot" />
      <EditorHeaderActions key={activeId}
        onPublish={onPublish && (() => perform(onPublish))}
        {...{ saveState, publicationState, dirty, onPreview, blocked }} />
    </header>
    {(form || error) && <div className="editor-menu-feedback">
      {form === 'delete' && <section role="alertdialog" aria-label="Delete this draft" aria-describedby="delete-canvas-question" className="editor-menu-form"
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeForm(); } }}>
        <span id="delete-canvas-question">Delete “{documentName}” from this device? This permanently removes the draft and its edit history. Published versions stay online.</span>
        <div><button type="button" ref={input} onClick={closeForm}>Cancel</button>
          <button type="button" disabled={blocked} onClick={() => {
            if (perform(documentNavigation.remove)) closeForm();
          }}>Delete draft</button></div>
      </section>}
      {form === 'new' && <form role="dialog" aria-label="New scape" className="editor-menu-form"
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeForm(); } }}
        onSubmit={event => { event.preventDefault(); if (perform(() => {
          if (forProfilePage) documentNavigation.openProfilePage();
          else documentNavigation.create(name.trim(), start);
        })) closeForm(); }}>
        <CompositionStartTemplate value={start} onChange={setStart} place={place} onPlace={asksPlace ? setPlace : undefined}
          hasProfilePage={documentNavigation.hasProfilePage} />
        <label>Name<input ref={input} value={name} maxLength={64} required disabled={forProfilePage} onChange={event => setName(event.target.value)} /></label>
        <div><button type="submit">{forProfilePage ? 'Open Profile page' : 'Create scape'}</button><button type="button" onClick={closeForm}>Cancel</button></div>
      </form>}
      {error && <p className="editor-menu-error" role="alert">{error}<button type="button" onClick={() => setError('')}>Dismiss</button></p>}
    </div>}
  </div>
    {!hidden && <EditorCellEditingNotice />}
  </>;
}
