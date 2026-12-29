import { isRecord } from '../../app/recordValidation.js';
import { createLocalPreferencesStore } from './localPreferencesStore.js';
import {
  createToolDockLayout, changeToolDock, toolGroup, toolIsVisible, validToolDockLayout, validToolFrame,
} from './spaceToolDockState.js';
import { defaultBrowserPreferences, validBrowserPreferences } from '../../library/browser/browserPreferences.js';
import { emptySideDock, validSideDock } from './spaceSideDockState.js';

export const editorPreferencesKey = profile => `inscape:editor-preferences:v2:${profile.toLowerCase()}`;
const position = value => value === null || Boolean(value && ['left', 'top'].every(key => Number.isFinite(value[key]) && Math.abs(value[key]) <= 100000)
  && (value.width === undefined && value.height === undefined || validToolFrame(value)));
const positions = value => isRecord(value) && Object.keys(value).length <= 16
  && Object.entries(value).every(([id, frame]) => id.length <= 128 && position(frame));
const validators = {
  lastShape: value => value == null || ['shape', 'shape-grid'].includes(value),
  creationBar: value => value == null || typeof value === 'boolean',
  colourPickers: value => value == null || Array.isArray(value) && value.length <= 16 && value.every(label => typeof label === 'string' && label.length <= 40) && new Set(value).size === value.length,
  library: validBrowserPreferences, docks: validToolDockLayout,
  textOpen: value => value === null || typeof value === 'boolean',
  navigator: value => value == null || typeof value === 'boolean',
  keeper: positions,
  sideDock: validSideDock,
};
const defaults = width => ({
  lastShape: null,
  creationBar: true,
  colourPickers: [],
  library: defaultBrowserPreferences(),
  docks: createToolDockLayout(width),
  textOpen: null,
  navigator: false,
  keeper: {},
  sideDock: emptySideDock(),
});

// One profile-local owner for editor preferences. No composition content or camera
// state is stored here. Sections expose stable snapshots to their actual controls.
export function createEditorPreferencesStore({ profile, storage, canSave = () => true, width = 1440, delay = 120 }) {
  const sections = new Map();
  const record = createLocalPreferencesStore({ key: editorPreferencesKey(profile), storage, canSave, delay,
    initial: defaults(width), encode: value => JSON.stringify({ version: 1, value: { ...value, docks: { ...value.docks, focusRequest: undefined } } }),
    decode(serialized) {
      const saved = JSON.parse(serialized);
      if (saved.version !== 1 || !saved.value) throw Error('Invalid preferences');
      if (Object.keys(validators).some(name => !validators[name](saved.value[name]))) throw Error('Invalid preferences');
      const value = Object.fromEntries(Object.keys(validators).map(name => [name, saved.value[name]]));
      return { ...value, lastShape: value.lastShape ?? null, colourPickers: value.colourPickers ?? [],
        creationBar: value.creationBar ?? true, docks: { ...value.docks, focusRequest: undefined } };
    },
  });
  const { subscribe, getSnapshot } = record;
  const update = (name, change) => record.update(value => {
    const next = typeof change === 'function' ? change(value[name]) : change;
    return validators[name]?.(next) ? { ...value, [name]: next } : value;
  });
  return {
    ...record, update,
    section(name) {
      if (!sections.has(name)) sections.set(name, { subscribe, getSnapshot: () => getSnapshot()[name], update: change => update(name, change) });
      return sections.get(name);
    },
    ref(name) { return { get current() { return getSnapshot()[name]; }, set current(next) { update(name, next); } }; },
    tools: { subscribe, getSnapshot: () => getSnapshot().docks,
      // Open, and not on a side the maker hid.
      shown: tab => toolIsVisible(getSnapshot().docks, tab) && !getSnapshot().sideDock.collapsed?.[toolGroup(tab).side],
      layersVisible: () => toolIsVisible(getSnapshot().docks, 'Layers'), libraryVisible: () => toolIsVisible(getSnapshot().docks, 'Library'), infoVisible: () => toolIsVisible(getSnapshot().docks, 'Inspector'),
      change: action => update('docks', layout => changeToolDock(layout, action)) },
  };
}
