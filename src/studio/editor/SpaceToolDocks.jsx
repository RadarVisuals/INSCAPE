import { useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import SpaceToolPanel from './SpaceToolPanel.jsx';
import SpaceLayers from './SpaceLayers.jsx';
import LibraryPicks from '../../library/LibraryPicks.jsx';
import SpaceSharedTools, { SpaceInspectorTitle } from './SpaceSharedTools.jsx';
import { activeToolTab, SPACE_TOOL_GROUPS, toolGroup, toolIsVisible, visibleToolTabs } from './spaceToolDockState.js';
import './spaceToolDocks.css';
import { useSideDock } from './SpaceSideDock.jsx';
import { LibraryChoiceLine } from './LibraryChoice.jsx';
import { useCurrentChoice, useLibraryChoice } from './libraryChoiceContext.js';
import useClickedWork, { useFreeCanvas } from '../image/useClickedWork.js';

const noSubscription = () => () => {};

// Two fixed side panels: Layers and Library on the left, the Inspector on the
// right. Tools stay mounted while closed, so they keep their state.
export default function SpaceToolDocks({
  controller, hidden, navigationRef, historyBlocked, hostRef, colourPreference,
  libraryProps, libraryOnly = false, returnFocusRefs, onPlacingWork, onWorkPlaced,
}) {
  const prefix = useId();
  const layout = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const sideDock = useSideDock();
  const leftHidden = useSyncExternalStore(sideDock?.subscribe || noSubscription, () => Boolean(sideDock?.getSnapshot().layout.collapsed?.left));
  const tabs = useRef(new Map());
  const dispatch = controller.change;
  const choices = useLibraryChoice(), choice = useCurrentChoice(choices);
  const clickedWork = useClickedWork({ hostRef, onPlacing: onPlacingWork, onPlaced: onWorkPlaced });
  const freeCanvas = useFreeCanvas();
  const allowed = tab => !libraryOnly || tab === 'Library';
  const isVisible = tab => !hidden && allowed(tab) && toolIsVisible(layout, tab);
  const libraryMounted = useRef(false);
  if (isVisible('Library')) libraryMounted.current = true;
  const focusTab = tab => tabs.current.get(tab)?.focus({ preventScroll: true });

  const handledFocus = useRef(null);
  useLayoutEffect(() => {
    const tab = layout.focusRequest?.tab;
    if (!tab || handledFocus.current === layout.focusRequest || hidden || !allowed(tab)) return;
    handledFocus.current = layout.focusRequest;
    sideDock?.reveal(`tools:${toolGroup(tab).id}`);
    const frame = requestAnimationFrame(() => focusTab(tab));
    return () => cancelAnimationFrame(frame);
  });

  const close = tab => {
    const group = toolGroup(tab);
    const next = visibleToolTabs(layout, group).find(item => item !== tab);
    dispatch({ type: 'close', tab });
    requestAnimationFrame(() => {
      const active = document.activeElement;
      // Focus that already moved somewhere else belongs to the user.
      if (active !== document.body && active?.isConnected) return;
      if (next) { focusTab(next); return; }
      const fallback = returnFocusRefs?.[tab]?.current
        || navigationRef?.current?.querySelector('.workspace-brand[aria-haspopup="menu"]');
      (fallback || hostRef.current)?.focus({ preventScroll: true });
    });
  };
  // Escape closes the Library from anywhere in its panel, its tab included. While
  // a work is being chosen it only ends that.
  const closeLibraryOnEscape = (event, active) => {
    if (event.key !== 'Escape' || event.defaultPrevented || active !== 'Library') return;
    event.preventDefault();
    event.stopPropagation();
    if (choice) choices.cancel(); else close(active);
  };
  const keyboard = (event, visible, tab) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const index = visible.indexOf(tab);
    const step = event.key === 'ArrowRight' ? 1 : visible.length - 1;
    const next = event.key === 'Home' ? visible[0]
      : event.key === 'End' ? visible.at(-1)
      : visible[(index + step) % visible.length];
    dispatch({ type: 'select', tab: next });
    focusTab(next);
  };

  const content = tab => {
    if (tab === 'Layers') {
      return <SpaceLayers open={isVisible(tab) && !leftHidden} hidden={hidden || libraryOnly}
        historyBlocked={historyBlocked} hostRef={hostRef} />;
    }
    if (tab === 'Library') {
      return libraryMounted.current && <div className="space-library-content" data-studio-panel="library">
        <LibraryPicks {...libraryProps} picking={choice ? !choice.scapes : freeCanvas} onCanvas={!choice && freeCanvas}
          pickOnClick placementTargetRef={{ current: clickedWork }} embedded resizable={false}
          {...(choice && { header: <LibraryChoiceLine />, placementScope: choice, placementTargetRef: { current: choice },
            // Only a cell can hold a scape, and a folder holds works.
            data: { ...libraryProps.data, scapeShelf: choice.cellId && !choice.pick ? { ...libraryProps.data.scapeShelf, first: choice.scapes } : null } })}
          open={isVisible(tab)} />
      </div>;
    }
    return <SpaceSharedTools visible={isVisible(tab)} historyBlocked={historyBlocked}
      requestedSection={layout.inspectorSection} request={layout.inspectorRequest}
      colourPreference={colourPreference} />;
  };

  return <div data-studio-overlay data-space-selection-tools data-workflow-material="tactile"
    data-workflow-finish="flat" data-menu-surface>
    {SPACE_TOOL_GROUPS.map(group => {
      const visible = visibleToolTabs(layout, group).filter(allowed);
      const active = activeToolTab(layout, group);
      const title = visible.join(' and ') || group.tabs.join(' and ');
      return <SpaceToolPanel key={group.id} label={title} title={title} dockId={`tools:${group.id}`}
        hidden={hidden || !visible.length}
        className="space-tool-dock space-editor-panel"
        data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor"
        zIndex={84} topBoundaryRef={navigationRef}>
        {renderHeader => <div className="space-dock-stack"><div className="space-dock-pane"
          onKeyDown={event => closeLibraryOnEscape(event, active)}>
          {renderHeader(<div className="space-dock-tabs" role="tablist" aria-label="Artwork tools">
            {visible.map(tab => <button key={tab} type="button" role="tab"
              id={`${prefix}-tab-${tab}`} data-tool-tab={tab}
              ref={node => { if (node) tabs.current.set(tab, node); else tabs.current.delete(tab); }}
              aria-selected={active === tab} aria-controls={`${prefix}-panel-${tab}`}
              tabIndex={active === tab ? 0 : -1}
              onClick={() => dispatch({ type: 'select', tab })}
              onKeyDown={event => keyboard(event, visible, tab)}>
              {tab === 'Inspector' ? <SpaceInspectorTitle /> : tab}
            </button>)}
          </div>, () => close(active), active ? `Close ${active}` : `Close ${title}`)}
          <div className="space-dock-slot">
            {group.tabs.map(tab => <div key={tab} className="space-docked-content" role="tabpanel"
              id={`${prefix}-panel-${tab}`} aria-labelledby={`${prefix}-tab-${tab}`}
              data-space-layers={tab === 'Layers' ? '' : undefined}
              hidden={!isVisible(tab)}>{content(tab)}</div>)}
          </div>
        </div></div>}
      </SpaceToolPanel>;
    })}
  </div>;
}
