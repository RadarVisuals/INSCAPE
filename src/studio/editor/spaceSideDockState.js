// Private screen layout only. The side panels are fixed: tools and Navigator
// on the left, the Inspector on the right. Widths, heights and collapse persist.
export const SIDE_DOCK_ITEMS = Object.freeze([
  Object.freeze({ id: 'tools:tools', side: 'left' }),
  Object.freeze({ id: 'Navigator', side: 'left' }),
  Object.freeze({ id: 'tools:inspector', side: 'right' }),
]);
const SIDES = ['left', 'right'];

export const emptySideDock = () => ({
  width: 290,
  leftWidth: 290,
  heights: { 'tools:tools': 480, Navigator: 120, 'tools:inspector': 640 },
});
export const dockSide = id => SIDE_DOCK_ITEMS.find(item => item.id === id)?.side || null;

const validWidth = value => Number.isFinite(value) && value >= 160 && value <= 8000;
export const validSideDock = value => Boolean(value && validWidth(value.width) && validWidth(value.leftWidth)
  && value.heights && typeof value.heights === 'object'
  && SIDE_DOCK_ITEMS.every(({ id }) => Number.isFinite(value.heights[id])
    && value.heights[id] > 0 && value.heights[id] <= 8000)
  && (value.collapsed === undefined || value.collapsed && typeof value.collapsed === 'object'
    && !Array.isArray(value.collapsed)
    && Object.entries(value.collapsed).every(([side, collapsed]) => SIDES.includes(side)
      && typeof collapsed === 'boolean')));

const sideWidth = (layout, side) => side === 'left' ? layout.leftWidth : layout.width;

export function sideDockFrames(layout, windows, viewport) {
  const items = SIDE_DOCK_ITEMS.filter(item => windows.has(item.id));
  if (!items.length) return {};
  const columns = SIDES.map(side => {
    const members = items.filter(item => item.side === side);
    const width = members.length
      ? Math.max(sideWidth(layout, side), ...members.map(item => windows.get(item.id).minimumWidth))
      : 0;
    return { side, members, width };
  });
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  // Keep a work area beside one or both columns, including narrow screens.
  const available = viewport.width - Math.min(320, viewport.width / 3);
  const ratio = Math.min(1, available / totalWidth);
  const height = Math.max(1, viewport.height - viewport.top);
  return Object.fromEntries(columns.flatMap(({ side, members, width: desiredWidth }) => {
    const width = desiredWidth * ratio;
    const minimum = Math.min(72, height / members.length);
    const extra = height - minimum * members.length;
    const total = members.reduce((sum, item) => sum + layout.heights[item.id], 0);
    let top = viewport.top;
    return members.map(item => {
      const frame = {
        left: side === 'left' ? 0 : viewport.width - width,
        top,
        width,
        height: minimum + extra * layout.heights[item.id] / total,
      };
      top += frame.height;
      return [item.id, frame];
    });
  }));
}

export function createSideDockStore(preferences) {
  let state = {
    layout: preferences?.getSnapshot() || emptySideDock(),
    windows: new Map(),
    viewport: { width: globalThis.innerWidth || 1440, height: globalThis.innerHeight || 900, top: 0 },
    active: null,
  };
  const listeners = new Set();
  const publish = patch => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  const save = layout => { publish({ layout }); preferences?.update(layout); };
  return {
    getSnapshot: () => state,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    refresh: () => {
      const layout = preferences?.getSnapshot();
      if (layout && layout !== state.layout) publish({ layout });
    },
    viewport: viewport => publish({ viewport }),
    register(id, minimumWidth, host) {
      const windows = new Map(state.windows);
      windows.set(id, { minimumWidth, host });
      publish({ windows });
      return () => {
        const windows = new Map(state.windows);
        windows.delete(id);
        publish({ windows });
      };
    },
    activate: id => { if (state.active !== id) publish({ active: id }); },
    reveal(id) {
      const side = dockSide(id);
      if (side && state.layout.collapsed?.[side]) {
        save({ ...state.layout, collapsed: { ...state.layout.collapsed, [side]: false } });
      }
      if (state.active !== id) publish({ active: id });
    },
    setCollapsed(side, collapsed) {
      if (!SIDES.includes(side) || typeof collapsed !== 'boolean') return;
      if (Boolean(state.layout.collapsed?.[side]) === collapsed) return;
      save({ ...state.layout, collapsed: { ...state.layout.collapsed, [side]: collapsed } });
    },
    resize(id, frame) {
      const frames = sideDockFrames(state.layout, state.windows, state.viewport);
      const current = frames[id];
      if (!current) return;
      if (Math.abs(frame.width - current.width) < .01 && Math.abs(frame.height - current.height) < .01) return;
      const side = dockSide(id);
      const ids = SIDE_DOCK_ITEMS.filter(item => item.side === side && frames[item.id]).map(item => item.id);
      const adjacent = ids[ids.indexOf(id) + 1];
      const minimum = Math.min(72, (state.viewport.height - state.viewport.top) / ids.length);
      const delta = adjacent
        ? Math.max(minimum - current.height, Math.min(frame.height - current.height, frames[adjacent].height - minimum))
        : 0;
      // Geometry is minimum + proportional extra. Store only that extra so
      // untouched dividers stay put after a resize, also in short viewports.
      const heights = { ...state.layout.heights };
      for (const item of ids) {
        const change = item === id ? delta : item === adjacent ? -delta : 0;
        heights[item] = Math.max(.001, frames[item].height + change - minimum);
      }
      const widthKey = side === 'left' ? 'leftWidth' : 'width';
      const width = Math.abs(frame.width - current.width) < .01 ? state.layout[widthKey] : Math.max(160, frame.width);
      save({ ...state.layout, [widthKey]: width, heights });
    },
  };
}
