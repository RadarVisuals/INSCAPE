import ToolPanel from '../../ui/ToolPanel.jsx';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useSpaceView } from './SpaceViewContext.js';
import { useSideDock } from './SpaceSideDock.jsx';
import { dockSide, sideDockFrames } from './spaceSideDockState.js';

const noSubscription = () => () => {};
const emptySnapshot = () => null;

// One screen shell for tools and utilities. The side panels are fixed in
// place; other tool windows float and can be moved.
export default function SpaceToolPanel({ dockId, ...props }) {
  const { navigationTop = 0 } = useSpaceView();
  const controller = useSideDock();
  const state = useSyncExternalStore(controller?.subscribe || noSubscription,
    controller?.getSnapshot || emptySnapshot);
  const id = dockId || props.title;
  const panel = useRef(null);
  useLayoutEffect(() => {
    if (!controller || props.hidden) return;
    const host = panel.current.closest('main') || panel.current.parentElement;
    return controller.register(id, props.minimumWidth ?? 280, host);
  }, [controller, id, props.hidden, props.minimumWidth]);
  useLayoutEffect(() => {
    // An opened tool comes to the front, so Navigator does not cover it.
    if (props.active && !props.hidden) controller?.activate(id);
  }, [controller, id, props.active, props.hidden]);
  const frames = state ? sideDockFrames(state.layout, state.windows, state.viewport) : {};
  const side = dockSide(id);
  // Before the first measurement a fixed panel waits out of sight.
  const attached = frames[id] || (side && { left: 0, top: navigationTop, width: 1, height: 1 });
  const collapsed = Boolean(side && state?.layout.collapsed?.[side]);
  const column = Object.keys(frames).filter(item => dockSide(item) === side);
  const inward = side === 'left' ? 'e' : 'w';
  const change = frame => {
    const next = typeof frame === 'function' ? frame(attached) : frame;
    controller.resize(id, next);
  };
  const setPanel = node => {
    panel.current = node;
    if (typeof props.panelRef === 'function') props.panelRef(node);
    else if (props.panelRef) props.panelRef.current = node;
  };
  if (!side) {
    return <ToolPanel {...props} navigationTop={navigationTop} panelRef={setPanel}
      zIndex={state?.active === id ? 88 : props.zIndex}
      onActivate={() => { controller?.activate(id); props.onActivate?.(); }} />;
  }
  return <ToolPanel {...props} hidden={props.hidden || collapsed || !frames[id]} navigationTop={navigationTop}
    panelRef={setPanel} movable={false} edgeMargin={0} data-side-docked data-dock-side={side}
    frame={attached} onFrameChange={change} minimumHeight={72}
    preservePreferredFrame fitContentHeight={false}
    zIndex={state?.active === id ? 88 : props.zIndex}
    onActivate={() => { controller?.activate(id); props.onActivate?.(); }}
    resizeEdges={[inward, ...(column.at(-1) !== id ? ['s', `s${inward}`] : [])]} />;
}
