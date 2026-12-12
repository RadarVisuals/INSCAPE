import { SPACE_EDITING_BOUNDS } from './domain/canvasArea.js';
import { clampSpacePosition } from '../editor/spaceGeometry.js';
import { CANVAS_GROUP_STACK_SIZE } from './domain/canvasGroups.js';
import { MAX_CANVAS_GROUPS, validCanvasGroupName, validCanvasGroups } from './domain/canvasGroups.js';

export function editCanvasGroups(store, profileAddress, action) {
  if (!store || store.getProfileAddress() !== profileAddress) throw new Error('This scape is no longer active.');
  const generation = store.getGeneration(), draft = store.getDraft();
  let groups = draft.canvasGroups || [];
  const original = groups.find(group => group.id === action.id);
  if (action.type !== 'create' && (!original || JSON.stringify(original) !== JSON.stringify(action.expected)))
    throw new Error('This group changed. Reopen it and try again.');
  let id = action.id, label;
  if (action.type === 'create') {
    if (groups.length >= MAX_CANVAS_GROUPS) throw new Error(`A scape can have up to ${MAX_CANVAS_GROUPS} groups.`);
    id = `canvas-group:${globalThis.crypto.randomUUID()}`;
    groups = [...groups, { id, name: action.name.trim(), memberIds: [...action.memberIds] }];
    label = 'Create group';
  } else if (action.type === 'rename') {
    groups = groups.map(group => group !== original ? group : { ...group, name: action.name.trim() });
    label = 'Rename group';
  } else if (action.type === 'members') {
    groups = groups.map(group => group !== original ? group : { ...group, memberIds: [...action.memberIds] });
    label = 'Edit group members';
  } else if (action.type === 'visibility') {
    if (!['PRIVATE', 'PUBLIC'].includes(action.visibility)) throw new Error('Choose Private or Public for this group.');
    groups = groups.map(group => group !== original ? group : { ...group, visibility: action.visibility });
    label = 'Change group visibility';
  } else if (action.type === 'position') {
    if (action.position) {
      const bounded = clampSpacePosition(action.position, CANVAS_GROUP_STACK_SIZE, SPACE_EDITING_BOUNDS);
      if (bounded.left !== action.position.left || bounded.top !== action.position.top) throw new Error('Choose a position within the editing limits.');
    }
    groups = groups.map(group => {
      if (group !== original) return group;
      const { position, ...rest } = group;
      return action.position === null ? rest : { ...rest, position: { ...action.position } };
    });
    label = action.position === null ? 'Unstack group' : original.position ? 'Move stack' : 'Stack group';
  } else if (action.type === 'ungroup') {
    groups = groups.filter(group => group !== original); label = 'Ungroup elements';
  } else throw new Error('Unknown group action.');
  if (groups.some(group => !validCanvasGroupName(group.name))) throw new Error('Choose a group name between 1 and 48 characters.');
  if (!validCanvasGroups(groups, draft)) throw new Error('Each available element can belong to one group. Remove it from its current group first.');
  if (JSON.stringify(groups) === JSON.stringify(draft.canvasGroups || [])) return id;
  if (!store.commitCompletedOperation({ ...draft, canvasGroups: groups }, { expectedGeneration: generation, historyLabel: label }))
    throw new Error('The group could not be saved. Your saved work is unchanged; try again.');
  return id;
}
