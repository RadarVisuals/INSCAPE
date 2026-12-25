import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useSpaceView } from './SpaceViewContext.js';
import { createSideDockStore, dockSide, sideDockFrames } from './spaceSideDockState.js';
import './spaceSideDock.css';

const Context = createContext(null);
export const useSideDock = () => useContext(Context);
export function SpaceSideDockProvider({ preferences, children }) {
  const [controller] = useState(() => createSideDockStore(preferences));
  useLayoutEffect(() => preferences?.subscribe(controller.refresh), [preferences, controller]);
  return <Context.Provider value={controller}>{children}<SideDockSurface controller={controller} /></Context.Provider>;
}

function dockPresentation(state) {
  const frames = sideDockFrames(state.layout, state.windows, state.viewport);
  const widths = Object.fromEntries(['left', 'right'].map(side => [side,
    Object.entries(frames).find(([id]) => dockSide(id) === side)?.[1].width || 0]));
  const collapsed = Object.fromEntries(['left', 'right'].map(side => [side, Boolean(widths[side] && state.layout.collapsed?.[side])]));
  return { widths, collapsed, left: collapsed.left ? 0 : widths.left, right: collapsed.right ? 0 : widths.right };
}

// Docked edges meet the panels flush. Only exposed workspace corners round;
// the docking store remains the sole owner of sidebar geometry and visibility.
export function SpaceFrame() {
  const controller = useSideDock();
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const { left, right } = dockPresentation(state);
  return <div className="editor-workspace-frame" aria-hidden="true"
    data-docked-left={Boolean(left) || undefined} data-docked-right={Boolean(right) || undefined} />;
}

function SideDockSurface({ controller }) {
  const { navigationTop = 0 } = useSpaceView();
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useLayoutEffect(() => {
    const resize = () => controller.viewport({ width: innerWidth, height: innerHeight, top: navigationTop });
    resize(); addEventListener('resize', resize);
    return () => removeEventListener('resize', resize);
  }, [controller, navigationTop]);
  const { widths, left: leftWidth, right: rightWidth } = dockPresentation(state);
  const host = [...state.windows.values()].find(window => window.host)?.host;
  useLayoutEffect(() => {
    if (!host) return undefined;
    // On the page itself: the first steps stand beside the docks, outside the editor.
    const { style } = document.documentElement;
    style.setProperty('--space-left-dock-width', `${leftWidth}px`);
    style.setProperty('--space-right-dock-width', `${rightWidth}px`);
    return () => { style.removeProperty('--space-left-dock-width'); style.removeProperty('--space-right-dock-width'); };
  }, [host, leftWidth, rightWidth]);
  if (!host) return null;
  return createPortal(['left', 'right'].map(side => {
    const width = widths[side];
    const collapsed = Boolean(state.layout.collapsed?.[side]);
    if (!width) return null;
    return <aside key={side} aria-label={`${side === 'left' ? 'Left' : 'Right'} tool dock`}
      className="space-side-dock" data-dock-side={side} data-space-selection-tools
      data-workflow-material="tactile" data-workflow-finish="flat" data-collapsed={collapsed || undefined}
      style={{ top: navigationTop, width: collapsed ? 0 : width, bottom: 0 }}>
      <button type="button" className="space-side-dock-toggle" data-reopen-side={side}
        aria-label={(collapsed ? 'Expand ' : 'Collapse ') + side + ' sidebar'} aria-expanded={!collapsed}
        title={(collapsed ? 'Show ' : 'Hide ') + side + ' panels'}
        onClick={() => controller.setCollapsed(side, !collapsed)}><span /></button>
    </aside>;
  }), host);
}
