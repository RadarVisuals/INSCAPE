// What the command search lists before anything is typed: what the maker can do
// with the selection, then the page and the view. The creation tools are on
// the toolbar already, so they are only found by searching.
const PAGE = ['Canvas:preview', 'Canvas:settings', 'Tools:library'];
const VIEW = ['View:fit-canvas', 'View:actual-size', 'Tools:Layers', 'Tools:Inspector', 'Tools:navigator', 'View:grid', 'View:snap'];
const FOCUS = 'View:focus';

export function editorActions({ menu, selection, tools }) {
  const pick = (ids, group) => ids.flatMap(id => menu.filter(command => command.id === id)).map(command => ({ ...command, group }));
  const ofSelection = selection.map(command => ({ ...command, group: 'Selection' }));
  // Delete stays last, away from what is used most.
  ofSelection.splice(-1, 0, ...pick([FOCUS], 'Selection'));
  const short = [...ofSelection, ...pick(PAGE, 'Page'), ...pick(VIEW, 'View')].filter(command => !command.disabled);
  const all = [...ofSelection, ...menu.filter(command => command.id !== FOCUS), ...tools.map(command => ({ ...command, group: 'Tools' }))];
  return { short, all };
}

// Every word must occur. Names that start with the search come first, and what
// cannot be used now comes last, with its reason.
export function searchActions(commands, query) {
  const search = query.trim().toLocaleLowerCase(), words = search.split(/\s+/);
  const rank = ({ label, disabled }) => {
    const name = label.toLocaleLowerCase();
    return (disabled ? 10 : 0) + (name.startsWith(search) ? 0 : words.every(word => name.includes(word)) ? 1 : 2);
  };
  return commands
    .filter(({ label, group = '', keywords = '' }) => {
      const terms = `${label} ${group} ${keywords}`.toLocaleLowerCase();
      return words.every(word => terms.includes(word));
    })
    .sort((a, b) => rank(a) - rank(b));
}

const mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '');
export const withCtrl = key => mac ? `⌘${key}` : `Ctrl+${key}`;
export const withCtrlShift = key => mac ? `⇧⌘${key}` : `Ctrl+Shift+${key}`;
