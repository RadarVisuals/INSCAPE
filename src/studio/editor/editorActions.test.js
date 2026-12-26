import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceMenu, workspaceMenuCommands } from '../../app/menus/workspaceMenu.js';
import { editorActions, searchActions } from './editorActions.js';

const run = () => {};
const menu = workspaceMenuCommands(workspaceMenu({
  current: 'Studio', destinations: { Profile: run, Studio: run, Curation: run }, onPanel: run, onSearch: run,
  editorActions: [{ id: 'manage', label: 'All scapes', run }],
  groups: {
    Canvas: [{ id: 'compositions', label: 'Scapes', children: [{ id: 'one', label: 'Arrival', run }] }, { id: 'preview', label: 'Preview', run }],
    Edit: [{ id: 'undo', label: 'Undo', run, disabled: true, reason: 'Nothing to undo.' }],
    View: [{ id: 'focus', label: 'Focus selection', run }, { id: 'snap', label: 'Snap', run }],
  },
}));
const labels = commands => commands.map(command => command.label);
const selection = [{ id: 'duplicate', label: 'Duplicate', run }, { id: 'delete', label: 'Delete', run }];
const tools = [{ id: 'text', label: 'Text', run }];

test('every command of the Inscape menu can be searched, submenus included', () => {
  const { all } = editorActions({ menu, selection, tools });
  for (const name of ['Arrival', 'Preview', 'Undo', 'Snap', 'All scapes', 'Profile', 'Library', 'Settings', 'Text', 'Delete'])
    assert.ok(labels(searchActions(all, name)).includes(name), name);
  assert.equal(new Set(all.map(command => command.id)).size, all.length);
});

test('Disconnect stands last, under More, only where the app can disconnect', () => {
  const of = more => workspaceMenu({ destinations: {}, onPanel: run, ...more }).commands.map(command => command.id);
  assert.equal(of({ onDisconnect: run }).at(-1), 'disconnect');
  assert.ok(!of({}).includes('disconnect'));
});

test('Backup is in the Inscape menu inside and outside the editor', () => {
  for (const groups of [undefined, {}])
    assert.ok(workspaceMenu({ destinations: {}, onPanel: run, groups }).commands.some(command => command.id === 'backup'));
});

test('the short list leaves out tools and what cannot be used now', () => {
  assert.deepEqual(labels(editorActions({ menu, selection, tools }).short), ['Duplicate', 'Focus selection', 'Delete', 'Preview', 'Snap']);
  const none = selection.map(command => ({ ...command, disabled: true }));
  const idle = menu.map(command => command.id === 'View:focus' ? { ...command, disabled: true } : command);
  assert.deepEqual(labels(editorActions({ menu: idle, selection: none, tools }).short), ['Preview', 'Snap']);
});

test('the best name comes first and unavailable commands come last', () => {
  const commands = [{ label: 'Edit text' }, { label: 'Text', disabled: true }, { label: 'Text settings' }];
  assert.deepEqual(labels(searchActions(commands, ' text ')), ['Text settings', 'Edit text', 'Text']);
});
