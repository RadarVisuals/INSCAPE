import { overviewRoomOpeners } from '../../studio/studioRoom.js';

export const profileTabs = ['Profile', 'Gallery', 'Writing'];

// The Inscape menu as data: its rows, and per row the rows of its submenu.
export function workspaceMenu({ current, destinations, groups, editorActions = [], onPanel, onSearch, onDisconnect, blocked }) {
  const sections = {};
  function registerGroup(id, entries) {
    sections[id] = entries.map(({ children, ...entry }) => {
      const childId = id + ':' + entry.id;
      if (children?.length) registerGroup(childId, children);
      return { ...entry, id: childId };
    });
  }
  for (const [label, entries] of Object.entries(groups || {})) registerGroup(label, entries);
  // Studio opens a small submenu with its rooms.
  const studioRooms = overviewRoomOpeners(destinations.Studio);
  if (destinations.Studio && destinations.Curation) registerGroup('destination:Studio', [
    { id: 'start', label: 'Start', run: studioRooms.onStart, disabled: blocked },
    { id: 'profile', label: 'Profile page', run: studioRooms.onProfile, disabled: blocked },
    { id: 'scapes', label: 'Scapes', run: studioRooms.onScapes, disabled: blocked },
    ...(destinations.StudioWriting ? [{ id: 'writing', label: 'Writing', run: destinations.StudioWriting, disabled: blocked }] : []),
    { id: 'library', label: 'Library', run: destinations.Curation, disabled: blocked },
  ]);
  const commands = [
    ...(groups ? [{ id: 'search', label: 'Search commands...', disabled: !onSearch, run: onSearch }] : []),
    ...[...profileTabs, 'Studio'].map(label => ({ id: 'destination:' + label, label,
      checkable: true, selected: label === current, disabled: !destinations[label] || blocked,
      run: label === 'Studio' ? studioRooms?.onStart : destinations[label] })),
    ...Object.keys(groups || {}).map((label, index) => ({ id: label, label, section: index === 0 ? 'Editor' : undefined })),
    ...editorActions,
    ...Object.entries({ activity: 'Activity', settings: 'Settings', ...(groups && { backup: 'Backup' }),
      help: 'Help & feedback' })
      .map(([id, label], index) => ({ id, label, section: index === 0 ? 'More' : undefined,
        disabled: !onPanel, run: source => onPanel(id, source) })),
    ...(onDisconnect ? [{ id: 'disconnect', label: 'Disconnect', disabled: blocked, run: onDisconnect }] : []),
  ];
  return { commands, sections };
}

// The same menu as one flat list, so a search can find every command in it.
export function workspaceMenuCommands({ commands, sections }) {
  let part = 'Go to';
  const leaves = (command, group) => sections[command.id]
    ? sections[command.id].flatMap(child => leaves(child, command.label))
    : command.run || command.disabled ? [{ ...command, group }] : [];
  return commands.flatMap(command => {
    if (command.section) part = command.section;
    return command.id === 'search' ? [] : leaves(command, part);
  });
}
