import test from 'node:test';
import assert from 'node:assert/strict';
import { activeToolTab, changeToolDock, createToolDockLayout, SPACE_TOOL_GROUPS, SPACE_TOOL_TABS, toolIsVisible,
  validToolDockLayout } from './spaceToolDockState.js';

const [tools] = SPACE_TOOL_GROUPS;

test('a scape starts with only the Inspector open; a narrow screen starts with nothing open', () => {
  const layout = createToolDockLayout();
  assert.ok(validToolDockLayout(layout));
  assert.deepEqual(SPACE_TOOL_TABS.filter(tab => toolIsVisible(layout, tab)), ['Inspector']);
  assert.equal(SPACE_TOOL_TABS.some(tab => toolIsVisible(createToolDockLayout(400), tab)), false);
});

test('Layers and Library share the left panel; closing one shows the other', () => {
  let layout = createToolDockLayout();
  layout = changeToolDock(layout, { type: 'open', tab: 'Layers' });
  layout = changeToolDock(layout, { type: 'open', tab: 'Library' });
  assert.equal(activeToolTab(layout, tools), 'Library');
  assert.equal(toolIsVisible(layout, 'Layers'), false, 'one tab of a panel shows at a time');
  layout = changeToolDock(layout, { type: 'select', tab: 'Layers' });
  assert.equal(toolIsVisible(layout, 'Layers'), true);
  layout = changeToolDock(layout, { type: 'close', tab: 'Layers' });
  assert.equal(toolIsVisible(layout, 'Library'), true);
  layout = changeToolDock(layout, { type: 'close', tab: 'Library' });
  assert.equal(activeToolTab(layout, tools), undefined);
  assert.ok(validToolDockLayout(layout));
});

test('explicit section requests repeat; unknown tabs and sections change nothing', () => {
  const original = createToolDockLayout();
  const first = changeToolDock(original, { type: 'open', tab: 'Inspector', section: 'Transform' });
  const second = changeToolDock(first, { type: 'open', tab: 'Inspector', section: 'Transform' });
  assert.equal(first.inspectorRequest, 1);
  assert.equal(second.inspectorRequest, 2);
  assert.equal(second.inspectorSection, 'Transform');
  const selected = changeToolDock(second, { type: 'select', tab: 'Inspector' });
  assert.equal(selected.inspectorRequest, 2, 'ordinary tab selection is not another section request');
  assert.equal(changeToolDock(second, { type: 'open', tab: 'Color' }), second);
  assert.equal(changeToolDock(second, { type: 'open', tab: 'Inspector', section: 'Unknown' }), second);
  const collapsed = changeToolDock(second, { type: 'collapse-section', tab: 'Inspector', section: 'Transform' });
  assert.equal(collapsed.inspectorSection, undefined);
});
