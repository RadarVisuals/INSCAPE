// Editor-only layout. No artwork, selection or saved composition lives here.
// The panels are fixed: Layers and Library share the left panel, the Inspector
// has the right panel. Only which tabs are open is remembered.
export const SPACE_TOOL_TABS = Object.freeze(['Layers', 'Library', 'Inspector']);
export const SPACE_INSPECTOR_SECTIONS = Object.freeze(['Transform', 'Color', 'Image', 'Text', 'Shape', 'Cell', 'Contents', 'FX', 'Info']);
export const SPACE_TOOL_GROUPS = Object.freeze([
  Object.freeze({ id: 'tools', side: 'left', tabs: Object.freeze(['Layers', 'Library']) }),
  Object.freeze({ id: 'inspector', side: 'right', tabs: Object.freeze(['Inspector']) }),
]);

export const validToolFrame = value => Boolean(value && ['left', 'top', 'width', 'height'].every(key => Number.isFinite(value[key]))
  && Math.abs(value.left) <= 100000 && Math.abs(value.top) <= 100000
  && value.width >= 1 && value.width <= 8000 && value.height >= 1 && value.height <= 8000);

export function validToolDockLayout(value) {
  return Boolean(value && Array.isArray(value.hidden) && new Set(value.hidden).size === value.hidden.length
    && value.hidden.every(tab => SPACE_TOOL_TABS.includes(tab))
    && SPACE_TOOL_GROUPS[0].tabs.includes(value.tools)
    && (value.inspectorSection === undefined || SPACE_INSPECTOR_SECTIONS.includes(value.inspectorSection))
    && (value.inspectorRequest === undefined || Number.isSafeInteger(value.inspectorRequest) && value.inspectorRequest >= 0));
}

// A new scape starts calm: only the Inspector is open.
export function createToolDockLayout(width = 1440) {
  return { hidden: width < 600 ? [...SPACE_TOOL_TABS] : ['Layers', 'Library'], tools: 'Layers', inspectorRequest: 0 };
}

export const toolGroup = tab => SPACE_TOOL_GROUPS.find(group => group.tabs.includes(tab));
export const visibleToolTabs = (layout, group) => group.tabs.filter(tab => !layout.hidden.includes(tab));
export function activeToolTab(layout, group) {
  const visible = visibleToolTabs(layout, group);
  return visible.includes(layout.tools) ? layout.tools : visible[0];
}
export const toolIsVisible = (layout, tab) => Boolean(toolGroup(tab)) && activeToolTab(layout, toolGroup(tab)) === tab;

export function changeToolDock(layout, action) {
  if (action.type === 'collapse-section') return action.tab === 'Inspector' && layout.inspectorSection === action.section
    ? { ...layout, inspectorSection: undefined } : layout;
  if (!['open', 'close', 'select'].includes(action.type) || !SPACE_TOOL_TABS.includes(action.tab)) return layout;
  const request = action.type === 'open' && action.tab === 'Inspector';
  if (request && (action.section !== undefined && !SPACE_INSPECTOR_SECTIONS.includes(action.section)
    || (layout.inspectorRequest || 0) === Number.MAX_SAFE_INTEGER)) return layout;
  const hidden = action.type === 'close' ? [...new Set([...layout.hidden, action.tab])]
    : layout.hidden.filter(tab => tab !== action.tab);
  return { ...layout, hidden,
    ...(action.type !== 'close' && SPACE_TOOL_GROUPS[0].tabs.includes(action.tab) ? { tools: action.tab } : {}),
    ...(request ? { inspectorSection: action.section ?? layout.inspectorSection,
      inspectorRequest: (layout.inspectorRequest || 0) + 1 } : {}),
    ...(action.focus ? { focusRequest: { tab: action.tab,
      id: (layout.focusRequest?.id || 0) % Number.MAX_SAFE_INTEGER + 1 } } : {}) };
}
